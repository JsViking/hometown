// The last step from light to picture: how bright, how much contrast, how colours behave where it gets very light.
import * as THREE from 'three/webgpu';
import { T } from './util';

/** Exposure as the weather sets it; how strongly the eye adapts (0 not at all); the brightness it settles on; contrast, saturation; sharpness. */
export const FILM = { light: T.uniform(0.5), gain: T.uniform(3.5), adapt: T.uniform(0.3), key: T.uniform(-2.6), contrast: T.uniform(2.1), color: T.uniform(1.3), sharp: T.uniform(0.22) };

// AgX by Troy Sobotka: very bright places keep their colour instead of turning into flat white
const INTO = () => T.mat3(T.vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), T.vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), T.vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
const BACK = () => T.mat3(T.vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), T.vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), T.vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
const WIDE = () => T.mat3(T.vec3(0.6274, 0.0691, 0.0164), T.vec3(0.3293, 0.9195, 0.0880), T.vec3(0.0433, 0.0113, 0.8956));
const NARROW = () => T.mat3(T.vec3(1.6605, -0.1246, -0.0182), T.vec3(-0.5876, 1.1329, -0.1006), T.vec3(-0.0728, -0.0083, 1.1187));

/** A little edge contrast, never beyond what is already around, so no bright outlines appear. */
export function sharpen(map: any) {
  return T.Fn(() => {
    const at = T.screenUV, px = T.vec2(1).div(T.vec2(map.size())), get = (x: number, y: number) => map.sample(at.add(px.mul(T.vec2(x, y)))).level(0).rgb.toVar();
    const c = get(0, 0), n = [get(1, 0), get(-1, 0), get(0, 1), get(0, -1)];
    const lo = n.reduce((a, b) => a.min(b), c), hi = n.reduce((a, b) => a.max(b), c), mean = n[0].add(n[1]).add(n[2]).add(n[3]).mul(0.25);
    // bright glints would spread, so they are left alone
    return T.vec4(c.add(c.sub(mean).mul(FILM.sharp.mul(4)).div(c.add(mean).mul(0.5).add(1))).clamp(lo, hi), 1);
  })();
}

/** Light to screen. `level` is the average brightness of the picture as a power of two, if it is measured. */
export function develop(light: any, level?: any) {
  return T.Fn(() => {
    const { vec3, vec4, float } = T, e = FILM.light.mul(FILM.gain).toVar();
    if (level) e.mulAssign(T.exp2(FILM.key.sub(level.add(T.log2(FILM.light))).mul(FILM.adapt).clamp(-0.6, 0.75)));
    const c = INTO().mul(WIDE().mul(light.rgb.max(0).mul(e))).max(1e-10).toVar();
    c.assign(T.log2(c).add(12.47393).div(16.5).clamp(0, 1));
    const c2 = c.mul(c).toVar(), c4 = c2.mul(c2).toVar();
    c.assign(c4.mul(c2).mul(15.5).sub(c4.mul(c).mul(40.14)).add(c4.mul(31.96)).sub(c2.mul(c).mul(6.868)).add(c2.mul(0.4298)).add(c.mul(0.1191)).sub(0.00232).max(0));
    c.assign(c.pow(vec3(FILM.contrast)));
    const grey = c.dot(vec3(0.2126, 0.7152, 0.0722)); c.assign(T.mix(vec3(grey), c, FILM.color));
    c.assign(NARROW().mul(BACK().mul(c).max(0).pow(vec3(2.2))).clamp(0, 1));
    const shown = T.renderOutput(vec4(c, 1), THREE.NoToneMapping, THREE.SRGBColorSpace);
    // half a step of noise hides the bands in the sky
    return vec4(shown.rgb.add(T.interleavedGradientNoise(T.screenCoordinate.xy).sub(0.5).div(255)), float(1));
  })();
}
