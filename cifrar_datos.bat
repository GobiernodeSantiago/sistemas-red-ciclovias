@echo off
rem Cifra los datos de actores y participación (data/cifrado.js) antes de subir cambios a GitHub.
cd /d "%~dp0"
python procesamiento\cifrar_datos.py
pause
