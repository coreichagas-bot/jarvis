/* ===== Rosto 3D holográfico (malha real com 52 expressões) =====
   Modelo: "facecap" (Bannaflak, CC BY 4.0) sem texturas, em assets/head.glb.
   Renderiza num canvas WebGL fora da tela; o HoloFace (face.js) desenha esse canvas no HUD. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const H = { ready: false, failed: false };
window.Head3D = H;

let renderer, scene, camera, root, meshes = [], morphMesh = null, dict = {}, eyes = [], baseRot = null;
const holoUniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x3ee0ff) }, uScan: { value: 0 }, uFlick: { value: 1 }, uLevel: { value: 0 } };

const VERT = /* glsl */`
#include <common>
#include <morphtarget_pars_vertex>
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  #include <beginnormal_vertex>
  #include <morphinstance_vertex>
  #include <morphnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vN = normalize(transformedNormal); vV = -mv.xyz; vP = transformed;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform float uTime; uniform vec3 uColor; uniform float uScan; uniform float uFlick; uniform float uLevel;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  vec3 N = normalize(vN); vec3 V = normalize(vV);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.4);
  vec3 L = normalize(vec3(-0.4, 0.6, 0.8));
  float dif = max(dot(N, L), 0.0);
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 28.0);
  float lines = 0.75 + 0.25 * sin(vP.y * 900.0 + uTime * 6.0);
  float band = smoothstep(0.06, 0.0, abs(vP.y - uScan)) * 0.9;
  vec3 c = uColor * (0.10 + 0.42 * dif) * lines + uColor * fres * 1.6 + vec3(0.75, 0.95, 1.0) * spec * 0.55 + uColor * band;
  c *= uFlick;
  float a = clamp(0.28 + 0.35 * dif + fres * 0.9 + band, 0.0, 1.0);
  gl_FragColor = vec4(c * a, a);
}`;

function holoMat() {
  return new THREE.ShaderMaterial({ uniforms: holoUniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
}

async function init() {
  const cv = document.createElement('canvas');
  renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: !window.PERF?.lite, powerPreference: 'low-power', premultipliedAlpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(24, 1, 0.01, 100);
  const gltf = await new GLTFLoader().loadAsync('assets/head.glb');
  root = gltf.scene;
  const extra = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    const nm = (o.name + ' ' + (o.parent?.name || '')).toLowerCase();
    if (/teeth/.test(nm)) { o.visible = false; return; }
    if (/eye/.test(nm) && !o.morphTargetDictionary) { // olhos: brilho alaranjado
      o.material = new THREE.MeshBasicMaterial({ color: 0xffa640, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }); o.renderOrder = 3;
      eyes.push(o); return;
    }
    if (o.morphTargetDictionary && !morphMesh) { morphMesh = o; dict = o.morphTargetDictionary; }
    // 1) pré-passe de profundidade (esconde a parte de trás da cabeça)
    const depth = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ colorWrite: false }));
    depth.renderOrder = -1; depth.morphTargetInfluences = o.morphTargetInfluences; depth.morphTargetDictionary = o.morphTargetDictionary;
    // 2) wireframe tênue por cima
    const wire = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ color: 0x7ff0ff, wireframe: true, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false }));
    wire.renderOrder = 2; wire.morphTargetInfluences = o.morphTargetInfluences; wire.morphTargetDictionary = o.morphTargetDictionary;
    o.material = holoMat(); o.renderOrder = 1;
    extra.push([o, depth, wire]);
    meshes.push(o, wire);
  });
  extra.forEach(([o, d, w]) => { o.parent.add(d); o.parent.add(w); d.position.copy(o.position); d.quaternion.copy(o.quaternion); d.scale.copy(o.scale); w.position.copy(o.position); w.quaternion.copy(o.quaternion); w.scale.copy(o.scale); });
  // centraliza e enquadra
  const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
  const pivot = new THREE.Group(); scene.add(pivot); pivot.add(root);
  root.position.sub(ctr);
  const k = 2 / size.y; pivot.scale.setScalar(k);
  camera.position.set(0, 0.12, 4.6); camera.lookAt(0, 0.12, 0);
  H.pivot = pivot; H.halfY = size.y / 2; H.minY = box.min.y - ctr.y;
  baseRot = pivot.rotation.clone();
  H.ready = true;
  window.dispatchEvent(new Event('head3d-ready'));
}

const set = (n, v) => { if (morphMesh && dict[n] !== undefined) morphMesh.morphTargetInfluences[dict[n]] = v; };
let mouthPh = 0;
/** Desenha a cabeça e devolve o canvas. p = {yaw, pitch, mouth, blink, hue, t, gx, gy, flick, dt} */
H.render = function (px, p) {
  if (!H.ready) return null;
  px = Math.max(64, Math.min(window.PERF?.lite ? 520 : 900, Math.round(px / 16) * 16));
  const c = renderer.domElement;
  if (c.width !== px) { renderer.setPixelRatio(1); renderer.setSize(px, px, false); camera.aspect = 1; camera.updateProjectionMatrix(); }
  holoUniforms.uTime.value = p.t;
  holoUniforms.uColor.value.setHSL((p.hue % 360) / 360, 1, 0.6);
  holoUniforms.uFlick.value = p.flick ?? 1;
  holoUniforms.uScan.value = H.minY + (((p.t * 0.35) % 1.3)) * H.halfY * 2;
  H.pivot.rotation.set(baseRot.x - p.pitch, baseRot.y + p.yaw, baseRot.z);
  // boca: mandíbula + formatos de vogal variando
  mouthPh += (p.dt || 0.016) * (6 + p.mouth * 8);
  const m = p.mouth;
  set('jawOpen', Math.min(1, m * 0.85));
  set('mouthFunnel', m * (0.25 + 0.25 * Math.sin(mouthPh * 1.3)));
  set('mouthPucker', m * Math.max(0, Math.sin(mouthPh * 0.7)) * 0.25);
  set('mouthStretch_L', m * 0.2 * (0.5 + 0.5 * Math.sin(mouthPh))); set('mouthStretch_R', m * 0.2 * (0.5 + 0.5 * Math.sin(mouthPh)));
  set('mouthSmile_L', 0.12 + (p.state === 'idle' ? 0.08 : 0)); set('mouthSmile_R', 0.12 + (p.state === 'idle' ? 0.08 : 0));
  set('browInnerUp', p.state === 'thinking' ? 0.5 : p.state === 'listening' ? 0.3 : m * 0.25);
  set('eyeBlink_L', p.blink); set('eyeBlink_R', p.blink);
  set('eyeSquint_L', p.state === 'thinking' ? 0.35 : 0); set('eyeSquint_R', p.state === 'thinking' ? 0.35 : 0);
  const gx = p.gx || 0, gy = p.gy || 0;
  set('eyeLookOut_L', Math.max(0, gx) * 0.5); set('eyeLookIn_R', Math.max(0, gx) * 0.5);
  set('eyeLookIn_L', Math.max(0, -gx) * 0.5); set('eyeLookOut_R', Math.max(0, -gx) * 0.5);
  set('eyeLookUp_L', Math.max(0, -gy) * 0.5); set('eyeLookUp_R', Math.max(0, -gy) * 0.5);
  set('eyeLookDown_L', Math.max(0, gy) * 0.5); set('eyeLookDown_R', Math.max(0, gy) * 0.5);
  eyes.forEach(e => { e.visible = p.blink < 0.6; });
  renderer.render(scene, camera);
  return c;
};

init().catch(e => { H.failed = true; console.warn('Rosto 3D indisponível:', e); });
