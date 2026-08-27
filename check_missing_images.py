import os, sys, urllib.request, csv, io, json, shutil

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

os.makedirs(images_dir, exist_ok=True)

# Build indices
ti_files = os.listdir(ti_path) if os.path.exists(ti_path) else []
ti_index = {os.path.splitext(f)[0].strip().upper(): f for f in ti_files}

drive_files = os.listdir(drive_path) if os.path.exists(drive_path) else []
drive_index = {os.path.splitext(f)[0].strip().upper(): f for f in drive_files}

local_files = os.listdir(images_dir)
local_index = {os.path.splitext(f)[0].strip().upper(): f for f in local_files}

print(f"Total de registros na planilha: {len(rows)-1}")

found_skus = set()
truly_missing = {}
copied_count = 0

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
    
    # 1. Check local
    img_match = local_index.get(code_u) or local_index.get(base_u)
    
    # 2. Check TI if not in local
    if not img_match and ti_index:
        img_match = ti_index.get(code_u) or ti_index.get(base_u)
        if img_match:
            src = os.path.join(ti_path, img_match)
            dest = os.path.join(images_dir, img_match)
            shutil.copy2(src, dest)
            local_index[code_u] = img_match
            copied_count += 1
            if os.path.exists(drive_path):
                shutil.copy2(src, os.path.join(drive_path, img_match))
            
    # 3. Check Drive if not in TI
    if not img_match and drive_index:
        img_match = drive_index.get(code_u) or drive_index.get(base_u)
        if img_match:
            src = os.path.join(drive_path, img_match)
            dest = os.path.join(images_dir, img_match)
            shutil.copy2(src, dest)
            local_index[code_u] = img_match
            copied_count += 1

    if img_match:
        found_skus.add(code)
    else:
        if code not in truly_missing:
            truly_missing[code] = {
                'time': time_val,
                'tipo': tipo_val,
                'code': code,
                'baseCode': base_code,
                'desc': desc,
                'qtde_total': 0,
                'lotes_count': 0,
                'precos': set(),
                'senhas': set(),
                'rows': []
            }
        truly_missing[code]['qtde_total'] += qtde
        truly_missing[code]['lotes_count'] += 1
        if preco > 0: truly_missing[code]['precos'].add(preco)
        if senha > 0: truly_missing[code]['senhas'].add(senha)
        truly_missing[code]['rows'].append(i)

print(f"Novas fotos copiadas para o App e Drive: {copied_count}")
print(f"SKUs unicos com foto encontrada: {len(found_skus)}")
print(f"SKUs unicos SEM foto (faltantes): {len(truly_missing)}")
total_missing_lots = sum(v['lotes_count'] for v in truly_missing.values())
total_missing_pieces = sum(v['qtde_total'] for v in truly_missing.values())
print(f"Lotes totais sem foto: {total_missing_lots}")
print(f"Pecas totais sem foto: {total_missing_pieces:,}")
print("="*90)
print(f"{'#':<3} | {'Time':<12} | {'Codigo SKU':<18} | {'Descricao':<32} | {'Qtde Total':>10} | {'Lotes':>5} | {'Custo':<15} | {'Senha':<12}")
print("-"*90)

for idx, (code, v) in enumerate(sorted(truly_missing.items(), key=lambda x: x[1]['qtde_total'], reverse=True), 1):
    precos_str = ", ".join([f"R$ {p:.2f}" for p in sorted(v['precos'])]) if v['precos'] else "-"
    senhas_str = ", ".join([f"R$ {s:.2f}" for s in sorted(v['senhas'])]) if v['senhas'] else "S/ Senha"
    print(f"{idx:<3} | {v['time']:<12} | {v['code']:<18} | {v['desc'][:32]:<32} | {v['qtde_total']:>10,d} | {v['lotes_count']:>5d} | {precos_str:<15} | {senhas_str:<12}")

