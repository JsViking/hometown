import * as THREE from 'three/webgpu';
import { loadTextures, AMOUNT } from './textures';
import { bounceLight, skyShare, softShadow, spreadLight, FILL, EDGE } from './light';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { depthAwareBlur } from 'three/addons/tsl/display/depthAwareBlur.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { T, mergeSigns } from './util';
import { Collision } from './collision';
import { buildGround, KERB } from './ground';
import { SEAT } from './carkit';
import { LAMPS } from './cockpit';
import { AIR, Shafts, hazeFactor } from './air';
import { aim, BEAM, headlight, lampGlints, lampLight, place } from './beam';
import { Life } from './life';
import { Spray } from './spray';
import { FALL, LEAN, MIRROR, MIST, WET, SEATED, SHELTER, Weather, overcast, rainfall, reflections } from './weather';
import { baseColor, buildBuildings, heightOf } from './buildings';
import { Cat, pupils } from './cat';
import { buildProps } from './props';
import { buildHorizon } from './horizon';
import { EVENING, setHour } from './hour';
import { Foliage, isLow, SKYLIGHT, SUN_DIR } from './foliage';
import { Cars, type Car } from './cars';
import { Player } from './player';
import { Sound } from './sound';
import { buildBumps, surface } from './surface';
import { Hud } from './hud';
import { compileTogether, waitForGPU } from './gpu';
import { roofOf } from './carbody';
import { LAYER, View } from './view';
import { Steady, type Ride } from './temporal';
import { FILM, develop, sharpen } from './film';
import { THROUGH } from './leaflight';
import { AROUND, chart, openSky } from './around';
import { PLAY } from './map';
import { buildMarkings } from './markings';
import { buildWear, WEAR } from './wear';
import { yardCars } from './yard';
import { buildRelief, drape, relief, settle as setDown } from './relief';

const hud = new Hud();

async function boot() {
  const query = new URLSearchParams(location.search);
  if (!query.has('webgl')) await waitForGPU(undefined, () => hud.progress('Видеокарта пока не отвечает, пробую ещё раз…'));
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: query.has('webgl'), powerPreference: 'high-performance' });
  try { await renderer.init(); } catch (e) {
    console.error(e);
    throw new Error('браузер не дал доступ к видеокарте. Подождите пару минут и обновите страницу. Если не поможет, полностью перезапустите браузер.');
  }
  const isGPU = (renderer.backend as any).isWebGPUBackend === true;
  renderer.toneMapping = THREE.NoToneMapping; // film.ts does it
  renderer.toneMappingExposure = EVENING ? 0.66 : 0.5;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.prepend(renderer.domElement);

  loadTextures().catch((e) => console.warn('Текстуры не загрузились, остаются простые цвета', e));
  const scene = new THREE.Scene();
  buildRelief(scene);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.15, 3000);
  camera.layers.enable(LAYER.detail);
  const visible = new View();

  // sky, sunlight and image-based ambient light from the same sky
  const sky = new SkyMesh();
  sky.scale.setScalar(2500); sky.userData.still = true;
  sky.sunPosition.value.copy(SUN_DIR);
  sky.cloudCoverage.value = 0.3; sky.cloudDensity.value = 0.45;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene();
  sky.showSunDisc.value = 0; skyScene.add(sky);
  sky.material.colorNode = overcast(sky.material.colorNode);
  const skyMap = pmrem.fromScene(skyScene, 0, 1, 5000);
  scene.environment = skyMap.texture; openSky(skyMap.texture, SKYLIGHT.up, SUN_DIR);
  scene.environmentIntensity = EVENING ? 0.42 : 0.26;
  const haze = new THREE.HemisphereLight(EVENING ? 0xe9e4f2 : 0xfff6ea, EVENING ? 0xb08a62 : 0xb39f7e, EVENING ? 1.05 : 0.5); // what the grid of light.ts leaves out
  scene.add(haze, bounceLight(lampLight()));
  sky.showSunDisc.value = 1; sky.renderOrder = 4; scene.add(sky); // drawn only where nothing else is
  const sun = new THREE.DirectionalLight(EVENING ? 0xffc183 : 0xffeed6, EVENING ? 4.3 : 5.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.layers.enable(LAYER.shadow);
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 700;
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.06;
  const csm = new CSMShadowNode(sun, { cascades: 3, maxFar: 260, mode: 'practical', lightMargin: EVENING ? 230 : 160 });
  csm.fade = true;
  if (isGPU) (sun.shadow as any).filterNode = softShadow((s) => csm.lights.findIndex((l) => (l as any).shadow === s));
  (sun.shadow as any).shadowNode = csm;
  scene.add(sun, sun.target);
  // haze: blue away from the sun, warm and bright towards it
  const FOG = { away: T.uniform(new THREE.Color(EVENING ? 0xb5bccb : 0xa9c2da)), sun: T.uniform(new THREE.Color(EVENING ? 0xf6c48c : 0xf3e3c8)), amount: T.uniform(0.0011) };
  const towards = T.positionWorld.sub(T.cameraPosition).normalize().dot(T.uniform(SUN_DIR)).max(0);
  const hazy = T.mix(FOG.away, FOG.sun, towards.pow(4));
  scene.fogNode = T.fog(hazy, hazeFactor(FOG.amount));
  const shafts = new Shafts(csm as any);

  const col = new Collision();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  hud.progress('Строю дома…'); await tick();
  const stairs = buildBuildings(scene, col); buildProps(scene, col); mergeSigns(scene); drape(scene); buildHorizon(scene, { color: hazy, amount: FOG.amount });

  // ---- rendering: normals + depth first, then ambient occlusion feeds the lit pass
  let quality = Number(localStorage.getItem('quality') ?? 1);
  let pipeline!: THREE.RenderPipeline, litContext: any, steady: Steady | null = null;
  /** 1 while the picture for the mirrors is drawn: the shading of corners belongs to the main picture only. */
  const IN_MIRROR = T.uniform(0);
  // when frames run late the resolution drops a little; choosing a quality level resets it
  let res = 1, capped = false, fpsAtFull = 0, wait = 0;
  const applyRes = () => renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.25, 2][quality]) * res);
  let slow = 0, good = 0, hold = 6, sinceRaise = 99; // all in readings, two per second
  const adapt = (fps: number) => {
    if (!document.hasFocus() || capped) return; // background tabs are throttled, not slow
    sinceRaise++;
    if (wait-- > 0) return;
    if (fps >= 50) {
      slow = 0;
      if (res < 1 && fps > 56 && ++good >= hold) { good = 0; sinceRaise = 0; wait = 1; res = Math.min(1, +(res + 0.1).toFixed(1)); applyRes(); }
      return;
    }
    good = 0;
    if (++slow < 3) return; // a single hitch is not a slow scene
    slow = 0;
    if (res === 1) fpsAtFull = fps;
    // the limit is elsewhere (30 Hz display, power saving): keep the sharp picture and stop trying
    if (res <= 0.8 && fps < fpsAtFull * 1.1) { res = 1; capped = true; applyRes(); return; }
    if (sinceRaise < 10) hold = Math.min(120, hold * 2); // the last raise was too much: try again later
    if (res > 0.6) { res = Math.max(0.6, +(res - 0.1).toFixed(1)); wait = 2; applyRes(); }
  };
  const setQuality = (q: number) => {
    quality = q; localStorage.setItem('quality', String(q));
    visible.at.x = 1e9; // rebuild the plant lists for the new detail distance
    res = 1; capped = false; wait = slow = good = 0; hold = 6; applyRes();
    pipeline?.dispose(); steady?.dispose(); steady = null;
    pipeline = new THREE.RenderPipeline(renderer);
    const lit = T.pass(scene, camera, { samples: 4 });
    lit.contextNode = T.builtinAOContext(skyShare());
    let shine: ((color: any) => any) | undefined, air: any;
    if (q > 0) {
      const pre = T.pass(scene, camera, { samples: 0 });
      pre.transparent = false;
      pre.setLayers(new THREE.Layers()); // layer 0 only
      pre.setMRT(T.mrt({ output: isGPU ? T.vec4(T.normalView, MIRROR) : T.normalView }));
      const occ = ao(pre.getTextureNode('depth'), pre.getTextureNode(), camera) as any;
      const scale = 0.5, depth = pre.getTextureNode('depth');
      if (isGPU) shine = (color: any) => reflections(color, depth, pre.getTextureNode(), camera, lampGlints);
      occ.resolutionScale = scale; occ.radius.value = 0.9; occ.samples.value = q === 2 ? 12 : 8; occ.useTemporalFiltering = isGPU;
      // few samples leave a dither pattern; two short blurs that stop at depth edges remove it
      const texel = T.vec2(1).div(T.screenSize), opts = { resolutionScale: scale, format: THREE.RedFormat, depthBuffer: false };
      const across = T.rtt((depthAwareBlur as any)(occ.getTextureNode(), depth, T.vec2(texel.x, 0), camera), null, null, opts);
      const smooth = T.rtt((depthAwareBlur as any)(across, depth, T.vec2(0, texel.y), camera), null, null, opts);
      if (isGPU) {
        const o = { ...opts, type: THREE.HalfFloatType }, raw = T.rtt(shafts.node(depth, camera, q === 2 ? 40 : 24), null, null, o);
        const a = T.rtt((depthAwareBlur as any)(raw, depth, T.vec2(texel.x.mul(1.5), 0), camera, 2, 3), null, null, o);
        air = T.rtt((depthAwareBlur as any)(a, depth, T.vec2(0, texel.y.mul(1.5)), camera, 2, 3), null, null, o).sample(T.screenUV).r;
      }
      lit.contextNode = T.builtinAOContext(T.mix(smooth.sample(T.screenUV).r, T.float(1), IN_MIRROR).mul(skyShare()));
    }
    // the mirrors are drawn with the very same shading context, otherwise every shader would be built again for them
    const context = (lit as any)._getContextNode.bind(lit); litContext = null; (lit as any)._getContextNode = (r: any) => (litContext = context(r));
    const color = lit.getTextureNode();
    const shown = shine ? shine(color) : color, full = air ? shown.add(T.vec4(shafts.tint.mul(air), 0)) : shown;
    pipeline.outputColorTransform = false;
    if (isGPU && q > 0) {
      const raw = T.rtt(full, null, null, { type: THREE.HalfFloatType, depthBuffer: false });
      // falling drops are there for a single frame only: gathered too long, they would vanish
      steady = new Steady(raw, lit.getTextureNode('depth'), camera, FALL.mul(0.16));
      const calm = (steady as any).getTextureNode();
      pipeline.outputNode = develop(sharpen(calm).add(bloom(calm, 0.06, 0.4, 3) as any), steady.level.load(T.ivec2(0)).r);
    } else pipeline.outputNode = develop(q > 0 ? full.add(bloom(color, 0.06, 0.4, 3) as any) : full);
  };
  setQuality(quality);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    csm.updateFrustums();
  };
  addEventListener('resize', resize); resize();

  // The graphics card needs longer to compile the shaders than everything else takes together, so it starts on the houses while the rest is still being built.
  const jobs: Promise<unknown>[] = [];
  let compiled = 0, counting = false;
  const report = () => { if (counting) hud.progress(`Готовлю графику: ${Math.round((100 * compiled) / jobs.length)}%. В первый раз это дольше обычного…`); };
  const compile = () => {
    // everything counts as visible for one frame, whatever the camera sees
    const hidden: (() => void)[] = [];
    scene.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isMesh) return;
      const { visible: shown, frustumCulled, count } = m;
      hidden.push(() => { m.visible = shown; m.frustumCulled = frustumCulled; if (m.isInstancedMesh) m.count = count; });
      m.visible = true; m.frustumCulled = false; if (m.isInstancedMesh) m.count = Math.max(1, count);
    });
    camera.position.set(-16, 3, -6); camera.lookAt(-9, 1.4, 14);
    for (const job of compileTogether(renderer, () => pipeline.render())) jobs.push(job.then(() => { compiled++; report(); }));
    hidden.forEach((restore) => restore());
  };
  compile();
  hud.progress('Прокладываю улицы…'); await tick();
  const ground = buildGround(scene);
  setDown(scene, ground.level); col.ground = ground.level;
  hud.progress('Сажаю деревья…'); await tick();
  const foliage = new Foliage(scene, ground, col);
  spreadLight(ground, foliage.lists.filter((_, i) => !isLow(i)).flat(), sun.color.clone().multiplyScalar(sun.intensity));
  chart(ground, foliage.lists.filter((_, i) => !isLow(i)).flat(), heightOf, baseColor);
  buildBumps(scene);
  hud.progress('Расставляю машины…'); await tick();
  const under = surface(ground), sound = new Sound();
  const cars = new Cars(scene, col, { x: -17.4, z: -0.6, yaw: 0.309 }, (x, z) => ground.sample(x, z, 0) > 128 && ground.sample(x, z, 1) < 128, ground.level);
  const onAsphalt = (x: number, z: number) => ground.sample(x, z, 0) > 128 && ground.sample(x, z, 1) < 128;
  buildMarkings(scene, onAsphalt, ground.level);
  buildWear(scene, [...cars.list.slice(1), ...yardCars()], // the free places have their stains as well
    ground.kerbs, onAsphalt, ground.level);
  const player = new Player(), drops = rainfall(ground, KERB, headlight);
  scene.add(...drops);
  const cat = new Cat(scene, stairs.at, [-3.798, 0.4475, 4.26], Math.PI / 2 - 0.3, 0.104); pupils(EVENING ? 0.8 : 0.35);
  const life = new Life(scene, col, ground), spray = new Spray(scene, ground.water, ground.level);
  const weather = new Weather({ sun, haze, scene, renderer, fog: FOG, skylight: SKYLIGHT, bounce: FILL.bounce, edge: EDGE, cloudy: (k) => cars.gloss(1 + k * 1.2), meshes: drops, sky() {
    const { x, y, z } = sky.position;
    sky.showSunDisc.value = 0; sky.position.set(0, 0, 0); skyScene.add(sky);
    pmrem.fromScene(skyScene, 0, 1, 5000, { renderTarget: skyMap } as any);
    sky.showSunDisc.value = 1; sky.position.set(x, y, z); scene.add(sky);
  } });

  // ---- input
  const keys = new Set<string>();
  /** 0 from outside, 1 from the bonnet, 2 from the driver's seat. */
  let dist = 4.2, first = 0, driving: Car | null = cars.list[0], idle = 9, playing = false;
  const look = { yaw: driving.yaw + Math.PI + 0.5, pitch: 0.16 };
  /** Is the cat closer than the door? */
  const byCat = () => cat.near(player.x, player.z, player.y) && (!stairs.near(player.x, player.z, player.y) || cat.away(player.x, player.z) < stairs.away(player.x, player.z));
  const indoors = () => stairs.deep(player.x, player.z);
  const enter = () => {
    if (driving) {
      const c = driving, s = Math.sin(c.yaw), k = Math.cos(c.yaw);
      if (Math.abs(cars.speed(c)) > 3) return hud.toast('Сначала остановитесь');
      // step out on whichever side is free
      const side = [1, -1].find((q) => !col.resolve(c.x + k * q * 1.5, c.z - s * q * 1.5, 0.32).hit) ?? 1;
      player.x = c.x + k * side * 1.5; player.z = c.z - s * side * 1.5; player.yaw = c.yaw; player.y = player.soft = col.height(player.x, player.z);
      c.steer = 0; driving = null; look.yaw = c.yaw + Math.PI; look.pitch = 0;
    } else {
      if (byCat()) { cat.stroke(); sound.purr(); return; }
      if (stairs.near(player.x, player.z, player.y)) { if (!stairs.toggle(player.x, player.z)) hud.toast('Отойдите от двери'); return; }
      const lift = stairs.offer(player.x, player.z, player.y); if (lift) { sound.indoors('press', 1); lift.press(); return; }
      if (indoors()) return;
      const c = cars.nearest(player.x, player.z, 2.6);
      if (!c) { const toy = life.near(player.x, player.z); return toy ? toy.push() : hud.toast('Рядом нет машины'); }
      driving = c; look.yaw = c.yaw + Math.PI; look.pitch = 0.16; idle = 9;
    }
  };
  addEventListener('keydown', (e) => {
    if (!playing || e.metaKey || e.ctrlKey) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'KeyE') enter();
      const floor = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (floor && !driving && stairs.aboard(player.x, player.z, player.y)) { sound.indoors('press', 1); stairs.offer(player.x, player.z, player.y)?.press(+floor[1] - 1); }
      if (e.code === 'KeyV' && driving) { first = (first + 1) % 3; if (first === 2) look.yaw = driving.yaw + Math.PI; hud.toast(['Вид снаружи', 'Вид с капота', 'Вид с места водителя'][first]); }
      if (e.code === 'KeyM') hud.toggleMap();
      if (e.code === 'KeyN') hud.toast(sound.toggle() ? 'Звук выключен' : 'Звук включён');
      if (e.code === 'KeyP') { const rain = !weather.raining; weather.set(rain); hud.weather(rain); hud.toast(rain ? 'Начинается дождь' : 'Дождь заканчивается'); }
      if (e.code === 'KeyT') { hud.toast(EVENING ? 'Возвращаю день…' : 'Солнце садится…'); setTimeout(() => setHour(!EVENING), 400); }
      if (e.code === 'KeyL' && driving) { lights = !lights; hud.toast(lights ? 'Фары включены' : 'Фары выключены'); }
      if (e.code === 'KeyQ') { setQuality((quality + 1) % 3); hud.toast(`Графика: ${['быстрая', 'обычная', 'высокая'][quality]}`); }
      if (e.code === 'KeyR' && driving) { driving.vx = driving.vz = driving.gas = 0; const h = col.resolve(driving.x, driving.z, 1.6); driving.x = h.x; driving.z = h.z; driving.dirty = true; }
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
  const start = () => { playing = true; settle = performance.now() + 2500; hud.start(); sound.start(); lock(); };

  // ---- simulation
  const axis = (a: string[], b: string[]) => (a.some((k) => keys.has(k)) ? 1 : 0) - (b.some((k) => keys.has(k)) ? 1 : 0);
  const eye = new THREE.Vector3(), target = new THREE.Vector3();
  const clampPlay = (o: { x: number; z: number }) => { o.x = Math.max(PLAY.x0, Math.min(PLAY.x1, o.x)); o.z = Math.max(PLAY.z0, Math.min(PLAY.z1, o.z)); };
  let shownDist = dist, lift = 0, lag = 0, shake = 0;
  const step = (dt: number) => {
    const fwd = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), side = axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']);
    if (driving) { cars.step(driving, { throttle: fwd, steer: side, handbrake: keys.has('Space') }, dt, under); clampPlay(driving); return; }
    cars.step(null, { throttle: 0, steer: 0, handbrake: false }, dt, under);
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
        if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); }
        const s = Math.sin(c.yaw), k = Math.cos(c.yaw), h = roofOf(c.shape) - 0.26;
        // the driver's head moves with the body
        const [x, y, z] = first === 2 ? cars.eyes.get(c.shape) ?? [0.36, SEAT.get(c.shape)?.y ?? h - 0.04, (SEAT.get(c.shape)?.foot ?? 0.92) - 0.92] : [0, h + 0.05, 1.25];
        eye.set(c.x + s * z + k * x, y + c.y - c.dive * z, c.z + k * z - s * x);
        const ahead = -Math.cos(look.yaw - c.yaw);
        target.set(eye.x - Math.sin(look.yaw), eye.y - Math.sin(look.pitch - (first === 2 ? 0.08 : 0.14) + c.dive * ahead * 0.7), eye.z - Math.cos(look.yaw));
        camera.position.copy(eye); camera.lookAt(target); camera.rotateZ(c.lean * ahead * 0.6); return;
      }
      // the camera falls behind under power and catches up under braking
      lag += (c.push * 0.085 - lag) * Math.min(1, dt * 3.5);
      shake = Math.max(shake * Math.exp(-dt * 9), Math.min(1, c.jolt * 0.35 + Math.max(0, c.hit - 0.7) * 0.16));
      target.set(c.x, 1.35 + c.y * 0.4 + Math.sin(performance.now() * 0.055) * shake * 0.05, c.z); want = dist + 2.6 + Math.abs(v) * 0.045 + lag;
      camera.fov = 62 + Math.min(12, Math.abs(v) * 0.4); camera.updateProjectionMatrix();
    } else {
      if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); }
      camera.position.set(player.x, player.soft + 1.66, player.z);
      target.set(player.x - Math.sin(look.yaw) * Math.cos(look.pitch), player.soft + 1.66 - Math.sin(look.pitch), player.z - Math.cos(look.yaw) * Math.cos(look.pitch));
      camera.lookAt(target); return;
    }
    const cp = Math.cos(look.pitch), sx = Math.sin(look.yaw) * cp, sz = Math.cos(look.yaw) * cp;
    const clear = col.ray(target.x, target.z, target.x + sx * (want + 0.4), target.z + sz * (want + 0.4), 1.95) * (want + 0.4) - 0.4;
    const d = Math.max(0.6, Math.min(want, clear));
    shownDist = d < shownDist ? d : shownDist + (d - shownDist) * Math.min(1, dt * 4);
    let y = Math.max(0.35, target.y + Math.sin(look.pitch) * shownDist);
    if (driving) {
      // with a wall right behind there is no room outside the car, so look down from above the roof instead of from inside
      const { hw, half } = driving.shape, a = look.yaw - driving.yaw;
      const edge = Math.min(hw / Math.max(1e-3, Math.abs(Math.sin(a))), half / Math.max(1e-3, Math.abs(Math.cos(a)))) + 0.5;
      const over = Math.max(0, Math.min(1, (edge - shownDist * cp) / 0.4)) * Math.max(0, roofOf(driving.shape) + 2.15 - y);
      lift = over > lift ? over : lift + (over - lift) * Math.min(1, dt * 4);
      y += lift;
    }
    eye.set(target.x + sx * shownDist, y, target.z + sz * shownDist);
    camera.position.copy(eye); camera.lookAt(target);
  };

  /** The car whose lamps were last in use: they stay on when the driver gets out. */
  let lights = false, wasRaining = false, lit = cars.list[0];
  let wiped = 0, last = performance.now(), acc = 0, frames = 0, fpsAt = last, fps = 0;
  const frame = (dt: number) => {
    acc = Math.min(acc + dt, 0.1);
    const fromX = player.x, fromZ = player.z;
    while (acc >= 1 / 120) { step(1 / 120); acc -= 1 / 120; }
    stairs.turn(dt, driving ? null : player);
    const inside = !driving && indoors();
    if (playing) {
      const far = stairs.away(player.x, player.z), heard = stairs.heard.splice(0), hear = (y: number) => 1 / (1 + (Math.abs(player.y - y) / 3) ** 2) * (inside ? 1 : stairs.open ? 0.25 / (1 + far * far / 9) : 0);
      for (const h of heard) { const [what, n] = h.split(' '); sound.indoors(what, n ? hear(stairs.lifts[+n].y) : inside ? 1 : 0.7 / (1 + (far / 5) ** 2)); }
      const lift = stairs.lifts.reduce((a, b) => (a.v * hear(a.y) >= b.v * hear(b.y) ? a : b));
      sound.stairwell(inside ? Math.hypot(player.x - fromX, player.z - fromZ) : 0, keys.has('ShiftLeft') || keys.has('ShiftRight'), !!stairs.aboard(player.x, player.z, player.y), lift.v, hear(lift.y));
    }
    view(dt);
    const c = driving;
    if (playing) sound.update(c, c ? cars.speed(c) : 0, !!c && under.grass(c.x, c.z), first > 0, keys.has('KeyH'), FALL.value * (inside ? 0.3 : 1));
    for (const q of cars.list) q.jolt = q.hit = 0; // heard and seen once
    weather.update(dt);
    wiped = FALL.value > 0.05 && c ? (wiped + dt / 1.5) % 1 : 0;
    cars.wipe(FALL.value > 0.05 ? c : null, wiped);
    SHELTER.value = c && first ? (first === 2 ? 2 : 1) : 0.5; SEATED.value = c && first === 2 ? 1 : 0;
    // instruments and lamps; the lights come on by themselves when it starts to rain
    if (weather.raining !== wasRaining) lights = wasRaining = weather.raining;
    cars.sit(c && first === 2 ? c : null);
    if (c) {
      cars.cockpit.update({ kmh: Math.abs(cars.speed(c)) * 3.6, rpm: c.rpm, gear: c.gear, lights, handbrake: keys.has('Space') });
      lit = c; LAMPS.car.value.set(c.x, c.z, Math.sin(c.yaw), Math.cos(c.yaw));
    }
    LAMPS.head.value = lights ? 1 : 0; LAMPS.brake.value = c ? c.brake : 0; LAMPS.reverse.value = c && c.gear < 0 ? 1 : 0;
    const at = c ?? player, pace = c ? Math.abs(cars.speed(c)) : 0;
    place(c ?? lit); if (lights) aim(c ?? lit, cars.list, col);
    if (cat.update(dt, camera.position, !c) && playing) sound.meow();
    const wings = life.update(dt, camera.position, { x: at.x, z: at.z, far: c ? (pace > 0.8 ? 5 + pace * 0.45 : 0) : keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5.5 : 3 }), wet = spray.update(dt, c);
    if (playing) { sound.wings(wings * (c ? 0.5 : 1)); sound.splash(wet); sound.birdsong(dt, (1 - FALL.value) * (c ? 0.35 : inside ? 0.12 : 1)); }
    LEAN.value.set(0.1 - (c?.vx ?? 0) * 0.07, 0, 0.05 - (c?.vz ?? 0) * 0.07);
    draw();
  };
  let odd = false, turn = 0;
  /** Draws the road behind for the mirrors with the shaders of the main picture, without small details and without new shadow maps. */
  const rearView = () => {
    const { rear, target } = cars.cockpit, up = relief(rear.position.x, rear.position.z), context = renderer.contextNode, auto = csm.lights.map((l) => (l as any).shadow.autoUpdate);
    rear.position.y += up; rear.updateMatrixWorld();
    csm.lights.forEach((l) => ((l as any).shadow.autoUpdate = false));
    IN_MIRROR.value = 1; renderer.contextNode = litContext ?? context;
    renderer.setRenderTarget(target); renderer.render(scene, rear); renderer.setRenderTarget(null);
    renderer.contextNode = context; IN_MIRROR.value = 0;
    csm.lights.forEach((l, i) => ((l as any).shadow.autoUpdate = auto[i]));
    rear.position.y -= up;
  };
  const BEAMS = AIR.sun.value;
  /** The car at the wheel moves with the picture; without this it would smear at speed. */
  const ride: Ride = { frame: new THREE.Matrix4(), half: new THREE.Vector3(), id: null };
  const carry = () => {
    if (!driving) return null;
    ride.frame.copy(driving.frame); ride.frame.elements[13] += relief(driving.x, driving.z);
    ride.half.set(driving.shape.hw + 0.15, roofOf(driving.shape) / 2 + 0.05, driving.shape.half + 0.1); ride.id = driving;
    return ride;
  };
  const draw = () => {
    stairs.look(camera.position.x, camera.position.y - 1, camera.position.z);
    // neither rain nor sunbeams reach in there
    const indoors = stairs.deep(camera.position.x, camera.position.z); AIR.sun.value = indoors ? 0 : BEAMS;
    if (indoors) for (const m of drops) m.visible = false;
    const up = relief(camera.position.x, camera.position.z);
    camera.position.y += up; // everything else is raised by its material
    const { cockpit } = cars, mirrors = cockpit.on;
    const moved = visible.update(camera, mirrors ? cockpit.rear : null);
    cars.sync(visible, moved);
    sun.target.position.copy(camera.position); sun.position.copy(camera.position).addScaledVector(SUN_DIR, 300);
    if (moved) foliage.update(visible, quality === 2 ? 95 : quality === 1 ? 60 : 30);
    sky.position.copy(camera.position);
    // the two farther shadow maps take turns: their shadows change too slowly for it to show
    odd = !odd;
    csm.lights.forEach((l, i) => { if (i) (l as any).shadow.autoUpdate = (i === 1) === odd; });
    shafts.update();
    FILM.light.value = renderer.toneMappingExposure;
    steady?.begin(renderer, carry()); pipeline.render(); steady?.end();
    if (mirrors && ++turn % (quality ? 2 : 4) === 0) rearView();
    camera.position.y -= up;
  };
  const refreshHud = () => {
    const at = driving ?? player;
    hud.update({ x: at.x, z: at.z, yaw: driving ? driving.yaw : look.yaw + Math.PI, look: look.yaw + Math.PI, kmh: driving ? Math.abs(cars.speed(driving)) * 3.6 : null,
      hint: driving ? (Math.abs(cars.speed(driving)) < 3 ? 'E — выйти' : '') : byCat() ? 'E — погладить котика' : stairs.near(player.x, player.z, player.y) ? (stairs.open ? 'E — закрыть дверь' : 'E — открыть дверь') : stairs.offer(player.x, player.z, player.y)?.text ?? (indoors() ? '' : undefined) ?? (cars.nearest(player.x, player.z, 2.6) ? 'E — сесть в машину' : undefined) ?? life.near(player.x, player.z)?.text ?? '', fps, gpu: isGPU });
  };
  // finish compiling before showing the start button, so the first steps do not stutter
  counting = true; compile(); report();
  await Promise.all(jobs);
  // two frames from the driver's seat get the instruments and mirrors ready, so switching to them does not stutter either
  first = 2; for (let i = 0; i < 3; i++) frame(1 / 60);
  first = 0;
  frame(1 / 60); refreshHud();
  await (renderer.backend as any).device?.queue?.onSubmittedWorkDone();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now; frames++;
    if (now - fpsAt > 500) { fps = (frames * 1000) / (now - fpsAt); frames = 0; fpsAt = now; if (playing && now > settle) adapt(fps); }
    frame(dt); refreshHud();
  });
  const rainy = localStorage.getItem('rain') === '1';
  weather.set(rainy, true);
  hud.weather(rainy, (rain) => weather.set(rain, true));
  hud.hour(EVENING, setHour);
  hud.ready(start, isGPU);
  cars.refine();
  // the real models take the places of ours one by one, whenever they arrive
  void import('./ownmodels').then((m) => m.loadOwnModels(cars));
  if (import.meta.env.DEV) {
    const { attachDev } = await import('./dev');
    attachDev({ FILM, THROUGH, AROUND, chart: () => { const t = performance.now(); chart(ground, foliage.lists.filter((_, i) => !isLow(i)).flat(), heightOf, baseColor); return performance.now() - t; }, get steady() { return steady; }, cat, stairs, weather, life, spray, BEAM, AIR, WET, MIST, WEAR, SKYLIGHT, AMOUNT, FILL, EDGE, FOG, haze, sun, spreadLight, sound, under, ground, scene, camera, renderer, player, cars, col, keys, look, foliage, start, frame, refreshHud, setQuality, enter,
      get driving() { return driving; }, get fps() { return fps; }, get res() { return res; }, set dist(v: number) { dist = v; },
      renderFrom(p: [number, number, number], t: [number, number, number]) { camera.position.set(...p); camera.lookAt(...t); draw(); } });
  }
}

boot().catch((e) => { console.error(e); hud.fail(e); });
