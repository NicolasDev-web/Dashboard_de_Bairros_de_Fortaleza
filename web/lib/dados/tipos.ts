import type { FeatureCollection, Feature, Polygon, MultiPolygon, LineString, MultiLineString } from "geojson";

/** indicadores de um bairro (scripts/06_dados_dashboard.py) */
export interface Bairro {
  id: number; nome: string; regional: number; ais: string;
  pop_2010: number; pop_2022: number; area_km2: number; densidade_2022: number;
  renda_real_2010: number; renda_real_2022: number;
  saneamento_2010: number; saneamento_2022: number; agua_2022: number; lixo_2022: number;
  cvli: number; cvp: number; cvli_2025: number; cvp_2025: number; cvli_pond: number; n_bairros_ais: number;
  score_renda_2010: number; score_renda_2022: number; score_saneamento_2010: number; score_saneamento_2022: number;
  score_seguranca: number; indice: number; indice_socio_2010: number; indice_socio_2022: number;
  var_renda_real_pct: number; var_saneamento_pp: number; var_indice_socio: number;
}
export type FormaBairro = Feature<Polygon, Bairro>;
export interface Regional { regional: number; n_bairros: number; area_km2: number; rotulo: [number, number]; pop_2022: number }
export type Ano = "2010" | "2022";

export interface Dados {
  geojson: { type: "FeatureCollection"; features: FormaBairro[] };
  regionais: FeatureCollection<Polygon | MultiPolygon, Regional>;
  meta: { renda_log_min_max: [number, number] };
  cidade: {
    pop_2022: number; pop_2010: number; saneamento_2010: number; saneamento_2022: number;
    renda_2022_oficial: number; cvli_cidade: number; bairros_perda_renda: number;
  };
}

export interface RotaStrava { posicao: number; nome: string; comp_km: number; bairros: string[] }
export type Atividade = "run" | "ride";
export type Strava = Record<Atividade, { top: FeatureCollection<LineString | MultiLineString, RotaStrava> }> & {
  /** id do bairro -> [corrida, pedal], de 0 a 100 */
  bairros: Record<string, [number, number]>;
};

export type Quartos = "1" | "2" | "3" | "4+";
export interface Preco {
  n: number; pouco_confiavel: boolean; mediana: number; media: number; p25: number; p75: number;
  preco_mediano: number; area_mediana: number;
}
export type PrecosPorTamanho = Partial<Record<Quartos | "todos", Preco>>;
export interface Precos {
  coleta_inicio: string; coleta_fim: string; total: number; portais: Record<string, number>;
  min_amostra: { bairro: number; regional: number };
  cidade_resumo: { mediana: number; media: number };
  regionais: Record<string, PrecosPorTamanho>; bairros: Record<string, PrecosPorTamanho>;
}

export interface Pracas {
  ano: number; cidade: { n: number; area_m2: number; m2_por_morador: number };
  bairros: Record<string, { n: number; area_m2: number; m2_hab: number }>;
}
export type PracasMapa = FeatureCollection<Polygon | MultiPolygon, {
  nome: string | null; oficial: boolean; popular: string | null; bairro: number; area: number; ponto: [number, number];
}>;

/** pontos em [lat, lon] (scripts/18_mapa_base.py) */
export interface MapaBase {
  mar: [number, number][]; agua: [number, number][][][]; vias: [number, number][][];
  rotulos: [nome: string, lat: number, lon: number, angulo: number][];
}

export type Lugar = [lat: number, lon: number, nome: string | null];
export interface EquipBairro {
  saude: number; lazer: number; mobilidade: number; escolas: number; comercio: number; dist_hospital_km: number | null;
}
export interface Equipamentos { bairros: Record<string, EquipBairro>; hospitais: Lugar[]; estacoes: Lugar[] }

export type Modo = string; // "onibus", "metro", "vlt"
export interface Transporte {
  meta: {
    dia_rotulo: string; saida: string; janela_min: number; saida_rotas: string; feeds: string[];
    gtfs: { nome: string; de: string; ate: string }[]; max_min: number; rotas: boolean; rotas_entre_bairros: boolean;
  };
  /** ids de bairro ("b12") e de polo ("p_centro"), na ordem das colunas de `tempos` */
  destinos: string[];
  polos: { id: string; nome: string; bairro: number; lat: number; lon: number }[];
  pontos: Record<string, [number, number]>;
  linhas: Record<string, [curto: string, longo: string, modo: Modo, operadora: string]>;
  /** origem -> [p25, p50, p75] em minutos, um valor por destino */
  tempos: Record<string, [(number | null)[], (number | null)[], (number | null)[]]>;
}
/** passo a pé ["a", min] ou de linha ["l", linha, viagem, espera, parada de subida, parada de descida] */
export type Passo = ["a", number] | ["l", string, number, number, string, string];
export interface Opcao { t: number; p: Passo[] }
export interface RotasDoBairro {
  rotas: Record<string, Opcao[]>;
  paradas: Record<string, [nome: string, lat: number | null, lon: number | null]>;
}
export type Tracados = Record<string, [number, number][][]>;

export interface Linhas {
  meta: { raio_m: number; raio_polo_m: number; paradas: number };
  linhas: [chave: string, curto: string, longo: string, operadora: string, modo: Modo][];
  bairros: Record<string, { linhas: number[]; paradas: number }>;
  polos: Record<string, number[]>;
}
export type Paradas = [lat: number, lon: number, nome: string, linhas: number[]][];

export interface Marco {
  arquivo: string; nome: string; rotulo?: string; lat: number; lng: number; altura: number;
  /** lado da fachada, em graus: 0 sul, 90 leste, 180 norte, 270 oeste */
  frente?: number; revisao?: boolean;
}
export interface Fonte { nome: string; url?: string }
export interface Capitulo {
  tipo: "bairro" | "marco" | "ponto" | "hoje"; titulo: string; texto: string[]; fonte: Fonte[];
  destaque?: { valor: string; legenda: string }; marco?: string; rotulo?: string; lat?: number; lng?: number;
  marcoEmOutroBairro?: { id: number; marco: string };
  /** a fala de alguém do bairro, copiada da fonte */
  citacao?: { texto: string; autor: string };
  /** as fontes discordam: o texto conta as versões e o capítulo não leva destaque */
  disputado?: boolean;
}
/** `gancho` liga a história ao número de hoje; `revisado` (AAAA-MM) diz que o texto segue o padrão de scripts/validar_historias.js */
export type Historias = Record<string, { capitulos: Capitulo[]; gancho?: string; revisado?: string }>;
export type Marcos = Record<string, Marco>;
/** o que o mapa precisa saber das histórias sem baixar os textos: marcos de cada bairro e o bairro de cada marco */
export interface IndiceMarcos { marcos: Marcos; porBairro: Record<string, number>; bairroDoMarco: Record<string, number> }

type Areas = "agua" | "areia" | "mata" | "mangue" | "mato" | "parque" | "praca";
/** O chão da maquete de um bairro (scripts/19_maquete.py), em 1/4000 da maior extensão dele, a partir do centro, com x
    para leste e y para o sul. Cada linha ou anel é uma lista corrida x, y, x, y… Classes de rua: expressa, arterial, coletora e local. */
export interface Maquete extends Partial<Record<Areas, number[][][]>> { ruas: Partial<Record<"e" | "a" | "c" | "l", number[][]>> }
