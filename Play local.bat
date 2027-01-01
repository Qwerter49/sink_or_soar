@echo off
rem Plays the game from this folder in your browser, with nothing to install. docs/TESTING.md
title Sink or Soar, local game
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\local-game.ps1"
if errorlevel 1 pause
