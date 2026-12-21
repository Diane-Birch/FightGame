@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set /p NODE_VERSION=<.nvmrc
set "RUNTIME=%CD%\work\runtime\node_modules"
set "NODE_EXE=%RUNTIME%\node-win-x64\bin\node.exe"
set "NPM_CLI=%RUNTIME%\npm\bin\npm-cli.js"
if /i "%~1"=="setup" (
    call npm.cmd install --prefix work\runtime --no-save --ignore-scripts --no-audit --no-fund node-win-x64@%NODE_VERSION% npm@10.9.4
    if errorlevel 1 exit /b 1
)
if not exist "%NODE_EXE%" goto missing
if not exist "%NPM_CLI%" goto missing
set "PATH=%RUNTIME%\node-win-x64\bin;%RUNTIME%\.bin;%PATH%"
"%NODE_EXE%" -e "const e=require('./package.json').engines; console.log('Node',process.versions.node,'npm',require('./work/runtime/node_modules/npm/package.json').version); if(process.versions.node!==e.node || require('./work/runtime/node_modules/npm/package.json').version!==e.npm) process.exit(1)"
if errorlevel 1 goto missing
if /i "%~1"=="start" if not defined HOST set "HOST=127.0.0.1"
"%NODE_EXE%" "%NPM_CLI%" run "%~1"
exit /b %errorlevel%
:missing
echo Run .\dev.cmd setup with Node.js and npm installed on Windows x64.
exit /b 1
