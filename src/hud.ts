import { town, REGION, isCarRoad, isStreet, lineDist, centroid } from './map';

const $ = (id: string) => document.getElementById(id)!;
interface State { x: number; z: number; yaw: number; look: number; kmh: number | null; hint: string; fps: number; gpu: boolean }

export class Hud {
  private map = document.createElement('canvas');
  private mini = $('mini') as HTMLCanvasElement;
  private scale = 3; private big = false; private tick = 0; private toastTimer = 0;

  constructor() {
    const s = this.scale, c = this.map; c.width = c.height = REGION.size * s;
    const g = c.getContext('2d')!, line = (pts: [number, number][]) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo((p[0] - REGION.x) * s, (p[1] - REGION.z) * s) : g.moveTo((p[0] - REGION.x) * s, (p[1] - REGION.z) * s))); };
    g.fillStyle = '#cfe3bf'; g.fillRect(0, 0, c.width, c.height); g.lineCap = g.lineJoin = 'round';
    for (const a of town.areas) { line(a.pts); g.fillStyle = a.kind === 'wood' ? '#b2d49c' : '#e2cfa8'; g.fill(); }
    g.strokeStyle = '#f3efe2'; for (const r of town.roads) if (!isCarRoad(r)) { line(r.pts); g.lineWidth = 1.6 * s; g.stroke(); }
    g.strokeStyle = '#ffffff'; for (const r of town.roads) if (isCarRoad(r)) { line(r.pts); g.lineWidth = r.width * s; g.stroke(); }
    g.strokeStyle = '#77736b'; for (const r of town.rails) { line(r); g.lineWidth = 1.2 * s; g.stroke(); }
    for (const b of town.buildings) { line(b.outer); g.closePath(); g.fillStyle = b.num === '2 к2' ? '#e3a21a' : '#8f979f'; g.fill(); for (const h of b.holes) { line(h); g.closePath(); g.fillStyle = '#d9d6cf'; g.fill(); } }
    g.fillStyle = '#22282d'; g.textAlign = 'center'; g.font = `600 ${7 * s}px system-ui`;
    for (const b of town.buildings) if (b.num && b.levels > 1) { const [x, z] = centroid(b.outer); g.fillText(b.num, (x - REGION.x) * s, (z - REGION.z) * s); }
  }
  progress(t: string) { $('status').textContent = t; }
  ready(fn: () => void, gpu: boolean) {
    $('status').textContent = gpu ? 'WebGPU включён' : 'WebGPU недоступен, работает запасной режим WebGL 2';
    const b = $('go') as HTMLButtonElement; b.disabled = false; b.textContent = 'Поехали'; b.onclick = fn;
  }
  /** Marks the chosen weather and remembers it; `pick` is called by the buttons of the menu. */
  weather(rain: boolean, pick?: (rain: boolean) => void) {
    for (const [id, on] of [['dry', !rain], ['wet', rain]] as const) {
      $(id).setAttribute('aria-pressed', String(on));
      if (pick) ($(id) as HTMLButtonElement).onclick = () => { this.weather(id === 'wet'); pick(id === 'wet'); };
    }
    localStorage.setItem('rain', rain ? '1' : '0');
  }
  hour(evening: boolean, pick: (evening: boolean) => void) {
    for (const [id, mine] of [['day', false], ['evening', true]] as const) { $(id).setAttribute('aria-pressed', String(evening === mine)); ($(id) as HTMLButtonElement).onclick = () => pick(mine); }
  }
  start() { $('menu').hidden = true; $('hud').hidden = false; }
  fail(e: unknown) { $('status').textContent = `Не удалось запустить сцену: ${e instanceof Error ? e.message : e}`; $('go').hidden = true; }
  toggleMap() { this.big = !this.big; this.mini.classList.toggle('big', this.big); }
  toast(t: string) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => el.classList.remove('on'), 1600); }

  update(s: State) {
    if (this.tick++ % 3) return;
    $('hint').textContent = s.hint;
    $('speed').textContent = s.kmh === null ? '' : `${Math.round(s.kmh)} км/ч`;
    $('fps').textContent = `${Math.round(s.fps)} к/с · ${s.gpu ? 'WebGPU' : 'WebGL 2'}`;
    if (this.tick % 30 === 1) $('place').textContent = this.where(s.x, s.z);
    const c = this.mini, g = c.getContext('2d')!, W = (c.width = c.clientWidth * devicePixelRatio), H = (c.height = c.clientHeight * devicePixelRatio);
    const metres = this.big ? 840 : 170, k = W / (metres * this.scale);
    g.save(); g.translate(W / 2, H / 2);
    const cx = this.big ? -110 : s.x, cz = this.big ? -85 : s.z;
    g.drawImage(this.map, -(cx - REGION.x) * this.scale * k, -(cz - REGION.z) * this.scale * k, this.map.width * k, this.map.height * k);
    g.translate((s.x - cx) * this.scale * k, (s.z - cz) * this.scale * k); g.rotate(Math.PI - s.yaw);
    const r = 7 * devicePixelRatio;
    g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r * 0.85, r); g.lineTo(0, r * 0.5); g.lineTo(-r * 0.85, r); g.closePath();
    g.fillStyle = '#d3301f'; g.strokeStyle = '#fff'; g.lineWidth = 2 * devicePixelRatio; g.stroke(); g.fill(); g.restore();
  }
  private where(x: number, z: number) {
    let best = 26, name = '';
    for (const r of town.roads) if (isStreet(r) && r.name) { const d = lineDist(x, z, r.pts); if (d < Math.min(best, 11)) { best = d; name = r.name; } }
    if (name) return name;
    for (const b of town.buildings) if (b.num) { const d = lineDist(x, z, [...b.outer, b.outer[0]]); if (d < best) { best = d; name = `Псковская улица, ${b.num}`; } }
    return name || 'Лианозово';
  }
}
