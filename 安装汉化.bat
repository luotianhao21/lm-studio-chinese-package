@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   LM Studio 简体中文汉化包 0.4.30+2
echo ============================================
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"