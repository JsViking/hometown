// How leaves and blades of grass take the light: what falls on them from behind shines through, warmer and greener, and smooth ones glint.
import * as THREE from 'three/webgpu';
import { T } from './util';

/** How much light leaves let through: from every side, and more when looking towards the sun. */
export const THROUGH = { all: T.uniform(2.6), sunward: T.uniform(5) };

class LeafLight extends (THREE.PhongLightingModel as any) {
  constructor(private thin: any, private gloss: any) { super(false); }
  direct({ lightDirection: L, lightColor, reflectedLight }: any) {
    const { normalView: n, positionViewDirection: v, diffuseColor, vec3 } = T, on = n.dot(L), c = diffuseColor.rgb.mul(1 / Math.PI);
    // the brightest when looking towards the light through the crown; the shadows of other leaves count, since they are part of the light
    const behind = on.negate().clamp(0, 1).mul(THROUGH.all).add(v.negate().dot(L).clamp(0, 1).pow(3).mul(THROUGH.sunward)).mul(this.thin);
    reflectedLight.directDiffuse.addAssign(lightColor.mul(c).mul(on.clamp(0, 1)));
    reflectedLight.directDiffuse.addAssign(lightColor.mul(c).mul(vec3(1.3, 1.35, 0.4)).mul(behind));
    reflectedLight.directSpecular.addAssign(lightColor.mul(n.dot(L.add(v).normalize()).clamp(0, 1).pow(22)).mul(on.clamp(0, 1)).mul(this.gloss));
  }
}
/** Matt green stuff. `thin` 0..1: how much light comes through; `gloss`: how much it glints. */
export class LeafMaterial extends THREE.MeshLambertNodeMaterial {
  thin: any = T.float(1); gloss: any = T.float(0);
  constructor() { super({ side: THREE.DoubleSide }); }
  setupLightingModel(): any { return new LeafLight(this.thin, this.gloss); }
}
