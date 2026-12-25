"""Etapa 19 — O que aparece sobre a laje de cada bairro no tour 3D: ruas, praças, mata, areia e água.

Fontes:
  - Trechos de Logradouro (Seuma), do Portal de Dados Abertos de Fortaleza: o eixo de cada trecho, com a classe da via;
  - praças do URBIFOR, já em web/public/dados/pracas_mapa.json (etapa 11);
  - OpenStreetMap: parques, mata, mangue, dunas, praia, rios e lagoas (a água usa o cache da etapa 18).

Só usa a biblioteca padrão. As coordenadas saem em 1/4000 da maior extensão do bairro, a partir do centro, com x para
leste e y para o sul: a mesma projeção de web/lib/tour/forma.ts, para a página só multiplicar.

    python scripts/19_maquete.py            # usa data/cache/ se já baixou
    python scripts/19_maquete.py --baixar   # baixa de novo

Saída: web/public/dados/maquete/<id>.json
"""
import argparse
import csv
import importlib
import json
import math
import re
import urllib.parse
import urllib.request
from collections import defaultdict

from saida_web import SOB_DEMANDA, caminho, gravar_maquete

base = importlib.import_module("18_mapa_base")
Ponto = tuple[float, float]
TRECHOS = base.ROOT / "data/cache/amc/trechos.csv"  # o mesmo arquivo da etapa 14
URL_TRECHOS = ("https://dados.fortaleza.ce.gov.br/dataset/81c6b77f-60fd-4591-a013-bf328daa31ef/resource/"
               "e329b528-d24f-46e7-ab03-be6f41ec98a7/download/trechos-de-logradouros.csv")
C = base.CAIXA
AREAS = f'nwr[leisure~"^(park|garden)$"]({C});nwr[natural~"^(wood|wetland|beach|sand|dune|scrub)$"]({C});nwr[landuse=forest]({C});'
base.CONSULTAS["verde"] = f"({AREAS});out geom;"
GRADE = 4000
CLASSES = {"Expressa": "e", "Arterial I": "a", "Arterial II": "a", "Coletora": "c"}  # o resto é rua local
TIPOS = {"wood": "mata", "forest": "mata", "wetland": "mangue", "scrub": "mato", "park": "parque", "garden": "parque",
         "beach": "areia", "sand": "areia", "dune": "areia"}


def utm_para_lonlat(e: float, n: float) -> Ponto:
    """SIRGAS 2000 / UTM 24S (EPSG:31984) para graus."""
    a, f, k0 = 6378137.0, 1 / 298.257222101, 0.9996
    e2 = f * (2 - f)
    ep2, e1 = e2 / (1 - e2), (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    mu = (n - 1e7) / k0 / (a * (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256))
    p = (mu + (3 * e1 / 2 - 27 * e1**3 / 32) * math.sin(2 * mu) + (21 * e1**2 / 16 - 55 * e1**4 / 32) * math.sin(4 * mu)
         + 151 * e1**3 / 96 * math.sin(6 * mu))
    s, c, t = math.sin(p), math.cos(p), math.tan(p) ** 2
    cc, v = ep2 * c * c, a / math.sqrt(1 - e2 * s * s)
    r, d = a * (1 - e2) / (1 - e2 * s * s) ** 1.5, (e - 5e5) / (v * k0)
    lat = p - v * math.tan(p) / r * (d**2 / 2 - (5 + 3 * t + 10 * cc - 4 * cc**2 - 9 * ep2) * d**4 / 24)
    lon = (d - (1 + 2 * t + cc) * d**3 / 6) / c
    return -39 + math.degrees(lon), math.degrees(lat)


def dentro(x: float, y: float, anel: list[Ponto]) -> bool:
    d = False
    for (xi, yi), (xj, yj) in zip(anel, [anel[-1], *anel]):
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            d = not d
    return d


def caixa(pts: list[Ponto]) -> tuple[float, float, float, float]:
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def longe(a, b) -> bool:
    return a[2] < b[0] or a[0] > b[2] or a[3] < b[1] or a[1] > b[3]


def recortar(anel: list[Ponto], c: tuple) -> list[Ponto]:
    """Sutherland-Hodgman contra um retângulo."""
    for eixo, lim, sinal in ((0, c[0], 1), (0, c[2], -1), (1, c[1], 1), (1, c[3], -1)):
        saida = []
        for p, q in zip([anel[-1], *anel], anel):
            dp, dq = (p[eixo] - lim) * sinal, (q[eixo] - lim) * sinal
            if (dp >= 0) != (dq >= 0):
                t = dp / (dp - dq)
                saida.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
            if dq >= 0:
                saida.append(q)
        anel = saida
        if not anel:
            break
    return anel


def area(anel: list[Ponto]) -> float:
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(anel, [*anel[1:], anel[0]]))) / 2


def ler_trechos(baixar: bool) -> list[tuple[str, str, list[Ponto]]]:
    """(classe, nome da rua, pontos em lon/lat)"""
    if baixar or not TRECHOS.exists():
        TRECHOS.parent.mkdir(parents=True, exist_ok=True)
        pedido = urllib.request.Request(URL_TRECHOS, headers={"User-Agent": "map-data-script/1.0"})
        with urllib.request.urlopen(pedido, timeout=300) as r:
            TRECHOS.write_bytes(r.read())
    saida = []
    with TRECHOS.open(encoding="utf-8", newline="") as f:
        for t in csv.DictReader(f):
            for parte in re.findall(r"\(([^()]+)\)", t["the_geom"]):
                pts = [utm_para_lonlat(*map(float, p.split()[:2])) for p in parte.split(",")]
                saida.append((CLASSES.get(t["class_viaria"], "l"), t["nome"], pts))
    return saida


def poligonos(elementos: list[dict], tipo_de) -> list[tuple[str, list[list[Ponto]]]]:
    """(tipo, anéis em lon/lat); o primeiro anel é o de fora, os demais são buracos ou outras partes"""
    saida = []
    for e in elementos:
        tipo = tipo_de(e.get("tags", {}))
        if not tipo:
            continue
        if e["type"] == "way":
            aneis = [base.linha(e["geometry"])]
        elif e["type"] == "relation":
            grupos = defaultdict(list)
            for m in e["members"]:
                if m.get("geometry"):
                    grupos[m["role"]].append(base.linha(m["geometry"]))
            aneis = base.emendar(grupos["outer"]) + base.emendar(grupos["inner"])
        else:
            continue
        aneis = [a for a in aneis if len(a) > 3 and a[0] == a[-1]]
        if aneis:
            saida.append((tipo, aneis))
    return saida


def maquete(f: dict, trechos: list, areas: list) -> dict:
    anel = [(p[0], p[1]) for p in f["geometry"]["coordinates"][0]]  # o arquivo traz altitude zero
    assert f["geometry"]["type"] == "Polygon", f["properties"]["nome"]
    x0, y0, x1, y1 = caixa(anel)
    lon0, lat0 = (x0 + x1) / 2, (y0 + y1) / 2
    kx, ky = math.cos(math.radians(lat0)) * 111_320, 110_540  # iguais aos de forma.ts
    ext = max((x1 - x0) * kx, (y1 - y0) * ky)
    k = GRADE / ext

    def plano(pts):
        return [((lon - lon0) * kx * k, -(lat - lat0) * ky * k) for lon, lat in pts]

    quadro = (x0, y0, x1, y1)
    borda = plano(anel)
    limite = caixa(borda)
    folga = 30 * k
    limite = (limite[0] - folga, limite[1] - folga, limite[2] + folga, limite[3] + folga)
    plana = lambda l: [v for p in l for v in p]

    por_rua = defaultdict(list)
    for classe, nome, pts, bb in trechos:
        if longe(bb, quadro):
            continue
        meio = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(pts, pts[1:])]
        if any(dentro(x, y, anel) for x, y in [*pts, *meio]):
            por_rua[classe, nome].append([(round(x), round(y)) for x, y in plano(pts)])
    ruas = defaultdict(list)
    for (classe, _), partes in sorted(por_rua.items()):
        for l in base.emendar(partes):
            l = base.simplificar(l, 2, (1, 1))
            if len(l) > 1:
                ruas[classe].append(plana(l))

    saida = defaultdict(list)
    for tipo, aneis, bb in areas:
        if longe(bb, quadro):
            continue
        formas = []
        for a in aneis:
            r = recortar(plano(a), limite)
            r = [(round(x), round(y)) for x, y in base.simplificar([*r, r[0]], 3, (1, 1))[:-1]] if len(r) > 2 else []
            if len(r) > 2 and area(r) > 120:
                formas.append(r)
        toca = any(dentro(x, y, borda) for r in formas for x, y in r) or any(dentro(x, y, r) for r in formas for x, y in borda[::4])
        if formas and toca:
            saida[tipo].append([plana(r) for r in formas])
    return {"ruas": dict(ruas), **saida}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--baixar", action="store_true", help="baixa de novo, mesmo com o cache")
    baixar = ap.parse_args().baixar
    trechos = [(c, n, p, caixa(p)) for c, n, p in ler_trechos(baixar)]
    osm = poligonos(base.ler("costa", baixar), lambda t: "agua" if t.get("natural") == "water" else None)
    osm += poligonos(base.ler("verde", baixar), lambda t: TIPOS.get(t.get("natural") or t.get("leisure") or t.get("landuse")))
    pracas = json.loads((SOB_DEMANDA / "pracas_mapa.json").read_text(encoding="utf-8"))["features"]
    for p in pracas:
        g = p["geometry"]
        for aneis in [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]:
            osm.append(("praca", aneis))
    areas = [(t, a, caixa([p for r in a for p in r])) for t, a in osm]
    formas = json.loads(caminho("data").read_text(encoding="utf-8"))["geojson"]["features"]
    tamanhos = []
    for f in formas:
        d = maquete(f, trechos, areas)
        arq = gravar_maquete(f["properties"]["id"], d)
        tamanhos.append((arq.stat().st_size / 1024, f["properties"]["nome"], {t: len(v) for t, v in d.items() if t != "ruas"}, sum(map(len, d["ruas"].values()))))
    tamanhos.sort()
    print(f"{len(trechos)} trechos de rua, {len(areas)} áreas -> {len(formas)} bairros, {sum(t[0] for t in tamanhos):.0f} KB ao todo")
    for t in (tamanhos[0], tamanhos[len(tamanhos) // 2], *tamanhos[-3:]):
        print(f"  {t[1]}: {t[0]:.0f} KB, {t[3]} ruas, {t[2]}")


if __name__ == "__main__":
    main()
