// What the panda wears: one item per place (head, face, neck), built from primitives and
// attached to the model's nodes. The cap and the scarf carry the "mozaik_panda" lettering while
// appearance.brandText is on; the words themselves are fixed here, never read from settings.
//
// Before sleeping the panda takes off what it has on its head and face and puts it on the ground
// beside it, a paw reaching for each item on the way; on waking it puts them back on. (The night
// cap goes on the bare head: main.js waits for headClear().)
import * as THREE from 'app://pofuduk/vendor/three/three.module.js';

export const BRAND = 'mozaik_panda';
const SLOT = { head: ['lord_crown', 'cap', 'crown', 'headphones', 'flower', 'bow', 'leaf'], face: ['glasses', 'sunglasses'], neck: ['scarf', 'scarf_lord', 'scarf_ege', 'scarf_zephyr', 'bowtie', 'gold_chain'] };
const OFF_S = 1.1, ON_S = 0.9;               // seconds to take an item off / put it back on
const LIFT = 0.26;                           // how high an item is carried on the way

const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, ...extra });

// A spot on the head's surface (the measured ellipsoid) in direction dir, the item's +z pointing
// out of the head there and its +y kept upward, `out` beyond the surface.
function onHead(g, head, dir, out = 0.01, spin = 0) {
  const d = new THREE.Vector3(...dir).normalize();
  const p = d.clone().multiply(head.r);
  const n = new THREE.Vector3(p.x / head.r.x ** 2, p.y / head.r.y ** 2, p.z / head.r.z ** 2).normalize();
  g.position.copy(head.c).add(p).addScaledVector(n, out);
  const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), n.clone().negate(), new THREE.Vector3(0, 1, 0));
  g.quaternion.setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spin));
  return g;
}
const ease = (k) => k * k * (3 - 2 * k);

// "mozaik_panda" on a transparent canvas, cream letters with a dark rim so they read on a small
// panda. mirror / flipY / shiftV adapt it to the surface's own UV directions.
function lettering(w, h, { size, mirror = false, flipY = true, shiftV = 0, stroke = 0.2, word = BRAND }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = size; g.font = `900 ${s}px Nunito, sans-serif`;
  while (g.measureText(word).width > w * 0.92 && s > 12) { s -= 4; g.font = `900 ${s}px Nunito, sans-serif`; }
  g.lineJoin = 'round'; g.lineWidth = Math.max(3, s * stroke); g.strokeStyle = 'rgba(20, 20, 24, 0.95)';
  g.strokeText(word, w / 2, h / 2); g.fillStyle = '#fff6e6'; g.fillText(word, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = flipY;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (mirror) { t.repeat.x = -1; t.offset.x = 1; }
  t.offset.y = shiftV;
  return t;
}
function stripedScarfTex(cA = '#18191e', cB = '#f4f3ef') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 === 0 ? cA : cB;
    g.fillRect(i * 32, 0, 32, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const letterMat = (map) => new THREE.MeshToonMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

// ---- the items ------------------------------------------------------------------------------
// Each builder returns a Group in its parent's space; `ground` says how it lies when taken off:
// the height of its origin above the ground (so its lowest point touches it) and a tilt.
const BUILD = {
  cap(text, head) {
    // a shell a little bigger than the top of the head, down to the forehead; the ears stay out
    const g = new THREE.Group(), red = toon(0xe2556a), edge = 0.92;
    const rad = [head.r.x * 1.05, head.r.y * 1.07, head.r.z * 1.05];
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 18, 0, Math.PI * 2, 0, edge), red);
    shell.scale.set(...rad); g.add(shell);
    const low = rad[1] * Math.cos(edge), front = rad[2] * Math.sin(edge);   // the rim, from the head's centre
    // the visor tips down so its top shows from the front (seen level it would be a thin line)
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.024, 36, 1, false, -1.15, 2.3), toon(0xd94b61));
    brim.scale.set(rad[0] * 0.78, 1, front * 1.62); brim.position.set(0, low - 0.004, 0); brim.rotation.x = 0.38; g.add(brim);
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), toon(0xc23f55)); button.position.y = rad[1] + 0.008; g.add(button);
    if (text) {
      // a strip of the same shell over the front panel; u runs left to right there
      // wide and low on the crown, so it still reads at the smallest size (the panda's head is
      // about 100 px wide at scale 1)
      const pl = 2.5, patch = new THREE.Mesh(new THREE.SphereGeometry(1.006, 64, 10, Math.PI / 2 - pl / 2, pl, 0.4, 0.5), letterMat(lettering(1024, 200, { size: 200, stroke: 0.12 })));
      patch.scale.copy(shell.scale); patch.renderOrder = 3; patch.userData.lettering = true; g.add(patch);
    }
    g.position.copy(head.c); g.rotation.set(-0.08, 0, 0.04);
    return { g, outline: [shell, brim], ground: { y: -low, tilt: [0.05, 0, -0.1] } };
  },
  crown(_, head) {
    const g = new THREE.Group(), gold = toon(0xf6c443, { side: THREE.DoubleSide });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.06, 28, 1, true), gold); band.position.y = 0.03; g.add(band);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.065, 10), gold); spike.position.set(Math.sin(a) * 0.105, 0.092, Math.cos(a) * 0.105); g.add(spike);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), toon([0xe2556a, 0x5b8def, 0x6cc070, 0xe2556a, 0x5b8def][i])); gem.position.set(Math.sin(a) * 0.112, 0.03, Math.cos(a) * 0.112); g.add(gem);
    }
    g.position.set(head.c.x + 0.04, head.c.y + head.r.y * 0.9, head.c.z - 0.02); g.rotation.set(-0.12, 0, -0.18);
    return { g, outline: [band], ground: { y: 0, tilt: [0, 0, 0] } };
  },
  lord_crown(_, head, char = 'panda') {
    const g = new THREE.Group();
    const gold = toon(0xf5bf38, { side: THREE.DoubleSide });
    const goldDark = toon(0xd99b1e);
    const velvet = toon(0x8e1932);
    const furTrim = toon(0xf9f5eb);
    const isGorilla = char === 'gorilla';
    // regal royal velvet dome inside the crown
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.132, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), velvet);
    dome.position.y = 0.036; dome.scale.set(1, 0.92, 1); g.add(dome);
    // main heavy gold circlet + upper/lower molded gold rims
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.136, 0.072, 32, 1, true), gold);
    band.position.y = 0.044; g.add(band);
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.147, 0.011, 10, 32), goldDark);
    topRim.rotation.x = Math.PI / 2; topRim.position.y = 0.080; g.add(topRim);
    const ermine = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.018, 10, 32), furTrim);
    ermine.rotation.x = Math.PI / 2; ermine.position.y = 0.008; g.add(ermine);
    // royal cross-arches + top imperial orb finial
    for (const rotY of [0, Math.PI / 2]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.136, 0.011, 8, 28, Math.PI), goldDark);
      arch.rotation.y = rotY; arch.position.y = 0.072; g.add(arch);
    }
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.025, 14, 10), gold);
    finial.position.y = 0.215; g.add(finial);
    const topGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.017, 0), toon(0xe63553));
    topGem.position.y = 0.245; g.add(topGem);
    // 8 tall lordly spires + golden orb tips + alternating ruby/emerald/sapphire jewels
    const jewelCols = [0xe63553, 0x3b78f0, 0x38b86b, 0x3b78f0];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const front = i === 0;
      const h = front ? 0.095 : i % 2 === 0 ? 0.078 : 0.060;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(front ? 0.030 : 0.024, h, 10), gold);
      spike.position.set(Math.sin(a) * 0.145, 0.080 + h * 0.5, Math.cos(a) * 0.145);
      spike.rotation.z = -Math.sin(a) * 0.12; spike.rotation.x = Math.cos(a) * 0.12;
      g.add(spike);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(front ? 0.016 : 0.012, 10, 8), goldDark);
      orb.position.set(Math.sin(a) * 0.154, 0.082 + h, Math.cos(a) * 0.154); g.add(orb);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(front ? 0.022 : 0.014, 0), toon(jewelCols[i % jewelCols.length]));
      gem.position.set(Math.sin(a) * 0.148, 0.044, Math.cos(a) * 0.148); gem.scale.z = 0.65; g.add(gem);
    }
    g.position.set(head.c.x, head.c.y + head.r.y * (isGorilla ? 0.84 : char === 'eagle' ? 0.86 : char === 'cow' ? 0.84 : char === 'seal' ? 0.86 : 0.88), head.c.z - 0.01);
    g.rotation.set(-0.08, 0, isGorilla ? -0.05 : -0.10);
    if (char === 'eagle') g.scale.setScalar(0.84);
    if (char === 'cow') g.scale.setScalar(0.82);
    if (char === 'seal') g.scale.setScalar(0.88);
    return { g, outline: [band, ermine], ground: { y: 0.01, tilt: [0.06, 0, -0.08] } };
  },
  headphones(_, head) {
    const g = new THREE.Group(), band = toon(0x3a3a46), cup = toon(0x5b8def), pad = toon(0x2a2a33);
    const w = head.r.x + 0.02, arc = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 8, 40, Math.PI), band);
    arc.scale.set(w, head.r.y + 0.03, 1); g.add(arc);
    for (const s of [1, -1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 24), cup); c.rotation.z = Math.PI / 2; c.position.set(s * (w + 0.01), 0, 0); g.add(c);
      const p = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.017, 8, 20), pad); p.rotation.y = Math.PI / 2; p.position.set(s * (w - 0.015), 0, 0); g.add(p);
    }
    g.position.set(head.c.x, head.c.y - 0.02, head.c.z - 0.05);
    return { g, outline: [arc], ground: { y: 0.075, tilt: [Math.PI / 2 - 0.25, 0, 0] } };
  },
  flower(_, head) {
    const g = new THREE.Group(), petal = toon(0xfffbf0), mid = toon(0xf6c443);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2, p = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), petal);
      p.scale.set(1, 0.45, 0.28); p.position.set(Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0); p.rotation.z = a; g.add(p);
    }
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), mid); c.scale.z = 0.6; c.position.z = 0.008; g.add(c);
    onHead(g, head, [0.55, 0.72, 0.42], 0.012, 0.3); g.scale.setScalar(1.45);
    return { g, outline: [], ground: { y: 0.01, tilt: [-Math.PI / 2 + 0.2, 0, 0] } };
  },
  bow(_, head) {
    const g = new THREE.Group(), m = toon(0xf37f9f);
    for (const s of [1, -1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 16), m); w.rotation.z = s * Math.PI / 2; w.position.x = s * 0.045; g.add(w); }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), m));
    onHead(g, head, [-0.5, 0.76, 0.4], 0.025, 0.35);
    return { g, outline: [], ground: { y: 0.05, tilt: [0, 0, 0] } };
  },
  leaf(_, head) {
    const g = new THREE.Group(), m = toon(0x8fd694);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), m); leaf.scale.set(0.5, 1.5, 0.15); leaf.position.y = 0.06; g.add(leaf);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 6), toon(0x559d59)));
    onHead(g, head, [0.12, 1, 0.08], -0.005); g.rotation.set(0, 0, -0.4);   // stands up from the crown
    return { g, outline: [], ground: { y: 0.008, tilt: [-Math.PI / 2, 0, 0.6] } };
  },
  glasses(_, dark = false, head, char = 'panda') {
    const g = new THREE.Group(), frame = toon(dark ? 0x22222a : 0x6b4a3a), lens = dark ? new THREE.MeshToonMaterial({ color: 0x1d1d26, transparent: true, opacity: 0.88 }) : null;
    const isGorilla = char === 'gorilla', isEagle = char === 'eagle', isCow = char === 'cow', isSeal = char === 'seal';
    const xPos = isGorilla || isEagle || isCow || isSeal ? 0.095 : 0.1;
    const eyRot = isEagle ? 0.52 : isGorilla ? 0.32 : isCow ? 0.25 : isSeal ? 0.3 : 0.38;
    for (const s of [1, -1]) {
      const eye = new THREE.Group(); eye.position.set(s * xPos, 0, 0); eye.rotation.y = s * eyRot; g.add(eye);
      eye.add(new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.011, 8, 28), frame));
      if (lens) eye.add(new THREE.Mesh(new THREE.CircleGeometry(0.064, 28), lens));
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.2), frame); arm.position.set(s * 0.2, 0.012, -0.1); arm.rotation.y = s * 0.28; g.add(arm);
    }
    const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 12, Math.PI), frame); bridge.position.set(0, 0.012, 0.022); g.add(bridge);
    g.position.set(0, isEagle ? 0.163 : isGorilla ? 0.228 : isCow ? 0.178 : isSeal ? 0.164 : 0.21, isEagle ? 0.174 : isGorilla ? 0.292 : isCow ? 0.218 : isSeal ? 0.212 : 0.262);
    if (isEagle) g.scale.setScalar(0.86);
    if (isCow || isSeal) g.scale.setScalar(0.92);
    return { g, outline: [], ground: { y: 0.075, tilt: [-0.15, 0, 0] } };
  },
  sunglasses(text, head, char) { return BUILD.glasses(text, true, head, char); },
  scarf(text, head, char = 'panda', style = false) {
    const g = new THREE.Group();
    const isGorilla = char === 'gorilla', isEagle = char === 'eagle', isCow = char === 'cow', isSeal = char === 'seal';
    const scarfStyle = style === 'ege' || (style === false && isCow) ? 'ege'
      : style === 'zephyr' || (style === false && isSeal) ? 'zephyr'
      : style === true || style === 'lord' || (style === false && isEagle) ? 'lord'
      : '';
    const tex = scarfStyle === 'lord' ? stripedScarfTex('#18191e', '#f4f3ef')
      : scarfStyle === 'ege' ? stripedScarfTex('#1e7a4c', '#f5f2ea')
      : scarfStyle === 'zephyr' ? stripedScarfTex('#142c54', '#58bdf0')
      : null;
    const m = tex ? toon(0xffffff, { map: tex }) : toon(0xe2556a);
    const r = isGorilla ? 0.216 : isEagle ? 0.155 : isCow ? 0.194 : isSeal ? 0.184 : 0.2;
    const tube = isEagle ? 0.032 : isCow || isSeal ? 0.036 : 0.045;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 12, 40), m); ring.rotation.x = Math.PI / 2 - 0.15; ring.scale.set(isGorilla ? 1.1 : 1.05, 0.95, 1); g.add(ring);
    const tailMat = scarfStyle === 'lord' ? toon(0x18191e) : scarfStyle === 'ege' ? toon(0x1e7a4c) : scarfStyle === 'zephyr' ? toon(0x142c54) : m;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(isEagle ? 0.052 : 0.068, isEagle ? 0.115 : 0.135, 0.024), tailMat);
    tail.position.set(isEagle ? 0.082 : 0.1, -0.062, isEagle ? 0.142 : isGorilla ? 0.19 : 0.175); tail.rotation.z = 0.2; g.add(tail);
    if (scarfStyle || text) {
      const word = scarfStyle === 'lord' ? 'LORD' : scarfStyle === 'ege' ? 'EGE' : scarfStyle === 'zephyr' ? 'zephyrbabus' : BRAND;
      const isLong = word.length > 7;
      const arc = isLong ? 2.48 : 2.35;
      const texW = isLong ? 1280 : 1024;
      const sz = word === 'EGE' ? 250 : word === 'LORD' ? 235 : isLong ? 148 : 150;
      const band = new THREE.Mesh(new THREE.TorusGeometry(r, tube + 0.0025, 16, 64, arc), letterMat(lettering(texW, 512, { size: sz, mirror: true, flipY: false, shiftV: 0.5, word })));
      band.rotation.z = Math.PI / 2 - arc / 2; band.renderOrder = 3; band.userData.lettering = true; ring.add(band);
    }
    g.position.set(0, isEagle ? 0.242 : isGorilla ? 0.295 : isCow ? 0.236 : isSeal ? 0.265 : 0.3, isEagle ? 0.018 : isGorilla ? 0.015 : isCow ? 0.032 : isSeal ? 0.02 : 0);
    return { g, outline: [ring, tail], ground: null };
  },
  scarf_lord(text, head, char = 'panda') { return BUILD.scarf(text, head, char, 'lord'); },
  scarf_ege(text, head, char = 'cow') { return BUILD.scarf(text, head, char, 'ege'); },
  scarf_zephyr(text, head, char = 'seal') { return BUILD.scarf(text, head, char, 'zephyr'); },
  bowtie(text, head, char = 'panda') {
    const g = new THREE.Group(), m = toon(0x3b6fd4);
    const isGorilla = char === 'gorilla';
    for (const s of [1, -1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.085, 16), m); w.rotation.z = s * Math.PI / 2; w.position.x = s * 0.043; w.scale.z = 0.6; g.add(w); }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), toon(0x2d58ad)); knot.scale.z = 0.7; g.add(knot);
    g.position.set(0, isGorilla ? 0.265 : 0.27, isGorilla ? 0.228 : 0.215); g.rotation.x = -0.15;
    return { g, outline: [], ground: null };
  },
  gold_chain(text, head, char = 'panda') {
    const g = new THREE.Group(), gold = toon(0xf5bf38), darkGold = toon(0xd1941a);
    const isGorilla = char === 'gorilla';
    const r = isGorilla ? 0.218 : 0.198, sx = isGorilla ? 1.08 : 1.04, sz = 0.94, tilt = Math.PI / 2 - 0.26;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 10, 32), gold);
    ring.rotation.x = tilt; ring.scale.set(sx, sz, 1); g.add(ring);
    const links = 16;
    for (let i = 0; i < links; i++) {
      const a = i / links * Math.PI * 2;
      const lx = Math.cos(a) * r * sx, ly = Math.sin(a) * r * sz;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), i % 2 ? gold : darkGold);
      bead.position.set(lx, ly * Math.cos(tilt), ly * Math.sin(tilt));
      g.add(bead);
    }
    const frontY = -r * sz * Math.cos(tilt), frontZ = r * sz * Math.sin(tilt);
    const med = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.015, 20), gold);
    med.rotation.x = Math.PI / 2 - 0.12; med.position.set(0, frontY - 0.048, frontZ + 0.014); g.add(med);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), toon(0xe63553));
    gem.position.set(0, frontY - 0.048, frontZ + 0.024); gem.scale.z = 0.55; g.add(gem);
    g.position.set(0, isGorilla ? 0.295 : 0.295, isGorilla ? 0.018 : 0);
    return { g, outline: [ring, med], ground: null };
  },
};

// The head as an ellipsoid in the Head node's space: the box of its biggest fur mesh (the
// head itself; the muzzle is smaller). Both models (GLB and procedural) fit.
const HEAD_MATS = new Set(['Fur_White', 'Fur_Dark', 'Feather_White', 'Coat_White', 'Seal_Silver']);
function measureHead(head) {
  const box = new THREE.Box3(), best = { v: 0, box: null }, inv = new THREE.Matrix4();
  if (head) {
    head.updateWorldMatrix(true, true); inv.copy(head.matrixWorld).invert();
    head.traverse(o => {
      if (!o.isMesh || o.userData.isOutline || !HEAD_MATS.has(o.material?.name)) return;
      for (let p = o.parent; p && p !== head; p = p.parent) if (/^(Ear|Brow)_/.test(p.name)) return;
      o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const s = box.getSize(new THREE.Vector3()), v = s.x * s.y * s.z;
      if (v > best.v) { best.v = v; best.box = box.clone(); }
    });
  }
  if (!best.box) return { c: new THREE.Vector3(0, 0.2, 0), r: new THREE.Vector3(0.28, 0.24, 0.245) };
  return { c: best.box.getCenter(new THREE.Vector3()), r: best.box.getSize(new THREE.Vector3()).multiplyScalar(0.5) };
}

export class Wardrobe {
  /** nodes: the model's nodes (Head, Body, Panda/Gorilla); scene: where items lie when taken off;
   *  outlineMat: the model's outline material (its hull follows the outline setting) */
  constructor({ nodes, scene, outlineMat, character = 'panda' }) {
    this.N = nodes; this.scene = scene; this.outlineMat = outlineMat; this.character = character;
    this.items = {};          // slot -> { kind, group, anchor, ground, k, side }
    this.head = measureHead(nodes.Head);
    this.key = '';
    this._a = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
    this._g = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    this._e = new THREE.Euler();
  }

  /** appearance: settings.appearance. Returns true when meshes changed (the window shape needs
   *  collecting again). */
  apply(appearance = {}) {
    const want = { head: 'none', face: 'none', neck: 'none', ...(appearance.accessories || {}) };
    const text = appearance.brandText !== false;
    const key = JSON.stringify([want, text]);
    if (key === this.key) return false;
    this.key = key;
    for (const slot of Object.keys(SLOT)) {
      const kind = SLOT[slot].includes(want[slot]) ? want[slot] : 'none';
      const had = this.items[slot];
      if (had && had.kind === kind && had.text === text) continue;
      if (had) this.remove(slot);
      if (kind !== 'none') this.add(slot, kind, text);
    }
    return true;
  }

  add(slot, kind, text) {
    const parent = slot === 'neck' ? this.N.Body : this.N.Head;
    if (!parent) return;
    const { g, outline, ground } = BUILD[kind](text, this.head, this.character);
    g.name = `Accessory_${kind}`;
    for (const o of outline) if (this.outlineMat) {
      const hull = new THREE.Mesh(o.geometry, this.outlineMat);
      hull.userData.isOutline = true; hull.raycast = () => {}; o.add(hull);
    }
    // the anchor holds the worn pose; the item is its child while worn
    const anchor = new THREE.Group(); anchor.name = `Anchor_${kind}`;
    anchor.position.copy(g.position); anchor.quaternion.copy(g.quaternion);
    g.position.set(0, 0, 0); g.quaternion.identity();
    anchor.add(g); parent.add(anchor);
    // head items go down on the side of the right paw (the viewer's left), face items on the other
    this.items[slot] = { kind, text, group: g, anchor, ground, k: 0, side: slot === 'face' ? 1 : -1 };
  }

  remove(slot) {
    const it = this.items[slot]; if (!it) return;
    it.group.parent?.remove(it.group); it.anchor.parent?.remove(it.anchor);
    it.group.traverse(o => {
      if (o.userData.isOutline) return;
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); }
    });
    delete this.items[slot];
  }

  /** The items not on the panda right now (taken off, or on their way off or back). */
  loose() { const out = []; for (const it of Object.values(this.items)) if (it.k > 0) out.push(it.group); return out; }

  /** For checks: the measured head. */
  shape() { return { c: this.head.c.toArray().map(v => +v.toFixed(3)), r: this.head.r.toArray().map(v => +v.toFixed(3)) }; }

  /** The night cap may go on: nothing on the head, or it is well on its way off. */
  headClear() { const h = this.items.head; return !h || h.k > 0.55; }

  /** Once a frame, after the panda's pose: off = it is (going) to sleep. Returns the paws'
   *  reach for main.js to blend into the arm pose: { R: {pos, w}, L: {pos, w} } or null. */
  update(dt, off) {
    let reach = null;
    for (const slot of ['head', 'face']) {
      const it = this.items[slot];
      if (!it || !it.ground) continue;
      const target = off ? 1 : 0;
      if (it.k === target) continue;
      if (it.k === 0) this.scene.attach(it.group);      // taken off: lies in the scene, not on the head
      it.k = THREE.MathUtils.clamp(it.k + (target ? dt / OFF_S : -dt / ON_S), 0, 1);
      if (it.k === 0) {         // back on: worn exactly as before
        it.anchor.add(it.group); it.group.position.set(0, 0, 0); it.group.quaternion.identity(); it.group.scale.set(1, 1, 1);
        continue;
      }
      // from the worn pose (it follows the head) to the spot beside the panda, in an arc
      it.anchor.updateWorldMatrix(true, false);
      it.anchor.matrixWorld.decompose(this._a.p, this._a.q, this._a.s);
      const gr = it.ground, s = this._a.s.x;
      this._g.p.set(it.side * 0.44 + (this.N.Panda?.position.x || 0), gr.y * s, 0.12);
      this._g.q.setFromEuler(this._e.set(gr.tilt[0], it.side * -0.45 + gr.tilt[1], gr.tilt[2]));
      const e = ease(it.k);
      it.group.position.lerpVectors(this._a.p, this._g.p, e); it.group.position.y += LIFT * Math.sin(Math.PI * e);
      it.group.quaternion.slerpQuaternions(this._a.q, this._g.q, e);
      it.group.scale.copy(this._a.s);
      const w = Math.sin(Math.PI * Math.min(1, e * 1.15));
      if (w > 0.02) (reach ||= {})[it.side < 0 ? 'R' : 'L'] = { pos: it.group.position.clone(), w: w * 0.9 };
    }
    return reach;
  }
}
