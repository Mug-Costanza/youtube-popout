@echo off
rem Runs the pop-out from the folder "Source code" beside this file. Nothing needs to be installed.
rem   "Run from source.bat"          run it
rem   "Run from source.bat" break    the same, but wait at the first line for the inspector
rem   "Run from source.bat" test     run the unit tests instead
setlocal
title YouTube Pop-out from source
set "HERE=%~dp0"
set "POPOUT_SOURCE=%HERE%Source code\desktop"
set "POPOUT_LOG_COPY=%HERE%debug log.txt"
set "PROGRAM=%HERE%Debug program\YouTube Pop-out debug.exe"
set "RESULT=1"

if not exist "%PROGRAM%" goto noprogram
if not exist "%POPOUT_SOURCE%\debug\start.mjs" goto nosource

set "ELECTRON_RUN_AS_NODE=1"
if /i "%~1"=="test" goto test
"%PROGRAM%" "%POPOUT_SOURCE%\debug\prepare.mjs" "%HERE%Debug program\resources"
if errorlevel 1 goto end
set "ELECTRON_RUN_AS_NODE="

set "INSPECT=--inspect=127.0.0.1:9229"
if /i "%~1"=="break" set "INSPECT=--inspect-brk=127.0.0.1:9229"
echo.
echo  Main process:  open chrome://inspect (Brave: brave://inspect, Edge: edge://inspect) and click "inspect"
echo  The window:    click it, then F12 for its developer tools, F5 to load it again after a change
echo  The log:       this window, and "debug log.txt" beside this file
echo  Stop:          the pop-out's icon near the clock, Quit. Its X only hides it
echo.
echo  This uses the installed pop-out's settings, and the browser now talks to this one.
echo  Starting the installed one again puts its own files back; then reload the extension in the browser.
echo.
"%PROGRAM%" %INSPECT%
set "RESULT=%ERRORLEVEL%"
echo.
echo  The pop-out has ended (code %RESULT%).
goto end

:test
cd /d "%POPOUT_SOURCE%"
"%PROGRAM%" --test --test-force-exit "test/unit/*.test.js"
set "RESULT=%ERRORLEVEL%"
goto end

:noprogram
echo  Missing: "%PROGRAM%"
echo  The folder "Debug program" must be beside this file. If it is, an antivirus program may have removed the .exe.
goto end

:nosource
echo  Missing: "%POPOUT_SOURCE%\debug\start.mjs"
echo  The folder "Source code" must be beside this file, on the branch "windows".

:end
echo.
pause
exit /b %RESULT%
