@echo off
cd /d "%~dp0"
set "ZEPHYR_DIST_DIR=%~dp0trash\dist"
set "ELECTRON_RUN_AS_NODE="
"%~dp0node_modules\electron\dist\electron.exe" .
