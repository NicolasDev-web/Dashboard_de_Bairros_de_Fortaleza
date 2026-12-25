"""Etapa 18 — O que fica embaixo e em volta dos bairros no mapa: mar, rios, lagoas e avenidas principais.

Baixa do OpenStreetMap (Overpass) a linha de costa, os corpos d'água e as vias trunk/primary/motorway, emenda os
trechos, simplifica e corta no entorno da cidade. Só usa a biblioteca padrão.

    python scripts/18_mapa_base.py            # usa data/cache/osm/ se já baixou
    python scripts/18_mapa_base.py --baixar   # baixa de novo

Saída: web/public/dados/mapa_base.json
"""
import argparse
import json
import math
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

from saida_web import caminho, gravar

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "data/cache/osm"
SAIDA = caminho("mapa_base")
CAIXA = "-3.93,-38.70,-3.66,-38.36"  # sul, oeste, norte, leste
AREA = (-38.70, -3.93, -38.36, -3.66)
OVERPASS = "https://overpass-api.de/api/interpreter"
AGUA = '[natural=water][water~"lagoon|lake|river|reservoir"]'
CONSULTAS = {
    "costa": f"(way[natural=coastline]({CAIXA});way{AGUA}({CAIXA});relation{AGUA}({CAIXA}););out geom;",
    "vias": f'way[highway~"^(trunk|primary|motorway)$"]({CAIXA});out tags geom;',
}
AREA_MIN_HA = 6
KX = math.cos(math.radians(-3.79)) * 111_320
KY = 110_574

# avenidas que ganham nome no mapa, com o nome que a cidade usa
NOMES = {
    "Avenida Presidente Castelo Branco": "Leste-Oeste", "Avenida Bezerra de Menezes": "Bezerra de Menezes",
    "Avenida Washington Soares": "Washington Soares", "Avenida Santos Dumont": "Santos Dumont",
    "Avenida General Osório de Paiva": "Osório de Paiva", "Avenida Godofredo Maciel": "Godofredo Maciel",
    "Avenida Presidente Costa e Silva": "Perimetral", "Avenida Almirante Henrique Sabóia": "Via Expressa",
    "Avenida Senador Carlos Jereissati": "Carlos Jereissati", "Avenida Mister Hull": "Mister Hull",
    "Avenida Dioguinho": "Dioguinho", "Avenida Senador Fernandes Távora": "Fernandes Távora",
    "Avenida Barão de Studart": "Barão de Studart", "Avenida 13 de Maio": "13 de Maio",
    "Avenida dos Expedicionários": "Expedicionários", "Avenida Doutor Silas Munguba": "Silas Munguba",
    "Avenida Deputado Paulino Rocha": "Paulino Rocha", "Avenida Bernardo Manuel": "Bernardo Manuel",
}

Ponto = tuple[float, float]


def ler(nome: str, baixar: bool) -> list[dict]:
    arq = CACHE / f"{nome}.json"
    if baixar or not arq.exists():
        corpo = urllib.parse.urlencode({"data": f"[out:json][timeout:90];{CONSULTAS[nome]}"}).encode()
        pedido = urllib.request.Request(OVERPASS, corpo, {"User-Agent": "map-data-script/1.0"})
        with urllib.request.urlopen(pedido, timeout=120) as r:
            dados = r.read()
        json.loads(dados)  # o Overpass devolve HTML quando está cheio
        CACHE.mkdir(parents=True, exist_ok=True)
        arq.write_bytes(dados)
    return json.loads(arq.read_text(encoding="utf-8"))["elements"]


def linha(geom: list[dict]) -> list[Ponto]:
    return [(p["lon"], p["lat"]) for p in geom]


def dist(a: Ponto, b: Ponto) -> float:
    return math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY)


def comprimento(l: list[Ponto]) -> float:
    return sum(dist(a, b) for a, b in zip(l, l[1:]))


def emendar(partes: list[list[Ponto]], virar: bool = True) -> list[list[Ponto]]:
    """Junta trechos que se tocam nas pontas. virar=False respeita o sentido (na costa, a terra fica à esquerda)."""
    soltas = [list(p) for p in partes if len(p) > 1]
    prontas = []
    while soltas:
        atual = soltas.pop()
        mudou = True
        while mudou and atual[0] != atual[-1]:
            mudou = False
            for i, p in enumerate(soltas):
                if p[0] == atual[-1]:
                    atual += p[1:]
                elif p[-1] == atual[0]:
                    atual = p[:-1] + atual
                elif virar and p[-1] == atual[-1]:
                    atual += p[-2::-1]
                elif virar and p[0] == atual[0]:
                    atual = p[:0:-1] + atual
                else:
                    continue
                soltas.pop(i)
                mudou = True
                break
        prontas.append(atual)
    return prontas


def simplificar(l: list[Ponto], tol: float, escala: tuple[float, float] = (KX, KY)) -> list[Ponto]:
    """Douglas-Peucker. De fábrica recebe lon/lat com tolerância em metros; escala (1, 1) serve a pontos já no plano."""
    kx, ky = escala
    if len(l) < 3:
        return l
    manter = [False] * len(l)
    manter[0] = manter[-1] = True
    pilha = [(0, len(l) - 1)]
    if l[0] == l[-1]:  # anel: abre no ponto mais distante, senão a corda tem tamanho zero
        k = max(range(len(l)), key=lambda i: math.hypot((l[i][0] - l[0][0]) * kx, (l[i][1] - l[0][1]) * ky))
        manter[k] = True
        pilha = [(0, k), (k, len(l) - 1)]
    while pilha:
        a, b = pilha.pop()
        ax, ay = l[a][0] * kx, l[a][1] * ky
        dx, dy = l[b][0] * kx - ax, l[b][1] * ky - ay
        n = math.hypot(dx, dy) or 1
        pior, k = 0.0, -1
        for i in range(a + 1, b):
            d = abs((l[i][0] * kx - ax) * dy - (l[i][1] * ky - ay) * dx) / n
            if d > pior:
                pior, k = d, i
        if pior > tol:
            manter[k] = True
            pilha += [(a, k), (k, b)]
    return [p for p, m in zip(l, manter) if m]


def redondo(l: list[Ponto]) -> list[list[float]]:
    """[lat, lon] com 4 casas (cerca de 11 m), sem pontos repetidos; é a ordem do Leaflet."""
    r: list[list[float]] = []
    for lon, lat in l:
        p = [round(lat, 4), round(lon, 4)]
        if not r or r[-1] != p:
            r.append(p)
    return r


def area_ha(anel: list[Ponto]) -> float:
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(anel, anel[1:]))) / 2 * KX * KY / 1e4


def mar(elementos: list[dict]) -> list[Ponto]:
    costas = emendar([linha(e["geometry"]) for e in elementos if e["tags"].get("natural") == "coastline"], virar=False)
    costa = max(costas, key=comprimento)
    if costa[0][0] < costa[-1][0]:
        raise SystemExit("A linha de costa veio no sentido inesperado (deveria ir de leste para oeste).")
    print(f"costa: {len(costas)} pedaço(s), o maior com {comprimento(costa) / 1000:.0f} km")
    # fecha pelo mar aberto, bem além do que o mapa mostra
    return simplificar(costa, 12) + [(-39.2, costa[-1][1]), (-39.2, -3.2), (-37.9, -3.2), (-37.9, costa[0][1])]


def aguas(elementos: list[dict]) -> list[list[list[list[float]]]]:
    saida = []
    for e in elementos:
        if e["tags"].get("natural") != "water":
            continue
        if e["type"] == "way":
            fora, dentro = [linha(e["geometry"])], []
        else:
            grupos: dict[str, list] = {"outer": [], "inner": []}
            for m in e["members"]:
                if m.get("geometry") and m["role"] in grupos:
                    grupos[m["role"]].append(linha(m["geometry"]))
            fora, dentro = emendar(grupos["outer"]), emendar(grupos["inner"])
        fora = [a for a in fora if a[0] == a[-1] and area_ha(a) >= AREA_MIN_HA]
        dentro = [a for a in dentro if a[0] == a[-1] and area_ha(a) >= 3]
        fora = [a for a in fora if any(AREA[0] < x < AREA[2] and AREA[1] < y < AREA[3] for x, y in a)]
        if fora:  # um caminho só, com ilhas e tudo: o Leaflet preenche por paridade
            saida.append([redondo(simplificar(a, 14)) for a in fora + dentro])
    return saida


def avenidas(elementos: list[dict]) -> tuple[list, list]:
    por_nome = defaultdict(list)
    for e in elementos:
        por_nome[e["tags"].get("name")].append(linha(e["geometry"]))
    vias, rotulos = [], []
    for nome, partes in por_nome.items():
        # sem nome costuma ser alça e retorno
        linhas = [l for l in emendar(partes) if comprimento(l) > (400 if nome else 1500)]
        # as duas pistas viram uma: cai o trecho que corre colado num maior já escolhido
        escolhidas: list[list[Ponto]] = []
        for l in sorted(linhas, key=comprimento, reverse=True):
            amostra = l[:: max(1, len(l) // 12)]
            perto = sum(any(dist(p, q) < 45 for o in escolhidas for q in o) for p in amostra)
            if perto < 0.7 * len(amostra):
                escolhidas.append(l)
        vias += [redondo(simplificar(l, 18)) for l in escolhidas]
        if nome in NOMES and escolhidas:
            rotulos.append(rotulo(NOMES[nome], simplificar(escolhidas[0], 60)))
    return vias, rotulos


def rotulo(nome: str, l: list[Ponto]) -> list:
    """[nome, lat, lon, ângulo] no meio do trecho reto mais longo, sempre legível da esquerda para a direita."""
    a, b = max(zip(l, l[1:]), key=lambda s: dist(*s))
    ang = -math.degrees(math.atan2((b[1] - a[1]) * KY, (b[0] - a[0]) * KX))
    if ang > 90:
        ang -= 180
    elif ang <= -90:
        ang += 180
    return [nome, round((a[1] + b[1]) / 2, 4), round((a[0] + b[0]) / 2, 4), round(ang)]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--baixar", action="store_true", help="baixa de novo, mesmo com o cache")
    args = ap.parse_args()
    costa, vias = ler("costa", args.baixar), ler("vias", args.baixar)
    linhas, rotulos = avenidas(vias)
    dados = {"mar": redondo(mar(costa)), "agua": aguas(costa), "vias": linhas, "rotulos": rotulos}
    gravar("mapa_base", dados)
    faltam = sorted(set(NOMES.values()) - {r[0] for r in rotulos})
    print(f"{len(dados['mar'])} pontos de costa, {len(dados['agua'])} corpos d'água, {len(linhas)} trechos de via, "
          f"{len(rotulos)} nomes" + (f"; sem achar: {faltam}" if faltam else ""))
    print(f"-> {SAIDA.relative_to(ROOT)} ({SAIDA.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
