import os
import subprocess

desktop = os.path.join(os.environ['USERPROFILE'], 'Desktop')

# 1. Shortcut .url file for Network P: drive
url_p = os.path.join(desktop, 'Oneda Top Studio - Dashboard Precos.url')
with open(url_p, 'w', encoding='utf-8') as f:
    f.write('[InternetShortcut]\n')
    f.write('URL=file:///P:/Oneda%20Top%20Studio%20-%20Dashboard%20Precos/index.html\n')
    f.write('IconIndex=0\n')
    f.write('IconFile=C:\\Windows\\System32\\shell32.dll\n')

# 2. Shortcut .url for localhost
url_web = os.path.join(desktop, 'Oneda Top Studio - Web.url')
with open(url_web, 'w', encoding='utf-8') as f:
    f.write('[InternetShortcut]\n')
    f.write('URL=http://localhost:8086\n')
    f.write('IconIndex=13\n')
    f.write('IconFile=C:\\Windows\\System32\\shell32.dll\n')

# 3. Create .lnk Windows Shortcut for Network P: drive
ps_content = f"""
$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut('{desktop}\\Oneda Top Studio - Dashboard Precos.lnk')
$sc.TargetPath = 'P:\\Oneda Top Studio - Dashboard Precos\\index.html'
$sc.WorkingDirectory = 'P:\\Oneda Top Studio - Dashboard Precos'
$sc.Description = 'Oneda Top Studio - Dashboard de Precos e Fichas'
$sc.Save()

$sc2 = $wsh.CreateShortcut('{desktop}\\Oneda Top Studio - Local.lnk')
$sc2.TargetPath = 'c:\\Users\\estilo08\\Documents\\ANTIGRAVITY\\APPs\\oneda-top-dashboard\\index.html'
$sc2.WorkingDirectory = 'c:\\Users\\estilo08\\Documents\\ANTIGRAVITY\\APPs\\oneda-top-dashboard'
$sc2.Save()
"""

ps_temp = os.path.join(os.environ['TEMP'], 'gen_shortcuts.ps1')
with open(ps_temp, 'w', encoding='utf-8') as f:
    f.write(ps_content)

subprocess.run(['powershell', '-ExecutionPolicy', 'Bypass', '-File', ps_temp], check=True)

print("Atalhos criados com sucesso na Área de Trabalho:")
for f in os.listdir(desktop):
    if 'Oneda' in f:
        print(" ->", f)
