import * as THREE from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { T } from './util';
import { Collision } from './collision';
import { buildGround } from './ground';
import { buildBuildings } from './buildings';
import { buildProps } from './props';
import { Foliage, SUN_DIR } from './foliage';
import { Cars, type Car } from './cars';
import { Player } from './player';
import { Hud } from './hud';
import { PLAY } from './map';

const hud = new Hud();

async function boot() {
  const query = new URLSearchParams(location.search);
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: query.has('webgl'), powerPreference: 'high-performance' });
  await renderer.init();
  const isGPU = (renderer.backend as any).isWebGPUBackend === true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.5;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.15, 3000);

  // sky, sunlight and image-based ambient light from the same sky
  const sky = new SkyMesh();
  sky.scale.setScalar(2500);
  sky.sunPosition.value.copy(SUN_DIR);
  sky.cloudCoverage.value = 0.3; sky.cloudDensity.value = 0.45;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene();
  sky.showSunDisc.value = 0; skyScene.add(sky);
  scene.environment = pmrem.fromScene(skyScene, 0, 1, 5000).texture;
  scene.environmentIntensity = 0.26;
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0xb39f7e, 0.85)); // sunlight bounced off walls and ground
  sky.showSunDisc.value = 1; scene.add(sky);
  const sun = new THREE.DirectionalLight(0xffeed6, 5.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 700;
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.06;
  const csm = new CSMShadowNode(sun, { cascades: 3, maxFar: 260, mode: 'practical', lightMargin: 160 });
  csm.fade = true;
  (sun.shadow as any).shadowNode = csm;
  scene.add(sun, sun.target);
  scene.fogNode = T.fog(T.color(0xb7cbdd), T.densityFogFactor(0.0007));

  const col = new Collision();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  hud.progress('Прокладываю улицы…'); await tick();
  const ground = buildGround(scene);
  hud.progress('Строю дома…'); await tick();
  buildBuildings(scene, col); buildProps(scene, col);
  hud.progress('Сажаю деревья…'); await tick();
  const foliage = new Foliage(scene, ground, col);
  const cars = new Cars(scene, col, { x: -12.6, z: 2, yaw: 0.305 });
  const player = new Player();

  // ---- rendering: normals + depth first, then ambient occlusion feeds the lit pass
  let quality = Number(localStorage.getItem('quality') ?? 1);
  let pipeline: THREE.RenderPipeline;
  // when frames run late the resolution drops a little; choosing a quality level resets it
  let res = 1, capped = false, fpsAtFull = 0, wait = 0;
  const applyRes = () => renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.25, 2][quality]) * res);
  const adapt = (fps: number) => {
    if (!document.hasFocus() || capped) return; // background tabs are throttled, not slow
    if (wait-- > 0) return;
    if (fps < 50) {
      if (res === 1) fpsAtFull = fps;
      // the limit is elsewhere (30 Hz display, power saving): keep the sharp picture and stop trying
      if (res <= 0.8 && fps < fpsAtFull * 1.1) { res = 1; capped = true; applyRes(); return; }
      if (res > 0.6) { res = Math.max(0.6, res - 0.1); wait = 2; applyRes(); }
    }
  };
  const setQuality = (q: number) => {
    quality = q; localStorage.setItem('quality', String(q));
    res = 1; capped = false; wait = 0; applyRes();
    pipeline?.dispose();
    pipeline = new THREE.RenderPipeline(renderer);
    const lit = T.pass(scene, camera, { samples: 4 });
    if (q > 0) {
      const pre = T.pass(scene, camera, { samples: 0 });
      pre.transparent = false;
      pre.setMRT(T.mrt({ output: T.normalView }));
      const occ = ao(pre.getTextureNode('depth'), pre.getTextureNode(), camera) as any;
      occ.resolutionScale = q === 2 ? 1 : 0.5; occ.radius.value = 0.9;
      lit.contextNode = T.builtinAOContext(occ.getTextureNode().sample(T.screenUV).r);
    }
    const color = lit.getTextureNode();
    pipeline.outputNode = q > 0 ? color.add(bloom(color, 0.06, 0.4, 3) as any) : color;
  };
  setQuality(quality);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    csm.updateFrustums();
  };
  addEventListener('resize', resize); resize();

  // ---- input
  const keys = new Set<string>();
  let dist = 4.2, first = false, driving: Car | null = cars.list[0], idle = 9, playing = false;
  const look = { yaw: driving.yaw + Math.PI + 0.5, pitch: 0.16 };
  const enter = () => {
    if (driving) {
      const c = driving, s = Math.sin(c.yaw), k = Math.cos(c.yaw);
      if (Math.abs(cars.speed(c)) > 3) return hud.toast('Сначала остановитесь');
      // step out on whichever side is free
      const side = [1, -1].find((q) => !col.resolve(c.x + k * q * 1.5, c.z - s * q * 1.5, 0.32).hit) ?? 1;
      player.x = c.x + k * side * 1.5; player.z = c.z - s * side * 1.5; player.yaw = c.yaw;
      c.steer = 0; driving = null; look.yaw = c.yaw + Math.PI; look.pitch = 0;
    } else {
      const c = cars.nearest(player.x, player.z, 2.6);
      if (!c) return hud.toast('Рядом нет машины');
      driving = c; look.yaw = c.yaw + Math.PI; look.pitch = 0.16; idle = 9;
    }
  };
  addEventListener('keydown', (e) => {
    if (!playing || e.metaKey || e.ctrlKey) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'KeyE') enter();
      if (e.code === 'KeyV' && driving) first = !first;
      if (e.code === 'KeyM') hud.toggleMap();
      if (e.code === 'KeyQ') { setQuality((quality + 1) % 3); hud.toast(`Графика: ${['быстрая', 'обычная', 'высокая'][quality]}`); }
      if (e.code === 'KeyR' && driving) { driving.vx = driving.vz = 0; const h = col.resolve(driving.x, driving.z, 1.6); driving.x = h.x; driving.z = h.z; driving.dirty = true; }
    }
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  const canvas = renderer.domElement;
  let drag = false;
  const lock = () => { try { (canvas.requestPointerLock() as any)?.catch?.(() => {}); } catch { /* dragging still works */ } };
  canvas.addEventListener('mousedown', () => { drag = true; if (playing) lock(); });
  addEventListener('mouseup', () => (drag = false));
  addEventListener('mousemove', (e) => {
    if (!playing || (document.pointerLockElement !== canvas && !drag)) return;
    look.yaw -= e.movementX * 0.0024;
    look.pitch = Math.max(driving ? -0.25 : -1.3, Math.min(1.35, look.pitch + e.movementY * 0.0022));
    idle = 0;
  });
  addEventListener('wheel', (e) => { dist = Math.max(2.2, Math.min(11, dist * (1 + e.deltaY * 0.001))); }, { passive: true });
  let settle = 0;
  const start = () => { playing = true; settle = performance.now() + 2500; hud.start(); lock(); };

  // ---- simulation
  const axis = (a: string[], b: string[]) => (a.some((k) => keys.has(k)) ? 1 : 0) - (b.some((k) => keys.has(k)) ? 1 : 0);
  const eye = new THREE.Vector3(), target = new THREE.Vector3();
  const offroad = (x: number, z: number) => ground.sample(x, z, 0) < 90 && ground.sample(x, z, 1) < 90;
  const clampPlay = (o: { x: number; z: number }) => { o.x = Math.max(PLAY.x0, Math.min(PLAY.x1, o.x)); o.z = Math.max(PLAY.z0, Math.min(PLAY.z1, o.z)); };
  let shownDist = dist;
  const step = (dt: number) => {
    const fwd = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), side = axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']);
    if (driving) { cars.step(driving, { throttle: fwd, steer: side, handbrake: keys.has('Space') }, dt, offroad); clampPlay(driving); return; }
    cars.step(null, { throttle: 0, steer: 0, handbrake: false }, dt, offroad);
    // the camera sits at +look.yaw from the player, so forward points the other way
    const s = -Math.sin(look.yaw), c = -Math.cos(look.yaw), l = Math.hypot(fwd, side) || 1;
    player.step((s * fwd + c * side) / l, (c * fwd - s * side) / l, keys.has('ShiftLeft') || keys.has('ShiftRight'), keys.has('Space'), dt, col, cars);
    clampPlay(player);
  };
  const view = (dt: number) => {
    let want: number;
    if (driving) {
      const c = driving, v = cars.speed(c);
      idle += dt;
      if (idle > 1.2 && Math.abs(v) > 1.5) {
        const back = c.yaw + (v < -1.5 ? 0 : Math.PI), d = Math.atan2(Math.sin(back - look.yaw), Math.cos(back - look.yaw));
        look.yaw += d * Math.min(1, dt * 3.2); look.pitch += (0.17 - look.pitch) * Math.min(1, dt * 2);
      }
      if (first) {
        const s = Math.sin(c.yaw), k = Math.cos(c.yaw), h = c.shape.stations[3][4] - 0.2;
        eye.set(c.x + s * 1.25, h + 0.05, c.z + k * 1.25);
        target.set(eye.x - Math.sin(look.yaw), eye.y - Math.sin(look.pitch - 0.14), eye.z - Math.cos(look.yaw));
        camera.position.copy(eye); camera.lookAt(target); return;
      }
      target.set(c.x, 1.35, c.z); want = dist + 2.6 + Math.abs(v) * 0.045;
      camera.fov = 62 + Math.min(12, Math.abs(v) * 0.4); camera.updateProjectionMatrix();
    } else {
      if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); }
      camera.position.set(player.x, player.y + 1.66, player.z);
      target.set(player.x - Math.sin(look.yaw) * Math.cos(look.pitch), player.y + 1.66 - Math.sin(look.pitch), player.z - Math.cos(look.yaw) * Math.cos(look.pitch));
      camera.lookAt(target); return;
    }
    const cp = Math.cos(look.pitch), sx = Math.sin(look.yaw) * cp, sz = Math.cos(look.yaw) * cp;
    const clear = col.ray(target.x, target.z, target.x + sx * (want + 0.4), target.z + sz * (want + 0.4), 1.95) * (want + 0.4) - 0.4;
    const d = Math.max(0.6, Math.min(want, clear));
    shownDist = d < shownDist ? d : shownDist + (d - shownDist) * Math.min(1, dt * 4);
    eye.set(target.x + sx * shownDist, Math.max(0.35, target.y + Math.sin(look.pitch) * shownDist), target.z + sz * shownDist);
    camera.position.copy(eye); camera.lookAt(target);
  };

  let last = performance.now(), acc = 0, frames = 0, fpsAt = last, fps = 0;
  const frame = (dt: number) => {
    acc = Math.min(acc + dt, 0.1);
    while (acc >= 1 / 120) { step(1 / 120); acc -= 1 / 120; }
    view(dt); draw();
  };
  const draw = () => {
    cars.sync(camera.position.x, camera.position.z);
    sun.target.position.copy(camera.position); sun.position.copy(camera.position).addScaledVector(SUN_DIR, 300);
    foliage.update(camera.position.x, camera.position.z, quality === 2 ? 95 : quality === 1 ? 60 : 30);
    sky.position.copy(camera.position);
    pipeline.render();
  };
  const refreshHud = () => {
    const at = driving ?? player;
    hud.update({ x: at.x, z: at.z, yaw: driving ? driving.yaw : look.yaw + Math.PI, look: look.yaw + Math.PI, kmh: driving ? Math.abs(cars.speed(driving)) * 3.6 : null,
      hint: driving ? (Math.abs(cars.speed(driving)) < 3 ? 'E — выйти' : '') : cars.nearest(player.x, player.z, 2.6) ? 'E — сесть в машину' : '', fps, gpu: isGPU });
  };
  // compile everything before showing the start button, so the first steps do not stutter
  hud.progress('Готовлю материалы…'); await tick();
  frame(1 / 60); refreshHud();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now; frames++;
    if (now - fpsAt > 500) { fps = (frames * 1000) / (now - fpsAt); frames = 0; fpsAt = now; if (playing && now > settle) adapt(fps); }
    frame(dt); refreshHud();
  });
  hud.ready(start, isGPU);
  if (import.meta.env.DEV) {
    const { attachDev } = await import('./dev');
    attachDev({ scene, camera, renderer, player, cars, col, keys, look, foliage, start, frame, refreshHud, setQuality, enter,
      get driving() { return driving; }, get fps() { return fps; }, get res() { return res; }, set dist(v: number) { dist = v; },
      renderFrom(p: [number, number, number], t: [number, number, number]) { camera.position.set(...p); camera.lookAt(...t); draw(); } });
  }
}

boot().catch((e) => { console.error(e); hud.fail(e); });
