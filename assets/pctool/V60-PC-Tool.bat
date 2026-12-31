@echo off
rem V60 Toolkit for Windows. Needs adb.exe and fastboot.exe (Android platform-tools).
setlocal EnableExtensions DisableDelayedExpansion
title V60 Toolkit
cd /d "%~dp0"
set "PATH=%~dp0;%~dp0platform-tools;%PATH%"
where adb >nul 2>nul
if errorlevel 1 (
  echo adb.exe was not found. Put the platform-tools folder next to this file.
  pause
  exit /b 1
)

:menu
echo.
echo V60 Toolkit for PC, by Dark - www.lgv60.dev
echo  1  Back up the 18 partitions to this PC
echo  2  Flash a ROM ZIP (sideload)
echo  3  Flash a boot image, with a backup first
echo  4  Restart the phone
echo  5  Show connected phones
echo  0  Exit
set "C="
set /p "C=Choose: "
if "%C%"=="1" call :backup
if "%C%"=="2" call :sideload
if "%C%"=="3" call :flashboot
if "%C%"=="4" call :restart
if "%C%"=="5" adb devices -l
if "%C%"=="5" fastboot devices
if "%C%"=="0" exit /b 0
goto menu

:connect
set "STATE="
for /f "delims=" %%S in ('adb get-state 2^>nul') do set "STATE=%%S"
if "%STATE%"=="device" goto connect2
if "%STATE%"=="recovery" goto connect2
echo No phone with USB debugging was found.
exit /b 1
:connect2
set "PRE="
set "POST="
set "TMPD=/data/local/tmp"
set "ID="
for /f "delims=" %%S in ('adb shell "id -u"') do set "ID=%%S"
if "%ID%"=="0" goto connect3
set "PRE=su -c '"
set "POST='"
set "ID="
for /f "delims=" %%S in ('adb shell "su -c 'id -u'"') do set "ID=%%S"
if "%ID%"=="0" goto connect3
echo The phone did not give root. Allow root for Shell, or start a custom recovery with ADB on.
exit /b 1
:connect3
adb shell "[ -d /data/local/tmp ]"
if errorlevel 1 set "TMPD=/tmp"
adb push v60-phone.sh %TMPD%/v60-phone.sh >nul
exit /b %errorlevel%

:stamp
set "NOW="
for /f "delims=" %%S in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HH-mm-ss"') do set "NOW=%%S"
if not defined NOW set "NOW=%RANDOM%%RANDOM%"
exit /b 0

:save
rem %1 name, %2 block device, %3 size, %4 folder
set "TRY=0"
:save2
set /a TRY+=1
set "THERE="
set "HERE="
for /f "tokens=1" %%H in ('adb shell "%PRE%dd if=/dev/block/%~2 bs=1048576 2>/dev/null | sha256sum%POST%"') do set "THERE=%%H"
adb exec-out "%PRE%dd if=/dev/block/%~2 bs=1048576 2>/dev/null%POST%" > "%~4\%~1.img"
set "SIZE=0"
for %%F in ("%~4\%~1.img") do set "SIZE=%%~zF"
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%~4\%~1.img" SHA256') do if not defined HERE set "HERE=%%H"
if defined HERE set "HERE=%HERE: =%"
if not "%SIZE%"=="%~3" goto saveretry
if /i not "%HERE%"=="%THERE%" goto saveretry
>>"%~4\SHA256SUMS.txt" echo %HERE%  %~1.img
echo   saved   %~1
exit /b 0
:saveretry
if %TRY% LSS 2 goto save2
ren "%~4\%~1.img" "%~1.BAD.img"
echo   FAILED  %~1
exit /b 1

:backup
call :connect
if errorlevel 1 exit /b 1
call :stamp
set "DIR=V60_%NOW%"
mkdir "%DIR%"
set "BAD="
adb shell "%PRE%sh %TMPD%/v60-phone.sh list%POST%" > "%DIR%\list.txt"
for /f "usebackq tokens=1-3 delims=|" %%A in ("%DIR%\list.txt") do (
  if "%%A"=="missing" (echo   not on this phone: %%B) else (call :save "%%A" "%%B" "%%C" "%DIR%" || set "BAD=1")
)
if defined BAD (echo Some partitions failed. Do not rely on this backup for them.) else (echo Backup finished.)
echo Folder: %CD%\%DIR%
echo Keep it private: it holds this phone's IMEI data.
exit /b 0

:restart
echo  1 System   2 Recovery   3 Sideload   4 Bootloader (fastboot)   5 Fastbootd
set "R="
set /p "R=Choose: "
if "%R%"=="1" adb reboot
if "%R%"=="2" adb reboot recovery
if "%R%"=="3" adb reboot sideload
if "%R%"=="4" adb reboot bootloader
if "%R%"=="5" adb reboot fastboot
exit /b 0

:sideload
set "F="
set /p "F=ROM ZIP file (drag it here): "
if defined F set "F=%F:"=%"
if not exist "%F%" (
  echo File not found.
  exit /b 1
)
set "STATE="
for /f "delims=" %%S in ('adb get-state 2^>nul') do set "STATE=%%S"
if "%STATE%"=="sideload" goto sideload2
echo Restarting to sideload. If the phone stops at the recovery menu, choose Apply update, then Apply from ADB.
adb reboot sideload 2>nul
adb wait-for-sideload
:sideload2
adb sideload "%F%"
exit /b 0

:flashboot
set "F="
set /p "F=boot.img file (drag it here): "
if defined F set "F=%F:"=%"
if not exist "%F%" (
  echo File not found.
  exit /b 1
)
set "MAGIC="
set /p MAGIC=<"%F%"
if not "%MAGIC:~0,8%"=="ANDROID!" (
  echo This is not an Android boot image.
  exit /b 1
)
call :connect
if errorlevel 1 goto noback
set "SLOT="
for /f "delims=" %%S in ('adb shell "getprop ro.boot.slot_suffix"') do set "SLOT=%%S"
set "PART=boot%SLOT%"
call :stamp
set "DIR=boot-backup_%NOW%"
mkdir "%DIR%"
set "DEV="
for /f "tokens=1-3 delims=|" %%A in ('adb shell "%PRE%sh %TMPD%/v60-phone.sh one %PART%%POST%"') do (
  set "DEV=%%B"
  set "LEN=%%C"
)
if not defined DEV goto backfailed
call :save "%PART%" "%DEV%" "%LEN%" "%DIR%"
if errorlevel 1 goto backfailed
echo Old %PART% saved in %CD%\%DIR%
adb reboot bootloader
goto doflash
:backfailed
echo The backup failed, so nothing was flashed.
exit /b 1
:noback
set "Y="
set /p "Y=No backup is possible now. Flash without one? Type yes: "
if /i not "%Y%"=="yes" exit /b 1
set "SLOT="
for /f "tokens=2" %%S in ('fastboot getvar current-slot 2^>^&1 ^| findstr /b "current-slot"') do set "SLOT=%%S"
set "PART=boot"
if defined SLOT set "PART=boot_%SLOT:_=%"
:doflash
echo Waiting for fastboot...
fastboot flash %PART% "%F%"
if errorlevel 1 exit /b 1
fastboot reboot
exit /b 0
