/* Converte dashboard/historias.js em web/content/{historias,marcos}.json. Só serve enquanto os dois sites convivem:
   depois da troca, as histórias passam a ser editadas direto em web/content/. */
const fs = require("fs"), path = require("path");
const raiz = path.resolve(__dirname, "../..");
global.window = {};
require(path.join(raiz, "dashboard/historias.js"));
const gravar = (nome, dados) => fs.writeFileSync(path.join(raiz, "web/content", nome), JSON.stringify(dados, null, 2) + "\n");
gravar("historias.json", window.HISTORIAS);
gravar("marcos.json", window.MARCOS);
console.log(`${Object.keys(window.HISTORIAS).length} histórias e ${Object.keys(window.MARCOS).length} marcos`);
