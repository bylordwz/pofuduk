// Fallback panda built from primitives, following assets/MODEL_CONTRACT.md exactly
// (same node names, pivots and materials), so the animator works with either source.
import * as THREE from 'app://pofuduk/vendor/three/three.module.js';

const COLORS = {
  Fur_White: 0xf7f4ee, Fur_Black: 0x2a292e, Eye: 0x141418, Eye_Highlight: 0xffffff, Blush: 0xf6a3b8, Pad: 0xf3b6c6,
  Nose: 0x232227, Mouth: 0x5b2a36, Wood: 0xc8985f, Sign_Face: 0xfff5e1, Bamboo: 0x79c27c, Bamboo_Dark: 0x559d59,
  Leaf: 0x8fd694, Cap: 0x9db7f5, Cap_Pompom: 0xffffff, Laptop: 0xc9ced6, Laptop_Screen: 0x9fd3ff,
  Fur_Dark: 0x26272e, Fur_Silver: 0x7d8492, Skin: 0x9e7663, Skin_Dark: 0x6d4e40, Teeth: 0xfff8ec,
  Banana: 0xf7d348, Banana_Dark: 0x5b4328, Banana_Flesh: 0xfff4b8,
  Feather_Black: 0x1b1c22, Feather_Charcoal: 0x2e313b, Feather_White: 0xf7f6f2, Beak: 0xf2a81d, Cere: 0xffd43b,
  Eye_Iris: 0xf6d458, Tongue: 0xdf6374, Talon: 0xf0b028, Claw: 0x17171c,
  Tiner_Can: 0xd4dce6, Tiner_Label: 0x1a428a, Tiner_Cap: 0xd9383a, Tiner_Cloth: 0xfaf9f4,
  Fish: 0x9bc4dc, Fish_Dark: 0x4b708a, Fish_Belly: 0xeef7fc,
  Coat_White: 0xfbf7ef, Coat_Black: 0x212229, Coat_Cream: 0xefe6d5, Pink_Skin: 0xf6b0bd, Nostril: 0x8d4b59,
  Horn: 0xebd5a7, Hoof: 0x2a282d, Grass_Green: 0x54b948, Grass_Dark: 0x388e3c,
  Milk_Glass: 0xe5f3fa, Milk_White: 0xffffff, Milk_Cap: 0xe24c4b,
  Seal_Silver: 0xbdc8d4, Seal_Spot: 0x6d7b8b, Seal_Cream: 0xf5f6f8, Whisker: 0x2c2e36,
  Ball_Red: 0xe84a4a, Ball_Blue: 0x2e7be6, Ball_Yellow: 0xf7c93b, Ball_White: 0xfaf9f6,
};

export function buildProceduralPanda() {
  const mats = {};
  const M = (name) => (mats[name] ||= Object.assign(new THREE.MeshStandardMaterial({ color: COLORS[name], roughness: 0.8 }), { name }));
  const node = (name, parent, pos = [0, 0, 0]) => { const o = new THREE.Group(); o.name = name; o.position.set(...pos); parent?.add(o); return o; };
  const mesh = (geo, mat, parent, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], name = '') => {
    const m = new THREE.Mesh(geo, M(mat)); m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot); m.name = name || `${parent.name}_${mat}`; parent.add(m); return m;
  };
  const sphere = (r, seg = 32) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));
  const arc = (r, tube, a = Math.PI) => new THREE.TorusGeometry(r, tube, 8, 20, a);
  const hide = (o) => { o.visible = false; o.userData.hidden = 1; return o; };

  const root = new THREE.Group();
  const panda = node('Panda', root);
  const body = node('Body', panda, [0, 0.2, 0]);
  mesh(sphere(0.255, 40), 'Fur_White', body, [0, 0.12, 0], [1.04, 1.0, 0.92], [0, 0, 0], 'Body_Mesh');
  // black shoulder band, typical panda "vest"
  mesh(new THREE.SphereGeometry(0.262, 40, 20, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.15), 'Fur_Black', body, [0, 0.12, 0], [1.04, 1.0, 0.92], [0.3, 0, 0], 'Body_Band');

  // ---- head
  const head = node('Head', body, [0, 0.31, 0]);
  mesh(sphere(0.25, 48), 'Fur_White', head, [0, 0.2, 0], [1.13, 0.95, 0.98], [0, 0, 0], 'Head_Mesh');
  mesh(sphere(0.1, 32), 'Fur_White', head, [0, 0.12, 0.185], [1.25, 0.82, 0.85], [0, 0, 0], 'Muzzle');
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const ear = node(`Ear_${side}`, head, [s * 0.2, 0.37, -0.02]);
    ear.rotation.z = -s * 0.35;
    mesh(sphere(0.088, 28), 'Fur_Black', ear, [0, 0.05, 0], [1, 0.92, 0.62], [0, 0, 0], `Ear_${side}_Mesh`);
    const patch = node(`EyePatch_${side}`, head, [s * 0.098, 0.205, 0.205]);
    mesh(sphere(0.074, 28), 'Fur_Black', patch, [0, 0, 0], [0.82, 1.12, 0.42], [0.12, s * 0.42, -s * 0.5], `EyePatch_${side}_Mesh`);
    const blush = node(`Blush_${side}`, head, [s * 0.175, 0.125, 0.185]);
    mesh(new THREE.CircleGeometry(0.038, 24), 'Blush', blush, [0, 0, 0], [1.25, 0.8, 1], [0, s * 0.72, 0], `Blush_${side}_Mesh`);
  }
  const eyesOpen = node('Eyes_Open', head);
  const eyesClosed = hide(node('Eyes_Closed', head));
  const eyesHappy = hide(node('Eyes_Happy', head));
  const eyesDizzy = hide(node('Eyes_Dizzy', head));
  for (const s of [1, -1]) {
    const ex = s * 0.1, ey = 0.208, ez = 0.247;
    mesh(sphere(0.036, 24), 'Eye', eyesOpen, [ex, ey, ez], [1, 1.12, 0.6], [0, s * 0.38, 0], `Eye_${s > 0 ? 'L' : 'R'}`);
    mesh(sphere(0.0125, 12), 'Eye_Highlight', eyesOpen, [ex + 0.011 - s * 0.004, ey + 0.017, ez + 0.019], [1, 1, 0.5], [0, 0, 0], `Eye_Hi_${s > 0 ? 'L' : 'R'}`);
    mesh(sphere(0.006, 10), 'Eye_Highlight', eyesOpen, [ex - 0.012, ey - 0.014, ez + 0.02], [1, 1, 0.5], [0, 0, 0], `Eye_Hi2_${s > 0 ? 'L' : 'R'}`);
    mesh(arc(0.03, 0.0075), 'Eye_Highlight', eyesClosed, [ex, ey - 0.006, ez + 0.012], [1, 0.75, 1], [0, s * 0.38, Math.PI], `Closed_${s}`);
    mesh(arc(0.03, 0.0085), 'Eye_Highlight', eyesHappy, [ex, ey - 0.012, ez + 0.012], [1, 1.05, 1], [0, s * 0.38, 0], `Happy_${s}`);
    // dizzy spiral: nested arcs
    for (let k = 0; k < 3; k++) mesh(arc(0.012 + k * 0.009, 0.005, Math.PI * 1.5), 'Eye_Highlight', eyesDizzy, [ex, ey, ez + 0.012], [1, 1, 1], [0, s * 0.38, k * 2.1], `Dizzy_${s}_${k}`);
  }
  mesh(sphere(0.03, 20), 'Nose', head, [0, 0.152, 0.268], [1.35, 0.8, 0.8], [0, 0, 0], 'Nose');
  const smile = node('Mouth_Smile', head, [0, 0.112, 0.268]);
  for (const s of [1, -1]) mesh(arc(0.016, 0.0045), 'Mouth', smile, [s * 0.016, 0.0, 0], [1, 1, 1], [0, s * 0.25, Math.PI], `Smile_${s}`);
  const mouthOpen = hide(node('Mouth_Open', head, [0, 0.1, 0.262]));
  mesh(sphere(0.026, 20), 'Mouth', mouthOpen, [0, 0, 0], [1.1, 1, 0.45], [0, 0, 0], 'MouthOpen_Mesh');
  const cap = hide(node('NightCap', head, [0.03, 0.4, -0.01]));
  cap.rotation.z = -0.45;
  mesh(new THREE.ConeGeometry(0.2, 0.34, 32, 1, true), 'Cap', cap, [0, 0.12, 0], [1, 1, 0.9], [0, 0, 0], 'Cap_Cone');
  mesh(new THREE.TorusGeometry(0.19, 0.035, 12, 32), 'Cap_Pompom', cap, [0, -0.04, 0], [1, 1, 0.9], [Math.PI / 2, 0, 0], 'Cap_Rim');
  mesh(sphere(0.05, 20), 'Cap_Pompom', cap, [0, 0.3, 0], [1, 1, 1], [0, 0, 0], 'Cap_Pompom');

  // ---- limbs
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const arm = node(`Arm_${side}`, body, [s * 0.2, 0.22, 0.03]);
    arm.rotation.set(-0.45, 0, s * 0.28);
    mesh(new THREE.CapsuleGeometry(0.072, 0.13, 8, 20), 'Fur_Black', arm, [0, -0.1, 0], [1, 1, 0.95], [0, 0, 0], `Arm_${side}_Mesh`);
    if (side === 'R') node('Hand_R_Socket', arm, [0, -0.21, 0.02]);
    const leg = node(`Leg_${side}`, body, [s * 0.13, -0.08, 0.06]);
    leg.rotation.set(-Math.PI / 2 + 0.12, 0, s * 0.1);
    mesh(new THREE.CapsuleGeometry(0.085, 0.09, 8, 20), 'Fur_Black', leg, [0, -0.09, 0], [1, 1, 1], [0, 0, 0], `Leg_${side}_Mesh`);
    mesh(new THREE.CircleGeometry(0.045, 20), 'Pad', leg, [0, -0.183, 0], [1, 1, 1], [Math.PI / 2, 0, 0], `Pad_${side}`);
    for (const k of [-1, 0, 1]) mesh(new THREE.CircleGeometry(0.014, 12), 'Pad', leg, [k * 0.035, -0.172, 0.05 - Math.abs(k) * 0.012], [1, 1, 1], [Math.PI / 2 - 0.5, 0, 0], `Toe_${side}_${k}`);
  }
  const tail = node('Tail', body, [0, 0.02, -0.23]);
  mesh(sphere(0.05, 16), 'Fur_White', tail, [0, 0, 0], [1, 1, 0.8], [0, 0, 0], 'Tail_Mesh');

  // ---- props
  const props = node('Props', root);
  const sign = hide(node('Sign', props));
  mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 12), 'Wood', sign, [0, 0.0, -0.005], [1, 1, 1], [0, 0, 0], 'Sign_Stick');
  mesh(new THREE.BoxGeometry(0.5, 0.31, 0.026), 'Wood', sign, [0, 0.23, 0], [1, 1, 1], [0, 0, 0], 'Sign_Board');
  const face = mesh(new THREE.PlaneGeometry(0.47, 0.28), 'Sign_Face', sign, [0, 0.23, 0.0135], [1, 1, 1], [0, 0, 0], 'Sign_Face');
  face.name = 'Sign_Face';
  const bamboo = hide(node('Bamboo', props));
  mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.42, 14), 'Bamboo', bamboo, [0, 0.11, 0], [1, 1, 1], [0, 0, 0], 'Bamboo_Stalk');
  for (const y of [-0.02, 0.12, 0.26]) mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 16), 'Bamboo_Dark', bamboo, [0, y, 0], [1, 1, 1], [Math.PI / 2, 0, 0], `Bamboo_Ring_${y}`);
  for (const [i, a] of [[0, 0.7], [1, -0.6], [2, 0.2]]) {
    const leaf = mesh(sphere(0.05, 12), 'Leaf', bamboo, [Math.sin(a) * 0.06, 0.27 + i * 0.02, 0], [0.45, 1.6, 0.15], [0, 0, -a * 1.4], `Bamboo_Leaf_${i}`);
    leaf.position.y += 0.05;
  }
  const laptop = hide(node('Laptop', props, [0, 0.17, 0.27]));
  mesh(new THREE.BoxGeometry(0.3, 0.02, 0.2), 'Laptop', laptop, [0, 0.01, 0], [1, 1, 1], [0, 0, 0], 'Laptop_Base');
  const lid = node('Laptop_Lid', laptop, [0, 0.02, 0.1]);
  lid.rotation.x = 0.28;
  mesh(new THREE.BoxGeometry(0.3, 0.2, 0.014), 'Laptop', lid, [0, 0.1, 0], [1, 1, 1], [0, 0, 0], 'Laptop_Lid_Mesh');
  mesh(new THREE.PlaneGeometry(0.27, 0.17), 'Laptop_Screen', lid, [0, 0.1, -0.0075], [1, 1, 1], [0, Math.PI, 0], 'Laptop_Screen');
  mesh(new THREE.CircleGeometry(0.025, 16), 'Leaf', lid, [0, 0.1, 0.0075], [1, 1, 1], [0, 0, 0], 'Laptop_Logo');

  // feet on the ground
  const box = new THREE.Box3().setFromObject(panda);
  panda.position.y -= box.min.y;
  return root;
}

export function buildProceduralGorilla() {
  const mats = {};
  const M = (name) => (mats[name] ||= Object.assign(new THREE.MeshStandardMaterial({ color: COLORS[name] ?? 0x888888, roughness: 0.78 }), { name }));
  const node = (name, parent, pos = [0, 0, 0]) => { const o = new THREE.Group(); o.name = name; o.position.set(...pos); parent?.add(o); return o; };
  const mesh = (geo, mat, parent, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], name = '') => {
    const m = new THREE.Mesh(geo, M(mat)); m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot); m.name = name || `${parent.name}_${mat}`; parent.add(m); return m;
  };
  const sphere = (r, seg = 28) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));
  const arc = (r, tube, a = Math.PI) => new THREE.TorusGeometry(r, tube, 8, 20, a);
  const hide = (o) => { o.visible = false; o.userData.hidden = 1; return o; };

  const root = new THREE.Group();
  const gorilla = node('Gorilla', root);
  const body = node('Body', gorilla, [0, 0.145, 0]);
  mesh(sphere(0.255, 36), 'Fur_Dark', body, [0, 0.11, 0], [1.1, 0.96, 0.88], [0, 0, 0], 'Body_Mesh');
  mesh(sphere(0.21, 28), 'Fur_Silver', body, [0, 0.13, -0.055], [1.22, 0.92, 0.82], [0, 0, 0], 'Body_Silverback');
  mesh(sphere(0.18, 28), 'Skin', body, [0, 0.09, 0.115], [1.02, 1.0, 0.56], [0, 0, 0], 'Body_Chest');

  // ---- head
  const head = node('Head', body, [0, 0.305, 0.02]);
  mesh(sphere(0.26, 40), 'Fur_Dark', head, [0, 0.23, -0.005], [1.15, 0.93, 0.94], [0, 0, 0], 'Head_Mesh');
  mesh(sphere(0.11, 24), 'Fur_Dark', head, [0, 0.44, -0.02], [0.95, 0.72, 1.05], [0, 0, 0], 'Head_Crest');
  mesh(sphere(0.175, 28), 'Skin', head, [0, 0.215, 0.155], [1.16, 0.84, 0.56], [0, 0, 0], 'Face_Mask');
  mesh(sphere(0.115, 28), 'Skin', head, [0, 0.142, 0.21], [1.25, 0.82, 0.88], [0, 0, 0], 'Muzzle');
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const brow = node(`Brow_${side}`, head, [s * 0.088, 0.285, 0.245]);
    mesh(sphere(0.05, 16), 'Fur_Dark', brow, [0, 0, 0], [1.45, 0.55, 0.72], [0, s * 0.12, -s * 0.12], `Brow_${side}_Mesh`);
    const ear = node(`Ear_${side}`, head, [s * 0.262, 0.235, -0.01]);
    mesh(sphere(0.058, 20), 'Skin', ear, [s * 0.02, 0, 0], [0.82, 1.15, 0.55], [0, 0, 0], `Ear_${side}_Mesh`);
    mesh(sphere(0.032, 14), 'Skin_Dark', ear, [s * 0.028, 0, 0.012], [0.82, 1.1, 0.5], [0, 0, 0], `Ear_${side}_Inner`);
    const blush = node(`Blush_${side}`, head, [s * 0.156, 0.145, 0.194]);
    mesh(new THREE.CircleGeometry(0.034, 20), 'Blush', blush, [0, 0, 0], [1.15, 0.78, 1], [0, s * 0.64, 0], `Blush_${side}_Mesh`);
  }
  const eyesOpen = node('Eyes_Open', head, [0, 0.228, 0.238]);
  const eyesClosed = hide(node('Eyes_Closed', head, [0, 0.228, 0.238]));
  const eyesHappy = hide(node('Eyes_Happy', head, [0, 0.228, 0.238]));
  const eyesDizzy = hide(node('Eyes_Dizzy', head, [0, 0.228, 0.238]));
  for (const s of [1, -1]) {
    const ex = s * 0.095, ey = 0, ez = 0.006;
    mesh(sphere(0.037, 20), 'Eye', eyesOpen, [ex, ey, ez], [1, 1.14, 0.6], [0, s * 0.32, 0], `Eye_${s > 0 ? 'L' : 'R'}`);
    mesh(sphere(0.013, 12), 'Eye_Highlight', eyesOpen, [ex + 0.011 - s * 0.004, ey + 0.016, ez + 0.02], [1, 1, 0.5], [0, 0, 0], `Eye_Hi_${s > 0 ? 'L' : 'R'}`);
    mesh(sphere(0.0065, 10), 'Eye_Highlight', eyesOpen, [ex - 0.011, ey - 0.013, ez + 0.021], [1, 1, 0.5], [0, 0, 0], `Eye_Hi2_${s > 0 ? 'L' : 'R'}`);
    mesh(arc(0.031, 0.0075), 'Eye', eyesClosed, [ex, ey - 0.004, ez + 0.012], [1, 0.78, 1], [0, s * 0.32, Math.PI], `Closed_${s}`);
    mesh(arc(0.031, 0.0085), 'Eye', eyesHappy, [ex, ey - 0.012, ez + 0.012], [1, 1.05, 1], [0, s * 0.32, 0], `Happy_${s}`);
    for (let k = 0; k < 3; k++) mesh(arc(0.012 + k * 0.009, 0.0048, Math.PI * 1.45), 'Eye', eyesDizzy, [ex, ey, ez + 0.012], [1, 1, 1], [0, s * 0.32, k * 2.1], `Dizzy_${s}_${k}`);
  }
  const nose = node('Nose', head, [0, 0.175, 0.308]);
  mesh(sphere(0.032, 18), 'Nose', nose, [0, 0, 0], [1.45, 0.75, 0.7], [0, 0, 0], 'Nose_Bridge');
  for (const s of [1, -1]) mesh(sphere(0.011, 10), 'Skin_Dark', nose, [s * 0.02, -0.004, 0.016], [1, 0.9, 0.7], [0, 0, 0], `Nostril_${s}`);
  const smile = node('Mouth_Smile', head, [0, 0.112, 0.314]);
  mesh(arc(0.055, 0.0055), 'Mouth', smile, [0, 0.015, 0], [1.1, 0.5, 1], [0, 0, Math.PI], 'Smile_Gorilla');
  const mouthOpen = hide(node('Mouth_Open', head, [0, 0.106, 0.312]));
  mesh(sphere(0.034, 18), 'Mouth', mouthOpen, [0, 0, 0], [1.25, 0.85, 0.45], [0, 0, 0], 'MouthOpen_Mesh');
  mesh(sphere(0.018, 12), 'Teeth', mouthOpen, [0, 0.015, 0.008], [1.45, 0.4, 0.4], [0, 0, 0], 'MouthOpen_Teeth');
  const cap = hide(node('NightCap', head, [0.02, 0.425, -0.01]));
  cap.rotation.z = -0.25;
  mesh(new THREE.ConeGeometry(0.21, 0.34, 28, 1, true), 'Cap', cap, [0, 0.14, 0], [1, 1, 0.92], [0, 0, 0], 'Cap_Cone');
  mesh(new THREE.TorusGeometry(0.2, 0.036, 12, 28), 'Cap_Pompom', cap, [0, -0.02, 0], [1, 1, 0.92], [Math.PI / 2, 0, 0], 'Cap_Rim');
  mesh(sphere(0.052, 16), 'Cap_Pompom', cap, [0, 0.31, 0], [1, 1, 1], [0, 0, 0], 'Cap_Pompom');

  // ---- limbs
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const arm = node(`Arm_${side}`, body, [s * 0.235, 0.225, 0.03]);
    arm.rotation.set(-0.48, 0, s * 0.16);
    mesh(new THREE.CapsuleGeometry(0.084, 0.17, 8, 20), 'Fur_Dark', arm, [0, -0.125, 0], [1, 1, 0.95], [0, 0, 0], `Arm_${side}_Mesh`);
    mesh(sphere(0.068, 16), 'Fur_Silver', arm, [s * 0.03, -0.02, -0.015], [1, 1, 0.9], [0, 0, 0], `Arm_${side}_Silver`);
    mesh(sphere(0.064, 18), 'Skin', arm, [0, -0.255, 0.02], [1, 0.92, 1.08], [0, 0, 0], `Hand_${side}_Mesh`);
    if (side === 'R') node('Hand_R_Socket', arm, [0, -0.275, 0.03]);

    const leg = node(`Leg_${side}`, body, [s * 0.122, -0.01, 0.045]);
    leg.rotation.set(-Math.PI / 2 + 0.12, 0, s * 0.08);
    mesh(new THREE.CapsuleGeometry(0.082, 0.1, 8, 18), 'Fur_Dark', leg, [0, -0.09, 0], [1, 1, 1], [0, 0, 0], `Leg_${side}_Mesh`);
    mesh(sphere(0.06, 16), 'Skin', leg, [0, -0.19, 0.015], [1, 0.72, 1.06], [0, 0, 0], `Foot_${side}`);
    mesh(new THREE.CircleGeometry(0.042, 18), 'Pad', leg, [0, -0.228, 0.015], [1, 1, 1], [Math.PI / 2, 0, 0], `Pad_${side}`);
  }

  // ---- props
  const props = node('Props', root);
  const sign = hide(node('Sign', props));
  mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.16, 12), 'Wood', sign, [0, 0, -0.005], [1, 1, 1], [0, 0, 0], 'Sign_Stick');
  mesh(new THREE.BoxGeometry(0.5, 0.31, 0.024), 'Wood', sign, [0, 0.23, 0], [1, 1, 1], [0, 0, 0], 'Sign_Board');
  const face = mesh(new THREE.PlaneGeometry(0.47, 0.28), 'Sign_Face', sign, [0, 0.23, 0.0135], [1, 1, 1], [0, 0, 0], 'Sign_Face');
  face.name = 'Sign_Face';

  const banana = hide(node('Banana', props));
  mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.34, 14), 'Banana', banana, [0, 0.14, -0.03], [1, 1, 0.9], [-0.25, 0, 0], 'Banana_Body');
  mesh(sphere(0.024, 12), 'Banana_Flesh', banana, [0, 0.32, -0.065], [1, 1.1, 1], [0, 0, 0], 'Banana_Tip_Top');
  mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.04, 10), 'Banana_Dark', banana, [0, -0.04, 0.005], [1, 1, 1], [0.25, 0, 0], 'Banana_Stem');

  const laptop = hide(node('Laptop', props, [0, 0.15, 0.32]));
  mesh(new THREE.BoxGeometry(0.32, 0.02, 0.21), 'Laptop', laptop, [0, 0.01, 0], [1, 1, 1], [0, 0, 0], 'Laptop_Base');
  const lid = node('Laptop_Lid', laptop, [0, 0.02, 0.1]);
  lid.rotation.x = 0.28;
  mesh(new THREE.BoxGeometry(0.32, 0.21, 0.014), 'Laptop', lid, [0, 0.1, 0], [1, 1, 1], [0, 0, 0], 'Laptop_Lid_Mesh');
  mesh(new THREE.PlaneGeometry(0.29, 0.18), 'Laptop_Screen', lid, [0, 0.1, -0.0075], [1, 1, 1], [0, Math.PI, 0], 'Laptop_Screen');

  const box = new THREE.Box3().setFromObject(gorilla);
  gorilla.position.y -= box.min.y;
  return root;
}

export function buildProceduralEagle() {
  const mats = {};
  const M = (name) => (mats[name] ||= Object.assign(new THREE.MeshStandardMaterial({ color: COLORS[name] ?? 0x888888, roughness: 0.75 }), { name }));
  const node = (name, parent, pos = [0, 0, 0]) => { const o = new THREE.Group(); o.name = name; o.position.set(...pos); parent?.add(o); return o; };
  const mesh = (geo, mat, parent, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], name = '') => {
    const m = new THREE.Mesh(geo, M(mat)); m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot); m.name = name || `${parent.name}_${mat}`; parent.add(m); return m;
  };
  const sphere = (r, seg = 24) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));
  const arc = (r, tube, a = Math.PI) => new THREE.TorusGeometry(r, tube, 8, 20, a);
  const hide = (o) => { o.visible = false; o.userData.hidden = 1; return o; };

  const root = new THREE.Group();
  const eagle = node('Eagle', root);
  const body = node('Body', eagle, [0, 0.31, 0]);
  mesh(sphere(0.2, 30), 'Feather_Black', body, [0, 0.065, 0], [0.95, 1.22, 0.96], [0, 0, 0], 'Body_Mesh');
  mesh(sphere(0.155, 22), 'Feather_White', body, [0, 0.24, 0.02], [1.02, 0.56, 1.04], [0, 0, 0], 'Neck_Ruff');

  const head = node('Head', body, [0, 0.255, 0.03]);
  mesh(sphere(0.185, 30), 'Feather_White', head, [0, 0.155, 0], [0.98, 0.95, 1.05], [0, 0, 0], 'Head_Mesh');
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const brow = node(`Brow_${side}`, head, [s * 0.088, 0.195, 0.145]);
    mesh(sphere(0.045, 14), 'Feather_White', brow, [0, 0, 0], [1.35, 0.48, 0.9], [0.1, s * 0.35, -s * 0.24], `Brow_${side}_Mesh`);
    const blush = node(`Blush_${side}`, head, [s * 0.13, 0.107, 0.125]);
    mesh(new THREE.CircleGeometry(0.028, 16), 'Blush', blush, [0, 0, 0], [1.1, 0.75, 1], [0, s * 0.68, 0], `Blush_${side}_Mesh`);
  }
  const eyesOpen = node('Eyes_Open', head, [0, 0.163, 0.145]);
  const eyesClosed = hide(node('Eyes_Closed', head, [0, 0.163, 0.145]));
  const eyesHappy = hide(node('Eyes_Happy', head, [0, 0.163, 0.145]));
  const eyesDizzy = hide(node('Eyes_Dizzy', head, [0, 0.163, 0.145]));
  for (const s of [1, -1]) {
    const ex = s * 0.095;
    mesh(sphere(0.035, 18), 'Eye_Iris', eyesOpen, [ex, 0, 0], [1, 1, 0.65], [0, s * 0.52, 0], `Eye_Iris_${s}`);
    mesh(sphere(0.025, 16), 'Eye', eyesOpen, [ex + s * 0.004, 0, 0.007], [1, 1, 0.65], [0, s * 0.52, 0], `Eye_${s}`);
    mesh(sphere(0.01, 10), 'Eye_Highlight', eyesOpen, [ex + s * 0.008 + 0.008, 0.012, 0.021], [1, 1, 0.6], [0, 0, 0], `Eye_Hi_${s}`);
    mesh(arc(0.026, 0.0065), 'Eye', eyesClosed, [ex + s * 0.004, -0.003, 0.016], [1, 0.78, 1], [0, s * 0.52, Math.PI], `Closed_${s}`);
    mesh(arc(0.026, 0.0075), 'Eye', eyesHappy, [ex + s * 0.004, -0.009, 0.016], [1, 1.05, 1], [0, s * 0.52, 0], `Happy_${s}`);
    for (let k = 0; k < 3; k++) mesh(arc(0.01 + k * 0.0075, 0.0042, Math.PI * 1.45), 'Eye', eyesDizzy, [ex + s * 0.004, 0, 0.016], [1, 1, 1], [0, s * 0.52, k * 2.1], `Dizzy_${s}_${k}`);
  }
  mesh(new THREE.ConeGeometry(0.048, 0.14, 16), 'Beak', head, [0, 0.135, 0.235], [0.95, 1, 1.15], [Math.PI / 2 + 0.2, 0, 0], 'Beak_Upper');
  mesh(sphere(0.048, 14), 'Cere', head, [0, 0.148, 0.175], [1.05, 0.55, 0.7], [0, 0, 0], 'Beak_Cere');
  const beakLower = node('Beak_Lower', head, [0, 0.107, 0.17]);
  mesh(new THREE.ConeGeometry(0.036, 0.11, 14), 'Beak', beakLower, [0, -0.005, 0.055], [0.95, 1, 0.65], [Math.PI / 2, 0, 0], 'Beak_Lower_Mesh');
  node('Nose', head, [0, 0.1, 0.315]);
  node('Mouth_Smile', head, [0, 0.107, 0.265]);
  hide(node('Mouth_Open', head, [0, 0.107, 0.265]));
  const cap = hide(node('NightCap', head, [0.01, 0.29, -0.01]));
  cap.rotation.z = -0.25;
  mesh(new THREE.ConeGeometry(0.16, 0.25, 24, 1, true), 'Cap', cap, [0, 0.12, 0], [1, 1, 0.92], [0, 0, 0], 'Cap_Cone');
  mesh(new THREE.TorusGeometry(0.155, 0.03, 10, 24), 'Cap_Pompom', cap, [0, -0.02, 0], [1, 1, 0.92], [Math.PI / 2, 0, 0], 'Cap_Rim');
  mesh(sphere(0.042, 14), 'Cap_Pompom', cap, [0, 0.24, 0], [1, 1, 1], [0, 0, 0], 'Cap_Pompom');

  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const arm = node(`Arm_${side}`, body, [s * 0.172, 0.19, 0.005]);
    mesh(new THREE.CapsuleGeometry(0.055, 0.22, 8, 16), 'Feather_Black', arm, [s * 0.03, -0.14, -0.04], [0.8, 1, 1.35], [-0.3, 0, s * 0.12], `Wing_${side}_Mesh`);
    mesh(new THREE.CapsuleGeometry(0.024, 0.14, 6, 12), 'Feather_White', arm, [s * 0.04, -0.21, -0.08], [0.7, 1, 1.1], [-0.45, 0, s * 0.15], `Wing_${side}_Tip`);
    if (side === 'R') node('Hand_R_Socket', arm, [-0.04, -0.265, 0.04]);

    const leg = node(`Leg_${side}`, body, [s * 0.084, -0.115, 0.015]);
    mesh(sphere(0.064, 14), 'Feather_Black', leg, [0, -0.045, 0], [1, 1.25, 1], [0, 0, 0], `Thigh_${side}`);
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.11, 12), 'Talon', leg, [0, -0.13, 0.01], [1, 1, 1], [0.1, 0, 0], `Tarsus_${side}`);
    mesh(new THREE.BoxGeometry(0.075, 0.022, 0.095), 'Talon', leg, [0, -0.182, 0.035], [1, 1, 1], [0, 0, 0], `Talon_${side}`);
  }
  const tail = node('Tail', body, [0, -0.12, -0.115]);
  mesh(new THREE.BoxGeometry(0.16, 0.22, 0.024), 'Feather_White', tail, [0, -0.08, -0.08], [1, 1, 1], [-0.82, 0, 0], 'Tail_Mesh');

  const props = node('Props', root);
  const sign = hide(node('Sign', props));
  mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.16, 12), 'Wood', sign, [0, 0, -0.005], [1, 1, 1], [0, 0, 0], 'Sign_Stick');
  mesh(new THREE.BoxGeometry(0.5, 0.31, 0.024), 'Wood', sign, [0, 0.23, 0], [1, 1, 1], [0, 0, 0], 'Sign_Board');
  const face = mesh(new THREE.PlaneGeometry(0.47, 0.28), 'Sign_Face', sign, [0, 0.23, 0.0135], [1, 1, 1], [0, 0, 0], 'Sign_Face');
  face.name = 'Sign_Face';

  const fish = hide(node('Fish', props));
  mesh(new THREE.CapsuleGeometry(0.03, 0.18, 8, 14), 'Fish', fish, [0, 0.12, 0], [0.65, 1, 1.1], [0, 0, 0], 'Fish_Body');
  const tiner = hide(node('Tiner_Can', props));
  mesh(new THREE.BoxGeometry(0.115, 0.155, 0.078), 'Tiner_Can', tiner, [0, 0.08, 0], [1, 1, 1], [0, 0, 0], 'Tiner_Body');
  mesh(new THREE.BoxGeometry(0.119, 0.09, 0.082), 'Tiner_Label', tiner, [0, 0.082, 0], [1, 1, 1], [0, 0, 0], 'Tiner_Label');
  mesh(sphere(0.038, 12), 'Tiner_Cloth', tiner, [0.015, 0.185, 0.01], [1.1, 0.8, 1], [0, 0, 0], 'Tiner_Cloth');

  const laptop = hide(node('Laptop', props, [0, 0.15, 0.3]));
  mesh(new THREE.BoxGeometry(0.32, 0.02, 0.21), 'Laptop', laptop, [0, 0.01, 0], [1, 1, 1], [0, 0, 0], 'Laptop_Base');
  const lid = node('Laptop_Lid', laptop, [0, 0.02, 0.1]);
  lid.rotation.x = 0.28;
  mesh(new THREE.BoxGeometry(0.32, 0.21, 0.014), 'Laptop', lid, [0, 0.1, 0], [1, 1, 1], [0, 0, 0], 'Laptop_Lid_Mesh');
  mesh(new THREE.PlaneGeometry(0.29, 0.18), 'Laptop_Screen', lid, [0, 0.1, -0.0075], [1, 1, 1], [0, Math.PI, 0], 'Laptop_Screen');

  const box = new THREE.Box3().setFromObject(eagle);
  eagle.position.y -= box.min.y;
  return root;
}

export function buildProceduralCow() {
  const mats = {};
  const M = (name) => (mats[name] ||= Object.assign(new THREE.MeshStandardMaterial({ color: COLORS[name] ?? 0xffffff, roughness: 0.8 }), { name }));
  const node = (name, parent, pos = [0, 0, 0]) => { const o = new THREE.Group(); o.name = name; o.position.set(...pos); parent?.add(o); return o; };
  const mesh = (geo, mat, parent, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], name = '') => {
    const m = new THREE.Mesh(geo, M(mat)); m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot); m.name = name || `${parent.name}_${mat}`; parent.add(m); return m;
  };
  const sphere = (r, seg = 24) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));
  const hide = (o) => { o.visible = false; o.userData.hidden = 1; return o; };

  const root = new THREE.Group();
  const cow = node('Cow', root);
  const body = node('Body', cow, [0, 0.24, 0]);
  mesh(sphere(0.24, 30), 'Coat_White', body, [0, 0.105, 0], [1.0, 1.0, 0.96], [0, 0, 0], 'Body_Mesh');
  mesh(sphere(0.11, 16), 'Pink_Skin', body, [0, -0.07, 0.15], [1.0, 0.6, 0.75], [0, 0, 0], 'Udder');
  const head = node('Head', body, [0, 0.285, 0.025]);
  mesh(sphere(0.21, 30), 'Coat_White', head, [0, 0.155, 0.005], [1.08, 0.94, 0.98], [0, 0, 0], 'Head_Mesh');
  mesh(sphere(0.15, 22), 'Pink_Skin', head, [0, 0.078, 0.185], [1.1, 0.64, 0.68], [0, 0, 0], 'Muzzle');
  const eyesOpen = node('Eyes_Open', head, [0, 0.175, 0.172]);
  hide(node('Eyes_Closed', head, [0, 0.175, 0.172]));
  hide(node('Eyes_Happy', head, [0, 0.175, 0.172]));
  hide(node('Eyes_Dizzy', head, [0, 0.175, 0.172]));
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    mesh(sphere(0.032, 14), 'Eye', eyesOpen, [s * 0.096, 0, 0.025], [1, 1.1, 0.7], [0, 0, 0], `Eye_${side}`);
    mesh(new THREE.ConeGeometry(0.03, 0.11, 12), 'Horn', head, [s * 0.15, 0.34, 0.01], [1, 1, 1], [0.2, 0, -s * 0.35], `Horn_${side}`);
    const ear = node(`Ear_${side}`, head, [s * 0.21, 0.2, -0.005]);
    mesh(sphere(0.055, 14), side === 'L' ? 'Coat_Black' : 'Coat_White', ear, [s * 0.05, -0.01, 0], [1.3, 0.65, 0.4], [0, 0, -s * 0.28], `Ear_${side}_Mesh`);
    node(`Brow_${side}`, head, [s * 0.09, 0.225, 0.175]);
    mesh(sphere(0.03, 12), 'Blush', node(`Blush_${side}`, head, [s * 0.155, 0.115, 0.15]), [0, 0, 0], [1, 0.65, 0.5], [0, 0, 0], `Blush_${side}_Mesh`);
    const arm = node(`Arm_${side}`, body, [s * 0.205, 0.2, 0.03]);
    mesh(new THREE.CapsuleGeometry(0.055, 0.16, 8, 14), 'Coat_White', arm, [s * 0.02, -0.11, 0.02], [1, 1, 1], [0, 0, 0], `Arm_${side}_Mesh`);
    mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.05, 12), 'Hoof', arm, [s * 0.02, -0.22, 0.04], [1, 1, 1], [0, 0, 0], `Hoof_Arm_${side}`);
    if (side === 'R') node('Hand_R_Socket', arm, [-0.02, -0.23, 0.075]);
    const leg = node(`Leg_${side}`, body, [s * 0.145, -0.04, 0.02]);
    mesh(new THREE.CapsuleGeometry(0.064, 0.1, 8, 14), 'Coat_White', leg, [0, -0.09, 0.04], [1, 1, 1], [0, 0, 0], `Leg_${side}_Mesh`);
    mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.05, 12), 'Hoof', leg, [0, -0.18, 0.06], [1, 1, 1], [0, 0, 0], `Hoof_Leg_${side}`);
  }
  node('Nose', head, [0, 0.1, 0.295]);
  node('Mouth_Smile', head, [0, 0.035, 0.255]);
  hide(node('Mouth_Open', head, [0, 0.03, 0.25]));
  hide(node('NightCap', head, [0, 0.31, 0]));
  node('Tail', body, [0, -0.02, -0.22]);
  const props = node('Props', root);
  const sign = hide(node('Sign', props));
  mesh(new THREE.BoxGeometry(0.5, 0.31, 0.024), 'Wood', sign, [0, 0.23, 0], [1, 1, 1], [0, 0, 0], 'Sign_Board');
  const face = mesh(new THREE.PlaneGeometry(0.47, 0.28), 'Sign_Face', sign, [0, 0.23, 0.0135], [1, 1, 1], [0, 0, 0], 'Sign_Face'); face.name = 'Sign_Face';
  const grass = hide(node('Grass', props));
  mesh(new THREE.ConeGeometry(0.05, 0.2, 8), 'Grass_Green', grass, [0, 0.1, 0], [1, 1, 1], [0, 0, 0], 'Grass_Blade');
  const milk = hide(node('Milk', props));
  mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 12), 'Milk_White', milk, [0, 0.1, 0], [1, 1, 1], [0, 0, 0], 'Milk_Bottle');
  hide(node('Laptop', props, [0, 0.15, 0.3]));
  const box = new THREE.Box3().setFromObject(cow);
  cow.position.y -= box.min.y;
  return root;
}

export function buildProceduralSeal() {
  const mats = {};
  const M = (name) => (mats[name] ||= Object.assign(new THREE.MeshStandardMaterial({ color: COLORS[name] ?? 0xcccccc, roughness: 0.72 }), { name }));
  const node = (name, parent, pos = [0, 0, 0]) => { const o = new THREE.Group(); o.name = name; o.position.set(...pos); parent?.add(o); return o; };
  const mesh = (geo, mat, parent, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], name = '') => {
    const m = new THREE.Mesh(geo, M(mat)); m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot); m.name = name || `${parent.name}_${mat}`; parent.add(m); return m;
  };
  const sphere = (r, seg = 24) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));
  const hide = (o) => { o.visible = false; o.userData.hidden = 1; return o; };

  const root = new THREE.Group();
  const seal = node('Seal', root);
  const body = node('Body', seal, [0, 0.22, 0]);
  mesh(sphere(0.24, 30), 'Seal_Silver', body, [0, 0.1, 0], [1.05, 1.08, 1.05], [0, 0, 0], 'Body_Mesh');
  mesh(sphere(0.19, 22), 'Seal_Cream', body, [0, 0.08, 0.12], [0.95, 1.0, 0.65], [0, 0, 0], 'Body_Belly');
  const head = node('Head', body, [0, 0.295, 0.025]);
  mesh(sphere(0.205, 30), 'Seal_Silver', head, [0, 0.15, 0], [1.04, 0.86, 1.0], [0, 0, 0], 'Head_Mesh');
  const eyesOpen = node('Eyes_Open', head, [0, 0.165, 0.17]);
  hide(node('Eyes_Closed', head, [0, 0.165, 0.17]));
  hide(node('Eyes_Happy', head, [0, 0.165, 0.17]));
  hide(node('Eyes_Dizzy', head, [0, 0.165, 0.17]));
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    mesh(sphere(0.04, 14), 'Eye', eyesOpen, [s * 0.095, 0, 0.025], [1, 1.1, 0.7], [0, 0, 0], `Eye_${side}`);
    node(`Ear_${side}`, head, [s * 0.195, 0.165, -0.025]);
    node(`Brow_${side}`, head, [s * 0.088, 0.215, 0.172]);
    mesh(sphere(0.03, 12), 'Blush', node(`Blush_${side}`, head, [s * 0.145, 0.11, 0.145]), [0, 0, 0], [1, 0.65, 0.5], [0, 0, 0], `Blush_${side}_Mesh`);
    const arm = node(`Arm_${side}`, body, [s * 0.175, 0.205, 0.055]);
    mesh(new THREE.CapsuleGeometry(0.045, 0.17, 8, 14), 'Seal_Silver', arm, [s * 0.04, -0.11, 0.02], [0.7, 1, 1.4], [0, 0, s * 0.2], `Flipper_${side}_Mesh`);
    if (side === 'R') node('Hand_R_Socket', arm, [-0.04, -0.215, 0.05]);
    const leg = node(`Leg_${side}`, body, [s * 0.115, -0.11, 0.045]);
    mesh(sphere(0.07, 12), 'Seal_Silver', leg, [s * 0.02, -0.04, 0.04], [1, 0.75, 1.3], [0, 0, 0], `Leg_${side}_Pad`);
  }
  mesh(sphere(0.04, 12), 'Nose', head, [0, 0.125, 0.23], [1.0, 0.7, 0.7], [0, 0, 0], 'Nose');
  node('Mouth_Smile', head, [0, 0.055, 0.215]);
  hide(node('Mouth_Open', head, [0, 0.05, 0.212]));
  hide(node('NightCap', head, [0, 0.29, 0]));
  const tail = node('Tail', body, [0, -0.095, -0.215]);
  mesh(sphere(0.09, 14), 'Seal_Silver', tail, [0, -0.04, -0.15], [1.6, 0.4, 1.2], [0, 0, 0], 'Tail_Fluke');
  const props = node('Props', root);
  const sign = hide(node('Sign', props));
  mesh(new THREE.BoxGeometry(0.5, 0.31, 0.024), 'Wood', sign, [0, 0.23, 0], [1, 1, 1], [0, 0, 0], 'Sign_Board');
  const face = mesh(new THREE.PlaneGeometry(0.47, 0.28), 'Sign_Face', sign, [0, 0.23, 0.0135], [1, 1, 1], [0, 0, 0], 'Sign_Face'); face.name = 'Sign_Face';
  hide(node('Fish', props));
  const ball = hide(node('BeachBall', props));
  mesh(sphere(0.115, 16), 'Ball_Blue', ball, [0, 0, 0], [1, 1, 1], [0, 0, 0], 'Ball_Sphere');
  hide(node('Laptop', props, [0, 0.15, 0.3]));
  const box = new THREE.Box3().setFromObject(seal);
  seal.position.y -= box.min.y;
  return root;
}
