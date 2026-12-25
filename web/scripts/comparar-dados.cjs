/* Garante que o site novo mostra os mesmos dados do antigo: compara cada window.X de dashboard/ com o JSON de web/,
   campo a campo. Sai com código 1 na primeira diferença de cada conjunto. */
const fs = require("fs"), path = require("path");
const raiz = path.resolve(__dirname, "../..");
global.window = {};
const ler = (p) => JSON.parse(fs.readFileSync(path.join(raiz, "web", p), "utf8"));
const antigo = (f) => require(path.join(raiz, "dashboard", f));

let campos = 0;
/** caminho da primeira diferença, ou null */
function diferenca(a, b, em) {
  if (a === null || typeof a !== "object") { campos++; return Object.is(a, b) || a === b ? null : `${em}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`; }
  if (b === null || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return `${em}: tipos diferentes`;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return `${em}: ${ka.length} chaves ≠ ${kb.length}`;
  for (const k of ka) { const d = diferenca(a[k], b[k], `${em}.${k}`); if (d) return d; }
  return null;
}
const pares = [
  ["data.js", "DADOS", () => ler("data/data.json")], ["rotas.js", "ROTAS", () => ler("data/rotas.json")],
  ["precos.js", "PRECOS", () => ler("data/precos.json")], ["equipamentos.js", "EQUIP", () => ler("data/equipamentos.json")],
  ["pracas.js", "PRACAS", () => ({ ...ler("data/pracas.json"), geojson: ler("public/dados/pracas_mapa.json") })],
  ["transporte.js", "TRANSPORTE", () => ler("data/transporte.json")], ["linhas.js", "LINHAS", () => ler("data/linhas.json")],
  ["transito.js", "TRANSITO", () => ler("data/transito.json")], ["lentidao.js", "LENTIDAO", () => ler("data/lentidao.json")],
  ["seguranca.js", "SEGURANCA", () => ler("data/seguranca.json")],
  ["relatorio_viario.js", "RELATORIO_VIARIO", () => ler("data/relatorio_viario.json")],
  ["paradas.js", "PARADAS", () => ler("public/dados/paradas.json")],
  ["linhas_tracados.js", "LINHAS_TRACADOS", () => ler("public/dados/linhas_tracados.json")],
  ["transporte_linhas.js", "TRANSPORTE_LINHAS", () => ler("public/dados/transporte_linhas.json")],
  ["historias.js", "HISTORIAS", () => ler("content/historias.json")], ["historias.js", "MARCOS", () => ler("content/marcos.json")],
];
const erros = [];
for (const [arquivo, global_, novo] of pares) {
  antigo(arquivo);
  const d = diferenca(JSON.parse(JSON.stringify(window[global_])), novo(), global_);
  if (d) erros.push(d);
}
const rotas = fs.readdirSync(path.join(raiz, "dashboard/transporte"));
for (const f of rotas) {
  antigo(`transporte/${f}`);
  const id = f.slice(2, -3), d = diferenca(window.ROTAS_TP[`b${id}`], ler(`public/dados/rotas/${id}.json`), `ROTAS_TP.b${id}`);
  if (d) erros.push(d);
}
for (const f of fs.readdirSync(path.join(raiz, "dashboard/marcos"))) {
  const novo = path.join(raiz, "web/public/marcos", f);
  if (!fs.existsSync(novo) || !fs.readFileSync(novo).equals(fs.readFileSync(path.join(raiz, "dashboard/marcos", f)))) erros.push(`marcos/${f}: diferente ou ausente`);
}
console.log(`${pares.length} conjuntos e ${rotas.length} arquivos de rota: ${campos.toLocaleString("pt-BR")} valores comparados`);
erros.forEach((e) => console.log("ERRO:", e));
process.exit(erros.length ? 1 : 0);
