"""Grava os dados do site. Todos os scripts que geram dados para a tela passam por aqui.

  web/data/<nome>.json           entra no pacote da página (Next.js)
  web/public/dados/<nome>.json   baixado só quando a pessoa pede
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACOTE = ROOT / "web/data"
SOB_DEMANDA = ROOT / "web/public/dados"
ROTAS = SOB_DEMANDA / "rotas"
MAQUETES = SOB_DEMANDA / "maquete"

NOMES = {"data", "rotas", "precos", "equipamentos", "pracas", "transporte", "transporte_linhas", "linhas",
         "linhas_tracados", "paradas", "transito", "lentidao", "seguranca", "relatorio_viario", "mapa_base"}
PESADOS = {"transporte_linhas", "linhas_tracados", "paradas", "mapa_base"}


def _limpo(v):
    """NaN do pandas vira null: não existe NaN em JSON."""
    if isinstance(v, dict):
        return {k: _limpo(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_limpo(x) for x in v]
    return None if isinstance(v, float) and v != v else v


def _escrever(arquivo: Path, dados) -> None:
    arquivo.parent.mkdir(parents=True, exist_ok=True)
    texto = json.dumps(_limpo(dados), ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    arquivo.write_text(texto + "\n", encoding="utf-8")


def caminho(nome: str) -> Path:
    """Onde fica o JSON de um conjunto."""
    if nome not in NOMES:
        raise KeyError(f"conjunto desconhecido: {nome}")
    return (SOB_DEMANDA if nome in PESADOS else PACOTE) / f"{nome}.json"


def gravar(nome: str, dados) -> Path:
    arquivo = caminho(nome)
    if nome == "pracas":  # o contorno das praças só serve à camada do mapa; os números vão com a página
        _escrever(SOB_DEMANDA / "pracas_mapa.json", dados["geojson"])
        dados = {k: v for k, v in dados.items() if k != "geojson"}
    _escrever(arquivo, dados)
    return arquivo


def caminho_rotas(origem: str) -> Path:
    """Rotas de ônibus que saem de um bairro (origem = "b12")."""
    return ROTAS / f"{origem[1:]}.json"


def gravar_rotas(origem: str, dados) -> None:
    _escrever(caminho_rotas(origem), dados)


def gravar_maquete(bairro: int, dados) -> Path:
    """O que a laje do bairro mostra no tour 3D; um arquivo por bairro, baixado ao abrir o tour."""
    arquivo = MAQUETES / f"{bairro}.json"
    _escrever(arquivo, dados)
    return arquivo
