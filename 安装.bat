@echo off
chcp 65001 >nul
title 智能场景翻译 — 安装向导
echo.
echo   ╔══════════════════════════════════════╗
echo   ║     智能场景翻译  —  安装向导        ║
echo   ╚══════════════════════════════════════╝
echo.
echo   正在为你打开 Chrome 扩展管理页面...
echo.
echo   ┌─ 接下来你只需要做 3 件事 ──────────┐
echo   │                                      │
echo   │  ① 在打开的页面右上角               │
echo   │     打开「开发者模式」开关           │
echo   │                                      │
echo   │  ② 点击「加载已解压的扩展程序」      │
echo   │                                      │
echo   │  ③ 选择 smart-translate-extension   │
echo   │     这个文件夹，点确定               │
echo   │                                      │
echo   └──────────────────────────────────────┘
echo.
echo   同时打开了图文安装指南，可以对照操作。
echo.

start chrome "chrome://extensions"
start "" "%~dp0smart-translate-extension\安装指南.html"

echo   安装完成后，按 Alt+Shift+T 翻译页面，按 Alt+Shift+P 切换隐私模式。
echo.
pause
