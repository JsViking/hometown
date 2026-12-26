// Copies the models whose licence allows it from models/ready/ to public/cars/, about a quarter of the size: node tools/models/publish.mjs
// Every number becomes 16 bits between the least and the greatest of its column, stored as steps from one to the next, low bytes apart from high ones.
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const ROOT = new URL('../../', import.meta.url).pathname, FILES = { xtrail: 'nissan_x-trail', xtrail30: 'nissan_x-trail', uaz: 'uaz_452_classic-bukhanochka', carnival: 'kia_carnival_2011', sorento: 'kia_sorento_2009', e34: 'bmw_5_series_touring_e34_1995' };
const licence = (file) => { const f = openSync(`${ROOT}models/${file}.glb`, 'r'), head = Buffer.alloc(20); readSync(f, head); const json = Buffer.alloc(head.readUInt32LE(12)); readSync(f, json); closeSync(f); return JSON.parse(json).asset.extras; };
mkdirSync(ROOT + 'public/cars', { recursive: true });
for (const [id, file] of Object.entries(FILES)) {
  const from = licence(file); if (!from.license.startsWith('CC-BY-4.0')) throw new Error(`${file}: ${from.license}`);
  const at = `${ROOT}models/ready/${id}`, to = `${ROOT}public/cars/${id}`, info = JSON.parse(readFileSync(at + '.json')), raw = readFileSync(at + '.bin'), bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
  const out = []; let off = 0;
  const put = (a, bytes) => { const b = new Uint8Array(a.length * bytes); for (let i = 0; i < a.length; i++) for (let k = 0; k < bytes; k++) b[k * a.length + i] = (a[i] >>> (8 * k)) & 255; out.push(b); off += b.length; return off - b.length; };
  for (const p of info.parts) {
    for (const [name, [o, l, size]] of Object.entries(p.attrs)) {
      const v = new Float32Array(bin, o, l), n = l / size, steps = new Uint16Array(l), low = [], high = [];
      for (let c = 0; c < size; c++) {
        let a = Infinity, b = -Infinity; for (let i = c; i < l; i += size) { a = Math.min(a, v[i]); b = Math.max(b, v[i]); }
        if (!Number.isFinite(a + b)) throw new Error(`${id} ${name}: not a number`);
        low.push(a); high.push(b); let was = 0; for (let i = 0; i < n; i++) { const q = b > a ? Math.round(((v[i * size + c] - a) / (b - a)) * 65535) : 0; steps[c * n + i] = q - was; was = q; }
      }
      p.attrs[name] = [put(steps, 2), l, size, low, high];
    }
    const x = new Uint32Array(bin, ...p.index), d = new Uint32Array(x.length); for (let i = 0; i < x.length; i++) d[i] = ((x[i] - (i ? x[i - 1] : 0)) << 1) ^ ((x[i] - (i ? x[i - 1] : 0)) >> 31);
    p.index = [put(d, 4), x.length];
  }
  const pack = gzipSync(Buffer.concat(out), { level: 9 }); writeFileSync(to + '.pack', pack); writeFileSync(to + '.json', JSON.stringify({ ...info, packed: true, from }));
  for (let i = 0; existsSync(`${at}-${i}.webp`); i++) copyFileSync(`${at}-${i}.webp`, `${to}-${i}.webp`);
  console.log(id, (raw.length / 1e6).toFixed(1), '->', (pack.length / 1e6).toFixed(1), 'MB', from.license, from.author);
}
