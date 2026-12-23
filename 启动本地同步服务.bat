@echo off
chcp 65001 >nul
title EyeTimer 本地多端同步服务
cd /d "%~dp0"
node server-local\main.mjs
pause
