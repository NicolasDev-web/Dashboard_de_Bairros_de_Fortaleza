/* O bairro em 3D: uma camada em tela cheia em que o contorno do bairro sobe do chão, as miniaturas dos marcos
   (public/marcos/*.glb) pousam em cima e a câmera percorre os capítulos da história. Este arquivo e os textos só são
   baixados quando alguém abre o tour; o three.js vem logo depois, com a história já na tela. */
import type * as Three from "three";
import type { OrbitControls as Orbita } from "three/addons/controls/OrbitControls.js";
import { baixar } from "../baixar";
import { sintese } from "../bairro";
import type { Ciclo } from "../ciclo";
import { BAIRROS, FORMAS, nomeBairro } from "../dados/bairros";
import { HISTORIAS, MARCOS } from "../dados/historias";
import type { Bairro, Capitulo, FormaBairro, Maquete } from "../dados/tipos";
import { el, movimentoReduzido, rampa } from "../dom";
import { nf0, plural } from "../formato";
import { curva, ms } from "../movimento";
import { ALT, assentar, MOLA, type P, pixels, projecao, S } from "./forma";
import { lugaresDasArvores, pintarChao, plantar } from "./terreno";
import { criarVoo, type NoMapa, type Ponto } from "./voo";

const FUNDO = 0x2a31b8; // --cobalto-fundo

interface Luz { theta: number; meia: number }
interface Cena {
  renderer: Three.WebGLRenderer; scene: Three.Scene; camera: Three.PerspectiveCamera; controls: Orbita;
  luz: Three.DirectionalLight; reflexo: Three.Texture;
}
interface Vista { alvo: Three.Vector3; raio: number; polar: number; giro: boolean; frente?: number; meia: number }
interface Pose { alvo: Three.Vector3; esf: Three.Spherical; luz: Luz }
interface Pino {
  g: Three.Group; topo: number;
  cabeca: Three.Mesh; aro: Three.Mesh<Three.RingGeometry, Three.MeshBasicMaterial>;
}
type Disco = Three.Mesh<Three.CircleGeometry, Three.MeshBasicMaterial>;
interface Alvo {
  marco?: string; cap?: number; obj: Three.Object3D; alto: number; et: HTMLElement; pronto: boolean;
  x: number; y: number; ativo: boolean; visivel: boolean;
}

const FORA_DA_TELA = { x: 0, y: 0, ativo: false, visivel: false }; // até o primeiro quadro

export interface Tour {
  abrir(id: number, marco?: string | null): Promise<void>;
  /** baixa o que o tour deste bairro vai precisar, sem abrir nada */
  preparar(id: number): void;
}

const celular = () => window.matchMedia("(max-width: 820px)").matches;
const ehMalha = (o: Three.Object3D): o is Three.Mesh => (o as Three.Mesh).isMesh === true;
const ehPadrao = (m: Three.Material): m is Three.MeshStandardMaterial => (m as Three.MeshStandardMaterial).isMeshStandardMaterial === true;
const materiais = (o: Three.Object3D): Three.Material[] => {
  const m = (o as Three.Mesh).material as Three.Material | Three.Material[] | undefined;
  return !m ? [] : Array.isArray(m) ? m : [m];
};

/** `noMapa` diz onde o contorno do bairro está na tela; null se o mapa não está à vista */
export function criarTour(ciclo: Ciclo, dlg: HTMLDialogElement, noMapa: (id: number) => NoMapa | null): Tour {
  const REDUZIR = movimentoReduzido();
  const ENTRAR = curva("entrar"), MOVER = curva("mover"), CENA = ms("cena"), LENTA = ms("lenta");
  const RAMPA = rampa();
  let T: typeof import("./three") | null = null;
  let R: Cena | null = null;
  const estado = {
    vez: 0, // cresce a cada abertura e a cada saída: o que chega atrasado confere se ainda é a vez dele
    caps: [] as Capitulo[], cap: 0, aspecto: 1.6, rodando: false, sujo: true, frac: 0.3,
    grupo: null as Three.Group | null, alvos: [] as Alvo[], luz: null as Luz | null, origem: null as HTMLElement | null,
    tween: null as { t0: number; d: number; arco: number; de: Pose; para: Pose } | null,
    entrada: [] as { t0: number; d: number; f: (t: number) => void }[],
    pinos: null as Map<number, Pino> | null, posMarco: null as Map<string, Three.Vector3> | null,
    cor: "#ffffff", // a tampa da laje
    capa: false, // tela de título, antes do primeiro capítulo
    mexeu: false, // a pessoa girou a maquete neste capítulo: nada que chegue atrasado mexe na câmera dela
    discos: new Set<Disco>(), // lugares guardados para as miniaturas que ainda não chegaram
    bairro: null as { id: number; topo: Three.Vector3[]; raio: number } | null, saindo: false,
  };
  const voo = criarVoo();
  const ui = montarUI();
  ciclo.aoEncerrar(() => { if (dlg.open) { dlg.close(); aoFechar(); } });

  /** recado sobre a maquete; no canto quando já há o que ver atrás dele, com "Tentar de novo" se algo falhou */
  function avisar(texto: string | null, { canto = false, tentar }: { canto?: boolean; tentar?: () => void } = {}) {
    ui.aviso.hidden = texto == null;
    ui.aviso.replaceChildren(texto ?? "");
    ui.aviso.classList.toggle("b3d-aviso-canto", canto);
    if (!tentar) return;
    const bt = el("button", { type: "button", class: "b3d-tentar", texto: "Tentar de novo" });
    bt.addEventListener("click", tentar);
    ui.aviso.append(" ", bt);
  }

  // o reflexo dos materiais depende do renderer: por isso o cache de miniaturas vive junto com o tour
  const cacheGLB = new Map<string, Promise<Three.Object3D>>();
  function carregarMarco(arquivo: string): Promise<Three.Object3D> {
    const pronto = cacheGLB.get(arquivo);
    if (pronto) return pronto;
    const { GLTFLoader, MeshoptDecoder } = T!;
    const baixando = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/marcos/${arquivo}`).then((g) => {
      // marcadas para o descarte do bairro não apagar o cache (clone() copia o userData)
      g.scene.traverse((o) => { if (ehMalha(o)) { o.castShadow = true; o.receiveShadow = true; o.userData.doMarco = true; } });
      return g.scene as Three.Object3D;
    }).catch((e) => { cacheGLB.delete(arquivo); throw e; });
    cacheGLB.set(arquivo, baixando);
    return baixando;
  }

  // -----------------------------------------------------------------------------------------------------
  // camada (diálogo)
  // -----------------------------------------------------------------------------------------------------
  function montarUI() {
    const palco = el("div", { class: "b3d-palco" });
    const etiquetas = el("div", { class: "b3d-etiquetas", "aria-hidden": "true" });
    const fechar = el("button", { type: "button", class: "b3d-fechar", "aria-label": "Fechar e voltar ao mapa", texto: "×" });
    const nome = el("h2", { id: "b3d-nome" });
    const progresso = el("div", { class: "b3d-progresso", role: "group", "aria-label": "Capítulos" });
    const passo = el("p", { class: "b3d-passo" });
    const destaque = el("figure", { class: "b3d-destaque" });
    const titulo = el("h3", { class: "b3d-titulo" });
    const texto = el("div", { class: "b3d-corpo" });
    const fonte = el("details", { class: "b3d-fontes" });
    const ant = el("button", { type: "button", class: "botao botao-contorno-claro b3d-ant" }, [el("span", { class: "botao-icone", "aria-hidden": "true", texto: "←" }), "Anterior"]);
    const prox = el("button", { type: "button", class: "botao botao-claro b3d-prox", autofocus: "" }, [el("span", { class: "botao-icone", "aria-hidden": "true", texto: "→" }), el("span", { texto: "Próximo" })]);
    const conteudo = el("div", { class: "b3d-conteudo", "aria-live": "polite" }, [passo, destaque, titulo, texto, fonte]);
    const painel = el("article", { class: "b3d-painel" }, [
      el("div", { class: "b3d-cabeca" }, [nome, progresso]),
      conteudo,
      el("div", { class: "b3d-nav" }, [ant, prox]),
    ]);
    const capaLocal = el("p", { class: "b3d-capa-local" }), capaNome = el("p", { class: "b3d-capa-nome" }), capaFrase = el("p", { class: "b3d-capa-frase" });
    const comecar = el("button", { type: "button", class: "botao botao-claro b3d-comecar" }, [el("span", { class: "botao-icone", "aria-hidden": "true", texto: "→" }), "Começar"]);
    const capaSobre = el("p", { class: "b3d-capa-sobre" });
    const capa = el("section", { class: "b3d-capa", "aria-label": "Abertura", hidden: "" }, [capaLocal, capaNome, capaFrase, el("div", { class: "b3d-capa-acao" }, [comecar, capaSobre])]);
    const aviso = el("p", { class: "b3d-aviso", role: "status" });
    const dica = el("p", { class: "b3d-dica", texto: "Arraste para girar a maquete. As setas mudam de capítulo; Esc fecha." });
    const credito = el("p", { class: "b3d-credito" }, ["Prefeitura de Fortaleza · ", el("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener", texto: "© OpenStreetMap" })]);
    dlg.replaceChildren(el("div", { class: "b3d-fundo" }), palco, voo.tela, etiquetas, el("header", { class: "b3d-topo" }, [fechar]), capa, painel, aviso, el("div", { class: "b3d-pe" }, [dica, credito]));

    fechar.addEventListener("click", sair);
    comecar.addEventListener("click", () => irPara(0));
    dlg.addEventListener("cancel", (e) => { if (!estado.saindo) { e.preventDefault(); sair(); } });
    ant.addEventListener("click", () => irPara(estado.cap - 1));
    prox.addEventListener("click", () => (estado.cap < estado.caps.length - 1 ? irPara(estado.cap + 1) : sair()));
    dlg.addEventListener("close", aoFechar);
    dlg.addEventListener("keydown", (e) => {
      if ((e.target as Element).closest("input, select, textarea")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); irPara(estado.cap + 1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); irPara(estado.cap - 1); }
    });
    // a rodinha sobre a maquete muda de capítulo (com folga, para um giro só não pular vários)
    let acumulado = 0, travado = 0;
    palco.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (performance.now() < travado) return;
      acumulado += e.deltaY;
      if (Math.abs(acumulado) > 60) {
        irPara(estado.cap + Math.sign(acumulado));
        acumulado = 0;
        travado = performance.now() + 900;
      }
    }, { passive: false });

    return { palco, etiquetas, nome, progresso, passo, destaque, titulo, texto, fonte, ant, prox, painel, aviso, conteudo, capa, capaLocal, capaNome, capaFrase, capaSobre, comecar };
  }

  // -----------------------------------------------------------------------------------------------------
  // cena
  // -----------------------------------------------------------------------------------------------------
  function montarCena(): Cena | null {
    if (R) return R;
    const { THREE, OrbitControls, RoomEnvironment } = T!;
    let renderer: Three.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      return null;
    }
    renderer.setPixelRatio(Math.min(celular() ? 1.5 : 2, window.devicePixelRatio || 1));
    renderer.toneMapping = THREE.NeutralToneMapping; // segura os brancos das fachadas sem mudar as cores
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false; // só quando algo se move (ver quadro)
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(FUNDO, 1);
    ui.palco.append(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(FUNDO, S * 2.6, S * 6);
    // luz de maquete: sol quente do lado de quem olha (ver iluminar), sombra neutra e reflexo de estúdio no vidro e no metal
    const estudio = new THREE.PMREMGenerator(renderer);
    const reflexo = estudio.fromScene(new RoomEnvironment(), 0.04).texture;
    estudio.dispose();
    scene.add(new THREE.HemisphereLight(0xeef2ff, 0xc4b8a6, 2));
    const luz = new THREE.DirectionalLight(0xfff1dc, 2.9);
    luz.castShadow = true;
    luz.shadow.mapSize.setScalar(celular() ? 1024 : 2048);
    Object.assign(luz.shadow.camera, { near: 1, far: S * 4 });
    luz.shadow.bias = -0.0004;
    scene.add(luz, luz.target);

    // grão de pixels no chão, como no fundo da abertura
    const cv = document.createElement("canvas");
    cv.width = cv.height = 32;
    const g = cv.getContext("2d")!;
    g.fillStyle = "rgba(255,255,255,.22)";
    g.fillRect(15, 15, 3, 3);
    const grao = new THREE.CanvasTexture(cv);
    grao.wrapS = grao.wrapT = THREE.RepeatWrapping;
    grao.repeat.set(140, 140);
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(S * 10, S * 10), new THREE.MeshBasicMaterial({ map: grao, transparent: true, depthWrite: false, toneMapped: false }));
    chao.rotation.x = -Math.PI / 2;
    chao.position.y = -0.05;
    scene.add(chao);
    const sombra = new THREE.Mesh(new THREE.PlaneGeometry(S * 4, S * 4), new THREE.ShadowMaterial({ opacity: 0.28 }));
    sombra.rotation.x = -Math.PI / 2;
    sombra.receiveShadow = true;
    scene.add(sombra);

    const camera = new THREE.PerspectiveCamera(32, 1, 10, S * 12);
    const controls = new OrbitControls(camera, renderer.domElement);
    Object.assign(controls, {
      enableDamping: true, dampingFactor: 0.08, enablePan: false, enableZoom: false,
      minPolarAngle: 0.25, maxPolarAngle: 1.32, autoRotateSpeed: 0.5, rotateSpeed: 0.6,
    });
    controls.addEventListener("start", () => { estado.tween = null; estado.mexeu = true; controls.autoRotate = false; });

    R = { renderer, scene, camera, controls, luz, reflexo };
    const ro = new ResizeObserver(redimensionar);
    ro.observe(ui.palco);
    ciclo.aoEncerrar(() => { ro.disconnect(); controls.dispose(); renderer.dispose(); });
    return R;
  }

  /** Reflexo só no que brilha (vidro, metal, água): calculado em todo material, quase dobra o custo do quadro */
  function refletir(cena: Three.Object3D) {
    cena.traverse((o) => {
      for (const m of materiais(o)) {
        if (!ehPadrao(m) || m.envMap || (m.metalness < 0.2 && m.roughness > 0.4)) continue;
        m.envMap = R!.reflexo;
        m.envMapIntensity = 0.5;
        m.needsUpdate = true;
      }
    });
  }

  /** Põe o sol à esquerda de quem olha, para a fachada nunca ficar na sombra, e fecha o mapa de sombra em volta do alvo:
      quanto menor a área, mais nítida a sombra. luz = { theta, meia } (lado de onde se olha e meia largura da área) */
  function iluminar(l: Luz, alvo: Three.Vector3) {
    const { luz } = R!, c = luz.shadow.camera;
    estado.luz = l;
    luz.target.position.copy(alvo);
    luz.position.setFromSphericalCoords(S * 1.6, 0.82, l.theta - 0.75).add(alvo);
    c.left = c.bottom = -l.meia;
    c.right = c.top = l.meia;
    c.updateProjectionMatrix();
    luz.shadow.normalBias = l.meia * 0.0016;
    R!.renderer.shadowMap.needsUpdate = true;
  }

  function redimensionar() {
    if (!R) return;
    const w = ui.palco.clientWidth, h = ui.palco.clientHeight;
    if (!w || !h) return;
    R.renderer.setSize(w, h, false);
    R.camera.aspect = w / h;
    // o painel de texto cobre parte da tela: desloca o centro da imagem para o espaço livre
    const p = ui.painel.getBoundingClientRect();
    const lado = w > 820; // painel à esquerda; abaixo disso, folha embaixo
    R.camera.setViewOffset(w, h, lado ? -p.right / 2 : 0, lado ? 0 : (h - p.top) / 2, w, h);
    R.camera.updateProjectionMatrix();
    // largura livre sobre a altura toda (o campo de visão vertical vale para a tela inteira)
    estado.aspecto = (lado ? w - p.right : w) / h;
    // a névoa começa depois do bairro, qualquer que seja a distância da vista geral
    const nevoa = R.scene.fog as Three.Fog;
    nevoa.near = raioGeral() * 1.45;
    nevoa.far = raioGeral() * 3.4;
    estado.sujo = true;
  }

  // -----------------------------------------------------------------------------------------------------
  // o bairro: laje, vizinhos, marcos e pinos
  // -----------------------------------------------------------------------------------------------------

  const corDoBairro = (p: Bairro) => RAMPA[Math.min(5, Math.max(0, Math.floor((p.indice / 100) * 6)))];

  // a forma é desenhada no plano (x, −z) e deitada com rotateX(−90°), que leva o y da forma para −z
  function anelParaForma(anel: number[][], xz: (lon: number, lat: number) => P) {
    const { THREE } = T!;
    return anel.map(([lon, lat]) => { const [x, z] = xz(lon, lat); return new THREE.Vector2(x, -z); });
  }

  function montarBairro(f: FormaBairro) {
    const { THREE, mergeGeometries } = T!;
    const pr = projecao(f);
    const grupo = new THREE.Group();

    // laje: o contorno extrudado, com a tampa mais clara que as paredes
    const [externo, ...buracos] = f.geometry.coordinates;
    const forma = new THREE.Shape(anelParaForma(externo, pr.xz));
    for (const b of buracos) forma.holes.push(new THREE.Path(anelParaForma(b, pr.xz)));
    const geo = new THREE.ExtrudeGeometry(forma, { depth: ALT, bevelEnabled: false, curveSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    const base = new THREE.Color(corDoBairro(f.properties));
    const branco = new THREE.Color(0xffffff);
    const tampa = new THREE.MeshStandardMaterial({ color: base.clone().lerp(branco, 0.6), roughness: 0.92 });
    const parede = new THREE.MeshStandardMaterial({ color: base.clone().lerp(branco, 0.15), roughness: 0.85 });
    // as ruas entram como desenho sobre a tampa; o mapeamento já vem em unidades da cena
    const vestir = (d: Maquete) => {
      const t = new THREE.CanvasTexture(pintarChao(d, `#${tampa.color.getHexString()}`, pr.metro, celular() ? 2048 : 3072));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = R!.renderer.capabilities.getMaxAnisotropy();
      t.repeat.set(1 / S, 1 / S);
      t.offset.set(0.5, 0.5);
      tampa.map = t;
      tampa.color.set(0xffffff);
      tampa.needsUpdate = true;
    };
    const laje = new THREE.Mesh(geo, [tampa, parede]);
    laje.castShadow = laje.receiveShadow = true;
    const contorno = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(externo.map(([lon, lat]) => { const [x, z] = pr.xz(lon, lat); return new THREE.Vector3(x, ALT + 0.08, z); })),
      new THREE.LineBasicMaterial({ color: 0xffffff }),
    );
    const subir = new THREE.Group();
    subir.add(laje, contorno);
    grupo.add(subir);

    // os outros bairros: só o traço e um véu claro, para situar o bairro na cidade
    const linhas: number[] = [], veus: Three.ShapeGeometry[] = [];
    for (const g of FORMAS) {
      if (g === f) continue;
      const anel = g.geometry.coordinates[0];
      const pts = anel.map(([lon, lat]) => pr.xz(lon, lat));
      if (pts.every(([x, z]) => Math.hypot(x, z) > S * 3)) continue;
      for (let i = 0; i < pts.length - 1; i++) linhas.push(pts[i][0], 0.06, pts[i][1], pts[i + 1][0], 0.06, pts[i + 1][1]);
      const s = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
      s.rotateX(-Math.PI / 2);
      veus.push(s);
    }
    const vizGeo = new THREE.BufferGeometry();
    vizGeo.setAttribute("position", new THREE.Float32BufferAttribute(linhas, 3));
    const vizinhos = new THREE.LineSegments(vizGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32 }));
    const veu = new THREE.Mesh(mergeGeometries(veus), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, depthWrite: false }));
    veus.forEach((v) => v.dispose());
    veu.position.y = 0.02;
    grupo.add(vizinhos, veu);

    return { grupo, subir, pr, vizinhos, veu, vestir, cor: `#${tampa.color.getHexString()}` };
  }

  function pino() {
    const { THREE } = T!;
    const g = new THREE.Group();
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 11, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
    haste.position.y = 5.5;
    const cabeca = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), new THREE.MeshStandardMaterial({ color: 0xe8631e, roughness: 0.45, emissive: 0xe8631e, emissiveIntensity: 0.15 }));
    cabeca.position.y = 11.5;
    const aro = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.5, 32), new THREE.MeshBasicMaterial({ color: 0xe8631e, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    aro.rotation.x = -Math.PI / 2;
    aro.position.y = 0.1;
    haste.castShadow = cabeca.castShadow = true;
    g.add(haste, cabeca, aro);
    return { g, cabeca, aro, topo: 13.5 };
  }

  // capítulos: os da história e, no fim, o bairro hoje pelos números do painel
  function capitulosDe(p: Bairro): Capitulo[] {
    const h = HISTORIAS[p.id];
    const caps: Capitulo[] = h && h.capitulos && h.capitulos.length ? h.capitulos.map((c) => ({ ...c })) : [{
      tipo: "bairro", titulo: p.nome, texto: ["A história deste bairro ainda não foi escrita aqui. Os números de hoje estão no próximo capítulo."], fonte: [],
    }];
    const pos = [...BAIRROS].sort((a, b) => b.indice - a.indice).findIndex((x) => x.id === p.id) + 1;
    const vr = p.var_renda_real_pct;
    caps.push({
      tipo: "hoje", titulo: "O bairro hoje",
      destaque: { valor: String(Math.round(p.indice)), legenda: `de 100 no índice do painel: ${pos}º de 121 bairros` },
      texto: [
        ...(h?.gancho ? [h.gancho] : []),
        `${nf0.format(p.pop_2022)} moradores no Censo de 2022, em ${String(p.area_km2).replace(".", ",")} km². No índice do painel, com pesos iguais para renda, saneamento e segurança, ${nf0.format(p.indice)} de 100: ${pos}º de 121.`,
        `Renda média de quem sustenta a casa: R$ ${nf0.format(p.renda_real_2022)} por mês, ${nf0.format(Math.abs(vr))}% ${vr >= 0 ? "acima" : "abaixo"} da de 2010, já descontada a inflação. Esgoto em rede: ${nf0.format(p.saneamento_2022)}% das casas.`,
      ],
      fonte: [{ nome: "IBGE, Censos 2010 e 2022; SSPDS (ver “De onde vêm os números”)", url: "#metodo" }],
    });
    return caps;
  }

  function marcosDoBairro(caps: Capitulo[]) {
    const vistos = new Map<string, Capitulo & { marco: string }>();
    for (const c of caps) if (c.tipo === "marco" && c.marco && MARCOS[c.marco] && !vistos.has(c.marco)) vistos.set(c.marco, { ...c, marco: c.marco });
    return [...vistos.values()];
  }

  /** baixa three.js, chão e miniaturas; quem chama trata a falha */
  async function baixarTudo(id: number) {
    const chao = baixar(`maquete/${id}`);
    chao.catch(() => {}); // sem as ruas a laje fica lisa, e só
    T ??= await import("./three");
    for (const c of marcosDoBairro(HISTORIAS[id]?.capitulos ?? [])) carregarMarco(MARCOS[c.marco].arquivo).catch(() => {});
  }

  async function abrir(id: number, marcoInicial: string | null = null): Promise<void> {
    const f = FORMAS.find((g) => g.properties.id === id);
    if (!f || estado.saindo) return;
    const p = f.properties;
    const abrindo = !dlg.open, partida = abrindo && !REDUZIR ? noMapa(id) : null;
    if (abrindo) {
      estado.origem = document.activeElement as HTMLElement | null;
      dlg.classList.toggle("b3d-voando", !!partida);
      dlg.showModal();
      document.documentElement.classList.add("b3d-aberto");
    }
    limparBairro();
    dlg.classList.remove("b3d-so-texto");
    estado.caps = capitulosDe(p);
    const idxMarco = marcoInicial ? estado.caps.findIndex((c) => c.tipo === "marco" && c.marco === marcoInicial) : -1;
    estado.cap = idxMarco >= 0 ? idxMarco : 0;
    estado.mexeu = false;
    ui.nome.replaceChildren(p.nome, " ", el("small", { texto: `Regional ${p.regional}` }));
    dlg.setAttribute("aria-labelledby", "b3d-nome");
    ui.progresso.replaceChildren(...estado.caps.map((c, i) => {
      const b = el("button", { type: "button", "aria-label": `Capítulo ${i + 1}: ${c.titulo}`, title: c.titulo });
      b.addEventListener("click", () => irPara(i));
      return b;
    }));
    history.replaceState(null, "", idxMarco >= 0 ? `#b3d=${id}&marco=${marcoInicial}` : `#b3d=${id}`);
    mostrarTexto();
    const nMarcos = marcosDoBairro(estado.caps).length;
    ui.capaLocal.textContent = `Regional ${p.regional}`;
    ui.capaNome.textContent = p.nome;
    ui.capaNome.classList.toggle("longo", p.nome.split(/\s+/).some((w) => w.length > 9) || p.nome.length > 16);
    ui.capaFrase.textContent = sintese(p);
    ui.capaSobre.textContent = [`${estado.caps.length} capítulos`, nMarcos && `${nMarcos} ${plural(nMarcos, "maquete")}`].filter(Boolean).join(" · ");
    mostrarCapa(idxMarco < 0); // quem chega por um marco vai direto a ele

    const vez = ++estado.vez;
    const noCentro = partida ? voarAoCentro(partida, f) : null;
    await montar(f, vez, noCentro);
  }

  /** baixa e monta a maquete; também é o que "Tentar de novo" chama */
  async function montar(f: FormaBairro, vez: number, noCentro: Promise<void> | null = null): Promise<void> {
    dlg.classList.remove("b3d-so-texto");
    avisar("Carregando a maquete…");
    const { id } = f.properties;
    const falhou = (texto: string, tentar?: () => void) => {
      voo.sumir();
      dlg.classList.remove("b3d-voando");
      dlg.classList.add("b3d-so-texto"); // a capa, se estiver aberta, fica: "Começar" leva ao texto
      avisar(texto, { tentar });
    };
    try { await baixarTudo(id); } catch (erro) {
      if (estado.vez !== vez) return;
      console.error("A maquete 3D não baixou", erro);
      falhou("A maquete 3D não baixou. A história continua aqui.", () => void montar(f, vez));
      return;
    }
    if (estado.vez !== vez) return;
    if (!montarCena()) { falhou("Este navegador não abre a maquete 3D. A história continua aqui."); return; }
    await noCentro;
    if (estado.vez !== vez) return;
    const cor = montarMaquete(f, vez, noCentro ? LENTA : 0);
    ligarLaco();
    if (!noCentro) return;
    // o contorno deita sobre o chão, no lugar exato da laje, e some quando ela começa a subir
    voo.pintar(cor);
    await voo.ir(() => tampaNaTela(0));
    if (estado.vez !== vez) return;
    dlg.classList.remove("b3d-voando");
    voo.sumir();
  }

  /** o contorno sai do mapa e vai para o meio do espaço livre, visto de cima */
  function voarAoCentro({ pontos, cor }: NoMapa, f: FormaBairro): Promise<void> {
    const pr = projecao(f), w = dlg.clientWidth, h = dlg.clientHeight, l = livre(w, h);
    const k = (Math.min(l.larg, l.alt) * 0.62) / S;
    const destino = f.geometry.coordinates[0].map(([lon, lat]): Ponto => { const [x, z] = pr.xz(lon, lat); return [l.x + x * k, l.y + z * k]; });
    voo.mostrar(pontos, cor);
    return voo.ir(() => destino);
  }

  /** a parte da tela que o texto não cobre: ao lado dele ou, no celular, acima */
  function livre(w: number, h: number) {
    const p = ui.painel.getBoundingClientRect();
    return w > 820 ? { x: (w + p.right) / 2, y: h / 2, larg: w - p.right, alt: h } : { x: w / 2, y: p.top / 2, larg: w, alt: p.top };
  }

  /** o contorno da laje na altura dada, em px da tela, pela câmera atual */
  function tampaNaTela(altura: number): Ponto[] {
    const { camera } = R!, w = ui.palco.clientWidth, h = ui.palco.clientHeight;
    camera.updateMatrixWorld();
    return estado.bairro!.topo.map((v) => { const q = v.clone().setY(altura).project(camera); return [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h]; });
  }

  /** fecha pelo caminho de volta: a laje vira contorno, e o contorno volta ao lugar dele no mapa */
  async function sair() {
    if (estado.saindo || !dlg.open) return;
    if (REDUZIR) { dlg.close(); return; }
    estado.saindo = true;
    const vez = ++estado.vez;
    document.documentElement.classList.remove("b3d-aberto");
    const casa = estado.bairro && R && estado.grupo ? noMapa(estado.bairro.id) : null;
    dlg.classList.add("b3d-saindo");
    if (casa && R) {
      const { camera, controls } = R, THREE = T!.THREE;
      estado.rodando = false; // daqui em diante a câmera é deste voo, que endireita o norte enquanto sobe
      const alvo = controls.target.clone(), esf = new THREE.Spherical().setFromVector3(camera.position.clone().sub(alvo));
      const volta = Math.PI * 2, theta = esf.theta - volta * Math.round(esf.theta / volta);
      const mirar = (k: number) => {
        camera.position.setFromSpherical(new THREE.Spherical(esf.radius, esf.phi + (0.02 - esf.phi) * k, theta * (1 - k))).add(alvo);
        camera.lookAt(alvo);
        return tampaNaTela(ALT);
      };
      voo.mostrar(mirar(0), estado.cor);
      voo.pintar(casa.cor);
      await voo.ir(() => casa.pontos, mirar);
    } else await new Promise((r) => setTimeout(r, ms("media")));
    if (estado.vez === vez && dlg.open) dlg.close();
  }

  /** devolve a cor da tampa; `espera` segura a entrada enquanto o contorno ainda está voando */
  function montarMaquete(f: FormaBairro, vez: number, espera: number): string {
    const { THREE } = T!;
    const { scene, camera, controls, renderer } = R!;
    const b = montarBairro(f);
    estado.grupo = b.grupo;
    estado.cor = b.cor;
    scene.add(b.grupo);
    const agora = performance.now() + (REDUZIR ? 0 : espera);
    const dur = REDUZIR ? 0 : 1;

    // a laje sobe do chão
    b.subir.scale.y = REDUZIR ? 1 : 0.001;
    estado.entrada.push({ t0: agora, d: CENA * dur, f: (t) => { b.subir.scale.y = Math.max(0.001, ENTRAR(t)); } });
    b.vizinhos.material.opacity = 0;
    b.veu.material.opacity = 0;
    estado.entrada.push({ t0: agora, d: CENA * dur, f: (t) => { b.vizinhos.material.opacity = 0.32 * t; b.veu.material.opacity = 0.06 * t; } });

    // alvos de câmera e etiquetas: um por capítulo
    const marcos = marcosDoBairro(estado.caps);
    // diâmetro da base de cada miniatura, em fração do bairro: encolhe com a quantidade (o Centro tem 5)
    const fracBase = Math.max(0.15, 0.33 / Math.sqrt(Math.max(1, marcos.length)) * (marcos.length > 1 ? 1.15 : 1));
    const posMarco = new Map<string, Three.Vector3>();
    const anel = f.geometry.coordinates[0].map(([lon, lat]) => b.pr.xz(lon, lat));
    estado.bairro = { id: f.properties.id, topo: anel.map(([x, z]) => new THREE.Vector3(x, 0, z)), raio: Math.max(...anel.map(([x, z]) => Math.hypot(x, z))) };
    redimensionar(); // a névoa e a distância dependem do raio
    const reais = marcos.map((c) => b.pr.xz(c.lng ?? MARCOS[c.marco].lng, c.lat ?? MARCOS[c.marco].lat));
    const { posicoes, r: raioEfetivo } = assentar(reais, anel, (fracBase * S) / 2);
    const frac = (raioEfetivo * 2) / S;
    posicoes.forEach(([x, z], k) => posMarco.set(marcos[k].marco, new THREE.Vector3(x, ALT, z)));

    // ruas e árvores: quase sempre já chegaram; se não, aparecem quando chegarem
    baixar(`maquete/${f.properties.id}`).then((d) => {
      if (estado.vez !== vez) return;
      b.vestir(d);
      const arvores = plantar(THREE, lugaresDasArvores(d, anel, posicoes.map(([x, z]) => ({ x, z, r: raioEfetivo })), celular() ? 420 : 1100), ALT);
      b.subir.add(arvores);
      estado.sujo = true;
      renderer.shadowMap.needsUpdate = true;
    }).catch(() => {});

    const pinos = new Map<number, Pino>();
    let ordem = 0;
    estado.caps.forEach((c, i) => {
      if (c.tipo === "ponto" && c.lat != null && c.lng != null) {
        const novo = pino(), { g } = novo;
        const [x, z] = b.pr.xz(c.lng, c.lat);
        g.position.set(x, ALT, z);
        b.grupo.add(g);
        pinos.set(i, novo);
        const atraso = 1000 + ordem++ * 140;
        if (!REDUZIR) {
          g.visible = false;
          estado.entrada.push({ t0: agora + atraso, d: LENTA, f: (t) => { g.visible = true; g.position.y = ALT + 40 * (1 - ENTRAR(t)); } });
        }
        const et = el("span", { class: "b3d-etiqueta", texto: c.rotulo || c.titulo });
        ui.etiquetas.append(et);
        estado.alvos.push({ cap: i, obj: g, alto: novo.topo + 2, et, pronto: true, ...FORA_DA_TELA });
      }
    });
    estado.pinos = pinos;

    // cada miniatura tem um disco guardando o lugar até ela pousar
    const lugares = marcos.map((c) => {
      const m = MARCOS[c.marco], pos = posMarco.get(c.marco)!, rotulo = m.rotulo || m.nome;
      const slot = new THREE.Group();
      slot.position.copy(pos);
      const disco: Disco = new THREE.Mesh(new THREE.CircleGeometry(raioEfetivo * 0.94, 64), new THREE.MeshBasicMaterial({ color: 0x2f37c4, transparent: true, opacity: 0, depthWrite: false }));
      disco.rotation.x = -Math.PI / 2;
      disco.position.set(pos.x, ALT + 0.25, pos.z);
      b.grupo.add(slot, disco);
      const et = el("span", { class: "b3d-etiqueta b3d-etiqueta-marco", texto: rotulo });
      ui.etiquetas.append(et);
      const alvo: Alvo = { marco: c.marco, obj: slot, alto: 4, et, pronto: false, ...FORA_DA_TELA };
      estado.alvos.push(alvo);
      return { c, m, pos, slot, disco, et, alvo, rotulo };
    });
    const pousar = (quais: typeof lugares) => {
      let faltam = quais.length;
      const falharam: typeof lugares = [];
      if (faltam) avisar(faltam > 1 ? "Carregando as miniaturas…" : "Carregando a miniatura…", { canto: true });
      else avisar(null);
      for (const lugar of quais) {
        const { c, m, pos, slot, disco, et, alvo, rotulo } = lugar;
        et.textContent = rotulo;
        et.classList.remove("falhou");
        estado.discos.add(disco);
        carregarMarco(m.arquivo).then((cena) => {
          if (estado.vez !== vez) return;
          refletir(cena);
          const modelo = cena.clone();
          const caixa = new THREE.Box3().setFromObject(modelo);
          const diam = Math.max(caixa.max.x - caixa.min.x, caixa.max.z - caixa.min.z);
          const esc = (frac * S) / diam;
          alvo.alto = (m.altura + 4) * esc;
          alvo.pronto = true;
          slot.add(modelo);
          renderer.shadowMap.needsUpdate = true;
          estado.sujo = true;
          const t0 = Math.max(performance.now(), agora + LENTA * dur);
          const guardou = () => { estado.discos.delete(disco); disco.visible = false; };
          if (REDUZIR) { slot.scale.setScalar(esc); guardou(); }
          else {
            slot.scale.setScalar(0.0001);
            estado.entrada.push({ t0, d: CENA, f: (t) => {
              slot.scale.setScalar(Math.max(0.0001, esc * MOLA(t)));
              slot.position.y = pos.y + 18 * (1 - ENTRAR(t));
              if (t > 0.5) guardou();
            } });
          }
          if (!estado.capa && !estado.mexeu && estado.caps[estado.cap].marco === c.marco) voar(false);
        }).catch((erro) => {
          if (estado.vez !== vez) return;
          console.error(`A miniatura ${m.arquivo} não carregou`, erro);
          falharam.push(lugar);
          et.textContent = `${rotulo} (não carregou)`;
          alvo.pronto = true; // a etiqueta aparece mesmo sem a miniatura
          estado.discos.delete(disco);
          disco.material.opacity = 0.3;
          estado.sujo = true;
        }).finally(() => {
          if (estado.vez !== vez || --faltam) return;
          if (!falharam.length) { avisar(null); return; }
          avisar(falharam.length > 1 ? `${falharam.length} miniaturas não carregaram.` : "Uma miniatura não carregou.", { canto: true, tentar: () => pousar(falharam) });
        });
      }
    };
    estado.posMarco = posMarco;
    estado.frac = frac;
    pousar(lugares);

    // câmera começa alta e longe e desce para a vista geral
    controls.target.set(0, ALT * 0.5, 0);
    const r0 = raioGeral() * (REDUZIR ? 1 : espera ? 1.15 : 1.6);
    camera.position.setFromSphericalCoords(r0, espera ? 0.3 : 0.5, espera ? 0 : -0.5).add(controls.target);
    controls.update();
    voar(true, espera); // o texto do capítulo já entrou quando a camada abriu
    return b.cor;
  }

  function raioGeral() {
    // a vista geral enquadra o bairro inteiro, em qualquer ângulo do giro; em tela estreita, afasta até caber na largura
    const raio = estado.bairro?.raio ?? S * 0.55;
    return Math.max(S * 1.75, (raio * 1.18) / (Math.tan((16 * Math.PI) / 180) * estado.aspecto));
  }

  function vistaDoCapitulo(c: Capitulo): Vista {
    const { THREE } = T!;
    if (estado.capa) return { alvo: new THREE.Vector3(0, ALT * 0.5, 0), raio: raioGeral() * 1.02, polar: 0.72, giro: true, meia: S * 0.8 };
    const p = c.tipo === "marco" && c.marco ? estado.posMarco?.get(c.marco) : undefined;
    if (p && c.marco) {
      const r = estado.frac * S * 1.9 * Math.max(1, 1.2 / estado.aspecto);
      const a = estado.alvos.find((x) => x.marco === c.marco);
      return { alvo: new THREE.Vector3(p.x, ALT + (a ? a.alto * 0.3 : 4), p.z), raio: r, polar: 0.98, giro: false, frente: MARCOS[c.marco].frente, meia: estado.frac * S * 0.8 };
    }
    const g = c.tipo === "ponto" ? estado.pinos?.get(estado.cap)?.g : undefined;
    if (g) {
      return { alvo: new THREE.Vector3(g.position.x, ALT + 6, g.position.z), raio: S * 0.8 * Math.max(1, 1.2 / estado.aspecto), polar: 0.92, giro: false, meia: S * 0.45 };
    }
    return { alvo: new THREE.Vector3(0, ALT * 0.5, 0), raio: raioGeral(), polar: 0.9, giro: true, meia: S * 0.8 };
  }

  /** Leva a câmera ao alvo do capítulo atual, interpolando em coordenadas esféricas em volta do alvo */
  function voar(instantaneo: boolean, espera = 0) {
    if (!R || !estado.grupo) return;
    const { THREE } = T!;
    const { camera, controls } = R;
    const v = vistaDoCapitulo(estado.caps[estado.cap]);
    const inicio = { alvo: controls.target.clone(), esf: new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)) };
    // no marco, vai para a frente do prédio pelo caminho mais curto; fora dele, mantém o lado de onde se olha, com um
    // pequeno giro para dar movimento
    let theta = inicio.esf.theta + (instantaneo || REDUZIR ? 0 : 0.35);
    if (v.frente != null) {
      const volta = Math.PI * 2, d = (v.frente * Math.PI) / 180 - inicio.esf.theta;
      theta = inicio.esf.theta + d - volta * Math.round(d / volta);
    }
    const de = { ...inicio, luz: estado.luz || { theta, meia: v.meia } };
    const para = { alvo: v.alvo, esf: new THREE.Spherical(v.raio, v.polar, theta), luz: { theta, meia: v.meia } };
    controls.autoRotate = v.giro && !REDUZIR;
    if (instantaneo && REDUZIR) {
      controls.target.copy(para.alvo);
      camera.position.setFromSpherical(para.esf).add(para.alvo);
      controls.update();
      iluminar(para.luz, para.alvo);
      estado.tween = null;
      return;
    }
    // quanto mais longe, mais tempo; no caminho a câmera se afasta um pouco, para passar por cima do que há no meio
    const passeio = de.alvo.distanceTo(para.alvo) / S;
    const longe = passeio + Math.abs(para.esf.radius - de.esf.radius) / S / 2 + (Math.abs(para.esf.theta - de.esf.theta) + Math.abs(para.esf.phi - de.esf.phi)) / 3;
    estado.tween = { t0: performance.now() + espera, d: REDUZIR ? 1 : Math.min(CENA * 1.5, LENTA + CENA * 0.7 * longe), arco: S * 0.45 * passeio, de, para };
  }

  function irPara(i: number) {
    if (estado.saindo || i >= estado.caps.length) return;
    estado.mexeu = false;
    if (estado.capa || i < 0) {
      // da capa só se vai ao primeiro capítulo, e dele se volta a ela
      if (estado.capa && i < 0) return;
      mostrarCapa(i < 0);
      if (i >= 0) animarTexto();
    } else {
      estado.cap = i;
      mostrarTexto();
    }
    voar(false);
  }

  /** tela de título: nome grande e uma frase, com a maquete girando ao lado; o texto do capítulo espera atrás */
  function mostrarCapa(sim: boolean) {
    const era = estado.capa;
    estado.capa = sim;
    ui.capa.hidden = !sim;
    dlg.classList.toggle("b3d-na-capa", sim);
    ui.painel.inert = sim;
    if (sim) { estado.cap = 0; ui.comecar.focus({ preventScroll: true }); }
    else if (era) ui.prox.focus({ preventScroll: true });
  }

  function mostrarTexto() {
    const c = estado.caps[estado.cap];
    const n = estado.caps.length;
    ui.passo.textContent = `Capítulo ${estado.cap + 1} de ${n}`;
    ui.destaque.hidden = !c.destaque;
    ui.destaque.replaceChildren(...(c.destaque ? [pixels(c.destaque.valor), el("figcaption", { texto: c.destaque.legenda })] : []));
    ui.titulo.textContent = c.titulo;
    ui.texto.replaceChildren(...c.texto.map((t) => el("p", { texto: t })));
    if (c.citacao) ui.texto.append(el("blockquote", { class: "b3d-fala" }, [el("p", { texto: `“${c.citacao.texto}”` }), el("footer", { texto: c.citacao.autor })]));
    const destino = c.marcoEmOutroBairro;
    if (destino && MARCOS[destino.marco] && !MARCOS[destino.marco].revisao) {
      const nome = nomeBairro(destino.id);
      const link = el("a", { href: `#b3d=${destino.id}&marco=${destino.marco}`, texto: `Abrir a maquete no ${nome}` });
      link.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        void abrir(destino.id, destino.marco);
        (ui.progresso.children[estado.cap] as HTMLElement | undefined)?.focus();
      });
      ui.texto.append(el("p", {}, link));
    }
    const fontes = c.fonte || [];
    ui.fonte.hidden = !fontes.length;
    ui.fonte.open = false;
    ui.fonte.replaceChildren(
      el("summary", { texto: fontes.length === 1 ? "Fonte" : `Fontes (${fontes.length})` }),
      el("ul", {}, fontes.map((x) => el("li", {}, x.url ? el("a", { href: x.url, ...(x.url.startsWith("#") ? {} : { target: "_blank", rel: "noopener" }), texto: x.nome }) : x.nome))),
    );
    // link para uma seção da página: fecha a camada antes de rolar até ela
    for (const a of ui.fonte.querySelectorAll('a[href^="#"]')) a.addEventListener("click", () => dlg.close());
    ui.prox.lastElementChild!.textContent = estado.cap === n - 1 ? "Voltar ao mapa" : "Próximo";
    [...ui.progresso.children].forEach((b, k) => { b.setAttribute("aria-current", String(k === estado.cap)); b.classList.toggle("lido", k < estado.cap); });
    animarTexto();
    ui.conteudo.scrollTop = 0;
    estado.sujo = true;
  }
  function animarTexto() { ui.conteudo.classList.remove("entrando"); void ui.conteudo.offsetWidth; ui.conteudo.classList.add("entrando"); }

  // -----------------------------------------------------------------------------------------------------
  // laço de render (só com a camada aberta)
  // -----------------------------------------------------------------------------------------------------
  function quadro(agora: number) {
    if (!estado.rodando || !R) return;
    requestAnimationFrame(quadro);
    const { THREE } = T!;
    const { renderer, scene, camera, controls } = R;

    // só redesenha quando algo muda: parada, a maquete não gasta bateria
    let mudou = estado.sujo || estado.entrada.length > 0 || !!estado.tween;
    estado.sujo = false;
    if (estado.entrada.length) renderer.shadowMap.needsUpdate = true;
    estado.entrada = estado.entrada.filter((a) => {
      if (agora < a.t0) return true;
      const t = a.d ? Math.min(1, (agora - a.t0) / a.d) : 1;
      a.f(t);
      return t < 1;
    });

    const tw = estado.tween;
    if (tw) {
      const t = Math.min(1, Math.max(0, (agora - tw.t0) / tw.d));
      const e = MOVER(t);
      controls.target.lerpVectors(tw.de.alvo, tw.para.alvo, e);
      const s = new THREE.Spherical(
        tw.de.esf.radius + (tw.para.esf.radius - tw.de.esf.radius) * e + tw.arco * Math.sin(Math.PI * e),
        tw.de.esf.phi + (tw.para.esf.phi - tw.de.esf.phi) * e,
        tw.de.esf.theta + (tw.para.esf.theta - tw.de.esf.theta) * e,
      );
      camera.position.setFromSpherical(s).add(controls.target);
      iluminar({
        theta: tw.de.luz.theta + (tw.para.luz.theta - tw.de.luz.theta) * e,
        meia: tw.de.luz.meia + (tw.para.luz.meia - tw.de.luz.meia) * e,
      }, controls.target);
      if (t >= 1) estado.tween = null;
    }
    if (controls.update()) mudou = true;
    if ((estado.discos.size || (!estado.capa && estado.pinos?.has(estado.cap))) && !REDUZIR) mudou = true;
    if (!mudou) return;

    // pino do capítulo atual pulsa; os outros ficam discretos
    if (estado.pinos) for (const [i, { aro, cabeca }] of estado.pinos) {
      const ativo = !estado.capa && i === estado.cap;
      const k = ativo && !REDUZIR ? 1 + 0.25 * Math.sin(agora / 260) : 1;
      aro.scale.setScalar(ativo ? k * 1.4 : 1);
      cabeca.scale.setScalar(ativo ? 1.25 : 0.85);
      aro.material.opacity = ativo ? 0.95 : 0.45;
    }

    // o lugar da miniatura que ainda não chegou respira
    for (const d of estado.discos) d.material.opacity = REDUZIR ? 0.3 : 0.28 + 0.12 * Math.sin(agora / 320);

    renderer.render(scene, camera);

    // etiquetas HTML presas aos marcos e pinos
    const w = ui.palco.clientWidth, h = ui.palco.clientHeight;
    const v = new THREE.Vector3();
    const c = estado.caps[estado.cap];
    for (const a of estado.alvos) {
      a.obj.getWorldPosition(v);
      v.y += a.alto;
      v.project(camera);
      const atras = v.z > 1;
      const ativo = !estado.capa && (a.marco ? c.marco === a.marco : a.cap === estado.cap);
      const visivel = !atras && (a.pronto && a.obj.visible) && Math.abs(v.x) < 1.02;
      // perto da borda, a etiqueta encosta nela em vez de ser cortada
      const meia = (a.et.offsetWidth || 120) / 2 + 8;
      a.x = Math.max(meia, Math.min(w - meia, ((v.x + 1) / 2) * w)); a.y = ((1 - v.y) / 2) * h;
      a.et.style.transform = `translate(${a.x}px, ${a.y}px) translate(-50%, -100%)`;
      a.et.classList.toggle("ativa", ativo);
      a.ativo = ativo; a.visivel = visivel;
    }
    // etiquetas que se encavalam: fica a do capítulo atual e, depois, as mais perto da câmera (mais abaixo na tela)
    const postas: { x: number; y: number; lw: number }[] = [];
    const painel = ui.painel.getBoundingClientRect();
    const palco = ui.palco.getBoundingClientRect();
    for (const a of [...estado.alvos].sort((p, q) => (Number(q.ativo) - Number(p.ativo)) || (q.y - p.y))) {
      if (!a.visivel) { a.et.hidden = true; continue; }
      const lw = (a.et.offsetWidth || 120) / 2 + 4, lh = 24;
      const x = palco.left + a.x, y = palco.top + a.y;
      const sobreTexto = x + lw > painel.left && x - lw < painel.right && y > painel.top && y - lh < painel.bottom;
      const bate = postas.some((b) => Math.abs(b.x - a.x) < lw + b.lw && Math.abs(b.y - a.y) < lh);
      a.et.hidden = sobreTexto || (bate && !a.ativo);
      if (!a.et.hidden) postas.push({ x: a.x, y: a.y, lw });
    }
  }

  function ligarLaco() {
    if (estado.rodando) return;
    estado.rodando = true;
    estado.sujo = true;
    requestAnimationFrame(quadro);
  }

  function limparBairro() {
    estado.tween = null;
    estado.luz = null;
    estado.entrada = [];
    estado.alvos = [];
    estado.pinos = null;
    estado.posMarco = null;
    estado.bairro = null;
    estado.discos.clear();
    ui.etiquetas.replaceChildren();
    if (estado.grupo && R) {
      R.scene.remove(estado.grupo);
      // descarta o que foi criado para este bairro; as miniaturas ficam no cache (os clones dividem geometria e material)
      estado.grupo.traverse((o) => {
        if (o.userData.doMarco || !("geometry" in o)) return;
        (o.geometry as Three.BufferGeometry).dispose();
        for (const m of materiais(o)) { (m as Three.MeshBasicMaterial).map?.dispose(); m.dispose(); }
      });
    }
    estado.grupo = null;
  }

  function aoFechar() {
    estado.rodando = false;
    if (R) R.controls.autoRotate = false;
    limparBairro();
    voo.sumir();
    estado.saindo = false;
    estado.capa = false;
    dlg.classList.remove("b3d-saindo", "b3d-voando", "b3d-na-capa");
    estado.vez++; // o que ainda estiver baixando perde a vez
    document.documentElement.classList.remove("b3d-aberto");
    if (/^#b3d=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
    if (estado.origem?.isConnected) estado.origem.focus();
  }

  return { abrir, preparar: (id) => { baixarTudo(id).catch(() => {}); } };
}
