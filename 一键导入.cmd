@echo off
setlocal
pushd "%~dp0" || exit /b 1
if exist "TVBox.exe" (
  start "" "%CD%\TVBox.exe" --import-sources
  goto :done
)
if not exist "node_modules\electron\dist\electron.exe" (
  call npm ci || goto :failed
  node node_modules\electron\install.js || goto :failed
)
if not exist "dist\index.html" (
  call npm run build || goto :failed
)
start "" "%CD%\node_modules\electron\dist\electron.exe" "%CD%" --import-sources
:done
popd
exit /b 0
:failed
echo Please check Node.js 24 and the network connection.
pause
popd
exit /b 1
