class ImagePlayer {
    constructor() {
        // 状态变量
        this.allMedia = {}; // 改为支持图片和视频
        this.currentFolder = null;
        this.currentMediaIndex = 0;
        this.isPlaying = false;
        this.timer = null;
        this.interval = 3000; // 默认3秒
        this.currentZoom = 1;
        this.isFullscreen = false;
        this.fullscreenZoom = 1;
        this.folders = [];
        this.currentFolderIndex = -1;
        this.playMode = 1; // 0:顺序 1:循环 2:随机 3:所有随机
        this.playModeNames = ['顺序', '循环', '随机', '全局随机'];
        this.thumbnailsPerPage = 20;
        this.currentThumbnailPage = 0;
        this.isFoldersCollapsed = false;
        this.isThumbnailsCollapsed = false;
        this.themeColor = '#3498db';

        // 视频相关
        this.videoPlayer = null;
        this.fullscreenVideoPlayer = null;
        this.isVideoPlaying = false;
        this.videoSeekInterval = 10; // 快进快退秒数

        // 主文件夹管理
        this.mainFolders = [];
        this.currentMainFolder = null;
        this.expandedMainFolders = new Set(); // 记录展开的主文件夹

        // 全屏控制
        this.fullscreenControlsVisible = true;
        this.fullscreenMouseIdleTimer = null;
        this.mouseLastMoveTime = Date.now();

        // 路径管理
        this.availablePaths = [];

        this.initElements();
        this.bindEvents();
        this.setupFullscreenEvents();
        this.setupFullscreenChangeListener();
        this.setupKeyboardShortcuts();
        this.loadSettings();
        this.applyThemeColor();
        this.loadMedia();
        this.loadPaths();

        // 初始化视频播放器
        this.initVideoPlayer();
    }

    initElements() {
        this.elements = {
            // 媒体显示
            currentImage: document.getElementById('current-image'),
            currentVideoContainer: document.getElementById('video-container'),
            videoPlayer: document.getElementById('video-player'),
            fullscreenImage: document.getElementById('fullscreen-image'),
            fullscreenVideoContainer: document.getElementById('fullscreen-video-container'),
            fullscreenVideoPlayer: document.getElementById('fullscreen-video-player'),
            imageLoading: document.getElementById('image-loading'),

            // 全屏控件
            fullscreenNavLeft: document.querySelector('.fullscreen-nav-left'),
            fullscreenNavRight: document.querySelector('.fullscreen-nav-right'),
            fullscreenZoomControls: document.getElementById('fullscreen-zoom-controls'),
            fullscreenInfoPanel: document.querySelector('.fullscreen-info-panel'),
            fullscreenInfoFilename: document.getElementById('fullscreen-info-filename'),
            fullscreenInfoResolution: document.getElementById('fullscreen-info-resolution'),
            fullscreenInfoSize: document.getElementById('fullscreen-info-size'),
            fullscreenInfoDuration: document.getElementById('fullscreen-info-duration'),
            fullscreenProgressFill: document.querySelector('.fullscreen-progress-fill'),
            fullscreenProgressText: document.querySelector('.fullscreen-progress-text'),

            // 全屏容器
            fullscreenOverlay: document.getElementById('fullscreen-overlay'),

            // 设置面板
            settingsPanel: document.getElementById('settings-panel'),

            // 侧边栏
            foldersSidebar: document.getElementById('folders-sidebar'),
            thumbnailsSidebar: document.getElementById('thumbnails-sidebar'),
            toggleFoldersBtn: document.getElementById('toggle-folders-btn'),
            toggleThumbnailsBtn: document.getElementById('toggle-thumbnails-btn'),

            // 文件夹列表
            folderList: document.getElementById('folder-list'),

            // 缩略图
            thumbnailsContainer: document.getElementById('thumbnails-container'),
            thumbnailsPage: document.getElementById('thumbnails-page'),

            // 进度显示
            progressText: document.getElementById('progress-text'),
            progressFill: document.getElementById('progress-fill'),
            progressPercent: document.getElementById('progress-percent'),

            // 媒体信息
            imageResolution: document.getElementById('image-resolution'),
            imageSize: document.getElementById('image-size'),
            mediaDuration: document.getElementById('media-duration'),

            // 视频时间控制
            videoTimeControls: document.getElementById('video-time-controls'),
            videoTimeInput: document.getElementById('video-time-input'),
            videoDuration: document.getElementById('video-duration'),

            // 播放模式指示器
            playModeIndicator: document.getElementById('play-mode-indicator'),
            playBtnIcon: document.getElementById('play-btn-icon'),

            // 头部和底部
            appHeader: document.querySelector('.app-header'),
            imageInfoBar: document.querySelector('.image-info-bar')
        };

        // 创建顶部文件夹显示和页码控制区域
        this.createTopFolderDisplay();
        // 创建路径管理界面
        this.createPathManagement();
        // 创建设置面板内容
        this.createSettingsPanel();
    }

    initVideoPlayer() {
        // 初始化主视频播放器
        if (this.elements.videoPlayer) {
            this.videoPlayer = videojs(this.elements.videoPlayer, {
                controls: true,
                autoplay: false,
                preload: 'auto',
                fluid: true,
                responsive: true,
                playbackRates: [0.5, 1, 1.5, 2]
            });

            // 视频事件监听
            this.videoPlayer.on('play', () => {
                this.isVideoPlaying = true;
            });

            this.videoPlayer.on('pause', () => {
                this.isVideoPlaying = false;
            });

            this.videoPlayer.on('ended', () => {
                this.isVideoPlaying = false;
                if (this.isPlaying) {
                    this.nextMedia();
                }
            });

            this.videoPlayer.on('timeupdate', () => {
                this.updateVideoTimeDisplay();
            });

            this.videoPlayer.on('loadedmetadata', () => {
                this.updateMediaInfo();
            });
        }

        // 初始化全屏视频播放器
        if (this.elements.fullscreenVideoPlayer) {
            this.fullscreenVideoPlayer = videojs(this.elements.fullscreenVideoPlayer, {
                controls: true,
                autoplay: false,
                preload: 'auto',
                fluid: true,
                responsive: true,
                playbackRates: [0.5, 1, 1.5, 2]
            });

            this.fullscreenVideoPlayer.on('ended', () => {
                if (this.isPlaying) {
                    this.nextMedia();
                }
            });

            this.fullscreenVideoPlayer.on('loadedmetadata', () => {
                this.updateFullscreenMediaInfo();
            });
        }
    }

    createTopFolderDisplay() {
        const headerRight = document.querySelector('.header-right');

        // 创建文件夹显示和页码控制区域
        const folderDisplay = document.createElement('div');
        folderDisplay.id = 'current-folder-display';
        folderDisplay.className = 'current-folder-display';
        folderDisplay.innerHTML = `
            <div class="current-folder-name" id="current-folder-name" title="未选择文件夹">未选择文件夹</div>
            <div class="page-navigation" id="page-navigation">
                <input type="number" id="media-page-input" min="1" value="1">
                <span>/</span>
                <span id="total-pages">1</span>
            </div>
        `;

        headerRight.insertBefore(folderDisplay, headerRight.firstChild);

        // 保存元素引用
        this.elements.currentFolderName = document.getElementById('current-folder-name');
        this.elements.mediaPageInput = document.getElementById('media-page-input');
        this.elements.totalPages = document.getElementById('total-pages');

        // 绑定页码输入事件
        this.elements.mediaPageInput.addEventListener('change', (e) => {
            this.goToPage(parseInt(e.target.value));
        });
    }

    createPathManagement() {
        const settingsContent = document.querySelector('.settings-content');

        const pathManagementSection = document.createElement('div');
        pathManagementSection.className = 'setting-group';
        pathManagementSection.innerHTML = `
            <label>路径管理</label>
            <div class="setting-item">
                <input type="text" id="path-input" placeholder="输入一级文件夹路径" class="path-input">
                <button class="btn btn-small" id="add-path-btn">
                    <i class="fas fa-plus"></i> 添加
                </button>
                <button class="btn btn-small" id="scan-path-btn">
                    <i class="fas fa-search"></i> 测试
                </button>
            </div>
            <div class="paths-list" id="paths-list"></div>
            <div class="path-hint" style="font-size:12px; color:#666; margin-top:5px;">
                请输入一级文件夹路径，程序会自动扫描其中的子文件夹
            </div>
        `;

        settingsContent.appendChild(pathManagementSection);

        this.elements.pathInput = document.getElementById('path-input');
        this.elements.addPathBtn = document.getElementById('add-path-btn');
        this.elements.scanPathBtn = document.getElementById('scan-path-btn');
        this.elements.pathsList = document.getElementById('paths-list');
    }

    createSettingsPanel() {
        const settingsContent = document.querySelector('.settings-content');

        // 播放设置
        const playSettings = document.createElement('div');
        playSettings.className = 'setting-group';
        playSettings.innerHTML = `
            <label>播放设置</label>
            <div class="setting-item">
                <span>图片切换间隔:</span>
                <input type="range" id="setting-interval" min="1" max="30" value="3">
                <span id="interval-display">3秒</span>
            </div>
            <div class="setting-item">
                <span>视频快进秒数:</span>
                <input type="range" id="setting-seek-interval" min="1" max="60" value="10">
                <span id="seek-interval-display">10秒</span>
            </div>
        `;
        settingsContent.appendChild(playSettings);

        // 显示设置
        const displaySettings = document.createElement('div');
        displaySettings.className = 'setting-group';
        displaySettings.innerHTML = `
            <label>显示设置</label>
            <div class="setting-item">
                <label>
                    <input type="checkbox" id="setting-auto-hide" checked>
                    全屏自动隐藏控件
                </label>
            </div>
            <div class="setting-item">
                <label>
                    <input type="checkbox" id="setting-show-thumbnails" checked>
                    显示缩略图
                </label>
            </div>
            <div class="setting-item">
                <label>
                    <input type="checkbox" id="setting-show-folders" checked>
                    显示文件夹栏
                </label>
            </div>
        `;
        settingsContent.appendChild(displaySettings);

        const themeSettings = document.createElement('div');
        themeSettings.className = 'setting-group';
        themeSettings.innerHTML = `
            <label>主题设置</label>
            <div class="setting-item">
                <span>主题颜色:</span>
                <input type="color" id="setting-theme-color" value="#3498db" class="color-picker">
            </div>
        `;
        settingsContent.appendChild(themeSettings);

        this.bindSettingsEvents();
    }

    bindSettingsEvents() {
        // 图片切换间隔
        const intervalInput = document.getElementById('setting-interval');
        const intervalDisplay = document.getElementById('interval-display');
        if (intervalInput) {
            intervalInput.value = this.interval / 1000;
            intervalDisplay.textContent = `${this.interval / 1000}秒`;

            intervalInput.addEventListener('input', (e) => {
                const value = e.target.value;
                intervalDisplay.textContent = `${value}秒`;
                this.interval = value * 1000;
                if (this.isPlaying && !this.isVideoPlaying) {
                    this.stopPlay();
                    this.startPlay();
                }
                this.saveSettings();
            });
        }

        // 视频快进秒数
        const seekIntervalInput = document.getElementById('setting-seek-interval');
        const seekIntervalDisplay = document.getElementById('seek-interval-display');
        if (seekIntervalInput) {
            seekIntervalInput.value = this.videoSeekInterval;
            seekIntervalDisplay.textContent = `${this.videoSeekInterval}秒`;

            seekIntervalInput.addEventListener('input', (e) => {
                const value = e.target.value;
                seekIntervalDisplay.textContent = `${value}秒`;
                this.videoSeekInterval = parseInt(value);
                this.saveSettings();
            });
        }

        // 主题颜色
        const themeColor = document.getElementById('setting-theme-color');
        if (themeColor) {
            themeColor.value = this.themeColor;
            themeColor.addEventListener('change', (e) => {
                this.themeColor = e.target.value;
                this.applyThemeColor();
                this.saveSettings();
            });
        }
    }

    bindEvents() {
        // 路径管理事件
        if (this.elements.addPathBtn) {
            this.elements.addPathBtn.addEventListener('click', () => this.addPath());
        }

        if (this.elements.scanPathBtn) {
            this.elements.scanPathBtn.addEventListener('click', () => this.testPath());
        }

        // 图片事件
        this.elements.currentImage.addEventListener('load', () => this.onImageLoaded());
        this.elements.currentImage.addEventListener('error', () => this.onImageError());

        // 全屏图片事件
        this.elements.fullscreenImage.addEventListener('load', () => {
            this.adjustFullscreenImage();
            this.elements.fullscreenImage.classList.add('image-fade-in');
        });

        // 全屏导航按钮
        if (this.elements.fullscreenNavLeft) {
            this.elements.fullscreenNavLeft.addEventListener('click', (e) => {
                e.stopPropagation();
                this.prevMedia();
            });
        }
        if (this.elements.fullscreenNavRight) {
            this.elements.fullscreenNavRight.addEventListener('click', (e) => {
                e.stopPropagation();
                this.nextMedia();
            });
        }

        // 全屏缩放按钮
        const zoomButtons = this.elements.fullscreenZoomControls?.querySelectorAll('.btn-fullscreen-zoom');
        if (zoomButtons) {
            zoomButtons[0].addEventListener('click', (e) => {
                e.stopPropagation();
                this.zoomOut();
            });
            zoomButtons[1].addEventListener('click', (e) => {
                e.stopPropagation();
                this.resetZoom();
            });
            zoomButtons[2].addEventListener('click', (e) => {
                e.stopPropagation();
                this.zoomIn();
            });
        }

        // 搜索框
        const searchInput = document.getElementById('folder-search-input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => this.filterFolders(e.target.value));
        }

        // 缩略图每页数量选择
        const thumbnailsPerPageSelect = document.getElementById('thumbnails-per-page');
        if (thumbnailsPerPageSelect) {
            thumbnailsPerPageSelect.addEventListener('change', (e) => {
                this.thumbnailsPerPage = parseInt(e.target.value);
                this.currentThumbnailPage = 0;
                this.renderThumbnails();
            });
        }

        // 视频时间输入
        if (this.elements.videoTimeInput) {
            this.elements.videoTimeInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    this.jumpToVideoTime();
                }
            });
        }
    }

    async loadMedia() {
        try {
            this.showMessage('正在加载媒体列表...', 'info');

            const response = await fetch('/api/images');
            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || '加载失败');
            }

            this.allMedia = data.folders || {};
            this.folders = Object.keys(this.allMedia);

            // 提取主文件夹和子文件夹结构
            this.organizeFolderStructure();

            this.updateStats(data.total_folders || 0, data.total_images || 0, data.total_videos || 0);

            this.renderFolderList();

            // 如果有文件夹，自动选择第一个有媒体的
            if (this.mainFolders.length > 0) {
                const firstMainFolder = this.mainFolders[0];
                this.selectMainFolder(firstMainFolder.name);
            }

            // 更新扫描状态
            if (data.scanning) {
                this.showMessage(`后台扫描中... ${data.status}`, 'info');
            }

        } catch (error) {
            console.error('加载媒体失败:', error);
            this.showMessage('加载媒体失败，请检查服务器连接', 'error');
        }
    }

    organizeFolderStructure() {
        this.mainFolders = [];
        this.expandedMainFolders.clear();

        // 从文件夹路径中提取主文件夹和子文件夹
        const folderStructure = {};

        this.folders.forEach(folderName => {
            // 分割路径，格式为: "主文件夹/子文件夹"
            const parts = folderName.split('/');

            if (parts.length >= 2) {
                const mainFolder = parts[0];
                const subfolder = parts.slice(1).join('/');

                if (!folderStructure[mainFolder]) {
                    folderStructure[mainFolder] = {
                        name: mainFolder,
                        subfolders: new Set(),
                        hasMediaInRoot: false
                    };
                }

                folderStructure[mainFolder].subfolders.add(subfolder);
            } else {
                // 只有主文件夹，没有子文件夹
                if (!folderStructure[folderName]) {
                    folderStructure[folderName] = {
                        name: folderName,
                        subfolders: new Set(),
                        hasMediaInRoot: true
                    };
                } else {
                    folderStructure[folderName].hasMediaInRoot = true;
                }
            }
        });

        // 转换为数组
        this.mainFolders = Object.values(folderStructure).map(folder => ({
            name: folder.name,
            subfolders: Array.from(folder.subfolders).sort(),
            hasMediaInRoot: folder.hasMediaInRoot
        }));
    }

    renderFolderList() {
        if (!this.elements.folderList) return;

        this.elements.folderList.innerHTML = '';

        // 如果没有主文件夹，显示提示
        if (this.mainFolders.length === 0) {
            this.elements.folderList.innerHTML = `
                <div style="text-align: center; padding: 20px; color: #666;">
                    <i class="fas fa-folder-open" style="font-size: 32px; margin-bottom: 10px;"></i>
                    <div>没有找到文件夹</div>
                    <div style="font-size: 12px; margin-top: 10px;">请在设置中添加文件夹路径</div>
                </div>
            `;
            return;
        }

        // 创建文件夹结构容器
        const folderStructure = document.createElement('div');
        folderStructure.className = 'folder-structure';

        // 渲染所有主文件夹
        this.mainFolders.forEach(mainFolder => {
            const isActive = this.currentMainFolder === mainFolder.name;
            const isExpanded = this.expandedMainFolders.has(mainFolder.name);
            const hasSubfolders = mainFolder.subfolders.length > 0;

            // 主文件夹项
            const mainFolderItem = document.createElement('div');
            mainFolderItem.className = `main-folder-item ${isActive ? 'active' : ''}`;

            // 主文件夹内容
            const folderContent = `
                <i class="fas fa-folder folder-icon"></i>
                <div class="folder-info">
                    <div class="folder-name">${mainFolder.name}</div>
                    <div class="folder-count">
                        ${this.getMainFolderMediaCount(mainFolder.name)} 个媒体文件
                    </div>
                </div>
                ${hasSubfolders ? 
                  `<i class="fas fa-chevron-right" style="font-size: 12px; color: #999; 
                    transform: ${isExpanded ? 'rotate(90deg)' : 'none'}; transition: transform 0.3s;"></i>` 
                  : ''}
            `;

            mainFolderItem.innerHTML = folderContent;

            // 点击主文件夹事件
            mainFolderItem.addEventListener('click', (e) => {
                e.stopPropagation();

                // 如果当前不是这个主文件夹，选择它
                if (this.currentMainFolder !== mainFolder.name) {
                    this.selectMainFolder(mainFolder.name);
                } else if (hasSubfolders) {
                    // 如果已经是当前主文件夹且有子文件夹，切换展开状态
                    if (isExpanded) {
                        this.expandedMainFolders.delete(mainFolder.name);
                    } else {
                        this.expandedMainFolders.add(mainFolder.name);
                    }
                    this.renderFolderList();
                }
            });

            folderStructure.appendChild(mainFolderItem);

            // 如果有子文件夹且已展开，创建子文件夹容器
            if (hasSubfolders && isExpanded) {
                const subfoldersContainer = document.createElement('div');
                subfoldersContainer.className = 'subfolders-container';

                mainFolder.subfolders.forEach(subfolderName => {
                    const fullFolderName = `${mainFolder.name}/${subfolderName}`;
                    const mediaList = this.allMedia[fullFolderName] || [];
                    const isSubfolderActive = this.currentFolder === fullFolderName;

                    const subfolderItem = document.createElement('div');
                    subfolderItem.className = `subfolder-item ${isSubfolderActive ? 'active' : ''}`;
                    subfolderItem.innerHTML = `
                        <i class="fas fa-folder folder-icon"></i>
                        <div class="folder-info">
                            <div class="folder-name">${subfolderName}</div>
                            <div class="folder-count">${mediaList.length} 个文件</div>
                        </div>
                    `;

                    subfolderItem.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.selectFolder(fullFolderName);
                    });

                    subfoldersContainer.appendChild(subfolderItem);
                });

                folderStructure.appendChild(subfoldersContainer);
            }
        });

        this.elements.folderList.appendChild(folderStructure);
    }

    getMainFolderMediaCount(mainFolderName) {
        let count = 0;

        // 直接在主文件夹下的媒体
        const directMedia = this.allMedia[mainFolderName];
        if (directMedia) {
            count += directMedia.length;
        }

        // 子文件夹中的媒体
        const mainFolder = this.mainFolders.find(f => f.name === mainFolderName);
        if (mainFolder) {
            mainFolder.subfolders.forEach(subfolder => {
                const fullFolderName = `${mainFolderName}/${subfolder}`;
                const mediaList = this.allMedia[fullFolderName];
                if (mediaList) {
                    count += mediaList.length;
                }
            });
        }

        return count;
    }

    async selectMainFolder(mainFolderName) {
        this.currentMainFolder = mainFolderName;

        // 展开这个主文件夹（如果它有子文件夹）
        const mainFolder = this.mainFolders.find(f => f.name === mainFolderName);
        if (mainFolder && mainFolder.subfolders.length > 0) {
            this.expandedMainFolders.add(mainFolderName);
        }

        // 更新文件夹列表
        this.renderFolderList();

        // 查找第一个有媒体的文件夹
        if (mainFolder) {
            // 首先检查主文件夹本身是否有媒体
            if (mainFolder.hasMediaInRoot && this.allMedia[mainFolderName]) {
                this.selectFolder(mainFolderName);
                return;
            }

            // 检查子文件夹
            if (mainFolder.subfolders.length > 0) {
                for (const subfolder of mainFolder.subfolders) {
                    const fullFolderName = `${mainFolderName}/${subfolder}`;
                    if (this.allMedia[fullFolderName] && this.allMedia[fullFolderName].length > 0) {
                        this.selectFolder(fullFolderName);
                        return;
                    }
                }
            }
        }

        // 如果没有找到任何媒体，清空显示
        this.currentFolder = null;
        this.currentMediaIndex = 0;
        this.updateFolderDisplay();
        this.hideAllMedia();
        this.elements.thumbnailsContainer.innerHTML = `
            <div class="no-images-message">该文件夹没有媒体文件</div>
        `;
    }

    hideAllMedia() {
        this.elements.currentImage.style.display = 'none';
        this.elements.currentVideoContainer.style.display = 'none';
        if (this.videoPlayer) {
            this.videoPlayer.pause();
        }
    }

    async selectFolder(folderName) {
        if (!folderName || !this.allMedia[folderName]) {
            this.showMessage('文件夹不存在或为空', 'warning');
            return;
        }

        this.currentFolder = folderName;
        this.currentFolderIndex = this.folders.indexOf(folderName);
        this.currentMediaIndex = 0;
        this.currentThumbnailPage = 0;
        this.resetZoom();

        // 更新文件夹显示
        this.updateFolderDisplay();

        // 更新文件夹列表激活状态
        this.renderFolderList();

        try {
            // 显示第一个媒体
            await this.showMedia(0);
            this.renderThumbnails();
        } catch (error) {
            console.error('显示媒体失败:', error);
            this.showMessage('显示媒体失败', 'error');
        }
    }

    updateFolderDisplay() {
        const mediaList = this.allMedia[this.currentFolder];
        const current = this.currentMediaIndex + 1;
        const total = mediaList ? mediaList.length : 0;

        // 更新顶部文件夹名称显示全名
        if (this.elements.currentFolderName) {
            this.elements.currentFolderName.textContent = this.currentFolder || '未选择文件夹';
            this.elements.currentFolderName.title = this.currentFolder || '未选择文件夹';
        }

        // 更新页码显示
        if (this.elements.mediaPageInput && this.elements.totalPages) {
            this.elements.mediaPageInput.value = current;
            this.elements.totalPages.textContent = total;
            this.elements.mediaPageInput.max = total;
        }
    }

    async showMedia(index) {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList || index < 0 || index >= mediaList.length) {
            if (mediaList && mediaList.length === 0) {
                this.hideAllMedia();
                const container = document.querySelector('.image-container');
                if (!container.querySelector('.no-images-message')) {
                    const message = document.createElement('div');
                    message.className = 'no-images-message';
                    message.textContent = '此文件夹没有媒体文件';
                    container.appendChild(message);
                }
            }
            return;
        }

        this.currentMediaIndex = index;
        const mediaInfo = mediaList[index];

        // 移除无媒体消息
        const noMediaMessage = document.querySelector('.no-images-message');
        if (noMediaMessage) {
            noMediaMessage.remove();
        }

        // 显示加载状态
        this.elements.imageLoading.style.display = 'block';
        this.hideAllMedia();

        // 判断媒体类型
        const isVideo = this.isVideoFile(mediaInfo.filename);

        if (isVideo) {
            await this.showVideo(index);
        } else {
            await this.showImage(index);
        }

        // 更新进度显示
        this.updateProgressDisplay();

        // 更新缩略图激活状态
        this.updateThumbnailActiveState();

        // 更新页码显示
        this.updateFolderDisplay();

        // 更新媒体信息
        this.updateMediaInfo();
    }

    isVideoFile(filename) {
        const videoExtensions = ['.mp4', '.avi', '.mov', '.wmv', '.flv', '.mkv', '.webm', '.m4v', '.mpg', '.mpeg'];
        const ext = filename.toLowerCase().substring(filename.lastIndexOf('.'));
        return videoExtensions.includes(ext);
    }

    async showImage(index) {
        const mediaList = this.allMedia[this.currentFolder];
        const imageInfo = mediaList[index];

        // 确保路径正确编码
        const imageUrl = `/api/image/${encodeURIComponent(imageInfo.path)}`;

        try {
            // 预加载图片
            await this.preloadImage(imageUrl);

            // 设置图片源
            this.elements.currentImage.src = imageUrl;
            this.elements.currentImage.style.display = 'block';
            this.elements.currentImage.style.opacity = '0';

            // 隐藏视频控件
            this.elements.videoTimeControls.style.display = 'none';

            // 如果是播放状态，继续播放
            if (this.isPlaying && !this.isVideoPlaying) {
                this.startPlay();
            }

        } catch (error) {
            console.error('加载图片失败:', error);
            this.elements.imageLoading.style.display = 'none';
            this.showMessage('图片加载失败: ' + error.message, 'error');
        }
    }

    async showVideo(index) {
        const mediaList = this.allMedia[this.currentFolder];
        const videoInfo = mediaList[index];

        try {
            // 显示视频控件
            this.elements.videoTimeControls.style.display = 'flex';

            // 停止图片播放
            if (this.isPlaying && !this.isVideoPlaying) {
                this.stopPlay();
            }

            // 设置视频源
            const videoUrl = `/api/image/${encodeURIComponent(videoInfo.path)}`;
            this.videoPlayer.src({ src: videoUrl, type: 'video/mp4' });

            // 显示视频容器
            this.elements.currentVideoContainer.style.display = 'flex';
            this.elements.imageLoading.style.display = 'none';

            // 等待视频加载
            await new Promise((resolve) => {
                this.videoPlayer.one('loadedmetadata', () => {
                    // 更新视频时长显示
                    const duration = this.videoPlayer.duration();
                    this.elements.videoDuration.textContent = this.formatTime(duration);
                    this.elements.videoTimeInput.max = Math.floor(duration);

                    // 如果是播放状态，自动播放视频
                    if (this.isPlaying) {
                        this.videoPlayer.play();
                        this.isVideoPlaying = true;
                    }

                    resolve();
                });
            });

        } catch (error) {
            console.error('加载视频失败:', error);
            this.elements.imageLoading.style.display = 'none';
            this.showMessage('视频加载失败: ' + error.message, 'error');
        }
    }

    onImageLoaded() {
        // 隐藏加载状态
        this.elements.imageLoading.style.display = 'none';
        this.elements.currentImage.style.opacity = '1';

        // 获取图片信息
        const img = this.elements.currentImage;
        const mediaList = this.allMedia[this.currentFolder];
        const mediaInfo = mediaList[this.currentMediaIndex];

        // 更新媒体信息
        this.updateImageInfo(img, mediaInfo);

        // 如果是全屏模式，更新全屏图片
        if (this.isFullscreen && !this.isVideoFile(mediaInfo.filename)) {
            this.elements.fullscreenImage.src = img.src;
        }
    }

    onImageError() {
        this.elements.imageLoading.style.display = 'none';

        const mediaList = this.allMedia[this.currentFolder];
        const mediaInfo = mediaList[this.currentMediaIndex];
        console.error('媒体加载失败:', mediaInfo);

        this.showMessage(`媒体加载失败: ${mediaInfo.filename}`, 'error');

        // 尝试下一个媒体
        setTimeout(() => {
            this.nextMedia();
        }, 2000);
    }

    updateMediaInfo() {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList || this.currentMediaIndex >= mediaList.length) return;

        const mediaInfo = mediaList[this.currentMediaIndex];
        const isVideo = this.isVideoFile(mediaInfo.filename);

        if (isVideo && this.videoPlayer) {
            // 视频信息
            const duration = this.videoPlayer.duration();
            this.elements.mediaDuration.textContent = this.formatTime(duration);
        } else if (this.elements.currentImage.complete) {
            // 图片信息
            const img = this.elements.currentImage;
            const resolution = `${img.naturalWidth} × ${img.naturalHeight}`;
            const ratio = (img.naturalWidth / img.naturalHeight).toFixed(2);
            this.elements.mediaDuration.textContent = `比例: ${ratio}`;
            this.elements.imageResolution.textContent = resolution;
        }

        // 文件大小
        const size = this.formatFileSize(mediaInfo.size);
        this.elements.imageSize.textContent = size;
    }

    updateImageInfo(img, mediaInfo) {
        const resolution = `${img.naturalWidth} × ${img.naturalHeight}`;
        if (this.elements.imageResolution) {
            this.elements.imageResolution.textContent = resolution;
        }
        if (this.elements.fullscreenInfoResolution) {
            this.elements.fullscreenInfoResolution.textContent = resolution;
        }

        const size = this.formatFileSize(mediaInfo.size);
        if (this.elements.imageSize) {
            this.elements.imageSize.textContent = size;
        }
        if (this.elements.fullscreenInfoSize) {
            this.elements.fullscreenInfoSize.textContent = size;
        }

        const filename = mediaInfo.filename;
        if (this.elements.fullscreenInfoFilename) {
            this.elements.fullscreenInfoFilename.textContent = filename;
        }
    }

    // 播放模式切换
    togglePlayMode() {
        this.playMode = (this.playMode + 1) % 4; // 0-3循环
        if (this.elements.playModeIndicator) {
            this.elements.playModeIndicator.textContent = this.playModeNames[this.playMode];
        }
        this.showMessage(`播放模式: ${this.playModeNames[this.playMode]}`, 'info', 1500);
        this.saveSettings();
    }

    // 视频时间跳转
    jumpToVideoTime() {
        if (!this.videoPlayer) return;

        const timeInput = this.elements.videoTimeInput;
        const time = parseInt(timeInput.value);

        if (!isNaN(time) && time >= 0) {
            this.videoPlayer.currentTime(time);
        }
    }

    updateVideoTimeDisplay() {
        if (!this.videoPlayer) return;

        const currentTime = Math.floor(this.videoPlayer.currentTime());
        this.elements.videoTimeInput.value = currentTime;
    }

    // 跳转到指定页码
    goToPage(page) {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList) return;

        page = Math.max(1, Math.min(page, mediaList.length));
        this.showMedia(page - 1);
    }

    // 跳转到第一张
    gotoFirstImage() {
        this.showMedia(0);
    }

    // 跳转到最后一张
    gotoLastImage() {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList) return;
        this.showMedia(mediaList.length - 1);
    }

    // 跳转到上一张
    gotoPrevImage() {
        this.prevMedia();
    }

    // 跳转到下一张
    gotoNextImage() {
        this.nextMedia();
    }

    preloadImage(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(`无法加载图片: ${url}`));
            img.src = url;
        });
    }

    nextMedia() {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList || mediaList.length === 0) return;

        // 如果是视频且正在播放，先停止
        const currentMedia = mediaList[this.currentMediaIndex];
        if (this.isVideoFile(currentMedia.filename) && this.videoPlayer) {
            this.videoPlayer.pause();
        }

        switch (this.playMode) {
            case 0: // 顺序播放
                this.nextMediaSequential();
                break;
            case 1: // 循环播放
                this.nextMediaLoop();
                break;
            case 2: // 随机播放
                this.nextMediaRandom();
                break;
            case 3: // 所有文件夹随机播放
                this.nextMediaAllRandom();
                break;
        }
    }

    prevMedia() {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList || mediaList.length === 0) return;

        // 如果是视频且正在播放，先停止
        const currentMedia = mediaList[this.currentMediaIndex];
        if (this.isVideoFile(currentMedia.filename) && this.videoPlayer) {
            this.videoPlayer.pause();
        }

        switch (this.playMode) {
            case 0: // 顺序播放
                this.prevMediaSequential();
                break;
            case 1: // 循环播放
                this.prevMediaLoop();
                break;
            case 2: // 随机播放
                this.prevMediaRandom();
                break;
            case 3: // 所有文件夹随机播放
                this.prevMediaAllRandom();
                break;
        }
    }

    // 顺序播放
    nextMediaSequential() {
        const mediaList = this.allMedia[this.currentFolder];
        let nextIndex = this.currentMediaIndex + 1;
        if (nextIndex >= mediaList.length) {
            nextIndex = mediaList.length - 1; // 停留在最后一个
        }
        this.showMedia(nextIndex);
    }

    prevMediaSequential() {
        const mediaList = this.allMedia[this.currentFolder];
        let prevIndex = this.currentMediaIndex - 1;
        if (prevIndex < 0) {
            prevIndex = 0; // 停留在第一个
        }
        this.showMedia(prevIndex);
    }

    // 循环播放
    nextMediaLoop() {
        const mediaList = this.allMedia[this.currentFolder];
        let nextIndex = this.currentMediaIndex + 1;
        if (nextIndex >= mediaList.length) {
            nextIndex = 0; // 循环到第一个
        }
        this.showMedia(nextIndex);
    }

    prevMediaLoop() {
        const mediaList = this.allMedia[this.currentFolder];
        let prevIndex = this.currentMediaIndex - 1;
        if (prevIndex < 0) {
            prevIndex = mediaList.length - 1; // 循环到最后一个
        }
        this.showMedia(prevIndex);
    }

    // 随机播放
    nextMediaRandom() {
        const mediaList = this.allMedia[this.currentFolder];
        let randomIndex;
        do {
            randomIndex = Math.floor(Math.random() * mediaList.length);
        } while (randomIndex === this.currentMediaIndex && mediaList.length > 1);
        this.showMedia(randomIndex);
    }

    prevMediaRandom() {
        this.nextMediaRandom();
    }

    // 所有文件夹随机播放
    nextMediaAllRandom() {
        const randomSelection = this.getAllMediaRandom();
        if (!randomSelection) return;

        if (this.currentFolder !== randomSelection.folder) {
            this.currentFolder = randomSelection.folder;
            this.currentMediaIndex = randomSelection.index;
            this.updateFolderDisplay();
            this.renderFolderList();
        } else {
            this.currentMediaIndex = randomSelection.index;
        }

        this.showMedia(randomSelection.index);
    }

    prevMediaAllRandom() {
        this.nextMediaAllRandom();
    }

    getAllMediaRandom() {
        const allMediaList = [];

        // 收集所有文件夹中的所有媒体
        for (const folderName in this.allMedia) {
            const mediaList = this.allMedia[folderName];
            mediaList.forEach(media => {
                allMediaList.push({
                    ...media,
                    sourceFolder: folderName
                });
            });
        }

        if (allMediaList.length === 0) return null;

        // 随机选择一个媒体
        const randomIndex = Math.floor(Math.random() * allMediaList.length);
        const randomMedia = allMediaList[randomIndex];

        return {
            media: randomMedia,
            folder: randomMedia.sourceFolder,
            index: this.allMedia[randomMedia.sourceFolder].findIndex(m =>
                m.path === randomMedia.path
            )
        };
    }

    togglePlay() {
        if (this.isVideoPlaying) {
            // 控制视频播放
            if (this.videoPlayer.paused()) {
                this.videoPlayer.play();
                this.isVideoPlaying = true;
                this.elements.playBtnIcon.className = 'fas fa-pause';
            } else {
                this.videoPlayer.pause();
                this.isVideoPlaying = false;
                this.elements.playBtnIcon.className = 'fas fa-play';
            }
        } else {
            // 控制图片播放
            if (this.isPlaying) {
                this.stopPlay();
                this.elements.playBtnIcon.className = 'fas fa-play';
            } else {
                this.startPlay();
                this.elements.playBtnIcon.className = 'fas fa-pause';
            }
        }
    }

    startPlay() {
        if (this.isPlaying) return;

        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList || mediaList.length === 0) return;

        const currentMedia = mediaList[this.currentMediaIndex];

        if (this.isVideoFile(currentMedia.filename)) {
            // 视频播放
            if (this.videoPlayer) {
                this.videoPlayer.play();
                this.isVideoPlaying = true;
                this.elements.playBtnIcon.className = 'fas fa-pause';
            }
        } else {
            // 图片轮播
            this.isPlaying = true;
            this.timer = setInterval(() => {
                this.nextMedia();
            }, this.interval);
            this.elements.playBtnIcon.className = 'fas fa-pause';
        }
    }

    stopPlay() {
        if (!this.isPlaying && !this.isVideoPlaying) return;

        if (this.isVideoPlaying) {
            if (this.videoPlayer) {
                this.videoPlayer.pause();
                this.isVideoPlaying = false;
            }
        } else {
            this.isPlaying = false;
            if (this.timer) {
                clearInterval(this.timer);
                this.timer = null;
            }
        }

        this.elements.playBtnIcon.className = 'fas fa-play';
    }

    // 视频快进快退
    videoSeekForward() {
        if (!this.videoPlayer) return;
        const currentTime = this.videoPlayer.currentTime();
        this.videoPlayer.currentTime(currentTime + this.videoSeekInterval);
    }

    videoSeekBackward() {
        if (!this.videoPlayer) return;
        const currentTime = this.videoPlayer.currentTime();
        this.videoPlayer.currentTime(Math.max(0, currentTime - this.videoSeekInterval));
    }

    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
                return;
            }

            const mediaList = this.allMedia[this.currentFolder];
            if (!mediaList || mediaList.length === 0) return;

            const currentMedia = mediaList[this.currentMediaIndex];
            const isVideo = this.isVideoFile(currentMedia.filename);

            switch(e.key.toLowerCase()) {
                case ' ': // 空格键
                    e.preventDefault();
                    this.togglePlay();
                    break;
                case 'arrowleft': // 左箭头
                    e.preventDefault();
                    if (isVideo && this.videoPlayer) {
                        this.videoSeekBackward();
                    } else {
                        this.prevMedia();
                    }
                    break;
                case 'arrowright': // 右箭头
                    e.preventDefault();
                    if (isVideo && this.videoPlayer) {
                        this.videoSeekForward();
                    } else {
                        this.nextMedia();
                    }
                    break;
                case 'escape': // ESC键
                    e.preventDefault();
                    if (this.isFullscreen) {
                        this.exitFullscreen();
                    }
                    break;
                case 'f': // F键 - 全屏
                    e.preventDefault();
                    this.toggleFullscreen();
                    break;
                case 'h': // H键 - 隐藏控件
                    e.preventDefault();
                    if (this.isFullscreen) {
                        this.toggleFullscreenControls();
                        this.showMessage(`全屏控件 ${this.fullscreenControlsVisible ? '显示' : '隐藏'}`, 'info', 1000);
                    } else {
                        this.toggleUIElements();
                    }
                    break;
                case 'm': // M键 - 切换播放模式
                    e.preventDefault();
                    this.togglePlayMode();
                    break;
                case 'r': // R键 - 随机
                    if (this.playMode === 3) {
                        this.nextMediaAllRandom();
                    } else {
                        this.selectRandomMedia();
                    }
                    break;
                case '+': // +键
                case '=':
                    if (e.shiftKey || e.key === '=') {
                        if (this.isFullscreen) {
                            this.fullscreenZoom *= 1.2;
                            this.applyFullscreenZoom();
                        } else {
                            this.zoomIn();
                        }
                    }
                    break;
                case '-': // -键
                    if (this.isFullscreen) {
                        this.fullscreenZoom /= 1.2;
                        this.applyFullscreenZoom();
                    } else {
                        this.zoomOut();
                    }
                    break;
                case '0': // 0键 - 重置缩放
                    if (this.isFullscreen) {
                        this.fullscreenZoom = 1;
                        this.applyFullscreenZoom();
                    } else {
                        this.resetZoom();
                    }
                    break;
                case 'home': // Home键 - 第一张
                    e.preventDefault();
                    this.gotoFirstImage();
                    break;
                case 'end': // End键 - 最后一张
                    e.preventDefault();
                    this.gotoLastImage();
                    break;
            }
        });
    }

    toggleUIElements() {
        const isHidden = this.elements.appHeader.classList.contains('hidden');

        if (isHidden) {
            this.elements.appHeader.classList.remove('hidden');
            this.elements.imageInfoBar.classList.remove('hidden');
            this.showMessage('界面元素已显示', 'info', 1000);
        } else {
            this.elements.appHeader.classList.add('hidden');
            this.elements.imageInfoBar.classList.add('hidden');
            this.showMessage('界面元素已隐藏', 'info', 1000);
        }
    }

    zoomIn() {
        this.currentZoom *= 1.2;
        this.applyZoom();
    }

    zoomOut() {
        this.currentZoom /= 1.2;
        this.applyZoom();
    }

    resetZoom() {
        this.currentZoom = 1;
        this.applyZoom();
    }

    applyZoom() {
        this.elements.currentImage.style.transform = `scale(${this.currentZoom})`;
    }

    applyFullscreenZoom() {
        this.elements.fullscreenImage.style.transform = `scale(${this.fullscreenZoom})`;
    }

    adjustFullscreenImage() {
        if (!this.isFullscreen) return;

        // 确保图片居中显示
        this.elements.fullscreenImage.style.margin = 'auto';
        this.elements.fullscreenImage.style.display = 'block';
    }

    updateStats(folderCount, imageCount, videoCount = 0) {
        const folderCountElement = document.getElementById('folder-count');
        const totalImageCountElement = document.getElementById('total-image-count');
        const totalVideoCountElement = document.getElementById('total-video-count');

        if (folderCountElement) folderCountElement.textContent = folderCount;
        if (totalImageCountElement) totalImageCountElement.textContent = imageCount;
        if (totalVideoCountElement) totalVideoCountElement.textContent = videoCount;
    }

    filterFolders(searchTerm) {
        const mainFolderItems = this.elements.folderList.querySelectorAll('.main-folder-item');
        const subfolderItems = this.elements.folderList.querySelectorAll('.subfolder-item');

        const allItems = [...mainFolderItems, ...subfolderItems];

        allItems.forEach(item => {
            const folderName = item.querySelector('.folder-name').textContent;
            const isVisible = folderName.toLowerCase().includes(searchTerm.toLowerCase());
            item.style.display = isVisible ? 'flex' : 'none';

            // 如果搜索词不为空，展开所有主文件夹
            if (searchTerm && item.classList.contains('main-folder-item')) {
                const folderName = item.querySelector('.folder-name').textContent;
                this.expandedMainFolders.add(folderName);
                this.renderFolderList();
            }
        });
    }

    showMessage(message, type = 'info', duration = 3000) {
        const toast = document.createElement('div');
        toast.className = `message-toast ${type}`;
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 10px 15px;
            border-radius: 4px;
            color: white;
            font-size: 13px;
            z-index: 9999;
            animation: slideInRight 0.3s ease;
        `;

        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.animation = 'slideInRight 0.3s ease reverse';
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            }, 300);
        }, duration);
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    loadSettings() {
        try {
            const settings = JSON.parse(localStorage.getItem('imagePlayerSettings'));
            if (settings) {
                this.interval = settings.interval || 3000;
                this.playMode = settings.playMode || 1;
                this.themeColor = settings.themeColor || '#3498db';
                this.videoSeekInterval = settings.videoSeekInterval || 10;

                const intervalInput = document.getElementById('setting-interval');
                if (intervalInput) intervalInput.value = this.interval / 1000;

                const intervalDisplay = document.getElementById('interval-display');
                if (intervalDisplay) intervalDisplay.textContent = `${this.interval / 1000}秒`;

                const seekIntervalInput = document.getElementById('setting-seek-interval');
                if (seekIntervalInput) seekIntervalInput.value = this.videoSeekInterval;

                const seekIntervalDisplay = document.getElementById('seek-interval-display');
                if (seekIntervalDisplay) seekIntervalDisplay.textContent = `${this.videoSeekInterval}秒`;

                if (this.elements.playModeIndicator) {
                    this.elements.playModeIndicator.textContent = this.playModeNames[this.playMode];
                }

                const themeColorInput = document.getElementById('setting-theme-color');
                if (themeColorInput) themeColorInput.value = this.themeColor;
            }
        } catch (e) {
            console.error('加载设置失败:', e);
        }
    }

    saveSettings() {
        const settings = {
            interval: this.interval,
            playMode: this.playMode,
            themeColor: this.themeColor,
            videoSeekInterval: this.videoSeekInterval
        };
        localStorage.setItem('imagePlayerSettings', JSON.stringify(settings));
    }

    applyThemeColor() {
        document.documentElement.style.setProperty('--primary-color', this.themeColor);
        const darkColor = this.shadeColor(this.themeColor, -20);
        document.documentElement.style.setProperty('--primary-dark', darkColor);
    }

    shadeColor(color, percent) {
        let R = parseInt(color.substring(1,3),16);
        let G = parseInt(color.substring(3,5),16);
        let B = parseInt(color.substring(5,7),16);

        R = parseInt(R * (100 + percent) / 100);
        G = parseInt(G * (100 + percent) / 100);
        B = parseInt(B * (100 + percent) / 100);

        R = (R<255)?R:255;
        G = (G<255)?G:255;
        B = (B<255)?B:255;

        R = Math.round(R);
        G = Math.round(G);
        B = Math.round(B);

        const RR = ((R.toString(16).length==1)?"0"+R.toString(16):R.toString(16));
        const GG = ((G.toString(16).length==1)?"0"+G.toString(16):G.toString(16));
        const BB = ((B.toString(16).length==1)?"0"+B.toString(16):B.toString(16));

        return "#"+RR+GG+BB;
    }

    async loadPaths() {
        try {
            const response = await fetch('/api/paths');
            const data = await response.json();

            if (data.success) {
                this.availablePaths = data.paths;
                this.renderPathsList();
            }
        } catch (error) {
            console.error('加载路径失败:', error);
        }
    }

    async addPath() {
        const path = this.elements.pathInput.value.trim();
        if (!path) {
            this.showMessage('请输入路径', 'warning');
            return;
        }

        try {
            const response = await fetch('/api/paths', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ path })
            });

            const data = await response.json();

            if (data.success) {
                this.showMessage(data.message, 'success');
                this.elements.pathInput.value = '';
                await this.loadPaths();

                if (data.image_count > 0 || data.video_count > 0) {
                    await this.loadMedia();
                }
            } else {
                this.showMessage(data.error || '添加失败', 'error');
            }
        } catch (error) {
            console.error('添加路径失败:', error);
            this.showMessage('网络错误', 'error');
        }
    }

    async testPath() {
        const path = this.elements.pathInput.value.trim();
        if (!path) {
            this.showMessage('请输入路径', 'warning');
            return;
        }

        try {
            const response = await fetch('/api/test/path', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ path })
            });

            const data = await response.json();

            if (data.success) {
                let message = data.message;
                this.showMessage(message, data.exists && data.readable ? 'success' : 'warning');
            }
        } catch (error) {
            console.error('测试路径失败:', error);
            this.showMessage('测试失败', 'error');
        }
    }

    renderPathsList() {
        const container = this.elements.pathsList;
        if (!container) return;

        container.innerHTML = '';

        this.availablePaths.forEach((path, index) => {
            const item = document.createElement('div');
            item.className = 'path-item';
            item.innerHTML = `
                <div class="path-info">
                    <i class="fas fa-folder"></i>
                    <span class="path-text" title="${path}">${path}</span>
                </div>
                <div class="path-actions">
                    <button class="btn btn-small btn-scan" data-path="${path}">
                        <i class="fas fa-play"></i> 播放
                    </button>
                    <button class="btn btn-small btn-remove" data-path="${path}">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;

            const playBtn = item.querySelector('.btn-scan');
            playBtn.addEventListener('click', async () => {
                await this.scanAndPlayPath(path);
            });

            const removeBtn = item.querySelector('.btn-remove');
            removeBtn.addEventListener('click', async () => {
                await this.removePath(path);
            });

            container.appendChild(item);
        });
    }

    async scanAndPlayPath(path) {
        try {
            this.showMessage(`正在扫描: ${path}`, 'info');

            const response = await fetch(`/api/scan/${encodeURIComponent(path)}`);
            const data = await response.json();

            if (data.success) {
                this.showMessage(data.message, 'success');
                await this.loadMedia();

                if (data.folder_name && this.allMedia[data.folder_name]) {
                    // 找到对应的主文件夹并选择
                    const folderPath = data.folder_name;
                    const parts = folderPath.split('/');
                    const mainFolder = parts[0];

                    if (this.mainFolders.some(f => f.name === mainFolder)) {
                        this.selectMainFolder(mainFolder);
                    }
                }
            } else {
                this.showMessage(data.message || '扫描失败', 'error');
            }
        } catch (error) {
            console.error('扫描路径失败:', error);
            this.showMessage('扫描失败', 'error');
        }
    }

    async removePath(path) {
        if (!confirm('确定要删除这个路径吗？')) return;

        try {
            const response = await fetch('/api/paths', {
                method: 'DELETE',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ path })
            });

            const data = await response.json();

            if (data.success) {
                this.showMessage(data.message, 'success');
                await this.loadPaths();
                await this.loadMedia();
            } else {
                this.showMessage(data.error || '删除失败', 'error');
            }
        } catch (error) {
            console.error('删除路径失败:', error);
            this.showMessage('删除失败', 'error');
        }
    }

    toggleSettings() {
        this.elements.settingsPanel.classList.toggle('show');
    }

    refreshImages() {
        this.loadMedia();
        this.showMessage('正在刷新媒体列表...', 'info');
    }

    toggleFolders() {
        this.isFoldersCollapsed = !this.isFoldersCollapsed;
        this.elements.foldersSidebar.classList.toggle('collapsed');

        const icon = this.elements.toggleFoldersBtn.querySelector('i');
        if (this.isFoldersCollapsed) {
            icon.className = 'fas fa-chevron-left';
        } else {
            icon.className = 'fas fa-chevron-right';
        }
    }

    toggleThumbnails() {
        this.isThumbnailsCollapsed = !this.isThumbnailsCollapsed;
        this.elements.thumbnailsSidebar.classList.toggle('collapsed');

        const icon = this.elements.toggleThumbnailsBtn.querySelector('i');
        if (this.isThumbnailsCollapsed) {
            icon.className = 'fas fa-chevron-right';
        } else {
            icon.className = 'fas fa-chevron-left';
        }
    }

    renderThumbnails() {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList) {
            this.elements.thumbnailsContainer.innerHTML = `
                <div class="no-images-message">没有媒体文件</div>
            `;
            return;
        }

        const container = this.elements.thumbnailsContainer;
        if (!container) return;

        container.innerHTML = '';

        const start = this.currentThumbnailPage * this.thumbnailsPerPage;
        const end = Math.min(start + this.thumbnailsPerPage, mediaList.length);

        for (let i = start; i < end; i++) {
            const mediaInfo = mediaList[i];
            const isVideo = this.isVideoFile(mediaInfo.filename);

            const thumbnail = document.createElement('div');
            thumbnail.className = 'thumbnail-container';
            thumbnail.style.position = 'relative';
            thumbnail.style.aspectRatio = '4/3';

            const img = document.createElement('img');
            img.className = 'thumbnail';
            img.src = `/api/thumbnail/${encodeURIComponent(mediaInfo.path)}`;
            img.alt = mediaInfo.filename;
            img.dataset.index = i;
            img.style.width = '100%';
            img.style.height = '100%';
            img.style.objectFit = 'cover';
            img.style.borderRadius = '6px';

            if (i === this.currentMediaIndex) {
                img.classList.add('active');
            }

            // 如果是视频，添加视频图标
            if (isVideo) {
                const videoIcon = document.createElement('div');
                videoIcon.className = 'video-icon';
                videoIcon.innerHTML = '<i class="fas fa-play" style="font-size: 20px; color: white;"></i>';
                videoIcon.style.position = 'absolute';
                videoIcon.style.top = '50%';
                videoIcon.style.left = '50%';
                videoIcon.style.transform = 'translate(-50%, -50%)';
                videoIcon.style.backgroundColor = 'rgba(0,0,0,0.5)';
                videoIcon.style.width = '40px';
                videoIcon.style.height = '40px';
                videoIcon.style.borderRadius = '50%';
                videoIcon.style.display = 'flex';
                videoIcon.style.alignItems = 'center';
                videoIcon.style.justifyContent = 'center';

                thumbnail.appendChild(img);
                thumbnail.appendChild(videoIcon);
            } else {
                thumbnail.appendChild(img);
            }

            thumbnail.addEventListener('click', () => {
                this.showMedia(i);
            });

            container.appendChild(thumbnail);
        }

        this.updateThumbnailPageInfo();
    }

    updateThumbnailPageInfo() {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList) return;

        const totalPages = Math.ceil(mediaList.length / this.thumbnailsPerPage);
        const currentPage = this.currentThumbnailPage + 1;

        if (this.elements.thumbnailsPage) {
            this.elements.thumbnailsPage.textContent = `${currentPage} / ${totalPages}`;
        }
    }

    updateThumbnailActiveState() {
        const thumbnails = this.elements.thumbnailsContainer.querySelectorAll('.thumbnail');
        thumbnails.forEach(thumb => {
            thumb.classList.remove('active');
            if (parseInt(thumb.dataset.index) === this.currentMediaIndex) {
                thumb.classList.add('active');
            }
        });
    }

    updateProgressDisplay() {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList) return;

        const current = this.currentMediaIndex + 1;
        const total = mediaList.length;
        const percent = (current / total * 100).toFixed(0);

        if (this.elements.progressText) {
            this.elements.progressText.textContent = `${current} / ${total}`;
        }
        if (this.elements.fullscreenProgressText) {
            this.elements.fullscreenProgressText.textContent = `${current} / ${total}`;
        }

        if (this.elements.progressFill) {
            this.elements.progressFill.style.width = `${percent}%`;
        }
        if (this.elements.fullscreenProgressFill) {
            this.elements.fullscreenProgressFill.style.width = `${percent}%`;
        }

        if (this.elements.progressPercent) {
            this.elements.progressPercent.textContent = `${percent}%`;
        }
    }

    selectRandomMedia() {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList || mediaList.length === 0) return;

        const randomIndex = Math.floor(Math.random() * mediaList.length);
        this.showMedia(randomIndex);
    }

    setupFullscreenEvents() {
        // 全屏区域鼠标移动检测
        this.elements.fullscreenOverlay.addEventListener('mousemove', (e) => {
            this.handleFullscreenMouseMove(e);
        });

        // 点击全屏背景退出全屏
        this.elements.fullscreenOverlay.addEventListener('click', (e) => {
            if (e.target === this.elements.fullscreenOverlay) {
                this.exitFullscreen();
            }
        });

        // 鼠标离开全屏区域
        this.elements.fullscreenOverlay.addEventListener('mouseleave', () => {
            this.clearFullscreenHideTimer();
            if (this.fullscreenControlsVisible) {
                this.hideFullscreenControls();
            }
        });
    }

    handleFullscreenMouseMove(e) {
        if (!this.isFullscreen) return;

        this.mouseLastMoveTime = Date.now();

        // 显示控件
        this.showFullscreenControls();

        // 检查自动隐藏设置
        const autoHide = document.getElementById('setting-auto-hide');
        if (autoHide && !autoHide.checked) {
            return; // 如果不自动隐藏，就不设置定时器
        }

        // 3秒后隐藏控件
        this.clearFullscreenHideTimer();
        this.fullscreenMouseIdleTimer = setTimeout(() => {
            if (this.fullscreenControlsVisible) {
                this.hideFullscreenControls();
            }
        }, 3000);
    }

    showFullscreenControls() {
        if (!this.isFullscreen) return;

        // 添加控件可见类
        this.elements.fullscreenOverlay.classList.add('controls-visible');
    }

    hideFullscreenControls() {
        if (!this.isFullscreen) return;

        // 移除控件可见类
        this.elements.fullscreenOverlay.classList.remove('controls-visible');
    }

    clearFullscreenHideTimer() {
        if (this.fullscreenMouseIdleTimer) {
            clearTimeout(this.fullscreenMouseIdleTimer);
            this.fullscreenMouseIdleTimer = null;
        }
    }

    toggleFullscreenControls() {
        if (!this.isFullscreen) return;

        this.fullscreenControlsVisible = !this.fullscreenControlsVisible;

        if (this.fullscreenControlsVisible) {
            this.showFullscreenControls();
        } else {
            this.hideFullscreenControls();
        }
    }

    toggleFullscreen() {
        if (this.isFullscreen) {
            this.exitFullscreen();
        } else {
            this.enterFullscreen();
        }
    }

    enterFullscreen() {
        if (!this.currentFolder) {
            this.showMessage('请先选择文件夹', 'warning');
            return;
        }

        this.isFullscreen = true;

        // 尝试进入浏览器全屏模式
        const elem = this.elements.fullscreenOverlay;
        if (elem.requestFullscreen) {
            elem.requestFullscreen();
        } else if (elem.webkitRequestFullscreen) { /* Safari */
            elem.webkitRequestFullscreen();
        } else if (elem.msRequestFullscreen) { /* IE11 */
            elem.msRequestFullscreen();
        }

        this.elements.fullscreenOverlay.classList.add('show');

        // 复制当前媒体到全屏
        const mediaList = this.allMedia[this.currentFolder];
        if (mediaList && mediaList[this.currentMediaIndex]) {
            const currentMedia = mediaList[this.currentMediaIndex];
            const isVideo = this.isVideoFile(currentMedia.filename);

            if (isVideo && this.fullscreenVideoPlayer) {
                this.elements.fullscreenImage.style.display = 'none';
                this.elements.fullscreenVideoContainer.style.display = 'flex';
                this.elements.fullscreenZoomControls.style.display = 'none';

                const videoUrl = `/api/image/${encodeURIComponent(currentMedia.path)}`;
                this.fullscreenVideoPlayer.src({ src: videoUrl, type: 'video/mp4' });
            } else {
                this.elements.fullscreenImage.style.display = 'block';
                this.elements.fullscreenVideoContainer.style.display = 'none';
                this.elements.fullscreenZoomControls.style.display = 'flex';

                this.elements.fullscreenImage.src = `/api/image/${encodeURIComponent(currentMedia.path)}`;
            }
        }

        // 更新全屏信息
        this.updateProgressDisplay();
        this.updateFullscreenMediaInfo();

        // 阻止滚动
        document.body.style.overflow = 'hidden';

        // 初始显示控件
        this.showFullscreenControls();
    }

    updateFullscreenMediaInfo() {
        const mediaList = this.allMedia[this.currentFolder];
        if (!mediaList || this.currentMediaIndex >= mediaList.length) return;

        const mediaInfo = mediaList[this.currentMediaIndex];
        const isVideo = this.isVideoFile(mediaInfo.filename);

        if (isVideo && this.fullscreenVideoPlayer) {
            const duration = this.fullscreenVideoPlayer.duration();
            this.elements.fullscreenInfoDuration.textContent = `时长: ${this.formatTime(duration)}`;
        } else if (this.elements.fullscreenImage.complete) {
            const img = this.elements.fullscreenImage;
            const resolution = `${img.naturalWidth} × ${img.naturalHeight}`;
            this.elements.fullscreenInfoResolution.textContent = `分辨率: ${resolution}`;
            this.elements.fullscreenInfoDuration.textContent = `比例: ${(img.naturalWidth / img.naturalHeight).toFixed(2)}`;
        }

        const size = this.formatFileSize(mediaInfo.size);
        this.elements.fullscreenInfoSize.textContent = `大小: ${size}`;
        this.elements.fullscreenInfoFilename.textContent = mediaInfo.filename;
    }

    exitFullscreen() {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        } else if (document.webkitExitFullscreen) { /* Safari */
            document.webkitExitFullscreen();
        } else if (document.msExitFullscreen) { /* IE11 */
            document.msExitFullscreen();
        }

        this.isFullscreen = false;
        this.elements.fullscreenOverlay.classList.remove('show');
        this.elements.fullscreenOverlay.classList.remove('controls-visible');
        document.body.style.overflow = '';
        this.clearFullscreenHideTimer();
    }

    setupFullscreenChangeListener() {
        document.addEventListener('fullscreenchange', () => {
            const isFullscreen = !!document.fullscreenElement;
            this.isFullscreen = isFullscreen;

            if (!isFullscreen) {
                this.elements.fullscreenOverlay.classList.remove('show');
                this.elements.fullscreenOverlay.classList.remove('controls-visible');
                document.body.style.overflow = '';
                this.clearFullscreenHideTimer();
            }
        });
    }
}

// 全局实例
let imagePlayer;

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
    imagePlayer = new ImagePlayer();

    setTimeout(() => {
        document.getElementById('loading-overlay').style.display = 'none';
        document.getElementById('main-container').style.display = 'flex';
    }, 500);

    // 公开函数
    window.togglePlay = () => imagePlayer.togglePlay();
    window.togglePlayMode = () => imagePlayer.togglePlayMode();
    window.prevImage = () => imagePlayer.prevMedia();
    window.nextImage = () => imagePlayer.nextMedia();
    window.selectRandomImage = () => imagePlayer.selectRandomMedia();
    window.zoomIn = () => imagePlayer.zoomIn();
    window.zoomOut = () => imagePlayer.zoomOut();
    window.resetZoom = () => imagePlayer.resetZoom();
    window.toggleFullscreen = () => imagePlayer.toggleFullscreen();
    window.exitFullscreen = () => imagePlayer.exitFullscreen();
    window.toggleSettings = () => imagePlayer.toggleSettings();
    window.refreshImages = () => imagePlayer.refreshImages();
    window.toggleFolders = () => imagePlayer.toggleFolders();
    window.toggleThumbnails = () => imagePlayer.toggleThumbnails();
    window.jumpToVideoTime = () => imagePlayer.jumpToVideoTime();

    // 导航函数
    window.gotoFirstImage = () => imagePlayer.gotoFirstImage();
    window.gotoLastImage = () => imagePlayer.gotoLastImage();
    window.gotoPrevImage = () => imagePlayer.gotoPrevImage();
    window.gotoNextImage = () => imagePlayer.gotoNextImage();
    window.goToPage = (page) => imagePlayer.goToPage(page);

    // 缩略图分页
    window.prevThumbnailPage = () => {
        if (imagePlayer.currentThumbnailPage > 0) {
            imagePlayer.currentThumbnailPage--;
            imagePlayer.renderThumbnails();
        }
    };

    window.nextThumbnailPage = () => {
        const mediaList = imagePlayer.allMedia[imagePlayer.currentFolder];
        if (!mediaList) return;

        const totalPages = Math.ceil(mediaList.length / imagePlayer.thumbnailsPerPage);
        if (imagePlayer.currentThumbnailPage < totalPages - 1) {
            imagePlayer.currentThumbnailPage++;
            imagePlayer.renderThumbnails();
        }
    };
});