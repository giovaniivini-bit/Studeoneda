@echo off
chcp 65001 > nul
title Oneda Studio - Sincronizador de Fotos e Nuvem
echo ============================================================
echo      ONEDA STUDIO - ATUALIZADOR DE FOTOS E NUVEM
echo ============================================================
echo.

cd /d "C:\Users\estilo08\Documents\ANTIGRAVITY\APPs\oneda-top-dashboard"

echo [1/3] Buscando novas fotos na rede TI e atualizando dados da planilha...
python sync_sheet.py
echo.

echo [2/3] Enviando atualizacoes para o GitHub...
git add .
git commit -m "update: Atualizacao automatica de fotos e produtos"
git push origin main
echo.

echo [3/3] Atualizando o servidor VPS na Nuvem (top.136-248-111-213.sslip.io)...
cd /d "C:\Users\estilo08\Documents\ANTIGRAVITY\APPs"
python deploy_vps.py
echo.

echo ============================================================
echo   ATUALIZACAO CONCLUIDA COM SUCESSO!
echo   O site online ja esta com todas as novas fotos!
echo ============================================================
echo.
pause
