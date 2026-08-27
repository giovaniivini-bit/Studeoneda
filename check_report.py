import os, sys, urllib.request, csv, io, json

sheet_id = '1LzVJZX4CyOxFRUqRqbfYcICpGeZEpq1Qun54QbCsEr8'
url = f'https://docs.google.com/spreadsheets/d/{sheet_id}/gviz/tq?tqx=out:csv'

req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
with urllib.request.urlopen(req) as resp:
    content = resp.read().decode('utf-8')

reader = csv.reader(io.StringIO(content))
rows = list(reader)
header = [h.strip().upper() for h in rows[0]]

idx_time = header.index('TIME') if 'TIME' in header else 0
idx_tipo = header.index('TIPO') if 'TIPO' in header else 1
idx_code = header.index('CODIGO') if 'CODIGO' in header else 2
idx_desc = header.index('DESCRICAO') if 'DESCRICAO' in header else 3
idx_qtde = header.index('QTDE') if 'QTDE' in header else 4
idx_preco = header.index('PRECO') if 'PRECO' in header else 5
idx_senha = header.index('SENHA') if 'SENHA' in header else 6

app_dir = r'c:\Users\estilo08\Documents\ANTIGRAVITY\APPs\oneda-top-dashboard'
images_dir = os.path.join(app_dir, 'images')
ti_path = r'\\192.168.0.6\ti\Arquivos\Imagens\Produto'
drive_path = r'G:\Meu Drive\APP Pendencias centralizadas'

ti_files = os.listdir(ti_path) if os.path.exists(ti_path) else []
ti_index = {os.path.splitext(f)[0].strip().upper(): f for f in ti_files}

drive_files = os.listdir(drive_path) if os.path.exists(drive_path) else []
drive_index = {os.path.splitext(f)[0].strip().upper(): f for f in drive_files}

local_files = os.listdir(images_dir)
local_index = {os.path.splitext(f)[0].strip().upper(): f for f in local_files}

found_skus = set()
missing_skus = {}

for i, r in enumerate(rows[1:], 1):
    if len(r) <= idx_code or not r[idx_code].strip(): continue
    time_val = r[idx_time].strip() if len(r) > idx_time else ''
    tipo_val = r[idx_tipo].strip() if len(r) > idx_tipo else ''
    code = r[idx_code].strip()
    desc = r[idx_desc].strip() if len(r) > idx_desc else ''
    qtde_s = r[idx_qtde].replace('.', '').replace(',', '.').strip() if len(r) > idx_qtde else '0'
    qtde = int(float(qtde_s)) if qtde_s else 0
    preco_s = r[idx_preco].replace('.', '').replace(',', '.').strip() if len(r) > idx_preco else '0'
    preco = float(preco_s) if preco_s else 0.0
    senha_s = r[idx_senha].replace('.', '').replace(',', '.').strip() if len(r) > idx_senha else '0'
    senha = float(senha_s) if senha_s else 0.0

    base_code = code.rstrip('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz').strip()
    code_u = code.upper()
    base_u = base_code.upper()

    img = local_index.get(code_u) or local_index.get(base_u) or ti_index.get(code_u) or ti_index.get(base_u) or drive_index.get(code_u) or drive_index.get(base_u)

    if img:
        found_skus.add(code)
    else:
        if code not in missing_skus:
            missing_skus[code] = {
                'time': time_val,
                'tipo': tipo_val,
                'code': code,
                'desc': desc,
                'qtde': 0,
                'lots': 0,
                'precos': set(),
                'senhas': set()
            }
        missing_skus[code]['qtde'] += qtde
        missing_skus[code]['lots'] += 1
        if preco > 0: missing_skus[code]['precos'].add(preco)
        if senha > 0: missing_skus[code]['senhas'].add(senha)

total_lots = sum(v['lots'] for v in missing_skus.values())
total_qtde = sum(v['qtde'] for v in missing_skus.values())

print(f"TOTAL_ROWS: {len(rows)-1}")
print(f"FOUND_SKUS_COUNT: {len(found_skus)}")
print(f"MISSING_SKUS_COUNT: {len(missing_skus)}")
print(f"TOTAL_MISSING_LOTS: {total_lots}")
print(f"TOTAL_MISSING_PIECES: {total_qtde}")
print("="*100)

for idx, (c, v) in enumerate(sorted(missing_skus.items(), key=lambda x: x[1]['qtde'], reverse=True), 1):
    pr = ", ".join([f"R$ {p:.2f}" for p in sorted(v['precos'])]) if v['precos'] else "-"
    sn = ", ".join([f"R$ {s:.2f}" for s in sorted(v['senhas'])]) if v['senhas'] else "S/ Senha"
    print(f"{idx:02d} | {v['time']} | {v['tipo']} | {c} | {v['desc']} | Qtde: {v['qtde']:,} | Lotes: {v['lots']} | Custo: {pr} | Senha: {sn}")
