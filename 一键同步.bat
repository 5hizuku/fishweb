@echo off
chcp 936 >nul
cd /d "%~dp0"
echo ============================================
echo   一键同步到 GitHub（改完网页双击这个）
echo ============================================
echo.
git rev-parse --git-dir >nul 2>&1
if errorlevel 1 goto :norepo

git remote get-url origin >nul 2>&1
if not errorlevel 1 goto :hasremote

echo [i] 还没绑定远程仓库。
echo     去 GitHub 新建一个空仓库，把地址贴到下面。
echo     形如 https://github.com/用户名/仓库名.git
echo.
set "REPO_URL="
set /p REPO_URL=仓库地址: 
if "%REPO_URL%"=="" goto :nourl
git remote add origin "%REPO_URL%"
echo [ok] 已绑定 origin
echo.

:hasremote
git add -A
git diff --cached --quiet
if not errorlevel 1 goto :nocommit

set "MSG=%~1"
if not "%MSG%"=="" goto :commit
set "MSG="
set /p MSG=提交说明（直接回车用 update）: 
if "%MSG%"=="" set "MSG=update"

:commit
git commit -m "%MSG%"
if errorlevel 1 goto :fail
goto :push

:nocommit
echo [i] 没有新改动，直接推送现有提交。

:push
echo.
echo [..] 正在推送...
git push -u origin main
if errorlevel 1 goto :fail

echo.
echo [ok] 推送完成。GitHub Pages 大约 1 分钟后自动重建，
echo      刷新看不到变化就按 Ctrl+F5 强刷。
echo.
pause
exit /b 0

:norepo
echo [x] 这个目录还不是 git 仓库。
echo     先在这里执行：git init -b main
echo.
pause
exit /b 1

:nourl
echo [x] 没填地址，先停下。
pause
exit /b 1

:fail
echo.
echo [x] 上面这步失败了，把报错原文发我。
echo     常见原因：没登录 GitHub（用 GitHub Desktop 登录一次，
echo     或配好 user.name / user.email），或者仓库地址填错。
echo.
pause
exit /b 1
