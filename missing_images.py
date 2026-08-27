import os, json

app_dir = r'c:\Users\estilo08\Documents\ANTIGRAVITY\APPs\oneda-top-dashboard'
with open(os.path.join(app_dir, 'products.json'), encoding='utf-8') as f:
    products = json.load(f)

missing = [p for p in products if not p['hasImage']]

grouped = {}
for p in missing:
    code = p['code']
    if code not in grouped:
        grouped[code] = {
            'code': code,
            'desc': p['desc'],
            'category': p['category'],
            'qtde_total': 0,
            'lots_count': 0,
            'precos': set(),
            'senhas': set(),
            'ops': []
        }
    grouped[code]['qtde_total'] += p['qtde']
    grouped[code]['lots_count'] += 1
    if p['preco'] > 0: grouped[code]['precos'].add(p['preco'])
    if p['senha'] > 0: grouped[code]['senhas'].add(p['senha'])
    if p['opCode']: grouped[code]['ops'].append(p['opCode'])

print(f"Total de registros/lotes sem foto: {len(missing)} de {len(products)}")
print(f"Total de modelos (SKUs unicos) sem foto: {len(grouped)}")
print("="*90)
for k, v in sorted(grouped.items(), key=lambda x: x[1]['qtde_total'], reverse=True):
    precos_str = ", ".join([f"R$ {pr:.2f}" for pr in sorted(v['precos'])])
    senhas_str = ", ".join([f"R$ {sn:.2f}" for sn in sorted(v['senhas'])]) if v['senhas'] else "A definir"
    ops_str = ", ".join(sorted(set(v['ops']))) if v['ops'] else "-"
    print(f"{v['code']:<18} | {v['category']:<12} | Qtde: {v['qtde_total']:>7,.0f} | Lotes: {v['lots_count']:>2} | Custo: {precos_str:<18} | Senha: {senhas_str:<20} | OP: {ops_str}")
