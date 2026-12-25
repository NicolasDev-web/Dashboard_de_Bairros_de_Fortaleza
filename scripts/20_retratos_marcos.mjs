// Retratos dos marcos: fotografa cada maquete (web/public/marcos/*.glb) e grava uma miniatura de poucos KB em
// web/public/marcos/retratos/<arquivo>.webp. O mapa os mostra no lugar do losango quando alguém chega perto.
// Uso, na raiz do repositório, depois de `npm ci` em web/:  node scripts/20_retratos_marcos.mjs [arquivo.glb ...]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");
const exigir = createRequire(path.join(WEB, "package.json"));
const { chromium } = exigir("@playwright/test");
const sharp = exigir("sharp"); // vem com o Next
const LARGURA = 152, SAIDA = path.join(WEB, "public", "marcos", "retratos"); // 76 px na tela, em dobro para telas densas
const marcos = Object.values(JSON.parse(readFileSync(path.join(WEB, "content", "marcos.json"), "utf8")));
const pedidos = process.argv.slice(2);

const PAGINA = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
const LADO = 480, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(LADO, LADO); r.toneMapping = THREE.NeutralToneMapping; r.setClearColor(0, 0);
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
const reflexo = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
// a mesma luz do tour (web/lib/tour/index.ts), com a câmera do lado da fachada
window.fotografar = async (arquivo, frente) => {
  const cena = new THREE.Scene(); cena.environment = reflexo; cena.environmentIntensity = 0.5;
  cena.add(new THREE.HemisphereLight(0xeef2ff, 0xc4b8a6, 2));
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/marcos/" + arquivo);
  scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  cena.add(scene);
  const esfera = new THREE.Box3().setFromObject(scene).getBoundingSphere(new THREE.Sphere()), R = esfera.radius;
  const theta = ((frente + 28) * Math.PI) / 180;
  const luz = new THREE.DirectionalLight(0xfff1dc, 2.9); luz.castShadow = true; luz.shadow.mapSize.setScalar(2048); luz.shadow.bias = -0.0004;
  Object.assign(luz.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.01, far: R * 6 });
  luz.position.setFromSphericalCoords(R * 3, 0.82, theta - 0.75).add(esfera.center); luz.target.position.copy(esfera.center); cena.add(luz, luz.target);
  const camera = new THREE.PerspectiveCamera(24, 1, R / 50, R * 20);
  camera.position.setFromSphericalCoords(R / Math.sin((12 * Math.PI) / 180), 1.08, theta).add(esfera.center); camera.lookAt(esfera.center);
  r.render(cena, camera);
  return r.domElement.toDataURL("image/png");
};
window.pronta = true;
</script>`;

const TIPOS = { ".js": "text/javascript", ".glb": "model/gltf-binary" };
const navegador = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let total = 0;
try {
  const p = await navegador.newPage();
  p.on("pageerror", (e) => console.error(e));
  await p.route("http://retratos.local/**", (rota) => {
    const { pathname } = new URL(rota.request().url());
    if (pathname === "/") return rota.fulfill({ contentType: "text/html", body: PAGINA });
    const arq = pathname.startsWith("/three/") ? path.join(WEB, "node_modules", pathname) : path.join(WEB, "public", pathname);
    return rota.fulfill({ contentType: TIPOS[path.extname(arq)], body: readFileSync(arq) });
  });
  await p.goto("http://retratos.local/");
  await p.waitForFunction("window.pronta");
  mkdirSync(SAIDA, { recursive: true });
  for (const { arquivo, frente = 0 } of marcos) {
    if (pedidos.length && !pedidos.includes(arquivo)) continue;
    const png = Buffer.from((await p.evaluate(([a, f]) => window.fotografar(a, f), [arquivo, frente])).split(",")[1], "base64");
    // corta a sobra transparente: fica só o disco da maquete
    const foto = await sharp(png).trim().resize({ width: LARGURA }).webp({ quality: 74, effort: 6 }).toBuffer();
    writeFileSync(path.join(SAIDA, arquivo.replace(/\.glb$/, ".webp")), foto);
    total += foto.length;
    console.log(arquivo, `${(foto.length / 1024).toFixed(1)} KB`);
  }
} finally { await navegador.close(); }
console.log(`total: ${(total / 1024).toFixed(0)} KB`);
