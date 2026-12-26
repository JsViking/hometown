// Letters that stand on a wall without a board behind them: one cut-out picture in several layers, which gives them thickness.
import * as THREE from 'three/webgpu';
import { EVENING } from './hour';
import { T } from './util';

/** `m` places the middle of the words, looking along +z; `h` is the height of the capitals, `glow` the light of the letters in the evening. */
export function letters(scene: THREE.Scene, text: string, h: number, color: number, m: THREE.Matrix4, { font = '700', family = 'Arial, sans-serif', thick = 0.09, glow = 0, side = 0 } = {}) {
  const PX = 150, c = document.createElement('canvas'), g = c.getContext('2d')!, face = `${font} ${PX}px ${family}`;
  g.font = face; const w = Math.ceil(g.measureText(text).width) + 24; c.width = w; c.height = 200;
  g.font = face; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, w / 2, 104);
  const map = new THREE.CanvasTexture(c); map.anisotropy = 16;
  const k = h / (PX * 0.716), n = 7, mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, alphaTest: 0.5, side: THREE.DoubleSide }), front = T.uniform(new THREE.Color(color)), edge = T.uniform(new THREE.Color(side || new THREE.Color(color).multiplyScalar(0.55).getHex()));
  mat.opacityNode = T.texture(map).a; mat.alphaTestNode = T.float(0.5);
  const top = T.step(thick - 0.004, T.positionGeometry.z), tone = T.mix(edge, front, top);
  mat.colorNode = tone; if (EVENING && glow) mat.emissiveNode = tone.mul(top.mul(glow));
  const at = Array.from({ length: n }, (_, i) => new THREE.PlaneGeometry(w * k, 200 * k).translate(0, 0, 0.01 + ((thick - 0.01) * i) / (n - 1)));
  for (const q of at) { const mesh = new THREE.Mesh(q, mat); mesh.applyMatrix4(m); mesh.castShadow = false; mesh.receiveShadow = true; scene.add(mesh); }
}
