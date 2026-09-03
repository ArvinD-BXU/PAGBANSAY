@echo off
echo ==================================================
echo   Butuan City PWD Federation - App Launcher
echo ==================================================
echo.

REM Check if virtual environment exists
if not exist .venv\ (
    echo [ERROR] Virtual environment folder .venv not found.
    echo Please run the setup script or build the environment first.
    pause
    exit /b
)

echo [INFO] Activating Secure Box and Launching...
echo.

REM Run the app using the virtual environment python
.venv\Scripts\python launcher.py

if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] The app closed with an error code: %ERRORLEVEL%
    pause
)
