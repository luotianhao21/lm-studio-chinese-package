@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   LM Studio 简体中文汉化包 - 卸载
echo ============================================
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1"