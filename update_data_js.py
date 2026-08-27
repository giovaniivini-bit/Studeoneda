import os, json, shutil

app_dir = r'c:\Users\estilo08\Documents\ANTIGRAVITY\APPs\oneda-top-dashboard'
with open(os.path.join(app_dir, 'products.json'), encoding='utf-8') as f:
    products = json.load(f)

with open(os.path.join(app_dir, 'image_map.json'), encoding='utf-8') as f:
    image_map = json.load(f)

for p in products:
    code_u = p['code'].upper()
    base_u = p['baseCode'].upper()
    img_file = image_map.get(code_u) or image_map.get(base_u) or (p['code'] + '.jpg')
    p['image'] = f'images/{img_file}'
    p['hasImage'] = bool(image_map.get(code_u) or image_map.get(base_u))

with open(os.path.join(app_dir, 'products.json'), 'w', encoding='utf-8') as f:
    json.dump(products, f, indent=2, ensure_ascii=False)

with open(os.path.join(app_dir, 'data.js'), 'w', encoding='utf-8') as f:
    f.write('const IMAGE_MAP = ' + json.dumps(image_map, indent=2) + ';\n\n')
    f.write('const PRODUCTS_DATA = ' + json.dumps(products, indent=2, ensure_ascii=False) + ';\n')

for dest in [r'P:\Oneda Top Studio - Dashboard Precos', r'S:\giovani\Oneda Top Studio - Dashboard Precos']:
    if os.path.exists(dest):
        shutil.copy2(os.path.join(app_dir, 'data.js'), os.path.join(dest, 'data.js'))
        shutil.copy2(os.path.join(app_dir, 'products.json'), os.path.join(dest, 'products.json'))

print('data.js and products.json updated and synced!')
