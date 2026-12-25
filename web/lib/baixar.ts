import type { MapaBase, Maquete, Paradas, PracasMapa, RotasDoBairro, Tracados } from "./dados/tipos";

/* Arquivos grandes, baixados só quando alguém pede (web/public/dados). */
interface SobDemanda {
  paradas: Paradas; linhas_tracados: Tracados; transporte_linhas: Tracados; pracas_mapa: PracasMapa; mapa_base: MapaBase;
  [rota: `rotas/${string}`]: RotasDoBairro;
  [bairro: `maquete/${number}`]: Maquete;
}
const pedidos = new Map<string, Promise<unknown>>();

export function baixar<K extends keyof SobDemanda>(nome: K): Promise<SobDemanda[K]> {
  let p = pedidos.get(nome as string);
  if (!p) {
    p = fetch(`/dados/${nome}.json`).then((r) => {
      if (!r.ok) throw new Error(`${nome}: ${r.status}`);
      return r.json();
    });
    p.catch(() => pedidos.delete(nome as string)); // falhou: a próxima tentativa baixa de novo
    pedidos.set(nome as string, p);
  }
  return p as Promise<SobDemanda[K]>;
}
