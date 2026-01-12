@echo off
chcp 65001 >nul
title Erii图片轮播服务器

echo.
echo ╔══════════════════════════════════════════╗
echo ║        Erii图片轮播服务器                ║
echo ╚══════════════════════════════════════════╝
echo.

REM 设置路径和端口
set "ERII_PATH=\\Erii\影音\Movie\197-神楽坂真冬"
set "PORT=5000"

echo 正在检查网络路径: %ERII_PATH%
echo.

REM 检查Python
where python >nul 2>nul
if errorlevel 1 (
    echo 错误: 未找到Python
    echo 请先安装Python 3.8或更高版本
    pause
    exit /b 1
)

REM 检查依赖
echo 检查依赖包...
python -c "import flask, PIL, flask_cors" >nul 2>nul
if errorlevel 1 (
    echo 正在安装依赖包...
    pip install flask pillow flask-cors -i https://pypi.tuna.tsinghua.edu.cn/simple
)

REM 检查网络路径
if not exist "%ERII_PATH%" (
    echo ⚠ 网络路径无法直接访问
    echo.
    echo 正在尝试映射网络驱动器...
    echo.
    
    :map_drive
    set /p "USERNAME=请输入用户名 (留空跳过): "
    if "%USERNAME%"=="" (
        echo 正在尝试无密码映射...
        net use Z: \\Erii\影音 >nul 2>nul
    ) else (
        set /p "PASSWORD=请输入密码: "
        net use Z: \\Erii\影音 /user:%USERNAME% %PASSWORD% >nul 2>nul
    )
    
    if errorlevel 1 (
        echo 映射失败!
        choice /c YR /m "重试(R)或继续使用网络路径(Y)?"
        if errorlevel 2 goto :map_drive
    ) else (
        echo ✓ 映射成功
        set "ERII_PATH=Z:\Movie\197-神楽坂真冬"
    )
)

echo.
echo ╔══════════════════════════════════════════╗
echo ║            启动信息                     ║
echo ╠══════════════════════════════════════════╣
echo ║ 图片路径: %ERII_PATH%                   ║
echo ║ 端口号: %PORT%                          ║
echo ║ 访问地址: http://localhost:%PORT%       ║
echo ╚══════════════════════════════════════════╝
echo.

REM 保存到最近路径
python -c "
import json, os
try:
    with open('user_config.json', 'r', encoding='utf-8') as f:
        config = json.load(f)
except:
    config = {'recent_paths': []}

path = '%ERII_PATH%'
if path and path not in config.get('recent_paths', []):
    config.setdefault('recent_paths', []).insert(0, path)
    config['recent_paths'] = config['recent_paths'][:10]
    
with open('user_config.json', 'w', encoding='utf-8') as f:
    json.dump(config, f, indent=2, ensure_ascii=False)
"

echo 正在启动服务器...
echo 按 Ctrl+C 停止服务器
echo.

REM 启动服务器
python media_server.py "%ERII_PATH%" --port %PORT%

REM 清理
echo.
if exist Z:\ (
    echo 正在断开网络驱动器 Z:
    net use Z: /delete >nul 2>nul
)

echo 服务器已停止
pause