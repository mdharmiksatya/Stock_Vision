@echo off
title StockVision — Indian Stock Market Intelligence
echo Starting StockVision server on http://127.0.0.1:8050 ...
start "" http://127.0.0.1:8050
C:\Python314\python.exe "%~dp0server.py"
pause
