import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fabrica } from "../../Cena";
import { aleatorio, texturaManchada } from "../../util/geometria";

/**
 * Casa de José de Alencar (Sítio Alagadiço Novo / UFC — Av. Washington Soares, 6055):
 *   - Casinha Natal de 1826 (way/414829909): casa colonial rural cearense singela caiada de branco,
 *     sem alpendre frontal, telhado de quatro águas em telhas capa-e-canal 3D, puxadinho nordeste e calçada de tijoleira.
 *   - Ruínas históricas em tijolo maciço do 1º Engenho a Vapor do Ceará (way/414830427).
 *   - Pavilhão térreo neocolonial avarandado da Pinacoteca/Museu UFC (way/1161503531, arq. Liberal de Castro).
 *   - Terreno campestre circular com mangueiras seculares frondosas e carnaúbas típicas.
 */
export const ALTURA_ETIQUETA = 14;

const urlPecas = new URL("../pecas/casaAlencar.glb", import.meta.url).href;

/** Mesmas 7 mangueiras cujos troncos ramificados foram esculpidos em blender/casaAlencar.py (x, y_blender, escala, rotGraus) */
const MANGUEIRAS: [number, number, number, number][] = [
  [12.8, -10.2, 1.06, 18],
  [-9.2, 13.2, 1.25, 45],
  [1.8, 14.5, 1.30, -25],
  [11.8, 17.2, 1.15, 70],
  [-21.5, -5.2, 1.12, 110],
  [-13.5, 19.8, 1.08, -60],
  [23.5, -3.8, 1.05, 145],
];

/** Carnaúbas cearenses nas clareiras ensolaradas da borda do sítio [x, z, altura, giro] */
const CARNAUBAS: [number, number, number, number][] = [
  [24.5, -13.5, 8.8, 0.4],
  [26.2, -7.8, 7.9, 1.7],
  [-24.8, -11.2, 8.4, 2.5],
  [-18.5, 17.5, 7.6, 0.9],
  [16.2, 19.2, 8.2, 3.1],
];

const FOLHAS_POR_CARNAUBA = 18;

/** Geometria orgânica suave para os tufos das copas das mangueiras (vértices fundidos -> normais suaves!) */
function criarTufoCopa() {
  const bruto = new THREE.IcosahedronGeometry(1, 2);
  const g = mergeVertices(bruto, 1e-4);
  bruto.dispose();
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ond =
      1 +
      0.10 * Math.sin(v.x * 3.4 + v.y * 2.1) +
      0.07 * Math.cos(v.z * 3.9 - v.x * 2.3) +
      0.05 * Math.sin(v.y * 5.2 + v.z * 2.7);
    v.multiplyScalar(ond);
    v.y *= 0.78;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Folha palmada arqueada em "V" para a copa globosa das carnaúbas cearenses */
function criarFolhaCarnauba(comp = 2.05) {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = 0.52 * t - 1.25 * t * t;
    const w = t < 0.18 ? 0.05 + t * 1.45 : 0.32 * (1 - t * 0.85) + 0.03;
    const z = comp * t;
    pos.push(-w, y - 0.06, z, 0, y, z, w, y - 0.06, z);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 3;
    const b = a + 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Disco circular chanfrado para o terreno campestre do Sítio Alagadiço Novo */
function criarDiscoTerreno(raio = 32.8, y0 = 0.01, y1 = 0.14) {
  const pts = [
    new THREE.Vector2(0, y0),
    new THREE.Vector2(raio, y0),
    new THREE.Vector2(raio, y1 - 0.04),
    new THREE.Vector2(raio - 0.16, y1),
    new THREE.Vector2(0, y1),
  ];
  const g = new THREE.LatheGeometry(pts, 64);
  // UV planar em metros para a textura de gramado não distorcer radialmente
  const pos = g.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / 9.5 + 0.5;
    uv[i * 2 + 1] = pos.getZ(i) / 9.5 + 0.5;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Clareira orgânica achatada de terra batida areia-rosada sob as árvores e ruínas */
function criarClareiraOrganica(rx: number, rz: number, semente: number) {
  const rnd = aleatorio(semente);
  const n = 20;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const f = 0.86 + rnd() * 0.26;
    pts.push(new THREE.Vector2(Math.cos(a) * rx * f, Math.sin(a) * rz * f));
  }
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts));
  g.rotateX(-Math.PI / 2);
  return g;
}

export function CasaAlencar({ fab }: { fab: Fabrica }) {
  const gltf = useLoader(GLTFLoader, urlPecas);

  const pecas = useMemo(() => {
    const cena = gltf.scene.clone(true);
    let idx = 0;
    cena.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      if (!m.name) m.name = `Sitio_Alencar_Peca_${idx++}`;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mt, k) => {
        if (mt && !mt.name) mt.name = `Mat_Sitio_Alencar_${k}`;
      });
    });
    return cena;
  }, [gltf]);

  const recursos = useMemo(() => {
    const texGrama = texturaManchada("#6a9147", 0.065, 1829, 128);
    const matGrama = Object.assign(
      new THREE.MeshStandardMaterial({ map: texGrama, roughness: 0.95, metalness: 0 }),
      { name: "Mat_Gramado_Sitio_Alagadico" },
    );

    const texTerra = texturaManchada("#ccb296", 0.055, 1826, 64);
    texTerra.repeat.set(3, 3);
    const matTerra = Object.assign(
      new THREE.MeshStandardMaterial({ map: texTerra, roughness: 0.94, metalness: 0 }),
      { name: "Mat_Terra_Batida_Areia" },
    );

    const matCopa = Object.assign(
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.88, metalness: 0 }),
      { name: "Mat_Folhagem_Mangueira" },
    );

    const matFolhaCarnauba = Object.assign(
      new THREE.MeshStandardMaterial({ color: "#5d8c38", roughness: 0.82, metalness: 0, side: THREE.DoubleSide }),
      { name: "Mat_Folha_Carnauba" },
    );

    return {
      geoTerreno: criarDiscoTerreno(32.8, 0.01, 0.14),
      geoClareiraLeste: criarClareiraOrganica(7.4, 6.2, 11),
      geoClareiraEngenho: criarClareiraOrganica(8.2, 5.8, 22),
      geoClareiraFundo: criarClareiraOrganica(11.5, 5.5, 33),
      geoTufo: criarTufoCopa(),
      geoFolha: criarFolhaCarnauba(),
      geoManga: new THREE.IcosahedronGeometry(0.11, 0),
      matGrama,
      matTerra,
      matCopa,
      matFolhaCarnauba,
    };
  }, []);

  useEffect(
    () => () => {
      recursos.matGrama.map?.dispose();
      recursos.matGrama.dispose();
      recursos.matTerra.map?.dispose();
      recursos.matTerra.dispose();
      recursos.matCopa.dispose();
      recursos.matFolhaCarnauba.dispose();
      recursos.geoTerreno.dispose();
      recursos.geoClareiraLeste.dispose();
      recursos.geoClareiraEngenho.dispose();
      recursos.geoClareiraFundo.dispose();
      recursos.geoTufo.dispose();
      recursos.geoFolha.dispose();
      recursos.geoManga.dispose();
    },
    [recursos],
  );

  // Tufos das 7 mangueiras seculares (9 lóbulos por árvore apoiados sobre as pontas das pernadas do Blender)
  const lobulosMangueira = useMemo(() => {
    const rnd = aleatorio(1865);
    const offsets: [number, number, number, number, string][] = [
      [0.0, 0.0, 7.1, 2.55, "#3b6e2c"],
      [-1.85, 0.95, 6.05, 2.15, "#28501e"],
      [1.75, 0.85, 6.2, 2.2, "#326026"],
      [0.15, -1.75, 5.95, 2.1, "#457933"],
      [-2.35, -0.85, 5.75, 1.85, "#2d5822"],
      [2.25, -0.9, 5.85, 1.85, "#3f7230"],
      [0.0, 2.15, 5.9, 1.95, "#264c1d"],
      [-1.05, 0.25, 7.65, 1.75, "#4c8139"],
      [1.05, -0.2, 7.55, 1.7, "#396a2b"],
    ];
    const lista: { x: number; y: number; z: number; rx: number; ry: number; rz: number; rot: number; cor: string }[] = [];
    MANGUEIRAS.forEach(([mx, myBl, esc, rotG], idxArv) => {
      const rad = THREE.MathUtils.degToRad(rotG);
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      // A mangueira frontal-direita (índice 0, fiel à foto) tem copa ligeiramente mais elevada para não cobrir a casinha
      const elevExtra = idxArv === 0 ? 0.65 : 0;
      for (const [ox, oyBl, ozBl, rBase, cor] of offsets) {
        const wx = mx + (ox * c - oyBl * s) * esc;
        const wyBl = myBl + (ox * s + oyBl * c) * esc;
        const wy = ozBl * esc + elevExtra;
        const wz = -wyBl;
        const r = rBase * esc * (0.94 + rnd() * 0.12);
        // Garante que nenhuma folhagem passe de r = 32.2 m
        if (Math.hypot(wx, wz) + r > 32.3) continue;
        lista.push({
          x: wx,
          y: wy,
          z: wz,
          rx: r * (0.96 + rnd() * 0.12),
          ry: r * (0.86 + rnd() * 0.12),
          rz: r * (0.96 + rnd() * 0.12),
          rot: rnd() * Math.PI * 2,
          cor,
        });
      }
    });
    return lista;
  }, []);

  // Microdetalhe fiel à foto real: mangas maduras amarelas/ocres caídas na terra batida sob a mangueira leste!
  const mangasCaidas = useMemo(() => {
    const rnd = aleatorio(1929);
    const out: [number, number, number][] = [];
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 1.1 + rnd() * 3.8;
      out.push([11.8 + Math.cos(a) * d, 0.2, 8.2 + Math.sin(a) * d * 0.85]);
    }
    return out;
  }, []);

  const refCopas = useRef<THREE.InstancedMesh>(null);
  const refMangas = useRef<THREE.InstancedMesh>(null);
  const refEstipes = useRef<THREE.InstancedMesh>(null);
  const refFolhas = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const cor = new THREE.Color();

    lobulosMangueira.forEach((l, i) => {
      o.position.set(l.x, l.y, l.z);
      o.rotation.set(0, l.rot, 0);
      o.scale.set(l.rx, l.ry, l.rz);
      o.updateMatrix();
      refCopas.current!.setMatrixAt(i, o.matrix);
      refCopas.current!.setColorAt(i, cor.set(l.cor));
    });
    refCopas.current!.instanceMatrix.needsUpdate = true;
    if (refCopas.current!.instanceColor) refCopas.current!.instanceColor.needsUpdate = true;
    refCopas.current!.computeBoundingSphere();

    mangasCaidas.forEach(([x, y, z], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, i * 1.1, 0);
      o.scale.set(1.2, 0.85, 0.95);
      o.updateMatrix();
      refMangas.current!.setMatrixAt(i, o.matrix);
    });
    refMangas.current!.instanceMatrix.needsUpdate = true;
    refMangas.current!.computeBoundingSphere();

    CARNAUBAS.forEach(([x, z, h, giro], i) => {
      o.position.set(x, 0.14 + h * 0.5, z);
      o.rotation.set(0, giro, 0);
      o.scale.set(1, h, 1);
      o.updateMatrix();
      refEstipes.current!.setMatrixAt(i, o.matrix);

      for (let f = 0; f < FOLHAS_POR_CARNAUBA; f++) {
        const camada = f % 4;
        const ang = giro + (f / FOLHAS_POR_CARNAUBA) * Math.PI * 2 + camada * 0.22;
        const incl = camada === 0 ? -0.78 : camada === 1 ? -0.40 : camada === 2 ? -0.05 : 0.30;
        o.position.set(x, 0.14 + h - 0.12, z);
        o.rotation.set(incl, ang, 0, "YXZ");
        o.scale.setScalar(camada === 0 ? 0.78 : camada === 3 ? 0.88 : 0.98);
        o.updateMatrix();
        const k = i * FOLHAS_POR_CARNAUBA + f;
        refFolhas.current!.setMatrixAt(k, o.matrix);
      }
    });
    refEstipes.current!.instanceMatrix.needsUpdate = true;
    refFolhas.current!.instanceMatrix.needsUpdate = true;
    refEstipes.current!.computeBoundingSphere();
    refFolhas.current!.computeBoundingSphere();
  }, [lobulosMangueira, mangasCaidas]);

  return (
    <group name="Sitio_Alagadico_Novo_Casa_Jose_de_Alencar">
      {/* Disco campestre circular harmônico sobre o pedestal */}
      <mesh name="Terreno_Sitio_Gramado" geometry={recursos.geoTerreno} material={recursos.matGrama} receiveShadow />

      {/* Clareiras naturais de terra batida areia-rosada (terreiro lateral da foto, ruínas do engenho e bosque) */}
      <mesh name="Terreno_Clareira_Terreiro_Leste" geometry={recursos.geoClareiraLeste} position={[10.8, 0.148, 5.5]} material={recursos.matTerra} receiveShadow />
      <mesh name="Terreno_Clareira_Ruinas_Engenho" geometry={recursos.geoClareiraEngenho} position={[16.2, 0.146, -7.0]} rotation-y={-0.12} material={recursos.matTerra} receiveShadow />
      <mesh name="Terreno_Clareira_Pomar_Norte" geometry={recursos.geoClareiraFundo} position={[-2.5, 0.145, -13.5]} material={recursos.matTerra} receiveShadow />

      {/* Edificações históricas e troncos esculpidos no Blender (pecas/casaAlencar.glb) */}
      <primitive object={pecas} />

      {/* Copas frondosas das mangueiras seculares */}
      <instancedMesh
        name="Sitio_Mangueiras_Copas"
        ref={refCopas}
        args={[recursos.geoTufo, recursos.matCopa, lobulosMangueira.length]}
        castShadow
        receiveShadow
      />

      {/* Microdetalhe do terreiro: mangas amarelas caídas sob a mangueira leste (visíveis na foto real) */}
      <instancedMesh
        name="Sitio_Mangas_Caidas"
        ref={refMangas}
        args={[recursos.geoManga, fab.cor("#d89c2b", 0.65), mangasCaidas.length]}
        castShadow
      />

      {/* Carnaúbas cearenses nas bordas ensolaradas do sítio */}
      <instancedMesh
        name="Sitio_Carnaubas_Estipes"
        ref={refEstipes}
        args={[undefined, undefined, CARNAUBAS.length]}
        castShadow
        material={fab.cor("#7c6852", 0.9)}
      >
        <cylinderGeometry args={[0.14, 0.23, 1, 7]} />
      </instancedMesh>
      <instancedMesh
        name="Sitio_Carnaubas_Folhas"
        ref={refFolhas}
        args={[recursos.geoFolha, recursos.matFolhaCarnauba, CARNAUBAS.length * FOLHAS_POR_CARNAUBA]}
        castShadow
      />
    </group>
  );
}
