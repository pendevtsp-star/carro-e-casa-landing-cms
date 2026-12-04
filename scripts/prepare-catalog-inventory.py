"""Convert the P7 inventory CSV to an import JSON. The source CSV stays private."""

import argparse
import csv
import hashlib
import json
import re
import unicodedata
from collections import Counter
from decimal import Decimal
from pathlib import Path

HEADER = ["Class.Fiscal", "Discriminação", "UN", "Quantidade", "Unitário", "Total"]
# Rules run from specific items to broader families.
CATEGORIES = [
    ("Expositores e material de loja", r"\b(display\w*|expositor\w*|amostra gratis|brinde\w*|gondola|mostruario|banner|cartaz|necessaire carro e casa|suporte para bobina)\b"),
    ("Iluminação e elétrica", r"\b(lampadas?|fusivel|fusiveis|led|reles?|chicote|farol|soquete|buzina|cabo auxiliar|cabos de transf|pilha alcalina|fio 1x2|lanterna|terminal de encaixe)\b"),
    ("Som, segurança e acessórios", r"\b(camera|sensor|alarme|multimidia|antena|capa protetora|cadeado|estacionamento|carregador|transmissor|faixa refletiva|cabo av rca|cabo y rca|tapete\w* universal)\b"),
    ("EPI e uso profissional", r"^(luvas?|respirador|mascara|oculos|avental|protetor auricular|macacao)\b(?!.*\b(microfibra|lavagem|chenille)\b)"),
    ("Panos, escovas e aplicadores", r"^(?:jogo \d+ |kit \d+ )?(pinc\w+|escova\w*|espuma aplicadora|aplicador\w*|pano\w*|toalha\w*|flanela\w*|esponja\w*|luva\w*)\b"),
    ("Polimento e abrasivos", r"\b(boina\w*|politriz\w*|lixa\w*|compound|polidor\w*|polimento|menzerna|revelador de holograma|power cut|one step|disco de corte|disco velcrado|espuma preta soft pad)\b"),
    ("Pulverização e lavagem à pressão", r"\b(pulverizador\w*|canhao|engate\w*|lavadora\w*|pistola|bico\w*|sgt ?990[56]|snow foam|bomba manual|balde\w*|niple\w*|mangueira\w*|separador de particulas|mola da alavanca)\b(?!.*\b(spray wax|carnauba|lava auto)\b)"),
    ("Ferramentas e fixação", r"^(chave\w*|abracadeira\w*|alicate\w*|martelo\w*|soquete\w*|torquimetro|parafuso\w*|porca\w*|rebite\w*|broca\w*|adaptador\w*|jogo de chave\w*|estilete\w*|trena|cabo de aco|carrinho detailer\w*|painel gaveteiro)\b"),
    ("Fitas, colas e selantes", r"^(fita\w*|cola\w*|adesivo\w*|silicone acetic\w*|vedante\w*|trava rosca|selante pu|araldite|filme mascaramento|rolo adesivo|tinta spray|tira kola)\b"),
    ("Motor e manutenção", r"\b(aditivo\w*|liqui moly|radiador|radiator|oleo|lubrificante\w*|desengripante|graxa|limpa tbi|limpa contato|descarbonizante|rolamento\w*|filtro\w*|adblue|agua desmineralizada|perm(a|e)tex|wynns|wynn s|valvula|junta o ring|freio\w*|chain lub|condicionador de metais|atf|flushing|diesel|revisao sk|modelo pulsador|modulo pulsador|injetor\w*|transfluido|protetor organic)\b"),
    ("Vidros e visibilidade", r"\b(glazy|prizm|vidry|water off|limpa vidros|palheta\w*|v glass|limpador de para brisa)\b"),
    ("Aromas e limpeza da casa", r"\b(areon|aroma\w*|odoriz\w*|coala|sanitizante|bactericida|bac peroxy|desinfetante|lava roupa|sabonete|limpa piso|limpa inox|alcool em gel|gerador de ozonio)\b"),
    ("Pneus, rodas e plásticos", r"\b(pneu\w*|pretinho|rodas|revox|delet|shiny|darker|restaurax|rejuvex|ecoblack|power tire|renova plasticos|protegel|v plastic|durax|pulviflex)\b"),
    ("Ceras, proteção e acabamento", r"\b(cera\w*|carnauba|wax|gladius|selante|vitrificador\w*|ceramic coating|fusion coat|sinergy paint|sio2 pro|v energy|verniz de motor|motor shine|silicone|nasiol)\b"),
    ("Estofados e interior", r"\b(couro|hidracouro|higicouro|carpete\w*|carp20|estofado\w*|sintra|intense|extractus|v leather|alcantara|impermeabilizante|water guard|ecotextil|pro imper|bobina capa plastica|tapete de papel)\b"),
    ("Embalagens e medidores", r"^(becker|copo medidor|funil|garrafa|proveta|tampa rosca)\b"),
    ("Limpeza automotiva", r"\b(lava|limpa\w*|shampoo|detergente\w*|desengraxa\w*|desincrusta\w*|v floc|v mol|v eco|izer|strike|acidus|alumax|xtreme mol|multilimpador|remox|removex|multi ecco|prot (?:sh|ativ|sol|multi|max)|descontamina\w*|snow wash|impact|lotus|off rust|revert eliminador de ferrugem|aspirador)\b"),
]
NCM_CATEGORIES = {
    "3402": "Limpeza automotiva", "3405": "Ceras, proteção e acabamento",
    "8204": "Ferramentas e fixação", "8205": "Ferramentas e fixação",
    "8424": "Pulverização e lavagem à pressão", "6307": "Panos, escovas e aplicadores",
    "9603": "Panos, escovas e aplicadores", "6805": "Polimento e abrasivos",
    "3307": "Aromas e limpeza da casa", "3506": "Fitas, colas e selantes",
    "8536": "Iluminação e elétrica", "8539": "Iluminação e elétrica",
}
UNITS = {
    **dict.fromkeys(["UN", "UNID", "UNI", "UND"], "Unidade"),
    **dict.fromkeys(["PC", "PEC"], "Peça"),
    "LT": "Litro", "PR": "Par", "PT": "Pacote", "FR": "Frasco",
    "JG": "Jogo", "PA": "Par", "KIT": "Kit", "BB": "Bombona", "GALAO": "Galão", "LATA": "Lata",
}


def normalize(value):
    return "".join(c for c in unicodedata.normalize("NFD", value.casefold()) if not unicodedata.combining(c))


def decimal_pt(value, places):
    if not re.fullmatch(rf"(?:0|[1-9]\d*|[1-9]\d{{0,2}}(?:\.\d{{3}})+),\d{{{places}}}", value):
        raise ValueError(f"Número em formato inválido: {value}")
    return Decimal(value.replace(".", "").replace(",", "."))


def category_for(name, ncm):
    words = re.sub(r"[^a-z0-9]+", " ", normalize(name)).strip()
    for category, pattern in CATEGORIES:
        if re.search(pattern, words):
            return category
    return NCM_CATEGORIES.get(ncm[:4], "Sem categoria")


def prepare(source, references):
    content = source.read_bytes()
    try:
        decoded = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = content.decode("cp1252")
    rows = list(csv.reader(decoded.splitlines(keepends=True), delimiter=";", strict=True))
    body = rows[rows.index(HEADER) + 1:]
    products = []
    codes = set()
    total = Decimal(0)
    expected_total = None
    matched_references = set()

    for row in list(filter(None, body)):
        if row[0] == "Valor Total" and len(row) == 6 and expected_total is None:
            expected_total = decimal_pt(row[5], 2)
            continue
        if expected_total is not None or len(row) != 6 or not re.fullmatch(r"\d{4}\.\d{2}\.\d{2}", row[0]):
            raise ValueError(f"Linha inesperada no inventário: {row!r}")
        ncm, raw_name, unit, raw_quantity, raw_price, raw_total = row
        name = " ".join(raw_name.split())
        quantity = decimal_pt(raw_quantity, 3)
        price = decimal_pt(raw_price, 2)
        line_total = decimal_pt(raw_total, 2)
        if not name or unit not in UNITS or price <= 0 or quantity % 1 or quantity * price != line_total:
            raise ValueError(f"Item precisa de revisão: {row!r}")

        key = f"{ncm}|{normalize(name)}|{unit}"
        code = "INV-" + hashlib.sha256(key.encode("utf-8")).hexdigest()[:16].upper()
        if code in codes:
            raise ValueError(f"Identidade repetida: {name}")
        codes.add(code)
        name_base = re.sub(r"[^a-z0-9]+", "-", normalize(name)).strip("-")[:60].rstrip("-")
        category = category_for(name, ncm)
        reference = references.get(name)
        if reference:
            matched_references.add(name)
        products.append({
            "code": code,
            "slug": f"{name_base or 'produto'}-{code.lower()}",
            "name": name,
            "category": category,
            "summary": "",
            "description": "",
            "inventoryQuantity": int(quantity),
            "price": int(price * 100),
            **(reference or {}),
        })
        total += line_total

    if not products or total != expected_total:
        raise ValueError("O total calculado diverge do total do inventário.")
    if references.keys() - matched_references:
        raise ValueError(f"Referências sem produto correspondente: {sorted(references.keys() - matched_references)}")
    return products


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("json", type=Path)
    parser.add_argument("--references", type=Path, help="JSON com referências revisadas, por nome completo normalizado")
    args = parser.parse_args()
    references = json.loads(args.references.read_text(encoding="utf-8-sig")) if args.references else {}
    products = prepare(args.csv, references)
    args.json.write_text(json.dumps(products, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"products": len(products), "categories": Counter(p["category"] for p in products)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
