import os, sys, urllib.request, csv, io, json

sheet_id = '1LzVJZX4CyOxFRUqRqbfYcICpGeZEpq1Qun54QbCsEr8'
url = f'https://docs.google.com/spreadsheets/d/{sheet_id}/gviz/tq?tqx=out:csv'

req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
with urllib.request.urlopen(req) as resp:
    content = resp.read().decode('utf-8')

reader = csv.reader(io.StringIO(content))
rows = list(reader)
header = [h.strip().upper() for h in rows[0]]
print('Header:', header)
print('Total rows in Sheet:', len(rows)-1)

idx_code = header.index('CODIGO') if 'CODIGO' in header else 2
idx_desc = header.index('DESCRICAO') if 'DESCRICAO' in header else 3
idx_qtde = header.index('QTDE') if 'QTDE' in header else 4
idx_preco = header.index('PRECO') if 'PRECO' in header else 5
idx_senha = header.index('SENHA') if 'SENHA' in header else 6

app_dir = r'c:\Users\estilo08\Documents\ANTIGRAVITY\APPs\oneda-top-dashboard'
images_dir = os.path.join(app_dir, 'images')
local_files = set(os.listdir(images_dir))
local_images_upper = {os.path.splitext(f)[0].strip().upper(): f for f in local_files}

ti_path = r'\\192.168.0.6\ti\Arquivos\Imagens\Produto'
ti_index = {}
if os.path.exists(ti_path):
    ti_index = {os.path.splitext(f)[0].strip().upper(): f for f in os.listdir(ti_path)}

missing_products = []
present_products = []

for i, r in enumerate(rows[1:], 1):
    if len(r) <= idx_code or not r[idx_code].strip(): continue
    code = r[idx_code].strip()
    desc = r[idx_desc].strip() if len(r) > idx_desc else ''
    qtde_s = r[idx_qtde].replace('.', '').replace(',', '.').strip() if len(r) > idx_qtde else '0'
    qtde = int(float(qtde_s)) if qtde_s else 0
    preco_s = r[idx_preco].replace('.', '').replace(',', '.').strip() if len(r) > idx_preco else '0'
    preco = float(preco_s) if preco_s else 0.0
    senha_s = r[idx_senha].replace('.', '').replace(',', '.').strip() if len(r) > idx_senha else '0'
    senha = float(senha_s) if senha_s else 0.0
    
    base_code = code.rstrip('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz').strip()
    
    # Check if local image exists
    code_u = code.upper()
    base_u = base_code.upper()
    
    match = local_images_upper.get(code_u) or local_images_upper.get(base_u)
    
    # Also check network
    ti_match = ti_index.get(code_u) or ti_index.get(base_u)
    
    item = {
        'row': i,
        'code': code,
        'baseCode': base_code,
        'desc': desc,
        'qtde': qtde,
        'preco': preco,
        'senha': senha,
        'hasLocalImage': bool(match),
        'localImageFile': match,
        'hasTIImage': bool(ti_match),
        'tiImageFile': ti_match
    }
    
    if match:
        present_products.append(item)
    else:
        missing_products.append(item)

print(f'Total de registros na planilha: {len(rows)-1}')
print(f'Com imagem local: {len(present_products)}')
print(f'SEM imagem local: {len(missing_products)}')

# Unique SKUs missing
missing_grouped = {}
for p in missing_products:
    c = p['code']
    if c not in missing_grouped:
        missing_grouped[c] = {
            'code': c,
            'desc': p['desc'],
            'totalQtde': 0,
            'lots': 0,
            'in_ti': p['hasTIImage'],
            'ti_file': p['tiImageFile']
        }
    missing_grouped[c]['totalQtde'] += p['qtde']
    missing_grouped[c]['lots'] += 1

print(f'\nTotal de SKUs unicos sem imagem: {len(missing_grouped)}')
for k, v in sorted(missing_grouped.items(), key=lambda x: x[1]['totalQtde'], reverse=True):
    print(f" - {v['code']} | {v['desc']} | Qtde: {v['totalQtde']:,} | Lotes: {v['lots']} | Tem no TI: {v['in_ti']} ({v['ti_file']})")
