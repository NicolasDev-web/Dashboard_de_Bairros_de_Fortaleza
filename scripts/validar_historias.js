/* Confere web/content/historias.json contra a malha de web/data/data.json antes de publicar: todo bairro tem história, todo
 * capítulo tem texto e fonte, todo marco existe (com o .glb em web/public/marcos/) e cada pino cai dentro do
 * próprio bairro na malha da Seuma.
 *
 * Bairro com `revisado` (AAAA-MM) passou pela Fase 4 e tem que cumprir o padrão: 3 a 5 capítulos de 35 a 75 palavras,
 * 140 a 240 no total, `gancho` com números que existem nos dados, duas fontes ou mais além do mapa, uma delas fora da
 * ficha da Prefeitura, e nada de destaque onde as fontes discordam (`disputado`).
 *
 *   node scripts/validar_historias.js            (sai com código 1 se houver erro)
 */
const fs = require("fs"), path = require("path");
const dir = path.resolve(__dirname, "../web");
const ler = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
const DADOS = ler("data/data.json"), CIDADE = DADOS.cidade, F = DADOS.geojson.features, H = ler("content/historias.json"), M = ler("content/marcos.json");
const dentro = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const onde = (lat, lng) => { const f = F.find((f) => dentro(lng, lat, f.geometry.coordinates[0])); return f ? f.properties.id : null; };
const erros = [], avisos = [];
const palavras = (t) => [].concat(t).join(" ").trim().split(/\s+/).length;
const agora = new Date(), mes = agora.getFullYear() * 12 + agora.getMonth() + 1;
let revisados = 0;
function padrao(p, h) {
  const quem = `${p.id} ${p.nome}`, erro = (t) => erros.push(`${quem}: ${t}`), C = h.capitulos, textos = C.flatMap((c) => c.texto).join(" ");
  revisados++;
  if (C.length < 3 || C.length > 5) erro(`${C.length} capítulos (o padrão é de 3 a 5)`);
  if (palavras(textos) < 140 || palavras(textos) > 240) erro(`${palavras(textos)} palavras (o padrão é de 140 a 240)`);
  for (const c of C) {
    if (palavras(c.texto) < 35 || palavras(c.texto) > 75) erro(`"${c.titulo}" tem ${palavras(c.texto)} palavras (o padrão é de 35 a 75)`);
    if (c.disputado && c.destaque) erro(`"${c.titulo}" é disputado e não pode ter destaque`);
    if (/miniatura|maquete/i.test([].concat(c.texto).join(" "))) erro(`"${c.titulo}" fala da maquete em vez do bairro`);
    if (c.citacao && !(c.citacao.texto && c.citacao.autor)) erro(`"${c.titulo}": citação sem texto ou autor`);
  }
  const fontes = new Set(C.flatMap((c) => c.fonte.map((f) => f.url)).filter((u) => !/openstreetmap/.test(u)));
  if (fontes.size < 2 || ![...fontes].some((u) => !/fortalezaembairros/.test(u))) erro("faltam fontes: duas ou mais, uma delas fora da ficha da Prefeitura");
  if (!h.gancho) erro("sem gancho");
  // todo número do gancho sai dos dados do bairro ou da cidade, ou já foi contado no texto
  const nums = new Set(), P = { ...p, dif: Math.abs(p.pop_2022 - p.pop_2010) };
  for (const v of [...Object.values(P), ...Object.values(CIDADE)]) if (typeof v === "number") for (const x of [v, Math.round(v), Math.round(v / 10) * 10]) nums.add(Math.abs(x));
  for (const n of (h.gancho || "").match(/\d[\d.]*(?:,\d+)?/g) || []) {
    const v = +n.replace(/\.(?=\d{3})/g, "").replace(/\.$/, "").replace(",", ".");
    if (!nums.has(v) && !(v >= 1500 && v <= 2100) && !textos.includes(n)) erro(`gancho: ${n} não está nos dados`);
  }
  const m = /^(\d{4})-(\d{2})$/.exec(h.revisado);
  if (!m) erro(`revisado "${h.revisado}" (use AAAA-MM)`);
  else if (mes - (+m[1] * 12 + +m[2]) > 18) avisos.push(`${quem}: revisado há mais de 18 meses`);
  if (!C.some((c) => c.tipo !== "bairro")) avisos.push(`${quem}: nenhum lugar no mapa`);
}
let caps = 0, pinos = 0, chars = 0, destaques = 0;
for (const f of F) {
  const { id, nome } = f.properties, h = H[id];
  if (!h || !h.capitulos || !h.capitulos.length) { erros.push(`${id} ${nome}: sem história`); continue; }
  if (h.revisado) padrao(f.properties, h);
  for (const c of h.capitulos) {
    caps++; chars += [].concat(c.texto).join(" ").length; if (c.destaque) destaques++;
    if (!c.titulo || !c.texto || ![].concat(c.texto).every((t) => typeof t === "string" && t.length > 20)) erros.push(`${id} ${nome}: capítulo sem título/texto`);
    if (!c.fonte || !c.fonte.length || c.fonte.some((x) => !x.nome || !x.url)) erros.push(`${id} ${nome} / ${c.titulo}: sem fonte`);
    if (!["bairro", "marco", "ponto"].includes(c.tipo)) erros.push(`${id}: tipo ${c.tipo}`);
    // o ano em destaque tem que estar no próprio texto do capítulo (nada de fato novo só no destaque)
    if (c.destaque && !(/^\d+$/.test(c.destaque.valor) && [].concat(c.texto).join(" ").includes(c.destaque.valor) && c.destaque.legenda)) erros.push(`${id} ${nome} / ${c.titulo}: destaque "${c.destaque.valor}" não aparece no texto`);
    if (c.tipo === "marco") {
      const m = M[c.marco];
      if (!m) { erros.push(`${id}: marco ${c.marco} não existe`); continue; }
      if (!fs.existsSync(path.join(dir, "public/marcos", m.arquivo))) erros.push(`${c.marco}: falta ${m.arquivo}`);
      if (!fs.existsSync(path.join(dir, "content/marcos-cartao", m.arquivo.replace(/\.glb$/, ".webp")))) erros.push(`${c.marco}: falta a foto para a imagem de compartilhar (scripts/20_retratos_marcos.mjs)`);
      const b = onde(c.lat ?? m.lat, c.lng ?? m.lng);
      if (b !== id) avisos.push(`${id} ${nome}: marco ${c.marco} cai no bairro ${b}`);
    }
    if (c.tipo === "ponto") {
      pinos++;
      if (c.lat == null) { erros.push(`${id}: ponto sem lat/lng`); continue; }
      const b = onde(c.lat, c.lng);
      if (b !== id) erros.push(`${id} ${nome}: ponto "${c.rotulo}" cai no bairro ${b}`);
    }
    if (c.marcoEmOutroBairro) {
      const destino = c.marcoEmOutroBairro;
      if (destino.id === id || !H[destino.id]?.capitulos.some((cap) => cap.tipo === "marco" && cap.marco === destino.marco)) {
        erros.push(`${id} ${nome} / ${c.titulo}: o tour de ${destino.id} não tem o marco ${destino.marco}`);
      }
    }
  }
}
const ids = new Set(F.map((f) => f.properties.id));
// a frase da imagem de compartilhar descreve o bairro, cabe em duas linhas e não traz ano que a história não conte
const cartoes = ler("content/cartoes.json");
for (const id of ids) if (!cartoes[id]) erros.push(`cartoes.json: falta a frase do bairro ${id}`);
for (const [id, frase] of Object.entries(cartoes)) {
  if (!ids.has(+id)) { erros.push(`cartoes.json: bairro ${id} não existe`); continue; }
  if (frase.length > 82) erros.push(`cartoes.json ${id}: frase com mais de 82 letras`);
  const historia = H[id].capitulos.flatMap((c) => c.texto).join(" ");
  for (const ano of frase.match(/\b\d{4}\b/g) ?? []) if (!historia.includes(ano)) erros.push(`cartoes.json ${id}: ${ano} não aparece na história`);
}
for (const k of Object.keys(H)) if (!ids.has(+k)) erros.push(`historias.json, chave ${k}: não é bairro`);
for (const [k, m] of Object.entries(M)) if (!Object.values(H).some((h) => h.capitulos.some((c) => c.marco === k))) avisos.push(`marco ${k} sem capítulo`);
console.log(`${Object.keys(H).length} bairros (${revisados} no padrão novo), ${caps} capítulos (${destaques} com ano em destaque), ${pinos} pinos, ${Object.keys(M).length} marcos, ${chars} caracteres de texto`);
avisos.forEach((a) => console.log("aviso:", a)); erros.forEach((e) => console.log("ERRO:", e));
process.exit(erros.length ? 1 : 0);
