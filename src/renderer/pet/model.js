// Loads the panda (Blender GLB, or the procedural fallback), gives it a soft toon look
// with an inverted-hull outline, and indexes the nodes the animator drives.
import * as THREE from 'app://pofuduk/vendor/three/three.module.js';
import { GLTFLoader } from 'app://pofuduk/vendor/three-jsm/loaders/GLTFLoader.js';
import { buildProceduralPanda, buildProceduralGorilla, buildProceduralEagle, buildProceduralCow, buildProceduralSeal } from './procedural.js';

const UNLIT = new Set(['Eye_Highlight', 'Laptop_Screen', 'Sign_Face']);
const NO_OUTLINE = new Set([
  'Eye', 'Eye_Highlight', 'Eye_Iris', 'Blush', 'Pad', 'Mouth', 'Nose', 'Sign_Face', 'Laptop_Screen',
  'Bamboo_Dark', 'Leaf', 'Skin_Dark', 'Teeth', 'Tongue', 'Banana_Dark', 'Banana_Flesh',
  'Claw', 'Tiner_Label', 'Tiner_Cap', 'Fish_Dark', 'Nostril', 'Whisker', 'Grass_Dark',
]);
const NODES = [
  'Panda', 'Gorilla', 'Eagle', 'Cow', 'Seal', 'Body', 'Head', 'Ear_L', 'Ear_R', 'Brow_L', 'Brow_R', 'EyePatch_L', 'EyePatch_R',
  'Eyes_Open', 'Eyes_Closed', 'Eyes_Happy', 'Eyes_Dizzy', 'Nose', 'Mouth_Smile', 'Mouth_Open', 'Beak_Lower',
  'Blush_L', 'Blush_R', 'NightCap', 'Arm_L', 'Arm_R', 'Hand_R_Socket', 'Leg_L', 'Leg_R', 'Tail',
  'Props', 'Sign', 'Sign_Face', 'Bamboo', 'Banana', 'Fish', 'Tiner_Can', 'Grass', 'Milk', 'BeachBall', 'Laptop',
];

function gradientMap() {
  const data = new Uint8Array([150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

function outlineMaterial(thickness) {
  const m = new THREE.MeshBasicMaterial({ color: 0x2b2228, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.thickness = { value: thickness };
    sh.vertexShader = 'uniform float thickness;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * thickness;');
  };
  m.userData.isOutline = true;
  return m;
}

async function loadGlb(url) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  return gltf.scene;
}

export async function loadCharacter(character = 'panda', { outline = true } = {}) {
  const rootName = { gorilla: 'Gorilla', eagle: 'Eagle', cow: 'Cow', seal: 'Seal' }[character] || 'Panda';
  const glbUrl = `app://pofuduk/assets/model/${character}.glb`;
  let root, source = 'glb';
  try {
    root = await loadGlb(glbUrl);
    if (!root.getObjectByName(rootName) || !root.getObjectByName('Head')) throw new Error('contract mismatch');
  } catch (e) {
    console.warn(`${character}.glb unavailable, using procedural ${character}:`, e?.message || e);
    root = character === 'gorilla' ? buildProceduralGorilla() : character === 'eagle' ? buildProceduralEagle() : character === 'cow' ? buildProceduralCow() : character === 'seal' ? buildProceduralSeal() : buildProceduralPanda();
    source = 'procedural';
  }

  const grad = gradientMap();
  const toonCache = new Map();
  const outlineMat = outlineMaterial(0.0065);
  const outlines = [];
  root.traverse((o) => {
    if (o.userData?.hidden) o.visible = false;
    if (!o.isMesh) return;
    const src = Array.isArray(o.material) ? o.material[0] : o.material;
    const name = src?.name || '';
    if (!toonCache.has(name)) {
      let m;
      if (UNLIT.has(name)) m = new THREE.MeshBasicMaterial({ color: src.color?.clone() ?? new THREE.Color(1, 1, 1), map: src.map || null });
      else m = new THREE.MeshToonMaterial({ color: src.color?.clone() ?? new THREE.Color(1, 1, 1), gradientMap: grad, map: src.map || null });
      m.name = name;
      if (name === 'Blush') { m.transparent = true; m.opacity = 0.85; m.depthWrite = false; }
      toonCache.set(name, m);
    }
    o.material = toonCache.get(name);
    if (name === 'Blush') o.renderOrder = 2;
    if (outline && !NO_OUTLINE.has(name) && o.geometry?.attributes?.normal) outlines.push(o);
  });
  for (const o of outlines) {
    const hull = new THREE.Mesh(o.geometry, outlineMat);
    hull.name = `${o.name}__outline`; hull.userData.isOutline = true; hull.raycast = () => {};
    o.add(hull);
  }

  const n = {};
  for (const name of NODES) n[name] = root.getObjectByName(name) || null;
  n.Character = n[rootName] || n.Panda || n.Gorilla || n.Eagle || n.Cow || n.Seal;
  if (!n.Panda) n.Panda = n.Character;
  // The Sign_Face node may be a group with the mesh inside (Blender export) or the mesh itself.
  let faceMesh = n.Sign_Face;
  if (faceMesh && !faceMesh.isMesh) faceMesh.traverse(o => { if (o.isMesh && !o.userData.isOutline && !faceMesh.isMesh) faceMesh = o; });
  n.Sign_FaceMesh = faceMesh?.isMesh ? faceMesh : null;

  // remember rest pose for every animated node
  for (const key of Object.keys(n)) {
    const o = n[key]; if (!o) continue;
    o.userData.rest = { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() };
  }
  return { root, nodes: n, source, outlineMat, character };
}

export function loadPanda(opts) { return loadCharacter('panda', opts); }

/** Canvas texture for the sign, redrawn per message. */
export class SignTexture {
  constructor(mesh) {
    this.mesh = mesh;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512; this.canvas.height = 280;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    if (mesh) {
      const pos = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv;
      if (uv) { let top = 0; for (let i = 1; i < pos.count; i++) if (pos.getY(i) > pos.getY(top)) top = i; this.tex.flipY = uv.getY(top) > 0.5; }
      mesh.material = new THREE.MeshBasicMaterial({ map: this.tex });
    }
  }
  draw({ text = 'Bitti!', sub = '', color = '#4a9b51', emoji = '' }) {
    const c = this.canvas.getContext('2d'), W = c.canvas.width, H = c.canvas.height;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#fff5e1'; c.fillRect(0, 0, W, H);
    // little bamboo corners
    c.fillStyle = '#e7d3b0';
    for (const [x, y] of [[18, 18], [W - 18, 18], [18, H - 18], [W - 18, H - 18]]) { c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill(); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const main = (emoji ? emoji + ' ' : '') + text;
    let size = 130;
    c.font = `900 ${size}px Nunito, sans-serif`;
    while (c.measureText(main).width > W - 50 && size > 40) { size -= 6; c.font = `900 ${size}px Nunito, sans-serif`; }
    c.fillStyle = color;
    c.fillText(main, W / 2, sub ? H * 0.32 : H / 2 + 4);
    if (sub) {
      // one line if it fits, else two shrinking lines; only past that an ellipsis.
      // The paws cover the lower corners of the board, so the text stays inside the middle.
      const maxW = W - 150;
      const wrap = (fs) => {
        c.font = `800 ${fs}px Nunito, sans-serif`;
        if (c.measureText(sub).width <= maxW) return [sub];
        const words = sub.split(/\s+/); const lines = ['']; 
        for (const w of words) {
          const tryLine = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
          if (c.measureText(tryLine).width <= maxW || !lines[lines.length - 1]) lines[lines.length - 1] = tryLine;
          else lines.push(w);
        }
        return lines;
      };
      let fs = 60, lines = wrap(fs);
      while ((lines.length > 2 || lines.some(l => c.measureText(l).width > maxW)) && fs > 44) { fs -= 2; lines = wrap(fs); }
      if (lines.length > 2) { lines = lines.slice(0, 2); }
      lines = lines.map((l, i) => {
        if (c.measureText(l).width <= maxW && !(i === 1 && wrap(fs).length > 2)) return l;
        while (l.length > 1 && c.measureText(l + '…').width > maxW) l = l.slice(0, -1);
        return l.trimEnd() + '…';
      });
      c.fillStyle = '#6b5a48';
      if (lines.length === 1) c.fillText(lines[0], W / 2, H * 0.74);
      else { c.fillText(lines[0], W / 2, H * 0.66); c.fillText(lines[1], W / 2, H * 0.66 + fs * 1.08); }
    }
    this.tex.needsUpdate = true;
  }
}
