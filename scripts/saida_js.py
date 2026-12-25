"""Grava os dados do site. Todos os scripts que geram dados para a tela passam por aqui.

Enquanto os dois sites convivem, cada conjunto sai em dois formatos:
  dashboard/<nome>.js            window.NOME = {...}, lido pelo site antigo
  web/data/<nome>.json           entra no pacote da página (Next.js)
  web/public/dados/<nome>.json   baixado só quando a pessoa pede

Quando dashboard/ sair do repositório, basta apagar a parte do .js em gravar() e gravar_rotas().

    python scripts/saida_js.py     converte os .js que já existem, sem rodar o pipeline de novo
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ANTIGO = ROOT / "dashboard"
PACOTE = ROOT / "web/data"
SOB_DEMANDA = ROOT / "web/public/dados"

# nome do arquivo -> variável global no site antigo
GLOBAIS = {
    "data": "DADOS", "rotas": "ROTAS", "precos": "PRECOS", "equipamentos": "EQUIP", "pracas": "PRACAS",
    "transporte": "TRANSPORTE", "transporte_linhas": "TRANSPORTE_LINHAS", "linhas": "LINHAS",
    "linhas_tracados": "LINHAS_TRACADOS", "paradas": "PARADAS", "transito": "TRANSITO", "lentidao": "LENTIDAO",
    "seguranca": "SEGURANCA", "relatorio_viario": "RELATORIO_VIARIO",
}
PESADOS = {"transporte_linhas", "linhas_tracados", "paradas"}


def _limpo(v):
    """NaN do pandas vira null: o JavaScript aceita NaN num .js, mas não é JSON válido."""
    if isinstance(v, dict):
        return {k: _limpo(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_limpo(x) for x in v]
    return None if isinstance(v, float) and v != v else v


def _texto(dados) -> str:
    return json.dumps(_limpo(dados), ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def _escrever(arquivo: Path, texto: str) -> None:
    arquivo.parent.mkdir(parents=True, exist_ok=True)
    arquivo.write_text(texto, encoding="utf-8")


def _gravar_json(nome: str, dados) -> None:
    if nome in PESADOS:
        _escrever(SOB_DEMANDA / f"{nome}.json", _texto(dados) + "\n")
    elif nome == "pracas":  # o contorno das praças só serve à camada do mapa; os números vão com a página
        _escrever(PACOTE / "pracas.json", _texto({k: v for k, v in dados.items() if k != "geojson"}) + "\n")
        _escrever(SOB_DEMANDA / "pracas_mapa.json", _texto(dados["geojson"]) + "\n")
    else:
        _escrever(PACOTE / f"{nome}.json", _texto(dados) + "\n")


def gravar(nome: str, dados) -> Path:
    """Grava um conjunto (nome = chave de GLOBAIS) nos dois formatos e devolve o caminho do .js."""
    arquivo = ANTIGO / f"{nome}.js"
    _escrever(arquivo, f"window.{GLOBAIS[nome]} = {_texto(dados)};\n")
    _gravar_json(nome, dados)
    return arquivo


def gravar_rotas(origem: str, dados) -> None:
    """Rotas de ônibus que saem de um bairro (origem = "b12")."""
    _escrever(ANTIGO / f"transporte/o_{origem[1:]}.js",
              f"(window.ROTAS_TP = window.ROTAS_TP || {{}})[{json.dumps(origem)}] = {_texto(dados)};\n")
    _escrever(SOB_DEMANDA / f"rotas/{origem[1:]}.json", _texto(dados) + "\n")


def _ler_js(arquivo: Path):
    """O objeto gravado num .js do site antigo."""
    texto = arquivo.read_text(encoding="utf-8")
    return json.loads(re.sub(r"^\s*(window\.\w+|\(window\.ROTAS_TP[^)]*\)\[[^\]]+\])\s*=\s*", "", texto).rstrip().rstrip(";"))


def converter() -> None:
    for nome in GLOBAIS:
        _gravar_json(nome, _ler_js(ANTIGO / f"{nome}.js"))
    rotas = sorted((ANTIGO / "transporte").glob("o_*.js"))
    for arquivo in rotas:
        _escrever(SOB_DEMANDA / f"rotas/{arquivo.stem[2:]}.json", _texto(_ler_js(arquivo)) + "\n")
    print(f"{len(GLOBAIS)} conjuntos e {len(rotas)} arquivos de rota convertidos")


if __name__ == "__main__":
    converter()
