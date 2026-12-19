@echo off
cd /d "%~dp0"
"%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:winexe /platform:x64 /optimize+ /out:CameraCompanion.exe /r:System.Web.Extensions.dll /r:System.Security.dll /r:System.Net.Http.dll /r:System.Web.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll Camera.cs Identity.cs
if errorlevel 1 exit /b 1
start "" /wait CameraCompanion.exe --test
exit /b %errorlevel%
