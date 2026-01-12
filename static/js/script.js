/**
 * 图片轮播控制器 - 优化版
 */

class ImagePlayer {
    constructor() {
        // 状态变量
        this.allImages = {};
        this.currentFolder = null;
        this.currentImageIndex = 0;
        this.isPlaying = false;
        this.timer = null;
        this.interval = 5000;
        this.currentZoom = 1;
        this.isFullscreen = false;
        this.fullscreenZoom = 1;

        // 缩略图
        this.thumbnailsPerPage = 20;
        this.currentThumbnailPage = 0;

        // 折叠状态
        this.isFoldersCollapsed = false;
        this.isThumbnailsCollapsed = false;

        // 初始化
        this.initElements();
        this.bindEvents();
        this.setupFullscreenEvents();
        this.loadImages();
        this.setupKeyboardShortcuts();
    }

    initElements() {
        // 主要元素
        this.elements = {
            // 图片显示
            currentImage: document.getElementById('current-image'),
            fullscreenImage: document.getElementById('fullscreen-image'),
            imageLoading: document.getElementById('image-loading'),

            // 控制元素
            playBtn: document.getElementById('play-btn'),
            speedSlider: document.getElementById('speed-slider'),
            speedValue: document.getElementById('speed-value'),
            folderSelect: document.getElementById('folder-select'),

            // 信息显示
            currentFolderName: document.getElementById('current-folder-name'),
            imagePathDisplay: document.getElementById('image-path-display'),
            imageResolution: document.getElementById('image-resolution'),
            imageSize: document.getElementById('image-size'),
            imageRatio: document.getElementById('image-ratio'),

            // 进度
            progressText: document.getElementById('progress-text'),
            progressFill: document.getElementById('progress-fill'),
            progressPercent: document.getElementById('progress-percent'),

            // 文件夹
            folderList: document.getElementById('folder-list'),
            folderSearchInput: document.getElementById('folder-search-input'),
            folderCount: document.getElementById('folder-count'),
            totalImageCount: document.getElementById('total-image-count'),

            // 缩略图
            thumbnailsContainer: document.getElementById('thumbnails-container'),
            thumbnailsPage: document.getElementById('thumbnails-page'),
            thumbnailsPerPageSelect: document.getElementById('thumbnails-per-page'),

            // 全屏
            fullscreenOverlay: document.getElementById('fullscreen-overlay'),
            fullscreenPlayBtn: document.getElementById('fullscreen-play-btn'),
            fullscreenInfo: document.getElementById('fullscreen-info'),
            fullscreenNavLeft: document.querySelector('.fullscreen-nav-left'),
            fullscreenNavRight: document.querySelector('.fullscreen-nav-right'),

            // 状态
            statusMessage: document.getElementById('status-message'),
            currentFolderPath: document.getElementById('current-folder-path'),
            playbackStatus: document.getElementById('playback-status'),

            // 设置
            settingsPanel: document.getElementById('settings-panel'),
            settingInterval: document.getElementById('setting-interval'),
            intervalDisplay: document.getElementById('interval-display'),
            settingAutoPlay: document.getElementById('setting-auto-play'),
            settingLoop: document.getElementById('setting-loop'),
            settingShowThumbnails: document.getElementById('setting-show-thumbnails'),
            settingShowFolders: document.getElementById('setting-show-folders'),
            settingTheme: document.getElementById('setting-theme'),

            // 侧边栏
            foldersSidebar: document.getElementById('folders-sidebar'),
            thumbnailsSidebar: document.getElementById('thumbnails-sidebar'),
            toggleFoldersBtn: document.getElementById('toggle-folders-btn'),
            toggleThumbnailsBtn: document.getElementById('toggle-thumbnails-btn')
        };
    }

    bindEvents() {
        // 播放控制
        this.elements.speedSlider.addEventListener('input', (e) => this.changeSpeed(e.target.value));
        this.elements.folderSelect.addEventListener('change', (e) => this.selectFolder(e.target.value));
        this.elements.folderSearchInput.addEventListener('input', (e) => this.filterFolders(e.target.value));

        // 缩略图控制
        this.elements.thumbnailsPerPageSelect.addEventListener('change', (e) => {
            this.thumbnailsPerPage = parseInt(e.target.value);
            this.renderThumbnails();
        });

        // 设置
        this.elements.settingInterval.addEventListener('input', (e) => {
            this.interval = e.target.value * 1000;
            this.elements.intervalDisplay.textContent = `${e.target.value}秒`;
            if (this.isPlaying) this.restartTimer();
        });

        this.elements.settingShowThumbnails.addEventListener('change', (e) => {
            if (!e.target.checked) {
                this.collapseThumbnails();
            } else {
                this.expandThumbnails();
            }
        });

        this.elements.settingShowFolders.addEventListener('change', (e) => {
            if (!e.target.checked) {
                this.collapseFolders();
            } else {
                this.expandFolders();
            }
        });

        this.elements.settingTheme.addEventListener('change', (e) => {
            this.changeTheme(e.target.value);
        });

        // 图片事件
        this.elements.currentImage.addEventListener('load', () => this.onImageLoaded());
        this.elements.currentImage.addEventListener('error', () => this.onImageError());

        // 全屏图片事件
        this.elements.fullscreenImage.addEventListener('load', () => {
            this.adjustFullscreenImage();
            this.elements.fullscreenImage.classList.add('image-fade-in');
        });
    }

    setupFullscreenEvents() {
        // 监听全屏关闭按钮
        document.querySelector('.btn-fullscreen-close').addEventListener('click', () => {
            this.exitFullscreen();
        });

        // 全屏导航按钮
        if (this.elements.fullscreenNavLeft) {
            this.elements.fullscreenNavLeft.addEventListener('click', () => this.prevImage());
        }
        if (this.elements.fullscreenNavRight) {
            this.elements.fullscreenNavRight.addEventListener('click', () => this.nextImage());
        }

        // 监听ESC键
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isFullscreen) {
                this.exitFullscreen();
            }
        });

        // 点击全屏背景也可以退出
        this.elements.fullscreenOverlay.addEventListener('click', (e) => {
            if (e.target === this.elements.fullscreenOverlay ||
                e.target.classList.contains('fullscreen-image-container')) {
                this.exitFullscreen();
            }
        });
    }

    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
                return;
            }

            switch(e.key) {
                case ' ':
                    e.preventDefault();
                    this.togglePlay();
                    break;
                case 'ArrowLeft':
                    e.preventDefault();
                    this.prevImage();
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    this.nextImage();
                    break;
                case 'Escape':
                    if (this.isFullscreen) {
                        this.exitFullscreen();
                    }
                    break;
                case 'f':
                case 'F':
                    this.toggleFullscreen();
                    break;
                case 'r':
                case 'R':
                    this.selectRandomImage();
                    break;
                case '+':
                case '=':
                    this.zoomIn();
                    break;
                case '-':
                    this.zoomOut();
                    break;
                case '0':
                    this.resetZoom();
                    break;
            }
        });
    }

    async loadImages() {
        try {
            this.showMessage('正在加载图片...', 'info');

            const response = await fetch('/api/images');
            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || '加载失败');
            }

            this.allImages = data.folders;
            this.updateStats(data.total_folders, data.total_images);
            this.renderFolderList();
            this.renderFolderSelect();

            // 自动选择第一个文件夹
            const folders = Object.keys(this.allImages);
            if (folders.length > 0) {
                this.selectFolder(folders[0]);
            }

            this.showMessage('加载完成', 'success');

        } catch (error) {
            console.error('加载图片失败:', error);
            this.showMessage(`加载失败: ${error.message}`, 'error');
        }
    }

    async refreshImages() {
        try {
            this.stop();
            await fetch('/api/refresh');
            await this.loadImages();
            this.showMessage('已刷新', 'success');
        } catch (error) {
            console.error('刷新失败:', error);
            this.showMessage('刷新失败', 'error');
        }
    }

    updateStats(folderCount, imageCount) {
        this.elements.folderCount.textContent = folderCount;
        this.elements.totalImageCount.textContent = imageCount;
    }

    renderFolderList() {
        const folders = Object.keys(this.allImages);
        const container = this.elements.folderList;

        if (folders.length === 0) {
            container.innerHTML = '<div class="folder-loading">没有找到图片文件夹</div>';
            return;
        }

        container.innerHTML = '';

        folders.forEach(folderName => {
            const folder = this.allImages[folderName];
            const item = document.createElement('div');
            item.className = 'folder-item';
            item.dataset.folder = folderName;
            item.innerHTML = `
                <div class="folder-icon">
                    <i class="fas fa-folder"></i>
                </div>
                <div class="folder-info">
                    <div class="folder-name">${folderName}</div>
                    <div class="folder-count">${folder.length}张</div>
                </div>
            `;

            item.addEventListener('click', () => {
                this.selectFolder(folderName);
                this.elements.folderSelect.value = folderName;
            });

            container.appendChild(item);
        });
    }

    renderFolderSelect() {
        const select = this.elements.folderSelect;
        select.innerHTML = '<option value="">选择文件夹...</option>';

        Object.keys(this.allImages).forEach(folderName => {
            const option = document.createElement('option');
            option.value = folderName;
            option.textContent = `${folderName} (${this.allImages[folderName].length}张)`;
            select.appendChild(option);
        });
    }

    filterFolders(searchTerm) {
        const items = this.elements.folderList.querySelectorAll('.folder-item');
        const term = searchTerm.toLowerCase().trim();

        items.forEach(item => {
            const folderName = item.dataset.folder.toLowerCase();
            item.style.display = term === '' || folderName.includes(term) ? 'flex' : 'none';
        });
    }

    async selectFolder(folderName) {
        if (!folderName || !this.allImages[folderName]) {
            return;
        }

        this.currentFolder = folderName;
        this.currentImageIndex = 0;
        this.currentThumbnailPage = 0;
        this.resetZoom();

        // 更新UI
        this.elements.currentFolderName.textContent = folderName;
        this.elements.currentFolderPath.textContent = folderName;

        // 高亮选中的文件夹
        this.elements.folderList.querySelectorAll('.folder-item').forEach(item => {
            item.classList.remove('active');
            if (item.dataset.folder === folderName) {
                item.classList.add('active');
            }
        });

        // 显示第一张图片
        await this.showImage(0);
        this.renderThumbnails();

        // 自动播放
        if (this.getSetting('auto_play', true)) {
            this.play();
        }

        this.showMessage(`已选择: ${folderName}`, 'success');
    }

    async showImage(index) {
        const images = this.allImages[this.currentFolder];
        if (!images || images.length === 0) {
            this.showNoImages();
            return;
        }

        // 处理索引
        if (this.getSetting('loop', true)) {
            index = (index + images.length) % images.length;
        } else {
            index = Math.max(0, Math.min(index, images.length - 1));
        }

        this.currentImageIndex = index;
        const imageData = images[index];

        // 显示加载状态
        this.elements.imageLoading.style.display = 'block';
        this.elements.currentImage.style.opacity = '0.3';

        try {
            // 预加载图片
            const img = new Image();
            img.onload = () => {
                // 更新图片
                const imageUrl = `/api/image/${encodeURIComponent(imageData.path)}`;
                this.elements.currentImage.src = imageUrl;

                // 如果是全屏模式，同时更新全屏图片
                if (this.isFullscreen) {
                    this.elements.fullscreenImage.src = imageUrl;
                    this.adjustFullscreenImage();
                }

                this.onImageLoaded();
            };
            img.onerror = () => this.onImageError();
            img.src = `/api/image/${encodeURIComponent(imageData.path)}`;

        } catch (error) {
            console.error('图片加载失败:', error);
            this.onImageError();
        }

        // 更新信息
        this.updateImageInfo(imageData);
        // 更新进度
        this.updateProgress();
        // 更新缩略图选中状态
        this.updateThumbnailSelection();
    }

    updateImageInfo(imageData) {
        // 路径
        this.elements.imagePathDisplay.innerHTML = `
            <i class="fas fa-file-image"></i>
            <span>${imageData.filename}</span>
        `;

        // 文件大小
        this.elements.imageSize.textContent = this.formatFileSize(imageData.size);

        // 获取图片尺寸
        const img = new Image();
        img.onload = () => {
            this.elements.imageResolution.textContent = `${img.width}×${img.height}`;
            this.elements.imageRatio.textContent = this.calculateAspectRatio(img.width, img.height);

            // 全屏信息
            if (this.isFullscreen) {
                this.elements.fullscreenInfo.textContent =
                    `${imageData.filename} (${img.width}×${img.height})`;
            }
        };
        img.src = `/api/image/${encodeURIComponent(imageData.path)}`;
    }

    updateProgress() {
        const images = this.allImages[this.currentFolder];
        if (!images) return;

        const current = this.currentImageIndex + 1;
        const total = images.length;
        const percent = (current / total) * 100;

        this.elements.progressText.textContent = `${current} / ${total}`;
        this.elements.progressFill.style.width = `${percent}%`;
        this.elements.progressPercent.textContent = `${Math.round(percent)}%`;
    }

    nextImage() {
        const images = this.allImages[this.currentFolder];
        if (!images) return;

        let nextIndex = this.currentImageIndex + 1;

        if (nextIndex >= images.length) {
            if (this.getSetting('loop', true)) {
                nextIndex = 0;
            } else {
                this.stop();
                this.showMessage('已到最后一张', 'info');
                return;
            }
        }

        this.showImage(nextIndex);
    }

    prevImage() {
        const images = this.allImages[this.currentFolder];
        if (!images) return;

        let prevIndex = this.currentImageIndex - 1;

        if (prevIndex < 0) {
            if (this.getSetting('loop', true)) {
                prevIndex = images.length - 1;
            } else {
                this.showMessage('已是第一张', 'info');
                return;
            }
        }

        this.showImage(prevIndex);
    }

    selectRandomImage() {
        const images = this.allImages[this.currentFolder];
        if (!images || images.length === 0) return;

        const randomIndex = Math.floor(Math.random() * images.length);
        this.showImage(randomIndex);
    }

    play() {
        const images = this.allImages[this.currentFolder];
        if (!images || images.length === 0) {
            this.showMessage('没有图片可播放', 'warning');
            return;
        }

        this.isPlaying = true;
        this.elements.playBtn.innerHTML = '<i class="fas fa-pause"></i> 暂停';
        this.elements.playbackStatus.textContent = '播放中';

        if (this.isFullscreen) {
            this.elements.fullscreenPlayBtn.innerHTML = '<i class="fas fa-pause"></i>';
        }

        if (this.timer) {
            clearInterval(this.timer);
        }

        this.timer = setInterval(() => {
            this.nextImage();
        }, this.interval);
    }

    stop() {
        this.isPlaying = false;
        this.elements.playBtn.innerHTML = '<i class="fas fa-play"></i> 播放';
        this.elements.playbackStatus.textContent = '已停止';

        if (this.isFullscreen) {
            this.elements.fullscreenPlayBtn.innerHTML = '<i class="fas fa-play"></i>';
        }

        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }

    togglePlay() {
        this.isPlaying ? this.stop() : this.play();
    }

    changeSpeed(value) {
        this.interval = value * 1000;
        this.elements.speedValue.textContent = `${value}秒`;
        if (this.isPlaying) this.restartTimer();
    }

    restartTimer() {
        if (this.isPlaying) {
            this.stop();
            this.play();
        }
    }

    zoomIn() {
        this.currentZoom = Math.min(this.currentZoom + 0.1, 3);
        this.elements.currentImage.style.transform = `scale(${this.currentZoom})`;
        if (this.isFullscreen) {
            this.fullscreenZoom = Math.min(this.fullscreenZoom + 0.1, 3);
            this.elements.fullscreenImage.style.transform = `scale(${this.fullscreenZoom})`;
        }
    }

    zoomOut() {
        this.currentZoom = Math.max(this.currentZoom - 0.1, 0.1);
        this.elements.currentImage.style.transform = `scale(${this.currentZoom})`;
        if (this.isFullscreen) {
            this.fullscreenZoom = Math.max(this.fullscreenZoom - 0.1, 0.1);
            this.elements.fullscreenImage.style.transform = `scale(${this.fullscreenZoom})`;
        }
    }

    resetZoom() {
        this.currentZoom = 1;
        this.elements.currentImage.style.transform = 'none';
        if (this.isFullscreen) {
            this.fullscreenZoom = 1;
            this.elements.fullscreenImage.style.transform = 'none';
        }
    }

    // 调整全屏图片尺寸
    adjustFullscreenImage() {
        if (!this.isFullscreen) return;

        const img = this.elements.fullscreenImage;
        const container = document.querySelector('.fullscreen-image-container');

        if (img.complete && img.naturalWidth > 0) {
            // 确保图片完全显示
            img.style.maxWidth = '100%';
            img.style.maxHeight = '100%';
            img.style.width = 'auto';
            img.style.height = 'auto';
            img.style.objectFit = 'contain';
            img.style.display = 'block';
            img.style.margin = 'auto';

            // 添加淡入效果
            img.classList.add('image-fade-in');
        }
    }

    // 缩略图功能
    renderThumbnails() {
        const images = this.allImages[this.currentFolder];
        const container = this.elements.thumbnailsContainer;

        if (!images || images.length === 0) {
            container.innerHTML = '<div class="thumbnails-placeholder">没有图片</div>';
            this.elements.thumbnailsPage.textContent = '0/0';
            return;
        }

        container.innerHTML = '';

        // 计算分页
        const totalPages = Math.ceil(images.length / this.thumbnailsPerPage);
        const startIndex = this.currentThumbnailPage * this.thumbnailsPerPage;
        const endIndex = Math.min(startIndex + this.thumbnailsPerPage, images.length);

        for (let i = startIndex; i < endIndex; i++) {
            const imageData = images[i];
            const img = document.createElement('img');

            img.className = 'thumbnail';
            img.dataset.index = i;
            img.src = `/api/thumbnail/${encodeURIComponent(imageData.path)}`;
            img.alt = imageData.filename;

            img.addEventListener('click', () => {
                this.showImage(i);
                if (this.isPlaying) this.stop();
            });

            img.addEventListener('error', () => {
                img.style.background = '#f0f0f0';
                img.style.display = 'flex';
                img.style.alignItems = 'center';
                img.style.justifyContent = 'center';
                img.innerHTML = '<i class="fas fa-image" style="color:#ccc;font-size:20px;"></i>';
            });

            container.appendChild(img);
        }

        this.elements.thumbnailsPage.textContent = `${this.currentThumbnailPage + 1}/${totalPages}`;
        this.updateThumbnailSelection();
    }

    updateThumbnailSelection() {
        const thumbnails = this.elements.thumbnailsContainer.querySelectorAll('.thumbnail');
        thumbnails.forEach(thumb => {
            const index = parseInt(thumb.dataset.index);
            thumb.classList.toggle('active', index === this.currentImageIndex);
        });
    }

    nextThumbnailPage() {
        const images = this.allImages[this.currentFolder];
        if (!images) return;

        const totalPages = Math.ceil(images.length / this.thumbnailsPerPage);
        if (this.currentThumbnailPage < totalPages - 1) {
            this.currentThumbnailPage++;
            this.renderThumbnails();
            this.scrollToCurrentThumbnail();
        }
    }

    prevThumbnailPage() {
        if (this.currentThumbnailPage > 0) {
            this.currentThumbnailPage--;
            this.renderThumbnails();
            this.scrollToCurrentThumbnail();
        }
    }

    scrollToCurrentThumbnail() {
        const container = this.elements.thumbnailsContainer;
        const activeThumb = container.querySelector('.thumbnail.active');
        if (activeThumb) {
            activeThumb.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    // 折叠功能
    toggleFolders() {
        this.isFoldersCollapsed = !this.isFoldersCollapsed;
        this.elements.foldersSidebar.classList.toggle('collapsed', this.isFoldersCollapsed);
        this.elements.toggleFoldersBtn.innerHTML = this.isFoldersCollapsed ?
            '<i class="fas fa-chevron-left"></i>' : '<i class="fas fa-chevron-right"></i>';
    }

    toggleThumbnails() {
        this.isThumbnailsCollapsed = !this.isThumbnailsCollapsed;
        this.elements.thumbnailsSidebar.classList.toggle('collapsed', this.isThumbnailsCollapsed);
        this.elements.toggleThumbnailsBtn.innerHTML = this.isThumbnailsCollapsed ?
            '<i class="fas fa-chevron-right"></i>' : '<i class="fas fa-chevron-left"></i>';
    }

    collapseFolders() {
        this.isFoldersCollapsed = true;
        this.elements.foldersSidebar.classList.add('collapsed');
        this.elements.toggleFoldersBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
    }

    expandFolders() {
        this.isFoldersCollapsed = false;
        this.elements.foldersSidebar.classList.remove('collapsed');
        this.elements.toggleFoldersBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
    }

    collapseThumbnails() {
        this.isThumbnailsCollapsed = true;
        this.elements.thumbnailsSidebar.classList.add('collapsed');
        this.elements.toggleThumbnailsBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
    }

    expandThumbnails() {
        this.isThumbnailsCollapsed = false;
        this.elements.thumbnailsSidebar.classList.remove('collapsed');
        this.elements.toggleThumbnailsBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
    }

    // 全屏功能
    toggleFullscreen() {
        if (this.isFullscreen) {
            this.exitFullscreen();
        } else {
            this.enterFullscreen();
        }
    }

    enterFullscreen() {
        this.isFullscreen = true;

        // 隐藏原始页面
        document.getElementById('main-container').style.display = 'none';

        // 显示全屏覆盖层
        this.elements.fullscreenOverlay.classList.add('show');
        document.body.style.overflow = 'hidden';

        // 加载当前图片到全屏
        this.elements.fullscreenImage.src = this.elements.currentImage.src;
        this.elements.fullscreenImage.style.transform = `scale(${this.fullscreenZoom})`;

        // 等待图片加载完成后调整尺寸
        if (this.elements.fullscreenImage.complete) {
            this.adjustFullscreenImage();
        }

        if (this.isPlaying) {
            this.elements.fullscreenPlayBtn.innerHTML = '<i class="fas fa-pause"></i>';
        } else {
            this.elements.fullscreenPlayBtn.innerHTML = '<i class="fas fa-play"></i>';
        }

        this.showMessage('进入全屏模式 (ESC键或点击背景退出)', 'info');
    }

    exitFullscreen() {
        this.isFullscreen = false;

        // 隐藏全屏覆盖层
        this.elements.fullscreenOverlay.classList.remove('show');

        // 显示原始页面
        document.getElementById('main-container').style.display = 'flex';
        document.body.style.overflow = '';

        this.showMessage('退出全屏模式', 'info');

        // 确保回到正常播放状态
        if (this.isPlaying) {
            this.play();
        }
    }

    // 设置功能
    toggleSettings() {
        const isVisible = !this.elements.settingsPanel.classList.contains('show');
        this.elements.settingsPanel.classList.toggle('show', isVisible);
    }

    changeTheme(theme) {
        document.body.classList.remove('dark-mode', 'light-mode');

        if (theme === 'dark') {
            document.body.classList.add('dark-mode');
        } else if (theme === 'light') {
            document.body.classList.add('light-mode');
        } else {
            if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
                document.body.classList.add('dark-mode');
            } else {
                document.body.classList.add('light-mode');
            }
        }

        this.saveSetting('theme', theme);
    }

    getSetting(key, defaultValue) {
        try {
            const saved = localStorage.getItem('imagePlayerSettings');
            if (saved) {
                const settings = JSON.parse(saved);
                return settings[key] !== undefined ? settings[key] : defaultValue;
            }
        } catch (error) {
            console.error('读取设置失败:', error);
        }
        return defaultValue;
    }

    saveSetting(key, value) {
        try {
            let settings = JSON.parse(localStorage.getItem('imagePlayerSettings') || '{}');
            settings[key] = value;
            localStorage.setItem('imagePlayerSettings', JSON.stringify(settings));
        } catch (error) {
            console.error('保存设置失败:', error);
        }
    }

    // 工具函数
    formatFileSize(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    }

    calculateAspectRatio(width, height) {
        const gcd = (a, b) => {
            if (b === 0) return a;
            return gcd(b, a % b);
        };

        const divisor = gcd(width, height);
        return `${width / divisor}:${height / divisor}`;
    }

    showMessage(message, type = 'info') {
        this.elements.statusMessage.textContent = message;
        console.log(`${type}: ${message}`);
    }

    showNoImages() {
        this.elements.currentImage.style.display = 'none';
        this.elements.imageLoading.innerHTML = `
            <i class="fas fa-image fa-2x" style="color:#ccc;margin-bottom:10px;"></i>
            <div>没有找到图片</div>
        `;
    }

    onImageLoaded() {
        this.elements.imageLoading.style.display = 'none';
        this.elements.currentImage.style.opacity = '1';
        this.elements.currentImage.classList.add('image-fade-enter-active');

        setTimeout(() => {
            this.elements.currentImage.classList.remove('image-fade-enter-active');
        }, 500);
    }

    onImageError() {
        this.elements.imageLoading.innerHTML = `
            <i class="fas fa-exclamation-triangle fa-2x" style="color:#e74c3c;margin-bottom:10px;"></i>
            <div>图片加载失败</div>
        `;
    }
}

// 全局实例
let imagePlayer;

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
    imagePlayer = new ImagePlayer();

    // 隐藏加载遮罩
    setTimeout(() => {
        document.getElementById('loading-overlay').style.display = 'none';
        document.getElementById('main-container').style.display = 'flex';
    }, 500);

    // 公开函数给全局使用
    window.togglePlay = () => imagePlayer.togglePlay();
    window.prevImage = () => imagePlayer.prevImage();
    window.nextImage = () => imagePlayer.nextImage();
    window.selectRandomImage = () => imagePlayer.selectRandomImage();
    window.zoomIn = () => imagePlayer.zoomIn();
    window.zoomOut = () => imagePlayer.zoomOut();
    window.resetZoom = () => imagePlayer.resetZoom();
    window.toggleFullscreen = () => imagePlayer.toggleFullscreen();
    window.exitFullscreen = () => imagePlayer.exitFullscreen();
    window.toggleSettings = () => imagePlayer.toggleSettings();
    window.refreshImages = () => imagePlayer.refreshImages();
    window.prevThumbnailPage = () => imagePlayer.prevThumbnailPage();
    window.nextThumbnailPage = () => imagePlayer.nextThumbnailPage();
    window.toggleFolders = () => imagePlayer.toggleFolders();
    window.toggleThumbnails = () => imagePlayer.toggleThumbnails();
});