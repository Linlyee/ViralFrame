@echo off
chcp 65001 >nul
title ViralFrame 本地视频链接解析小助手 (127.0.0.1:8788)

echo.
echo  ==========================================================
echo    ViralFrame · 本地视频链接解析小助手
echo    作用：让网页支持直接粘贴抖音/B站/YouTube链接抓取原视频
echo  ==========================================================
echo.

where python >nul 2>nul
if %errorlevel% neq 0 (
    echo [错误] 未检测到 Python，请先安装 Python 3.10+ 并勾选 Add to PATH。
    pause
    exit /b 1
)

where yt-dlp >nul 2>nul
if %errorlevel% neq 0 (
    echo [提示] 未检测到 yt-dlp，正在尝试自动安装...
    python -m pip install -U yt-dlp
)

python "%~dp0server.py"
pause
