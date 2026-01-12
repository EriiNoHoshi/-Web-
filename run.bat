@echo off
chcp 65001 >nul
title 图片轮播服务器（修复版）

echo.
echo ╔══════════════════════════════════════════╗
echo ║        图片轮播服务器启动器（修复版）   ║
echo ╚══════════════════════════════════════════╝
echo.

REM 检查Python
python --version >nul 2>nul
if errorlevel 1 (
    echo 错误: 未找到Python
    echo 请先安装Python 3.8或更高版本
    echo 下载地址: https://www.python.org/downloads/
    pause
    exit /b 1
)

REM 检查依赖
echo 检查Flask依赖...
python -c "import flask" >nul 2>nul
if errorlevel 1 (
    echo Flask未安装，正在安装...
    pip install flask -i https://pypi.tuna.tsinghua.edu.cn/simple
    if errorlevel 1 (
        echo Flask安装失败，请手动安装: pip install flask
        pause
        exit /b 1
    )
)

REM 设置路径
set "IMAGE_PATH=\\Erii\影音\Movie\197-神楽坂真冬"
set "PORT=5000"

echo 正在检查路径: %IMAGE_PATH%
echo.

REM 检查路径是否存在
if exist "%IMAGE_PATH%" (
    echo ✓ 路径可访问
) else (
    echo ⚠ 警告: 路径无法直接访问
    echo.
    echo 尝试不同路径格式...
    
    REM 尝试UNC格式
    set "ALTERNATIVE_PATH=\\Erii\影音\Movie\197-神楽坂真冬"
    if exist "!ALTERNATIVE_PATH!" (
        echo ✓ UNC格式可访问
        set "IMAGE_PATH=!ALTERNATIVE_PATH!"
        goto :path_ok
    )
    
    REM 尝试正斜杠格式
    set "ALTERNATIVE_PATH2=//Erii/影音/Movie/197-神楽坂真冬"
    if exist "!ALTERNATIVE_PATH2!" (
        echo ✓ 正斜杠格式可访问
        set "IMAGE_PATH=!ALTERNATIVE_PATH2!"
        goto :path_ok
    )
    
    REM 尝试映射网络驱动器
    echo.
    echo 正在尝试映射网络驱动器...
    net use Z: \\Erii\影音 >nul 2>nul
    if errorlevel 1 (
        echo 需要身份验证...
        set /p "USERNAME=请输入用户名: "
        set /p "PASSWORD=请输入密码: "
        net use Z: \\Erii\影音 /user:!USERNAME! !PASSWORD! >nul 2>nul
        if errorlevel 1 (
            echo ✗ 映射失败
        ) else (
            echo ✓ 映射成功
            set "IMAGE_PATH=Z:\Movie\197-神楽坂真冬"
            goto :path_ok
        )
    ) else (
        echo ✓ 映射成功
        set "IMAGE_PATH=Z:\Movie\197-神楽坂真冬"
        goto :path_ok
    )
    
    echo ⚠ 无法访问路径，但将继续启动服务器
)

:path_ok
echo.
echo ╔══════════════════════════════════════════╗
echo ║            启动信息                     ║
echo ╠══════════════════════════════════════════╣
echo ║ 图片路径: %IMAGE_PATH%                  ║
echo ║ 端口号: %PORT%                          ║
echo ║ 访问地址: http://localhost:%PORT%       ║
echo ╚══════════════════════════════════════════╝
echo.

echo 正在启动服务器...
echo 按 Ctrl+C 停止服务器
echo.

REM 启动服务器，绑定到127.0.0.1
python media_server.py "%IMAGE_PATH%" --port %PORT% --host 127.0.0.1

REM 清理
echo.
if exist Z:\ (
    echo 正在断开网络驱动器 Z:
    net use Z: /delete >nul 2>nul
)

echo 服务器已停止
pause