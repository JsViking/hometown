// Turns the raw OpenStreetMap extract into a compact map in metres.
// x points east, z points south, the origin is Псковская 2 к2.
import { readFileSync, writeFileSync } from 'node:fs';

const LAT = 55.90243, LON = 37.55554;
const KX = 111320 * Math.cos((LAT * Math.PI) / 180), KZ = 111320;
const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8')).elements;
const raw = load('osm-raw.json'), core = raw.length, known = new Set(raw.map((e) => e.type + e.id));
const r2 = (v) => Math.round(v * 100) / 100;
const pt = (p) => [r2((p.lon - LON) * KX), r2(-(p.lat - LAT) * KZ)];
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const open = (r) => (r.length > 1 && same(r[0], r.at(-1)) ? r.slice(0, -1) : r);

function rings(members) {
  const parts = members.map((m) => m.geometry.filter(Boolean).map(pt)), out = [];
  while (parts.length) {
    let ring = parts.shift(), grown = true;
    while (!same(ring[0], ring.at(-1)) && grown) {
      grown = false;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], end = ring.at(-1);
        if (same(p[0], end)) ring = ring.concat(p.slice(1));
        else if (same(p.at(-1), end)) ring = ring.concat([...p].reverse().slice(1));
        else continue;
        parts.splice(i, 1); grown = true; break;
      }
    }
    if (same(ring[0], ring.at(-1)) && ring.length > 3) out.push(open(ring));
  }
  return out;
}

// the second extract closes the ring of Зональная and Псковская in the north; only what reaches into the mapped square is taken from it
const spots = (e) => (e.geometry ?? (e.lat ? [e] : (e.members ?? []).flatMap((m) => m.geometry ?? []))).filter(Boolean).map(pt);
raw.push(...load('osm-north.json').filter((e) => !known.has(e.type + e.id) && spots(e).some(([x, z]) => z > -640 && x > -560 && x < 330)));

const map = { buildings: [], roads: [], rails: [], barriers: [], areas: [], trees: [], stops: [] };
const HOUSE_WIDTH = { secondary: 12, tertiary: 9, tertiary_link: 7, residential: 7, unclassified: 6, service: 6.4, footway: 2, path: 1.4, steps: 2 };

function building(e, t, outer, holes) {
  const addr = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ');
  const big = Math.abs(area(outer));
  const pskov = t['addr:street'] === 'Псковская улица' ? t['addr:housenumber'] : '';
  let levels = +t['building:levels'] || 0, style = 'service';
  const k = t.building;
  if (pskov === '2 к2') style = 'white';
  else if (pskov === '6') { style = big > 1400 ? 'market' : 'tower'; if (style === 'market') levels = 1; }
  else if (pskov === '4' || pskov === '8') style = 'brickYellow';
  else if (k === 'apartments') { style = levels === 12 ? 'white' : 'blue'; levels ||= 16; }
  else if (k === 'school') style = 'school';
  else if (k === 'kindergarten') { style = 'kinder'; levels = 2; }
  else if (k === 'office') style = 'school';
  else if (k === 'detached') { style = 'cottage'; levels = 2; }
  else if (k === 'industrial' || big > 900) { style = 'industrial'; levels = 3; }
  else if (k === 'retail' || k === 'kiosk') { style = 'retail'; levels = 1; }
  else if (k === 'roof') style = 'veranda';
  if (north) {
    // most houses here are only marked "yes"; the size and the side of the street tell cottages from sheds
    if (pskov === '13' || pskov === '11 к2' || pskov === '17') { style = 'school'; levels ||= 2; }
    else if (k === 'house' || (k === 'yes' && big > 90 && outer[0][0] > -160)) { style = 'cottage'; levels = 2; }
    else if (k === 'commercial' || k === 'construction') { style = 'industrial'; levels ||= 3; }
  }
  if (style === 'service') levels = 1;
  // consistent winding: positive area in x/z
  if (area(outer) < 0) outer.reverse();
  for (const h of holes) if (area(h) > 0) h.reverse();
  map.buildings.push({ id: e.id, addr, num: pskov, levels: levels || 1, style, outer, holes, ...(north && { north }) });
}

let north = false;
for (const [i, e] of raw.entries()) {
  north = i >= core;
  const t = e.tags ?? {};
  if (e.type === 'node') {
    if (t.natural === 'tree') map.trees.push(pt(e));
    if (t.highway === 'bus_stop') map.stops.push(pt(e));
    continue;
  }
  if (e.type === 'relation') {
    const outers = rings(e.members.filter((m) => m.role !== 'inner' && m.geometry));
    const inners = rings(e.members.filter((m) => m.role === 'inner' && m.geometry));
    if (t.building) outers.forEach((o) => building(e, t, o, outers.length === 1 ? inners : []));
    else if (t.leisure && t.leisure !== 'park') outers.forEach((o) => map.areas.push({ kind: t.leisure, sport: t.sport ?? '', pts: o, holes: inners, ...(north && { north }) }));
    continue;
  }
  if (!e.geometry) continue;
  const pts = e.geometry.map(pt);
  if (t.building) { building(e, t, open(pts), []); continue; }
  if (t.highway && HOUSE_WIDTH[t.highway] && t.area !== 'yes') {
    let width = HOUSE_WIDTH[t.highway];
    if (+t.lanes >= 4) width = 14;
    map.roads.push({ kind: t.highway, width, name: t.name ?? '', pts, tunnel: t.tunnel === 'yes' || +t.layer < 0, ...(north && { north }) });
  }
  if (t.railway === 'rail' || t.railway === 'disused') map.rails.push(pts);
  if (t.barrier === 'fence' || t.barrier === 'wall' || e.id === 338055286) {
    const style = e.id === 338055286 ? 'solid' : t.amenity === 'school' ? 'school' : t.amenity === 'kindergarten' ? 'school' : t.barrier === 'wall' && e.id !== 193975922 ? 'concrete' : 'bars';
    map.barriers.push({ style, pts: e.id === 338055286 && !same(pts[0], pts.at(-1)) ? [...pts, pts[0]] : pts, ...(north && { north }) });
  }
  if (['playground', 'pitch', 'fitness_station', 'track'].includes(t.leisure)) map.areas.push({ kind: t.leisure, sport: t.sport ?? '', pts: open(pts), holes: [], ...(north && { north }) });
  else if (t.natural === 'wood' || t.natural === 'water') map.areas.push({ kind: t.natural, sport: '', pts: open(pts), holes: [], ...(north && { north }) });
  else if (t.amenity === 'parking') map.areas.push({ kind: 'parking', sport: '', pts: open(pts), holes: [], ...(north && { north }) });
}
writeFileSync(new URL('../src/map.json', import.meta.url), JSON.stringify(map));
console.log(Object.fromEntries(Object.entries(map).map(([k, v]) => [k, v.length])));
for (const b of map.buildings.filter((b) => b.num)) console.log(b.num, b.style, b.levels, Math.round(Math.abs(area(b.outer))), JSON.stringify(b.outer.slice(0, 12)));
