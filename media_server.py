#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
图片轮播服务器 - 支持网络路径扫描和视频播放
"""

import os
import sys
import json
import time
import logging
import threading
import urllib.parse
from flask import Flask, render_template, jsonify, send_file, request
import mimetypes
from pathlib import Path, PureWindowsPath
import datetime
import itertools
import traceback
from collections import defaultdict
import platform

# 设置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s: %(message)s',
    handlers=[
        logging.FileHandler('image_server.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

app = Flask(__name__, static_folder='static', template_folder='templates')


class Config:
    IMAGE_PATHS = []  # 一级文件夹路径列表
    IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.svg'}
    VIDEO_EXTENSIONS = {'.mp4', '.avi', '.mov', '.wmv', '.flv', '.mkv', '.webm', '.m4v', '.mpg', '.mpeg'}
    CONFIG_FILE = 'server_config.json'


config = Config()

# 全局状态
media_cache = {}  # 媒体文件缓存
scan_status = {
    'scanning': False,
    'current_path': '',
    'current_folder': '',
    'current_subfolder': '',
    'scanned_images': 0,
    'scanned_videos': 0,
    'total_folders': 0,
    'total_images': 0,
    'total_videos': 0,
    'status': '等待开始'
}
scan_thread = None
CONFIG_FILE = 'server_config.json'


# ANSI颜色代码
class Colors:
    RESET = '\033[0m'
    RED = '\033[31m'
    GREEN = '\033[32m'
    YELLOW = '\033[33m'
    BLUE = '\033[34m'
    MAGENTA = '\033[35m'
    CYAN = '\033[36m'
    WHITE = '\033[37m'
    BOLD = '\033[1m'
    DIM = '\033[2m'


def print_status():
    """打印当前扫描状态"""
    status = scan_status['status']
    current_path = scan_status['current_path']
    current_folder = scan_status['current_folder']
    current_subfolder = scan_status['current_subfolder']
    scanned_images = scan_status['scanned_images']
    scanned_videos = scan_status['scanned_videos']
    total_folders = scan_status['total_folders']
    total_images = scan_status['total_images']
    total_videos = scan_status['total_videos']

    # 清空当前行
    print('\r' + ' ' * 100, end='\r')

    if scan_status['scanning']:
        # 显示当前扫描的子文件夹
        if current_subfolder:
            display_path = f"{current_folder}/{current_subfolder}"
        else:
            display_path = current_folder

        if len(display_path) > 50:
            display_path = "..." + display_path[-47:]

        print(f"{Colors.YELLOW}🔄 {status}: {display_path}{Colors.RESET}", end="")
        print(f" | {Colors.GREEN}{scanned_images} 图片{Colors.RESET}", end="")
        print(f" | {Colors.BLUE}{scanned_videos} 视频{Colors.RESET}", end="")
        if total_folders > 0:
            print(f" | {Colors.MAGENTA}{total_folders} 文件夹{Colors.RESET}", end="")
    else:
        if total_images > 0 or total_videos > 0:
            print(f"{Colors.GREEN}✅ 扫描完成{Colors.RESET}", end="")
            print(f" | {Colors.CYAN}共 {total_folders} 文件夹{Colors.RESET}", end="")
            print(f" | {Colors.GREEN}共 {total_images} 图片{Colors.RESET}", end="")
            print(f" | {Colors.BLUE}共 {total_videos} 视频{Colors.RESET}", end="")
        else:
            print(f"{Colors.YELLOW}📂 等待扫描...{Colors.RESET}", end="")

    sys.stdout.flush()


def update_scan_status(**kwargs):
    """更新扫描状态"""
    scan_status.update(kwargs)
    print_status()


def normalize_path(path_str):
    """标准化路径，处理网络路径"""
    # 去除首尾空格
    path_str = path_str.strip()

    # 处理网络路径
    if path_str.startswith('\\\\'):
        # Windows网络路径，确保格式正确
        if '\\' in path_str[2:]:
            return path_str
        else:
            # 添加共享名
            return path_str + '\\'

    # 处理普通路径
    return os.path.normpath(path_str)


def path_exists(path_str):
    """检查路径是否存在（支持网络路径）"""
    try:
        path_str = normalize_path(path_str)
        return os.path.exists(path_str)
    except Exception as e:
        logger.warning(f"检查路径存在性失败 {path_str}: {e}")
        return False


def load_config():
    """加载配置文件"""
    try:
        if os.path.exists(CONFIG_FILE):
            with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
                config.IMAGE_PATHS = data.get('image_paths', [])
                logger.info(f"加载配置: {len(config.IMAGE_PATHS)} 个一级文件夹路径")
                update_scan_status(total_folders=len(config.IMAGE_PATHS))
                return True
    except Exception as e:
        logger.error(f"加载配置失败: {e}")
    return False


def save_config():
    """保存配置文件"""
    try:
        data = {
            'image_paths': config.IMAGE_PATHS,
            'last_update': time.time()
        }
        with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        logger.info("配置已保存")
        return True
    except Exception as e:
        logger.error(f"保存配置失败: {e}")
    return False


def is_image_file(filename):
    """检查是否是图片文件"""
    ext = os.path.splitext(filename)[1].lower()
    return ext in config.IMAGE_EXTENSIONS


def is_video_file(filename):
    """检查是否是视频文件"""
    ext = os.path.splitext(filename)[1].lower()
    return ext in config.VIDEO_EXTENSIONS


def is_media_file(filename):
    """检查是否是媒体文件（图片或视频）"""
    return is_image_file(filename) or is_video_file(filename)


def safe_listdir(path_str):
    """安全地列出目录内容"""
    try:
        path_str = normalize_path(path_str)
        if not path_exists(path_str):
            return []
        return os.listdir(path_str)
    except PermissionError:
        logger.warning(f"没有权限访问目录: {path_str}")
        return []
    except Exception as e:
        logger.warning(f"列出目录内容失败 {path_str}: {e}")
        return []


def scan_directory_recursive(folder_path, base_name="", current_depth=0, max_depth=2):
    """递归扫描目录，支持多级文件夹"""
    media_files = []
    folder_structure = {}

    try:
        folder_path = normalize_path(folder_path)
        if not path_exists(folder_path):
            logger.warning(f"路径不存在: {folder_path}")
            return media_files, folder_structure

        # 更新状态显示
        display_name = base_name if base_name else os.path.basename(folder_path)
        if current_depth == 1:
            update_scan_status(current_subfolder=display_name)

        # 扫描当前文件夹
        items = safe_listdir(folder_path)

        for item in items:
            item_path = os.path.join(folder_path, item)

            try:
                if os.path.isfile(item_path) and is_media_file(item):
                    # 找到媒体文件
                    try:
                        file_size = os.path.getsize(item_path)
                        file_mtime = os.path.getmtime(item_path)
                        is_video = is_video_file(item)

                        # 构建相对路径
                        if base_name:
                            rel_folder = base_name
                        else:
                            rel_folder = os.path.basename(folder_path)

                        media_info = {
                            'path': item_path,
                            'filename': item,
                            'size': file_size,
                            'modified': file_mtime,
                            'folder': rel_folder,
                            'full_folder': os.path.dirname(item_path),
                            'depth': current_depth,
                            'type': 'video' if is_video else 'image'
                        }

                        media_files.append(media_info)

                        # 更新扫描计数
                        if is_video:
                            scan_status['scanned_videos'] += 1
                        else:
                            scan_status['scanned_images'] += 1

                        if (scan_status['scanned_images'] + scan_status['scanned_videos']) % 50 == 0:
                            update_scan_status(
                                scanned_images=scan_status['scanned_images'],
                                scanned_videos=scan_status['scanned_videos']
                            )

                    except Exception as e:
                        logger.warning(f"无法读取文件 {item_path}: {e}")

                elif os.path.isdir(item_path) and current_depth < max_depth:
                    # 递归扫描子文件夹
                    if current_depth == 0:
                        # 一级子文件夹
                        subfolder_name = item
                    else:
                        # 二级或更深子文件夹
                        subfolder_name = f"{base_name}/{item}" if base_name else item

                    # 递归扫描
                    sub_media, sub_structure = scan_directory_recursive(
                        item_path, subfolder_name, current_depth + 1, max_depth
                    )

                    # 合并结果
                    media_files.extend(sub_media)
                    folder_structure.update(sub_structure)

                    # 如果有媒体文件，添加到文件夹结构
                    if sub_media:
                        folder_structure[subfolder_name] = sub_media

            except Exception as e:
                logger.warning(f"处理项目 {item_path} 失败: {e}")
                continue

        # 如果当前文件夹有媒体文件，也添加到结构
        if media_files and current_depth > 0:
            folder_structure[base_name] = [
                media for media in media_files if media.get('depth', 0) == current_depth
            ]

    except Exception as e:
        logger.error(f"扫描目录失败 {folder_path}: {e}")

    return media_files, folder_structure


def scan_single_path(path_str, path_index=0, total_paths=1):
    """扫描单个路径"""
    all_media = {}
    folder_structure = {}

    if not path_exists(path_str):
        logger.error(f"路径不存在或无法访问: {path_str}")
        return all_media, folder_structure, "路径不存在或无法访问"

    # 获取主文件夹名称
    main_folder_name = os.path.basename(path_str.rstrip('/\\'))
    if not main_folder_name:
        main_folder_name = f"文件夹{path_index + 1}"

    # 更新状态：开始扫描
    update_scan_status(
        status=f"扫描中 ({path_index + 1}/{total_paths})",
        current_path=path_str,
        current_folder=main_folder_name,
        current_subfolder="",
        scanned_images=0,
        scanned_videos=0
    )

    try:
        # 递归扫描目录，最大深度2级
        media_files, folder_structure = scan_directory_recursive(path_str, "", 0, 2)

        if not media_files:
            logger.warning(f"未找到媒体文件: {path_str}")
            return all_media, folder_structure, "未找到媒体文件"

        # 组织媒体文件到文件夹结构
        for media in media_files:
            folder_name = media['folder']
            if not folder_name:
                folder_name = main_folder_name

            if folder_name not in all_media:
                all_media[folder_name] = []

            all_media[folder_name].append(media)

        # 按文件名排序
        for folder_name in all_media:
            all_media[folder_name].sort(key=lambda x: x['filename'].lower())

        # 统计图片和视频数量
        image_count = sum(1 for media_list in all_media.values()
                          for media in media_list if media['type'] == 'image')
        video_count = sum(1 for media_list in all_media.values()
                          for media in media_list if media['type'] == 'video')

        logger.info(f"扫描完成: {main_folder_name} ({len(all_media)} 个文件夹, {image_count} 图片, {video_count} 视频)")

        return all_media, folder_structure, main_folder_name

    except Exception as e:
        logger.error(f"扫描路径失败 {path_str}: {e}")
        return all_media, folder_structure, "扫描失败"


def background_scan_all():
    """后台扫描所有路径"""
    update_scan_status(
        scanning=True,
        status="开始扫描所有文件夹",
        scanned_images=0,
        scanned_videos=0,
        total_folders=len(config.IMAGE_PATHS),
        total_images=0,
        total_videos=0
    )

    all_media = {}
    folder_count = 0
    total_image_count = 0
    total_video_count = 0

    for i, path_str in enumerate(config.IMAGE_PATHS):
        if not path_str or not path_str.strip():
            continue

        logger.info(f"扫描路径 {i + 1}/{len(config.IMAGE_PATHS)}: {path_str}")

        # 扫描当前路径
        try:
            path_media, folder_structure, main_folder_name = scan_single_path(path_str, i, len(config.IMAGE_PATHS))

            if path_media:
                # 合并到总缓存
                for folder_name, media_list in path_media.items():
                    if folder_name not in all_media:
                        all_media[folder_name] = []
                    all_media[folder_name].extend(media_list)

                folder_count += len(path_media)
                image_count = sum(1 for media_list in path_media.values()
                                  for media in media_list if media['type'] == 'image')
                video_count = sum(1 for media_list in path_media.values()
                                  for media in media_list if media['type'] == 'video')
                total_image_count += image_count
                total_video_count += video_count

                # 显示结果
                print(
                    f"\n{Colors.GREEN}   → 完成: {main_folder_name} ({len(path_media)} 个文件夹, {image_count} 图片, {video_count} 视频){Colors.RESET}")

                # 更新统计
                update_scan_status(
                    total_images=total_image_count,
                    total_videos=total_video_count,
                    total_folders=folder_count
                )
            else:
                print(f"\n{Colors.YELLOW}   → 跳过: {path_str} (未找到媒体文件){Colors.RESET}")

        except Exception as e:
            logger.error(f"扫描路径失败 {path_str}: {e}")
            print(f"\n{Colors.RED}   → 错误: {path_str} (扫描失败: {str(e)}){Colors.RESET}")

    # 更新全局缓存
    global media_cache
    media_cache.clear()
    media_cache.update(all_media)

    # 扫描完成
    update_scan_status(
        scanning=False,
        status="扫描完成",
        current_path='',
        current_folder='',
        current_subfolder='',
        total_folders=folder_count,
        total_images=total_image_count,
        total_videos=total_video_count
    )

    logger.info(f"扫描完成: 共 {folder_count} 个文件夹, {total_image_count} 张图片, {total_video_count} 个视频")

    # 显示最终结果
    print(f"\n{Colors.GREEN}{'=' * 60}{Colors.RESET}")
    print(f"{Colors.BOLD}扫描完成！{Colors.RESET}")
    print(f"{Colors.CYAN}总文件夹数: {folder_count}{Colors.RESET}")
    print(f"{Colors.GREEN}总图片数: {total_image_count}{Colors.RESET}")
    print(f"{Colors.BLUE}总视频数: {total_video_count}{Colors.RESET}")

    # 显示文件夹结构
    if all_media:
        print(f"\n{Colors.MAGENTA}文件夹结构:{Colors.RESET}")
        for folder_name in sorted(all_media.keys()):
            image_count = sum(1 for media in all_media[folder_name] if media['type'] == 'image')
            video_count = sum(1 for media in all_media[folder_name] if media['type'] == 'video')
            print(f"{Colors.DIM}  {folder_name}: {image_count} 图片, {video_count} 视频{Colors.RESET}")


def start_background_scan():
    """启动后台扫描"""
    global scan_thread

    if scan_thread and scan_thread.is_alive():
        logger.warning("扫描已在运行中")
        return False

    scan_thread = threading.Thread(target=background_scan_all, daemon=True)
    scan_thread.start()
    return True


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/images')
def api_images():
    """获取媒体列表"""
    logger.info(f"API请求: /api/images")

    # 如果缓存为空，自动开始扫描
    if not media_cache and config.IMAGE_PATHS:
        if not scan_status['scanning']:
            threading.Thread(target=background_scan_all, daemon=True).start()
        return jsonify({
            'success': True,
            'folders': {},
            'total_folders': 0,
            'total_images': 0,
            'total_videos': 0,
            'scanning': True,
            'status': '正在初始化扫描...'
        })

    # 统计图片和视频数量
    total_images = sum(1 for media_list in media_cache.values()
                       for media in media_list if media['type'] == 'image')
    total_videos = sum(1 for media_list in media_cache.values()
                       for media in media_list if media['type'] == 'video')

    return jsonify({
        'success': True,
        'folders': media_cache,
        'total_folders': len(media_cache),
        'total_images': total_images,
        'total_videos': total_videos,
        'scanning': scan_status['scanning'],
        'status': scan_status['status'],
        'current_path': scan_status['current_path']
    })


@app.route('/api/scan/<path:folder_path>')
def api_scan_folder(folder_path):
    """扫描特定文件夹"""
    try:
        decoded_path = urllib.parse.unquote(folder_path)

        logger.info(f"扫描文件夹: {decoded_path}")

        # 检查路径是否存在
        if not path_exists(decoded_path):
            return jsonify({
                'success': False,
                'message': '路径不存在或无法访问'
            })

        # 扫描文件夹
        path_media, folder_structure, main_folder_name = scan_single_path(decoded_path)

        if not path_media:
            return jsonify({
                'success': False,
                'message': '未找到媒体文件'
            })

        # 添加到缓存
        for folder_name, media_list in path_media.items():
            if folder_name not in media_cache:
                media_cache[folder_name] = []
            media_cache[folder_name].extend(media_list)

        # 显示结果
        image_count = sum(1 for media_list in path_media.values()
                          for media in media_list if media['type'] == 'image')
        video_count = sum(1 for media_list in path_media.values()
                          for media in media_list if media['type'] == 'video')
        print(
            f"\n{Colors.GREEN}   → 添加: {main_folder_name} ({len(path_media)} 个文件夹, {image_count} 图片, {video_count} 视频){Colors.RESET}")

        return jsonify({
            'success': True,
            'folder_name': main_folder_name,
            'folder_count': len(path_media),
            'image_count': image_count,
            'video_count': video_count,
            'message': f'找到 {len(path_media)} 个文件夹, 共 {image_count} 张图片, {video_count} 个视频'
        })

    except Exception as e:
        logger.error(f"扫描文件夹失败: {e}")
        return jsonify({'success': False, 'error': str(e)})


@app.route('/api/paths', methods=['GET', 'POST', 'DELETE'])
def api_paths():
    """管理路径列表"""
    if request.method == 'GET':
        # 获取所有路径
        return jsonify({
            'success': True,
            'paths': config.IMAGE_PATHS,
            'count': len(config.IMAGE_PATHS)
        })

    elif request.method == 'POST':
        # 添加新路径
        data = request.get_json()
        path_str = data.get('path', '').strip()

        if not path_str:
            return jsonify({'success': False, 'error': '路径不能为空'})

        # 标准化路径
        normalized_path = normalize_path(path_str)

        # 检查路径是否存在
        if not path_exists(normalized_path):
            return jsonify({'success': False, 'error': '路径不存在或无法访问'})

        # 避免重复添加（比较标准化后的路径）
        if normalized_path not in [normalize_path(p) for p in config.IMAGE_PATHS]:
            config.IMAGE_PATHS.append(normalized_path)
            save_config()
            update_scan_status(total_folders=len(config.IMAGE_PATHS))

        # 立即扫描该路径
        path_media, folder_structure, main_folder_name = scan_single_path(normalized_path)
        if path_media:
            for folder_name, media_list in path_media.items():
                if folder_name not in media_cache:
                    media_cache[folder_name] = []
                media_cache[folder_name].extend(media_list)

            image_count = sum(1 for media_list in path_media.values()
                              for media in media_list if media['type'] == 'image')
            video_count = sum(1 for media_list in path_media.values()
                              for media in media_list if media['type'] == 'video')
            print(
                f"\n{Colors.GREEN}   → 添加并扫描: {main_folder_name} ({len(path_media)} 个文件夹, {image_count} 图片, {video_count} 视频){Colors.RESET}")

        return jsonify({
            'success': True,
            'message': f'路径已添加: {normalized_path}',
            'folder_count': len(path_media) if path_media else 0,
            'image_count': image_count if path_media else 0,
            'video_count': video_count if path_media else 0
        })

    elif request.method == 'DELETE':
        # 删除路径
        data = request.get_json()
        path_str = data.get('path', '').strip()

        # 标准化路径以进行比较
        normalized_path = normalize_path(path_str)

        # 找到并删除原始路径（可能格式不同）
        path_to_remove = None
        for stored_path in config.IMAGE_PATHS:
            if normalize_path(stored_path) == normalized_path:
                path_to_remove = stored_path
                break

        if path_to_remove:
            config.IMAGE_PATHS.remove(path_to_remove)
            save_config()
            update_scan_status(total_folders=len(config.IMAGE_PATHS))

            # 从缓存中移除相关文件夹
            folders_to_remove = []
            for folder_key in list(media_cache.keys()):
                # 检查路径是否包含在文件夹的媒体路径中
                first_media = media_cache[folder_key][0] if media_cache[folder_key] else None
                if first_media and normalized_path in normalize_path(first_media['full_folder']):
                    folders_to_remove.append(folder_key)

            for folder_key in folders_to_remove:
                del media_cache[folder_key]
                print(f"\n{Colors.YELLOW}   → 移除: {folder_key}{Colors.RESET}")

            return jsonify({
                'success': True,
                'message': f'路径已删除: {path_to_remove}'
            })

        return jsonify({'success': False, 'error': '路径不存在'})


@app.route('/api/scan/status')
def api_scan_status():
    """获取扫描状态"""
    # 统计当前缓存中的图片和视频数量
    cached_images = sum(1 for media_list in media_cache.values()
                        for media in media_list if media['type'] == 'image')
    cached_videos = sum(1 for media_list in media_cache.values()
                        for media in media_list if media['type'] == 'video')

    return jsonify({
        'success': True,
        'scanning': scan_status['scanning'],
        'status': scan_status['status'],
        'current_path': scan_status['current_path'],
        'current_folder': scan_status['current_folder'],
        'current_subfolder': scan_status['current_subfolder'],
        'scanned_images': scan_status['scanned_images'],
        'scanned_videos': scan_status['scanned_videos'],
        'total_folders': scan_status['total_folders'],
        'total_images': scan_status['total_images'],
        'total_videos': scan_status['total_videos'],
        'cached_folders': len(media_cache),
        'cached_images': cached_images,
        'cached_videos': cached_videos
    })


@app.route('/api/image/<path:image_path>')
def api_image_path(image_path):
    """获取媒体文件（图片或视频）"""
    try:
        decoded_path = urllib.parse.unquote(image_path)

        if not path_exists(decoded_path):
            logger.error(f"文件不存在: {decoded_path}")
            return jsonify({'success': False, 'error': '文件不存在或无法访问'}), 404

        # 检查文件是否是媒体文件
        if not is_media_file(decoded_path):
            logger.warning(f"不是媒体文件: {decoded_path}")
            return jsonify({'success': False, 'error': '不是媒体文件'}), 400

        mime_type, _ = mimetypes.guess_type(decoded_path)
        if not mime_type:
            if is_video_file(decoded_path):
                mime_type = 'video/mp4'
            else:
                mime_type = 'image/jpeg'

        logger.debug(f"发送媒体文件: {decoded_path}")
        return send_file(
            decoded_path,
            mimetype=mime_type,
            as_attachment=False,
            conditional=True
        )

    except Exception as e:
        logger.error(f"发送媒体文件失败: {e}")
        logger.error(traceback.format_exc())
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/thumbnail/<path:image_path>')
def api_thumbnail_path(image_path):
    return api_image_path(image_path)


@app.route('/api/refresh')
def api_refresh():
    """刷新缓存"""
    media_cache.clear()
    update_scan_status(
        status="开始刷新",
        scanned_images=0,
        scanned_videos=0,
        total_folders=0,
        total_images=0,
        total_videos=0
    )
    print(f"\n{Colors.YELLOW}🔄 开始重新扫描所有路径...{Colors.RESET}")

    # 启动扫描线程
    threading.Thread(target=background_scan_all, daemon=True).start()

    return jsonify({'success': True, 'message': '正在后台刷新...'})


@app.route('/api/test/path', methods=['POST'])
def api_test_path():
    """测试路径是否有效"""
    data = request.get_json()
    path_str = data.get('path', '').strip()

    if not path_str:
        return jsonify({'success': False, 'error': '路径不能为空'})

    # 标准化路径
    normalized_path = normalize_path(path_str)
    exists = path_exists(normalized_path)
    readable = False
    folder_count = 0
    image_count = 0
    video_count = 0

    if exists:
        try:
            # 尝试列出目录内容
            items = safe_listdir(normalized_path)
            readable = len(items) > 0

            # 快速检查
            for item in items[:20]:  # 只检查前20个项目
                try:
                    item_path = os.path.join(normalized_path, item)

                    if os.path.isdir(item_path):
                        folder_count += 1
                        # 检查子文件夹中是否有媒体文件
                        sub_items = safe_listdir(item_path)[:10]
                        for sub_item in sub_items:
                            if is_image_file(sub_item):
                                image_count += 1
                            elif is_video_file(sub_item):
                                video_count += 1
                            if (image_count + video_count) >= 5:  # 找到5个媒体文件就停止
                                break

                    elif os.path.isfile(item_path):
                        if is_image_file(item):
                            image_count += 1
                        elif is_video_file(item):
                            video_count += 1

                except:
                    continue

                if (image_count + video_count) >= 5:
                    break

            result_msg = f"路径存在，包含 {folder_count} 个子文件夹，找到 {image_count} 张图片，{video_count} 个视频"

            # 显示测试结果
            if image_count > 0 or video_count > 0:
                print(
                    f"\n{Colors.GREEN}   → 路径测试: {normalized_path} (存在, {folder_count} 个子文件夹, {image_count} 图片, {video_count} 视频){Colors.RESET}")
            else:
                print(
                    f"\n{Colors.YELLOW}   → 路径测试: {normalized_path} (存在，{folder_count} 个子文件夹，但未找到媒体文件){Colors.RESET}")

        except Exception as e:
            readable = False
            result_msg = f"路径存在但不可访问: {str(e)}"
            print(f"\n{Colors.RED}   → 路径测试: {normalized_path} (存在但不可访问){Colors.RESET}")
    else:
        result_msg = "路径不存在或无法访问"
        print(f"\n{Colors.RED}   → 路径测试: {normalized_path} (不存在或无法访问){Colors.RESET}")

    return jsonify({
        'success': True,
        'exists': exists,
        'readable': readable,
        'folder_count': folder_count,
        'image_count': image_count,
        'video_count': video_count,
        'message': result_msg
    })


@app.route('/api/health')
def api_health():
    """健康检查"""
    # 统计当前缓存中的图片和视频数量
    cached_images = sum(1 for media_list in media_cache.values()
                        for media in media_list if media['type'] == 'image')
    cached_videos = sum(1 for media_list in media_cache.values()
                        for media in media_list if media['type'] == 'video')

    return jsonify({
        'success': True,
        'status': 'running',
        'scanning': scan_status['scanning'],
        'cache_size': len(media_cache),
        'total_folders': len(media_cache),
        'total_images': cached_images,
        'total_videos': cached_videos,
        'paths': len(config.IMAGE_PATHS),
        'timestamp': time.time()
    })


def test_network_path_access():
    """测试网络路径访问"""
    print(f"\n{Colors.CYAN}测试网络路径访问...{Colors.RESET}")

    test_paths = [
        r"\\ERII\Erii\Movie\197-神楽坂真冬",
        r"\\ERII\Erii\Movie",
        r"\\ERII\Erii"
    ]

    for test_path in test_paths:
        normalized = normalize_path(test_path)
        exists = path_exists(normalized)
        status = f"{Colors.GREEN}✓" if exists else f"{Colors.RED}✗"
        print(f"  {status} {test_path}")

        if exists:
            try:
                items = safe_listdir(normalized)[:5]
                print(f"    可以访问，包含项目: {', '.join(items[:3])}{'...' if len(items) > 3 else ''}")
            except Exception as e:
                print(f"    可以访问但无法列出内容: {e}")


def main():
    import argparse

    # 解析命令行参数
    parser = argparse.ArgumentParser(description='媒体轮播服务器')
    parser.add_argument('paths', nargs='*', help='要扫描的文件夹路径')
    parser.add_argument('--port', type=int, default=5000, help='服务器端口')
    parser.add_argument('--host', default='127.0.0.1', help='服务器主机')
    parser.add_argument('--test', action='store_true', help='测试网络路径访问')

    args = parser.parse_args()

    # 测试网络路径访问
    if args.test:
        test_network_path_access();
        return 0

    # 打印头部信息
    print(f"\n{Colors.CYAN}{'=' * 70}{Colors.RESET}")
    print(f"{Colors.BOLD}{Colors.YELLOW}📸 媒体轮播服务器 - 支持图片和视频播放{Colors.RESET}")
    print(f"{Colors.CYAN}{'=' * 70}{Colors.RESET}")
    print(f"{Colors.DIM}启动时间: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}{Colors.RESET}")
    print(f"{Colors.DIM}服务器运行中... 按 Ctrl+C 停止{Colors.RESET}\n")

    # 加载配置
    load_config()

    # 如果命令行提供了路径，添加到配置中
    if args.paths:
        for path in args.paths:
            normalized_path = normalize_path(path)
            if normalized_path not in config.IMAGE_PATHS:
                config.IMAGE_PATHS.append(normalized_path)
                logger.info(f"从命令行添加路径: {normalized_path}")
        save_config()

    # 如果配置为空，提示用户添加路径
    if not config.IMAGE_PATHS:
        print(f"{Colors.YELLOW}📝 提示: 未配置文件夹路径{Colors.RESET}")
        print(f"{Colors.DIM}   启动后请通过Web界面添加文件夹路径{Colors.RESET}")

        # 尝试添加当前目录作为默认路径
        current_dir = os.getcwd()
        if path_exists(current_dir):
            config.IMAGE_PATHS = [current_dir]
            save_config()
            update_scan_status(total_folders=1)
            print(f"{Colors.GREEN}   → 已添加当前目录: {current_dir}{Colors.RESET}")
    else:
        print(f"{Colors.CYAN}📁 配置的文件夹路径 ({len(config.IMAGE_PATHS)} 个):{Colors.RESET}")
        for i, path in enumerate(config.IMAGE_PATHS):
            exists = path_exists(path)
            status = f"{Colors.GREEN}✓" if exists else f"{Colors.RED}✗"
            # 缩短长路径显示
            display_path = path
            if len(display_path) > 60:
                display_path = "..." + display_path[-57:]
            print(f"  {status} {display_path}{Colors.RESET}")

    # 初始化状态
    update_scan_status(
        scanning=False,
        status="等待开始",
        scanned_images=0,
        scanned_videos=0,
        total_folders=0,
        total_images=0,
        total_videos=0
    )

    print(f"\n{Colors.CYAN}🌐 服务器信息:{Colors.RESET}")
    print(f"  主界面: {Colors.BOLD}http://{args.host}:{args.port}{Colors.RESET}")
    print(f"  媒体列表: http://{args.host}:{args.port}/api/images")
    print(f"  路径管理: http://{args.host}:{args.port}/api/paths")
    print(f"  扫描状态: http://{args.host}:{args.port}/api/scan/status")
    print(f"{Colors.CYAN}{'=' * 70}{Colors.RESET}")
    print(f"{Colors.DIM}状态栏: {Colors.RESET}", end="")

    # 初始化状态显示
    print_status()

    # 如果有配置路径，启动扫描
    if config.IMAGE_PATHS:
        print(f"\n{Colors.YELLOW}🔄 开始扫描文件夹...{Colors.RESET}")
        print(f"{Colors.DIM}注意: 首次扫描可能需要一些时间，请耐心等待...{Colors.RESET}")
        time.sleep(2)  # 给用户时间阅读信息

        # 启动扫描线程
        start_background_scan()

    try:
        app.run(
            host=args.host,
            port=args.port,
            debug=False,
            threaded=True,
            use_reloader=False  # 防止重复启动线程
        )
    except KeyboardInterrupt:
        print(f"\n\n{Colors.YELLOW}👋 正在停止服务器...{Colors.RESET}")
    except Exception as e:
        logger.error(f"服务器启动失败: {e}")
        logger.error(traceback.format_exc())
        return 1
    finally:
        print(f"\n{Colors.GREEN}✅ 服务器已停止{Colors.RESET}")

    return 0


if __name__ == '__main__':
    sys.exit(main())