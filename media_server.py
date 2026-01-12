#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
简化版图片轮播服务器 - 只绑定到127.0.0.1
"""

import os
import sys
import json
import time
import logging
import argparse
from flask import Flask, render_template, jsonify, send_from_directory, send_file

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s: %(message)s',
    handlers=[logging.StreamHandler()]
)
logger = logging.getLogger(__name__)

app = Flask(__name__, static_folder='static', template_folder='templates')


class Config:
    IMAGE_BASE_DIR = None
    PORT = 5000
    HOST = '127.0.0.1'
    IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'}
    THUMBNAIL_SIZE = (150, 150)


config = Config()
image_cache = {}
thumbnail_cache = {}


def scan_images(base_dir):
    """扫描文件夹中的图片"""
    if not base_dir or not os.path.exists(base_dir):
        logger.warning(f"路径不存在: {base_dir}")
        return {}

    logger.info(f"正在扫描: {base_dir}")
    images_data = {}

    try:
        if not os.path.isdir(base_dir):
            logger.error(f"路径不是文件夹: {base_dir}")
            return {}

        # 检查是否包含子文件夹
        has_subfolders = False
        try:
            for item in os.listdir(base_dir)[:10]:
                if os.path.isdir(os.path.join(base_dir, item)):
                    has_subfolders = True
                    break
        except Exception as e:
            logger.error(f"无法列出目录内容: {e}")
            return {}

        if not has_subfolders:
            # 当前文件夹就是图片文件夹
            folder_name = os.path.basename(base_dir) or "图片"
            folder_images = []

            for item in os.listdir(base_dir):
                item_path = os.path.join(base_dir, item)
                if os.path.isfile(item_path):
                    file_ext = os.path.splitext(item)[1].lower()
                    if file_ext in config.IMAGE_EXTENSIONS:
                        try:
                            stat = os.stat(item_path)
                            folder_images.append({
                                'path': item,
                                'filename': item,
                                'size': stat.st_size,
                                'modified': stat.st_mtime,
                                'format': file_ext
                            })
                        except:
                            pass

            if folder_images:
                folder_images.sort(key=lambda x: x['filename'].lower())
                images_data[folder_name] = folder_images
                logger.info(f"找到 {len(folder_images)} 张图片")
        else:
            # 包含子文件夹的情况
            for folder_name in os.listdir(base_dir):
                folder_path = os.path.join(base_dir, folder_name)

                if os.path.isdir(folder_path):
                    folder_images = []

                    try:
                        for item in os.listdir(folder_path):
                            item_path = os.path.join(folder_path, item)
                            if os.path.isfile(item_path):
                                file_ext = os.path.splitext(item)[1].lower()
                                if file_ext in config.IMAGE_EXTENSIONS:
                                    try:
                                        stat = os.stat(item_path)
                                        folder_images.append({
                                            'path': os.path.join(folder_name, item).replace('\\', '/'),
                                            'filename': item,
                                            'size': stat.st_size,
                                            'modified': stat.st_mtime,
                                            'format': file_ext
                                        })
                                    except:
                                        pass

                        if folder_images:
                            folder_images.sort(key=lambda x: x['filename'].lower())
                            images_data[folder_name] = folder_images
                            logger.info(f"文件夹 '{folder_name}': {len(folder_images)} 张图片")
                    except Exception as e:
                        logger.error(f"扫描失败 {folder_name}: {e}")

        logger.info(f"扫描完成: {len(images_data)} 个文件夹")
        return images_data

    except Exception as e:
        logger.error(f"扫描图片失败: {e}")
        return {}


def get_cached_images(base_dir):
    """获取缓存的图片数据"""
    cache_key = base_dir
    current_time = time.time()

    if cache_key in image_cache:
        cache_age = current_time - image_cache[cache_key]['timestamp']
        if cache_age < 300:
            return image_cache[cache_key]['data']

    data = scan_images(base_dir)
    image_cache[cache_key] = {
        'data': data,
        'timestamp': current_time
    }
    return data


@app.route('/')
def index():
    """主页面"""
    return render_template('index.html')


@app.route('/api/status')
def api_status():
    """服务器状态"""
    return jsonify({
        'status': 'running',
        'image_path': config.IMAGE_BASE_DIR,
        'path_exists': os.path.exists(config.IMAGE_BASE_DIR) if config.IMAGE_BASE_DIR else False
    })


@app.route('/api/images')
def api_images():
    """获取图片数据"""
    if not config.IMAGE_BASE_DIR:
        return jsonify({'success': False, 'error': '未设置图片路径'})

    if not os.path.exists(config.IMAGE_BASE_DIR):
        return jsonify({'success': False, 'error': '图片路径不存在'})

    try:
        images_data = get_cached_images(config.IMAGE_BASE_DIR)
        total_images = sum(len(images) for images in images_data.values())

        return jsonify({
            'success': True,
            'folders': images_data,
            'total_folders': len(images_data),
            'total_images': total_images
        })

    except Exception as e:
        logger.error(f"获取图片数据失败: {e}")
        return jsonify({'success': False, 'error': str(e)})


@app.route('/api/image/<path:filename>')
def api_image(filename):
    """获取图片文件"""
    try:
        return send_from_directory(config.IMAGE_BASE_DIR, filename)
    except Exception as e:
        logger.error(f"获取图片失败 {filename}: {e}")
        return jsonify({'success': False, 'error': str(e)}), 404


@app.route('/api/thumbnail/<path:filename>')
def api_thumbnail(filename):
    """获取缩略图"""
    try:
        from PIL import Image
        import io

        image_path = os.path.join(config.IMAGE_BASE_DIR, filename)

        if not os.path.exists(image_path):
            return jsonify({'success': False, 'error': '图片不存在'}), 404

        # 生成缩略图
        with Image.open(image_path) as img:
            img.thumbnail(config.THUMBNAIL_SIZE)

            if img.mode in ('RGBA', 'LA', 'P'):
                if img.mode == 'P':
                    img = img.convert('RGBA')
                background = Image.new('RGB', img.size, (255, 255, 255))
                background.paste(img, mask=img.split()[-1] if img.mode == 'RGBA' else None)
                img = background

            buffer = io.BytesIO()
            img.save(buffer, 'JPEG', quality=85)
            buffer.seek(0)
            return send_file(buffer, mimetype='image/jpeg')

    except ImportError:
        return send_from_directory(config.IMAGE_BASE_DIR, filename)
    except Exception as e:
        logger.error(f"生成缩略图失败: {e}")
        return send_from_directory(config.IMAGE_BASE_DIR, filename)


@app.route('/api/refresh')
def api_refresh():
    """刷新缓存"""
    try:
        if config.IMAGE_BASE_DIR in image_cache:
            del image_cache[config.IMAGE_BASE_DIR]
        thumbnail_cache.clear()
        return jsonify({'success': True, 'message': '缓存已刷新'})
    except Exception as e:
        logger.error(f"刷新缓存失败: {e}")
        return jsonify({'success': False, 'error': str(e)})


def main():
    """主函数"""
    parser = argparse.ArgumentParser(description='图片轮播服务器')
    parser.add_argument('image_dir', nargs='?', help='图片文件夹路径')
    parser.add_argument('--port', type=int, default=5000, help='服务器端口')

    args = parser.parse_args()

    config.IMAGE_BASE_DIR = args.image_dir or r"\\Erii\影音\Movie\197-神楽坂真冬"
    config.PORT = args.port

    if not config.IMAGE_BASE_DIR:
        print("错误: 未指定图片路径!")
        print("使用方法: python media_server.py <图片文件夹路径>")
        return 1

    if not os.path.exists(config.IMAGE_BASE_DIR):
        print("警告: 无法访问图片路径!")
        print(f"路径: {config.IMAGE_BASE_DIR}")
        choice = input("是否继续? (y/n): ").lower()
        if choice != 'y':
            return 1

    print("\n" + "=" * 50)
    print("图片轮播服务器")
    print("=" * 50)
    print(f"📁 图片路径: {config.IMAGE_BASE_DIR}")
    print(f"🌐 访问地址: http://127.0.0.1:{config.PORT}")
    print("=" * 50)
    print("按 Ctrl+C 停止服务器")
    print("=" * 50 + "\n")

    try:
        app.run(
            host=config.HOST,
            port=config.PORT,
            debug=True,
            threaded=True,
            use_reloader=False
        )
    except KeyboardInterrupt:
        logger.info("服务器已停止")
    except Exception as e:
        logger.error(f"服务器错误: {e}")
        return 1

    return 0


if __name__ == '__main__':
    sys.exit(main())