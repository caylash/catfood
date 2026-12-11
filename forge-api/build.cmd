@echo off
setlocal
pushd "%~dp0"
if exist ".toolchain\jdk8u514-b01\bin\java.exe" set "JAVA_HOME=%CD%\.toolchain\jdk8u514-b01"
set "GRADLE_USER_HOME=%CD%\.gradle-home"
call gradlew.bat --no-daemon setupDecompWorkspace build
set "RESULT=%ERRORLEVEL%"
popd
exit /b %RESULT%
