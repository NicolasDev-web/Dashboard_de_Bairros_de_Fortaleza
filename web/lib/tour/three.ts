/* Só o que o tour usa do three.js, num pacote à parte: a página abre sem ele. */
export * as THREE from "three";
export { OrbitControls } from "three/addons/controls/OrbitControls.js";
export { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
export { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
export { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
