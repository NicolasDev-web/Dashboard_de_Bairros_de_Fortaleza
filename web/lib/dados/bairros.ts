import bruto from "@/data/data.json";
import type { Bairro, Dados } from "./tipos";

export const DADOS = bruto as unknown as Dados;
export const FORMAS = DADOS.geojson.features;
export const BAIRROS: Bairro[] = FORMAS.map((f) => f.properties);
export const POR_ID = new Map(BAIRROS.map((p) => [p.id, p]));
export const nomeBairro = (id: number): string => POR_ID.get(id)?.nome ?? "";
export const POR_NOME = [...BAIRROS].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
