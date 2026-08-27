"""
Oneda Studio - Automated Google Sheets & Network Images Sync
Fetches real-time product data from Google Sheets, finds matching photos
in network repository, and synchronizes the dashboard.
"""

import os, sys, urllib.request, csv, io, json, shutil

SHEET_ID = "1LzVJZX4CyOxFRUqRqbfYcICpGeZEpq1Qun54QbCsEr8"
CSV_URL = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/gviz/tq?tqx=out:csv"

APP_DIR = os.path.dirname(os.path.abspath(__file__))
IMAGES_DIR = os.path.join(APP_DIR, "images")
NETWORK_IMAGES_DIR = r"\\192.168.0.6\ti\Arquivos\Imagens\Produto"
DRIVE_DIR = r"G:\Meu Drive\APP Pendencias centralizadas"
NETWORK_P_DEST = r"P:\Oneda Top Studio - Dashboard Precos"
NETWORK_S_DEST = r"S:\giovani\Oneda Top Studio - Dashboard Precos"

def sync():
    print(f"1. Baixando dados da planilha do Google Sheets (ID: {SHEET_ID})...")
    req = urllib.request.Request(CSV_URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req) as resp:
        content = resp.read().decode("utf-8")

    reader = csv.reader(io.StringIO(content))
    rows = list(reader)
    if len(rows) < 2:
        print("Erro: Planilha vazia ou ilegivel.")
        return

    header = [h.strip().upper() for h in rows[0]]
    print("   -> Cabecalho encontrado:", header)

    idx_time = next((i for i, h in enumerate(header) if "TIME" in h), 0)
    idx_tipo = next((i for i, h in enumerate(header) if "TIPO" in h), 1)
    idx_code = next((i for i, h in enumerate(header) if "CODIGO" in h or "CÓDIGO" in h), 2)
    idx_desc = next((i for i, h in enumerate(header) if "DESC" in h or "PRODUTO" in h), 3)
    idx_qtde = next((i for i, h in enumerate(header) if "QTDE" in h or "QUANT" in h or "QTD" in h), 4)
    idx_preco = next((i for i, h in enumerate(header) if "CUSTO" in h or "PRECO" in h or "PREÇO" in h), 5)
    idx_senha = next((i for i, h in enumerate(header) if "PDV" in h or "SENHA" in h or "VENDA" in h or "CLIENTE" in h), 6)

    # Build local image index
    os.makedirs(IMAGES_DIR, exist_ok=True)
    local_images = {os.path.splitext(f)[0].strip().upper(): f for f in os.listdir(IMAGES_DIR)}

    # Build network TI image index if accessible
    ti_index = {}
    if os.path.exists(NETWORK_IMAGES_DIR):
        try:
            ti_files = os.listdir(NETWORK_IMAGES_DIR)
            ti_index = {os.path.splitext(f)[0].strip().upper(): f for f in ti_files}
            print(f"   -> Encontradas {len(ti_index)} fotos no repositorio da rede ({NETWORK_IMAGES_DIR})")
        except Exception as e:
            print(f"   -> Aviso: Nao foi possivel ler a pasta da rede TI: {e}")

    products = []
    id_counter = 1
    new_images_copied = 0
    image_map = {}

    for r in rows[1:]:
        if len(r) <= idx_code or not r[idx_code].strip():
            continue

        time_val = r[idx_time].strip() if len(r) > idx_time else "T54 - KIDS"
        tipo_val = r[idx_tipo].strip() if len(r) > idx_tipo else "TOP"
        code_raw = r[idx_code].strip()
        desc_raw = r[idx_desc].strip() if len(r) > idx_desc else "PRODUTO"

        qtde_str = r[idx_qtde].replace(".", "").replace(",", ".").strip() if len(r) > idx_qtde else "0"
        qtde = int(float(qtde_str)) if qtde_str else 0

        preco_str = r[idx_preco].replace(".", "").replace(",", ".").strip() if len(r) > idx_preco else "0"
        preco = float(preco_str) if preco_str else 0.0

        senha_str = r[idx_senha].replace(".", "").replace(",", ".").strip() if len(r) > idx_senha else "0"
        senha = float(senha_str) if senha_str else 0.0

        base_code = code_raw.rstrip("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz").strip()

        # Check Category
        category = tipo_val.upper() or "TOP CURTO"
        desc_u = desc_raw.upper()
        if "SHORTS" in desc_u: category = "SHORTS"
        elif "CALÇA" in desc_u or "CALCA" in desc_u: category = "CALÇA"
        elif "KIT" in desc_u: category = "KIT"
        elif "MOLETOM" in desc_u: category = "TOP MOLETOM"
        elif "LONGO COM CAPUZ" in desc_u: category = "TOP LONGO COM CAPUZ"
        elif "LONGO" in desc_u: category = "TOP LONGO"
        elif "REGATA" in desc_u: category = "TOP REGATA"
        elif "MACHÃO" in desc_u or "MACHAO" in desc_u: category = "TOP MACHÃO COM CAPUZ"
        elif "POLIÉSTER" in desc_u or "POLIESTER" in desc_u: category = "TOP POLIÉSTER"

        # Check OP
        import re
        op_match = re.search(r"202[4-6]-[12]-[0-9]+", desc_raw)
        op_code = op_match.group(0) if op_match else ""

        markup = round(senha / preco, 2) if preco > 0 and senha > 0 else 0.0
        margin_pct = round(((senha - preco) / senha) * 100, 1) if senha > 0 else 0.0
        total_custo = round(qtde * preco, 2)
        total_venda = round(qtde * senha, 2)
        lucro_total = round(total_venda - total_custo, 2) if total_venda > 0 else 0.0

        # Match Image
        code_u = code_raw.upper()
        base_u = base_code.upper()
        img_match = local_images.get(code_u) or local_images.get(base_u)

        # If not in local images, check network TI folder and copy
        if not img_match and ti_index:
            ti_match = ti_index.get(code_u) or ti_index.get(base_u)
            if ti_match:
                src_img = os.path.join(NETWORK_IMAGES_DIR, ti_match)
                dest_img = os.path.join(IMAGES_DIR, ti_match)
                shutil.copy2(src_img, dest_img)
                local_images[code_u] = ti_match
                img_match = ti_match
                new_images_copied += 1
                if os.path.exists(DRIVE_DIR):
                    try: shutil.copy2(src_img, os.path.join(DRIVE_DIR, ti_match))
                    except: pass

        if img_match:
            image_map[code_u] = img_match
            image_map[base_u] = img_match

        image_path = f"images/{img_match}" if img_match else f"images/{code_raw}.jpg"
        has_image = bool(img_match)

        products.append({
            "id": id_counter,
            "time": time_val,
            "tipo": tipo_val,
            "code": code_raw,
            "baseCode": base_code,
            "desc": desc_raw,
            "category": category,
            "opCode": op_code,
            "qtde": qtde,
            "preco": preco,
            "senha": senha,
            "markup": markup,
            "marginPct": margin_pct,
            "totalCusto": total_custo,
            "totalVenda": total_venda,
            "lucroTotal": lucro_total,
            "image": image_path,
            "hasImage": has_image
        })
        id_counter += 1

    print(f"2. Processados {len(products)} produtos da planilha.")
    if new_images_copied > 0:
        print(f"   -> Copiadas {new_images_copied} novas fotos do servidor da rede!")

    # Save to image_map.json, products.json & data.js
    with open(os.path.join(APP_DIR, "image_map.json"), "w", encoding="utf-8") as f:
        json.dump(image_map, f, indent=2)

    with open(os.path.join(APP_DIR, "products.json"), "w", encoding="utf-8") as f:
        json.dump(products, f, indent=2, ensure_ascii=False)

    with open(os.path.join(APP_DIR, "data.js"), "w", encoding="utf-8") as f:
        f.write("const IMAGE_MAP = " + json.dumps(image_map, indent=2) + ";\n\n")
        f.write("const PRODUCTS_DATA = " + json.dumps(products, indent=2, ensure_ascii=False) + ";\n")

    # Sync to P: and S:\giovani
    files_to_copy = ["index.html", "app.js", "style.css", "data.js", "products.json", "image_map.json"]
    for dest in [NETWORK_P_DEST, NETWORK_S_DEST]:
        if os.path.exists(dest):
            for f in files_to_copy:
                shutil.copy2(os.path.join(APP_DIR, f), os.path.join(dest, f))
            print(f"3. Sincronizado com a pasta de rede: {dest}")

    print(">>> Sincronizacao concluida com sucesso!")

if __name__ == "__main__":
    sync()
