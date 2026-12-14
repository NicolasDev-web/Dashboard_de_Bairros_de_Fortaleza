import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../Cena";
import { aleatorio, prismaDePlanta } from "../util/geometria";

type Ponto = [number, number];
type Caixa = [x: number, y: number, z: number, largura: number, altura: number, fundo: number, giro?: number];

// Contornos do OSM já usados na oficina, em metros, com o norte em −z.
const PAPICU: Ponto[] = [[-13.1, 3.5], [-6.7, 4.4], [-7.4, 6.7], [3.2, 10.1], [3.9, 7.8], [16.6, 12.5], [20.4, 0.6], [-17.7, -13.2], [-19.7, -12.9], [-23.7, -0.6]];
const KENNEDY: Ponto[] = [[-86, -74], [-79, -59], [-35, -67], [152, -30], [132, 81], [10, 51], [-54, 48], [-144, 31], [-152, 22], [-135, -73]];
const AVENIDA_PAPICU: Ponto[] = [[-26.5, 13], [-17.1, 13.6], [-7, 15.8], [8.3, 20.7], [21.4, 21.4], [22.8, 18], [9.1, 17], [-6.1, 12.2], [-16.6, 10], [-26.6, 9.2]];
const AVENIDA_KENNEDY: Ponto[] = [[-19.2, 18.5], [-8.5, 18.7], [7.5, 17.4], [24, 14], [22.4, 10.7], [7.1, 13.8], [-8.7, 15.0], [-19.5, 14.8]];
const PALETA_CARROS = ["#e7e8e7", "#677787", "#344258", "#963d34", "#b8b2a9"];
const FOLHA = "#527d49";

function fachada(a: Ponto, b: Ponto, norte: Ponto) {
  const largura = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const meio: Ponto = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let nx = -(b[1] - a[1]) / largura;
  let nz = (b[0] - a[0]) / largura;
  if (nx * (meio[0] - norte[0]) + nz * (meio[1] - norte[1]) < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { largura, posicao: [meio[0], 0.12, meio[1]] as [number, number, number], giro: Math.atan2(nx, nz) };
}

function volumes(caixas: Caixa[]) {
  const pecas = caixas.map(([x, y, z, l, a, f, giro = 0]) =>
    new THREE.BoxGeometry(l, a, f).rotateY(giro).translate(x, y + a / 2, z),
  );
  const geometria = mergeGeometries(pecas);
  pecas.forEach((peca) => peca.dispose());
  return geometria;
}

function Blocos({ nome, caixas, material, sombra = true }: { nome: string; caixas: Caixa[]; material: THREE.Material; sombra?: boolean }) {
  const geometria = useMemo(() => volumes(caixas), [caixas]);
  useEffect(() => () => geometria.dispose(), [geometria]);
  return <mesh name={nome} geometry={geometria} material={material} castShadow={sombra} receiveShadow />;
}

function Massa({ nome, planta, altura, base = 0.12, teto, parede }: {
  nome: string; planta: Ponto[]; altura: number; base?: number; teto: THREE.Material; parede: THREE.Material;
}) {
  const geo = useMemo(() => prismaDePlanta(planta, altura, base), [planta, altura, base]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh name={nome} geometry={geo} material={[teto, parede]} castShadow receiveShadow />;
}

function texturaVidro() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext("2d")!;
  const r = aleatorio(27);
  const tintas = ["#37696d", "#477e80", "#5d8f8e", "#2e5b61", "#719a94", "#477373"];
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 4; j++) {
      const x = i * 32, y = j * 32;
      const cor = ctx.createLinearGradient(x, y, x, y + 32);
      cor.addColorStop(0, tintas[Math.floor(r() * tintas.length)]);
      cor.addColorStop(1, "#21494c");
      ctx.fillStyle = cor;
      ctx.fillRect(x, y, 32, 32);
      ctx.fillStyle = "rgba(201,230,220,.43)";
      ctx.fillRect(x + 2, y + 1, 29, 1);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function letreiro() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 96;
  const ctx = cv.getContext("2d")!;
  for (const [i, cor] of ["#72a647", "#2d83ac", "#438fb6"].entries()) {
    const y = 29 + i * 13;
    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.moveTo(7 + i * 3, y);
    ctx.bezierCurveTo(22, y - 5, 30, y + 14, 49, y + 6);
    ctx.bezierCurveTo(47, y + 25, 36, y + 28, 26, y + 19);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#17426a";
  ctx.textBaseline = "middle";
  ctx.font = "bold 49px system-ui, sans-serif";
  ctx.fillText("RioMar", 56, 53);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function useMateriais() {
  const materiais = useMemo(() => ({
    vidro: Object.assign(new THREE.MeshStandardMaterial({ map: texturaVidro(), roughness: 0.27, metalness: 0.16, side: THREE.DoubleSide }), { name: "Mat_Vidro_Reflexivo" }),
    logo: Object.assign(new THREE.MeshStandardMaterial({ map: letreiro(), alphaTest: 0.5, roughness: 0.7 }), { name: "Mat_Letreiro_RioMar" }),
  }), []);
  useEffect(() => () => Object.values(materiais).forEach((m) => {
    m.map?.dispose();
    m.dispose();
  }), [materiais]);
  return materiais;
}

function PainelVidro({ nome, largura, altura, colunas, linhas, curva = 0, base, material, fab }: {
  nome: string; largura: number; altura: number; colunas: number; linhas: number; curva?: number; base: number; material: THREE.Material; fab: Fabrica;
}) {
  const { vidro, perfis } = useMemo(() => {
    const passo = largura / colunas;
    const arco = (x: number) => curva * (1 - (2 * x / largura) ** 2);
    const posicoes: number[] = [];
    const uv: number[] = [];
    const indices: number[] = [];
    const estrutura: Caixa[] = [];
    for (let i = 0; i < colunas; i++) {
      const x0 = -largura / 2 + passo * i;
      const x1 = x0 + passo;
      const z0 = arco(x0), z1 = arco(x1);
      posicoes.push(x0, 0, z0, x1, 0, z1, x1, altura, z1, x0, altura, z0);
      const u0 = (i % 8 + 0.03) / 8, u1 = (i % 8 + 0.97) / 8;
      uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
      const k = i * 4;
      indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
      const comprimento = Math.hypot(passo, z1 - z0);
      const giro = Math.atan2(z0 - z1, passo);
      for (let j = 0; j <= linhas; j++) {
        estrutura.push([(x0 + x1) / 2, j * altura / linhas - 0.025, (z0 + z1) / 2 + 0.02, comprimento + 0.03, 0.06, 0.09, giro]);
      }
      estrutura.push([x0, 0, z0 + 0.02, 0.065, altura, 0.10]);
    }
    estrutura.push([largura / 2, 0, 0.02, 0.065, altura, 0.10]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(posicoes, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return { vidro: g, perfis: volumes(estrutura) };
  }, [altura, colunas, curva, largura, linhas]);
  useEffect(() => () => { vidro.dispose(); perfis.dispose(); }, [vidro, perfis]);
  return (
    <group position-y={base} name={nome}>
      <mesh name={`${nome}_Panos`} geometry={vidro} material={material} receiveShadow />
      <mesh name={`${nome}_Caixilhos`} geometry={perfis} material={fab.cor("#859196", 0.46)} castShadow />
    </group>
  );
}

function Torre({ x, z, giro, altura, largura, profundidade, heliponto = false, vidro, fab }: {
  x: number; z: number; giro: number; altura: number; largura: number; profundidade: number; heliponto?: boolean;
  vidro: THREE.Material; fab: Fabrica;
}) {
  const pisos = heliponto ? 14 : 9;
  const lajes: Caixa[] = Array.from({ length: pisos }, (_, i) =>
    [0, 1.45 + (altura - 2.6) * i / pisos, profundidade / 2 + 0.1, largura * 0.74, 0.17, 0.30],
  );
  return (
    <group name="Torre_Comercial" position={[x, 0.12, z]} rotation-y={giro}>
      <Blocos nome="Torre_Nucleo_e_Coroamento" material={fab.cor("#d9dedb")} caixas={[
        [0, 0, 0, largura, altura, profundidade],
        [0, altura, -0.35, largura * 0.69, 0.52, profundidade * 0.68],
        [0, 1.05, profundidade / 2 + 0.6, largura * 0.68, 0.17, 1.5],
      ]} />
      <group position-z={profundidade / 2 + 0.02}>
        <PainelVidro nome="Torre_Fachada" largura={largura - 0.42} altura={altura - 0.8} linhas={pisos} colunas={7} base={0.22} material={vidro} fab={fab} />
      </group>
      <group position-x={-largura / 2 - 0.02} rotation-y={-Math.PI / 2}>
        <PainelVidro nome="Torre_Lateral" largura={profundidade - 0.3} altura={altura - 0.8} linhas={pisos} colunas={4} base={0.22} material={vidro} fab={fab} />
      </group>
      <group position-z={-profundidade / 2 - 0.02} rotation-y={Math.PI}>
        <PainelVidro nome="Torre_Fundos" largura={largura - 0.65} altura={altura - 0.8} linhas={pisos} colunas={7} base={0.22} material={vidro} fab={fab} />
      </group>
      <Blocos nome="Torre_Faixas_Brancas" material={fab.cor("#ecede5")} caixas={lajes} />
      {heliponto && (
        <group name="Heliponto" position-y={altura + 0.55}>
          <mesh name="Heliponto_Plataforma" material={fab.cor("#536668")} position-y={0.05} castShadow>
            <cylinderGeometry args={[1.47, 1.47, 0.1, 24]} />
          </mesh>
          <Blocos nome="Heliponto_Marca" material={fab.cor("#eae9d8")} caixas={[
            [-0.26, 0.101, 0, 0.10, 0.015, 0.86],
            [0.26, 0.101, 0, 0.10, 0.015, 0.86],
            [0, 0.101, 0, 0.52, 0.015, 0.10],
          ]} sombra={false} />
        </group>
      )}
    </group>
  );
}

function Letreiro({ material, largura, x = 0, y, z }: {
  material: THREE.Material; largura: number; x?: number; y: number; z: number;
}) {
  return (
    <mesh name="Letreiro_RioMar" position={[x, y, z]} material={material}>
      <planeGeometry args={[largura, largura * 0.375]} />
    </mesh>
  );
}

function Palm({ x, z, altura, giro, fab }: { x: number; z: number; altura: number; giro: number; fab: Fabrica }) {
  return (
    <group position={[x, 0.18, z]} rotation-y={giro}>
      <mesh name="Palmeira_Estipe" position-y={altura / 2} material={fab.cor("#96836d")} castShadow>
        <cylinderGeometry args={[0.07, 0.11, altura, 6]} />
      </mesh>
      <group position-y={altura}>
        {Array.from({ length: 7 }, (_, i) => (
          <group key={i} rotation-y={Math.PI * 2 * i / 7}>
            <mesh name="Palmeira_Folha" position={[0.50, 0.06, 0]} rotation-z={-0.18 + (i % 2) * 0.42} material={fab.cor(i % 2 ? "#71924f" : FOLHA)} scale={[0.66, 0.075, 0.155]} castShadow>
              <sphereGeometry args={[1, 5, 3]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function Patio({ largura, fundo, fab }: { largura: number; fundo: number; fab: Fabrica }) {
  const { vagas, carros, palmeiras } = useMemo(() => {
    const r = aleatorio(Math.round(largura * 10));
    const vagas: Caixa[] = [], carros: Caixa[][] = PALETA_CARROS.map(() => []);
    for (const lado of [-1, 1]) {
      for (let n = 0; n < 2; n++) {
        const z = 2.9 + n * 2.4;
        for (let x = 2.15; x < largura / 2 - 0.55; x += 1.05) {
          vagas.push([lado * x, 0.024, z, 0.042, 0.014, 1.48]);
          if (r() < 0.62) carros[Math.floor(r() * carros.length)].push([lado * (x - 0.48), 0.025, z, 0.66, 0.30, 1.34]);
        }
      }
    }
    return {
      vagas,
      carros,
      palmeiras: [-1, 1].flatMap((lado) => [2.1, 5.1].map((z, i) => [lado * (1.7 + i * 0.12), z] as Ponto)),
    };
  }, [largura]);
  const cruzamento: Caixa[] = Array.from({ length: 6 }, (_, i) => [0, 0.044, fundo - 1.56 + i * 0.21, 2.20, 0.01, 0.10]);
  return (
    <group name="Patio_de_Acesso">
      <Blocos nome="Pavimento_e_Circulacao" material={fab.cor("#6f7b80")} caixas={[[0, -0.04, fundo / 2, largura, 0.065, fundo]]} />
      <Blocos nome="Calcada_e_Passeio_Central" material={fab.cor("#d9d5c7")} caixas={[
        [0, 0.028, 0.80, largura, 0.075, 1.60],
        [0, 0.032, fundo * 0.39, 2.5, 0.065, fundo * 0.79],
      ]} />
      <Blocos nome="Plantas_dos_Canteiros" material={fab.cor("#81985d")} caixas={[
        [-1.76, 0.034, 3.9, 0.48, 0.14, 4.9],
        [1.76, 0.034, 3.9, 0.48, 0.14, 4.9],
      ]} />
      <Blocos nome="Pintura_Vagas_e_Travessia" material={fab.cor("#d9dbc9")} caixas={[...vagas, ...cruzamento]} sombra={false} />
      {carros.map((grupo, i) => grupo.length > 0 && <Blocos key={i} nome={`Carros_Cor_${i}`} material={fab.cor(PALETA_CARROS[i], 0.43)} caixas={grupo} />)}
      <Blocos nome="Carros_Parabrisas" material={fab.cor("#2f4956", 0.4)} caixas={carros.flat().map(([x, y, z]) => [x, y + 0.27, z + 0.04, 0.55, 0.14, 0.78])} />
      {palmeiras.map(([x, z], i) => <Palm key={i} x={x} z={z} altura={2.0 + (i % 2) * 0.40} giro={i * 0.82} fab={fab} />)}
    </group>
  );
}

function Base({ fab }: { fab: Fabrica }) {
  return (
    <mesh name="Recorte_Urbano" position-y={0.06} material={fab.cor("#a4ae7e")} receiveShadow>
      <cylinderGeometry args={[31.75, 31.75, 0.12, 80]} />
    </mesh>
  );
}

export function RioMarFortaleza({ fab }: { fab: Fabrica }) {
  const mat = useMateriais();
  const entrada = fachada(PAPICU[5], PAPICU[6], [0, 0]);
  const lateral = fachada(PAPICU[4], PAPICU[5], [0, 0]);
  const alaTrade = fachada(PAPICU[2], PAPICU[3], [0, 0]);
  const garagem = fachada(PAPICU[9], PAPICU[8], [0, 0]);
  const teto = fab.cor("#cbc9bd");
  const creme = fab.cor("#c6b9a7");
  const verde = fab.cor("#86a994");
  return (
    <group name="RioMar_Fortaleza">
      <Base fab={fab} />
      <Massa nome="Avenida_e_Acessos_Papicu" planta={AVENIDA_PAPICU} base={0.12} altura={0.035} teto={fab.cor("#707b7d")} parede={fab.cor("#8e9591")} />
      <Blocos nome="Faixas_da_Avenida" material={fab.cor("#d9d7c4")} caixas={[
        ...[-24, -21, -18].map((x): Caixa => [x, 0.156, 11.1, 1.25, 0.01, 0.07, -0.05]),
        ...[-14, -11, -8].map((x, i): Caixa => [x, 0.156, 12.4 + i * 0.61, 1.25, 0.01, 0.07, -0.20]),
        ...[-3, 0, 3].map((x, i): Caixa => [x, 0.156, 14.8 + i * 0.94, 1.25, 0.01, 0.07, -0.30]),
        ...[7, 10, 13, 16, 19].map((x, i): Caixa => [x, 0.156, 18.36 + i * 0.15, 1.25, 0.01, 0.07, -0.05]),
      ]} sombra={false} />
      <Massa nome="Volume_do_Shopping" planta={PAPICU} altura={7.9} teto={teto} parede={creme} />
      <Torre x={-16.7} z={3.15} giro={-0.39} largura={7.2} profundidade={4.9} altura={20.3} heliponto vidro={mat.vidro} fab={fab} />

      <group name="Fachada_Acesso_Principal" position={entrada.posicao} rotation-y={entrada.giro}>
        <Patio largura={13} fundo={8.5} fab={fab} />
        <Blocos nome="Volumes_Verdes_e_Marquise" material={verde} caixas={[
          [-4.08, 0, 0.12, 4.1, 8.95, 0.72],
          [4.08, 0, 0.12, 4.1, 8.95, 0.72],
          [0, 6.1, 0.28, 4.4, 2.85, 0.72],
        ]} />
        <group position-z={0.55}>
          <PainelVidro nome="Entrada_Leste" largura={4.5} altura={5.9} colunas={5} linhas={4} base={0.22} material={mat.vidro} fab={fab} />
        </group>
        <Blocos nome="Marquise_do_Acesso" material={fab.cor("#e2e2dc")} caixas={[[0, 2.25, 0.98, 5.2, 0.19, 1.9]]} />
        <Letreiro material={mat.logo} largura={4.9} y={7.63} z={0.66} />
      </group>

      <group name="Fachada_Lauro_Nogueira" position={lateral.posicao} rotation-y={lateral.giro}>
        <Blocos nome="Pano_Verde_Lauro_Nogueira" material={verde} caixas={[[0, 0, 0.18, 13.1, 8.95, 0.78]]} />
        <group position-z={0.60}>
          <PainelVidro nome="Vitrine_Panoramica" largura={11.7} altura={4.65} colunas={11} linhas={3} base={0.84} material={mat.vidro} fab={fab} />
        </group>
        <Letreiro material={mat.logo} largura={6.0} y={7.38} z={0.64} />
        <Blocos nome="Calcada_da_Lauro" material={fab.cor("#ded6c5")} caixas={[[0, 0, 1.48, 13.3, 0.08, 2.5]]} />
      </group>

      <Blocos nome="Calcadas_do_Trade_Center" material={fab.cor("#ded6c5")} caixas={[
        [-15.6, 0.125, 7.05, 12, 0.10, 1.35, -0.13],
        [-7.6, 0.125, 8.65, 4.0, 0.10, 1.25, -0.24],
        [-0.7, 0.125, 10.75, 11.2, 0.10, 1.26, -0.30],
        [5.9, 0.125, 12.65, 3.3, 0.10, 1.30, -0.32],
      ]} />
      {([[-19.8, 7.7], [-14.6, 8.55], [-9.6, 10.0], [7.6, 14.55], [11.1, 15.8]] as Ponto[]).map(([x, z], i) => (
        <Palm key={i} x={x} z={z} altura={2.25 + 0.28 * (i % 3)} giro={i * 0.68} fab={fab} />
      ))}

      <group name="Ala_Junto_ao_Trade_Center" position={alaTrade.posicao} rotation-y={alaTrade.giro}>
        <Blocos nome="Reentrancia_da_Portaria" material={fab.cor("#545b5d")} caixas={[
          [-2.83, 0, 0.09, 2.5, 3.2, 0.22],
          [2.9, 3.2, 0.07, 2.7, 3.55, 0.16],
        ]} />
        <group position={[-2.83, 0, 0.25]}>
          <PainelVidro nome="Entrada_Trade_Center" largura={2.48} altura={2.95} colunas={4} linhas={2} base={0.10} material={mat.vidro} fab={fab} />
        </group>
        <Blocos nome="Brises_e_Marquise_Trade_Center" material={fab.cor("#e2e2dc")} caixas={[
          [-2.83, 2.55, 0.65, 2.95, 0.15, 1.38],
          ...[3.3, 3.89, 4.48, 5.07, 5.66, 6.25, 6.71].map((y): Caixa => [2.9, y, 0.21, 2.93, 0.12, 0.27]),
        ]} />
      </group>

      <group name="Fachada_Estacionamento_Oeste" position={garagem.posicao} rotation-y={garagem.giro}>
        <Blocos nome="Vazios_da_Garagem" material={fab.cor("#545b5d")} caixas={Array.from({ length: 6 }, (_, i) => [0, 0.65 + i * 1.10, 0.03, 11.7, 0.52, 0.08])} />
        <Blocos nome="Pilares_da_Garagem" material={creme} caixas={[-5.2, -2.6, 0, 2.6, 5.2].map((x) => [x, 0, 0.12, 0.34, 7.65, 0.20])} />
      </group>

      <Blocos nome="Cobertura_Casas_de_Maquinas" material={fab.cor("#a9afaa")} caixas={[
        [-12, 8.05, -3.6, 4.8, 0.48, 2.6, -0.31],
        [-3.4, 8.05, -4.0, 5.5, 0.64, 3.1, -0.31],
        [6.8, 8.05, -0.5, 5.7, 0.58, 2.3, -0.31],
        [12, 8.05, 2.0, 3.7, 0.37, 2.4, -0.31],
        [-5.5, 8.05, 2.7, 3.0, 0.42, 1.2, -0.31],
      ]} />
      <group position={[3.0, 8.03, 1.1]} rotation-y={-0.31}>
        <mesh name="Claraboia_Central" rotation-z={Math.PI / 2} material={fab.cor("#84a3ae", 0.34)} castShadow>
          <cylinderGeometry args={[1.45, 1.45, 7.6, 16, 1, false, 0, Math.PI]} />
        </mesh>
        {[-3.78, -1.9, 0, 1.9, 3.78].map((x) => (
          <mesh key={x} name="Arco_Metalico_Claraboia" position-x={x} rotation={[0, Math.PI / 2, 0]} material={fab.cor("#e1e6de")} castShadow>
            <torusGeometry args={[1.47, 0.052, 5, 16, Math.PI]} />
          </mesh>
        ))}
      </group>

      <group name="Recorte_Lagoa_Papicu" position={[24.8, 0.122, -9.2]}>
        <mesh name="Margem_Lagoa" rotation-x={-Math.PI / 2} scale={[4.3, 6.5, 1]} material={fab.cor("#789759")} receiveShadow>
          <circleGeometry args={[1, 32]} />
        </mesh>
        <mesh name="Agua_Lagoa" rotation-x={-Math.PI / 2} position-y={0.015} scale={[3.5, 5.6, 1]} material={fab.agua()} receiveShadow>
          <circleGeometry args={[1, 32]} />
        </mesh>
      </group>
    </group>
  );
}

export function RioMarKennedy({ fab }: { fab: Fabrica }) {
  const mat = useMateriais();
  // A frente é a superfície curva no grupo da entrada. A massa termina no alinhamento das extremidades.
  const planta = useMemo(() => KENNEDY.slice(3).map(([x, y]): Ponto => [x * 0.146, -y * 0.146 + 1.5]), []);
  const entrada = fachada(planta[6], planta[0], [0, 0]);
  const oeste = fachada(planta[6], planta[5], [0, 0]);
  const teto = fab.cor("#caccc7");
  const branco = fab.cor("#dadbd1");
  const topoVidro: Ponto[] = Array.from({ length: 17 }, (_, i): Ponto => {
    const x = -10.8 + i * 21.6 / 16;
    return [x, 0.41 + 0.63 * (1 - (x / 10.8) ** 2)];
  });
  return (
    <group name="RioMar_Kennedy">
      <Base fab={fab} />
      <Massa nome="Via_e_Entrada_Kennedy" planta={AVENIDA_KENNEDY} base={0.12} altura={0.035} teto={fab.cor("#707b7d")} parede={fab.cor("#8e9591")} />
      <Massa nome="Volume_Kennedy" planta={planta} altura={7.0} teto={teto} parede={branco} />

      <group name="Frente_Kennedy" position={entrada.posicao} rotation-y={entrada.giro}>
        <Patio largura={29} fundo={7.3} fab={fab} />
        <Blocos nome="Zocalo_e_Alas_Claras" material={branco} caixas={[
          [0, 0, 0.10, 25.4, 0.56, 0.31],
          [-11.9, 0, 0.16, 6.0, 6.98, 0.43],
          [11.9, 0, 0.20, 6.0, 6.98, 0.46],
        ]} />
        <group position-z={0.42}>
          <PainelVidro nome="Fachada_Curva_Verde" largura={21.6} altura={7.02} colunas={16} linhas={6} curva={0.63} base={0.28} material={mat.vidro} fab={fab} />
        </group>
        <Massa nome="Coroamento_Continuo_da_Fachada" planta={[...topoVidro, [10.8, -0.25], [-10.8, -0.25]]} base={7.29} altura={0.16} teto={teto} parede={fab.cor("#568a82")} />
        <Blocos nome="Faixas_Claras_e_Montantes" material={fab.cor("#a6b7b1")} caixas={[
          [-10.58, 0.11, 0.46, 0.58, 7.28, 0.31],
          [10.58, 0.11, 0.46, 0.58, 7.28, 0.31],
          ...[2.72, 3.85, 4.98].map((y): Caixa => [-2.9, y, 1.08, 12.6, 0.10, 0.08]),
        ]} />
        <Blocos nome="Marquise_Kennedy" material={fab.cor("#e0e4dd")} caixas={[
          [0, 1.75, 1.84, 5.8, 0.16, 1.56],
          [-2.56, 0.10, 2.30, 0.10, 1.68, 0.11],
          [2.56, 0.10, 2.30, 0.10, 1.68, 0.11],
        ]} />
        <Letreiro material={mat.logo} largura={5.2} x={6.58} y={5.58} z={1.02} />
      </group>

      <group name="Acesso_Lateral_Kennedy" position={oeste.posicao} rotation-y={oeste.giro}>
        <group position-z={0.13}>
          <PainelVidro nome="Vitrine_Lateral" largura={8.3} altura={3.5} colunas={7} linhas={3} base={0.55} material={mat.vidro} fab={fab} />
        </group>
        <Blocos nome="Recortes_e_Estacionamento_Lateral" material={fab.cor("#828b8e")} caixas={[
          [0, 4.35, 0.03, 13, 0.30, 0.15],
          [0, 5.30, 0.03, 13, 0.37, 0.15],
          [0, 6.18, 0.03, 13, 0.28, 0.15],
        ]} />
      </group>

      <Torre x={-15.65} z={7.95} giro={0.15} largura={5.4} profundidade={4.55} altura={12.8} vidro={mat.vidro} fab={fab} />
      <Blocos nome="Cobertura_Kennedy" material={fab.cor("#b3b9b6")} caixas={[
        [-10, 7.12, 0, 6.7, 0.45, 2.8, 0.16],
        [0.2, 7.12, -2.8, 5.1, 0.86, 3.95, 0.16],
        [12.1, 7.12, -2.35, 7.0, 0.52, 2.35, 0.16],
        [13.9, 7.12, 4.8, 5.5, 0.33, 1.35, 0.16],
      ]} />
      <Blocos nome="Claraboias_Kennedy" material={fab.cor("#a3c4c6", 0.35)} caixas={[
        [-6.1, 7.12, 4.1, 3.6, 0.32, 1.5, 0.15],
        [1.6, 7.12, 4.8, 3.9, 0.32, 1.5, 0.15],
        [7.9, 7.12, 5.35, 3.4, 0.32, 1.5, 0.15],
      ]} />
    </group>
  );
}
