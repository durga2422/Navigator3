// npm run import : reads data/*.geojson and data/routes/*.geojson (see RECORDING.md for the format)
const fs = require('fs'), db = require('./db'), { dist } = require('./geo');
const JOIN_M = 6;                       // walks on the SAME floor that touch within 6 m are connected
const LEVEL_M = { stairs: 15, lift: 25 }; // routing cost per floor climbed (a weight, not a measurement)
const IMAGES = { 'Administrative Block':'admin','Library Block':'library','J Block':'j','A Block':'a','B Block':'b','C Block':'c','D Block':'d',
  'Commerce Block':'commerce','Management Science Block':'mgmt','Dept Of Electronics And Communication':'ece','Dept Of Computer Science':'cs' };
db.exec(`DROP TABLE IF EXISTS places; DROP TABLE IF EXISTS edges; DROP TABLE IF EXISTS track_points;
CREATE TABLE track_points(id INTEGER PRIMARY KEY, walk INTEGER, lat REAL, lon REAL, block TEXT, floor INTEGER);
CREATE TABLE edges(a INTEGER, b INTEGER, metres REAL, kind TEXT);
CREATE TABLE places(id TEXT PRIMARY KEY, name TEXT NOT NULL, node INTEGER, image TEXT, block TEXT, floor INTEGER, kind TEXT);`);
const config = require('./data/floors.json');
let files = ['data', 'data/routes'].flatMap(d => fs.existsSync(`${__dirname}/${d}`)
  ? fs.readdirSync(`${__dirname}/${d}`).filter(f => f.endsWith('.geojson')).sort().map(f => `${__dirname}/${d}/${f}`) : []);
// configured (new) files go last so existing place IDs and printed QR codes do not change
files.sort((a, b) => !!config[a.split('/').pop()] - !!config[b.split('/').pop()]);
const pts = [], walks = [], places = [], vert = {}, stairs = [];
const WORDS = ['ground', 'first', 'second', 'third', 'fourth', 'fifth'];
function floorOf(name = '') { const i = WORDS.findIndex(x => new RegExp(x + ' floor', 'i').test(name)); return i < 0 ? 0 : i; }
// One recording that climbs floors: split it at the stops named "<Block> <Nth> Floor"
function multiFloor(file, w, line, stops) {
  const cfg = config[file.split('/').pop()] || {}, c = line.geometry.coordinates.map(([lon, lat]) => ({ lat, lon }));
  const marks = stops.map(f => {
    const [lon, lat] = f.geometry.coordinates, gaps = c.map(p => dist(p, { lat, lon })), v = gaps.indexOf(Math.min(...gaps));
    if (gaps[v] > 10) throw new Error(`Stop "${f.properties.name}" is more than 10 m from the route in ${file}`);
    return { ...f.properties, v, floor: floorOf(f.properties.name) };
  }).sort((a, b) => a.order - b.order);
  const block = cfg.block ?? /^(\w+) Block/.exec(marks[0].name)?.[1] ?? null;
  const top = Math.max(...marks.map(m => m.floor)), node = {};
  let from = 0;
  for (let floor = 0; floor <= top; floor++) {
    const up = marks.find(m => m.floor === floor + 1);
    if (floor < top && !up) throw new Error(`No stop for floor ${floor + 1} in ${file}`);
    const entry = cfg.stairEntryVertex?.[floor] ?? marks.find(m => m.floor === floor && /stair/i.test(m.name))?.v;
    const to = floor === top ? c.length - 1 : entry ?? up.v;
    if (to < from || (up && to > up.v)) throw new Error(`Bad stairEntryVertex for floor ${floor} in ${file}`);
    const first = pts.length;
    for (let v = from; v <= to; v++) { node[`${floor}:${v}`] = pts.length; pts.push({ id: pts.length, walk: w, ...c[v], block, floor }); }
    walks.push({ first, last: pts.length - 1, floor });
    if (up) { stairs.push({ a: pts.length - 1, floor, to: up.v, kind: entry == null ? 'stairs-est' : 'stairs' });
      if (entry == null) console.log(`Note: stair entry ${floor}->${floor + 1} not surveyed (${file}); set stairEntryVertex in data/floors.json`); }
    from = up?.v;
  }
  for (const s of stairs.filter(s => s.b === undefined)) s.b = node[`${s.floor + 1}:${s.to}`];
  for (const m of marks) places.push({ id: m.id || `${block}-F${m.floor}-S${m.order}`, name: cfg.rename?.[m.name] || m.name,
    node: node[`${m.floor}:${m.v}`] ?? null, block, floor: m.floor, kind: /stair/i.test(m.name) ? 'stairs' : 'place' });
}
files.forEach((file, w) => {
  const { features } = JSON.parse(fs.readFileSync(file));
  const line = features.find(f => f.geometry.type === 'LineString');
  if (!line) return console.log('Skipped (no route line):', file);
  const stops = features.filter(f => f.geometry.type === 'Point');
  if (stops.some(f => floorOf(f.properties?.name) > 0)) return multiFloor(file, w, line, stops);
  const m = /([A-Za-z0-9]+)_F(-?\d+)/.exec(file.split(/[\\/]/).pop()), meta = line.properties || {};
  const block = meta.block ?? (m ? m[1] : null), floor = Number(meta.floor ?? (m ? m[2] : 0));
  const first = pts.length;
  for (const [lon, lat] of line.geometry.coordinates) pts.push({ id: pts.length, walk: w, lat, lon, block, floor }); // GeoJSON = lon, lat
  walks.push({ first, last: pts.length - 1, floor });
  for (const f of features.filter(f => f.geometry.type === 'Point')) {
    const pr = f.properties || {}, [lon, lat] = f.geometry.coordinates, mine = pts.slice(first);
    const gaps = mine.map(p => dist(p, { lat, lon })), k = gaps.indexOf(Math.min(...gaps));
    const node = gaps[k] <= 10 ? mine[k].id : null;
    const vid = pr.stair_id || pr.lift_id, vkind = pr.stair_id ? 'stairs' : pr.lift_id ? 'lift' : null;
    const id = pr.id || (vid && `${vid}-F${floor}`) || pr.room_id || `w${w + 1}s${pr.order}`;
    const kind = pr.type || vkind || 'place';
    places.push({ id, name: pr.name || pr.destination || (vkind ? `${vkind === 'lift' ? 'Lift' : 'Stairs'} ${vid}` : id), node, block, floor, kind });
    if (vkind && node !== null) (vert[vkind + ':' + vid] ||= []).push({ floor, node });
  }
});
db.exec('BEGIN');
const P = db.prepare('INSERT INTO track_points VALUES(?,?,?,?,?,?)'), E = db.prepare('INSERT INTO edges VALUES(?,?,?,?)');
pts.forEach(q => P.run(q.id, q.walk, q.lat, q.lon, q.block, q.floor));
for (const { first, last } of walks) for (let i = first; i < last; i++) E.run(i, i + 1, dist(pts[i], pts[i + 1]), 'walk');
let joins = 0, links = 0;
for (const s of stairs) { E.run(s.a, s.b, LEVEL_M.stairs, s.kind); links++; }
for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++)
  if (pts[i].walk !== pts[j].walk && pts[i].floor === pts[j].floor && (pts[i].floor === 0 || pts[i].block === pts[j].block) && dist(pts[i], pts[j]) <= JOIN_M) { E.run(i, j, dist(pts[i], pts[j]), 'walk'); joins++; }
for (const [key, list] of Object.entries(vert)) {
  const [kind] = key.split(':'); list.sort((a, b) => a.floor - b.floor);
  if (list.length < 2) console.log(`Warning: ${key} is recorded on only one floor, so it links nothing yet`);
  for (let k = 1; k < list.length; k++) { if (list[k].floor === list[k-1].floor || (kind === "stairs" && list[k].floor - list[k-1].floor !== 1)) continue; E.run(list[k - 1].node, list[k].node, LEVEL_M[kind] * (list[k].floor - list[k - 1].floor), kind); links++; }
}
const PL = db.prepare('INSERT INTO places VALUES(?,?,?,?,?,?,?)'), seen = new Set(['start']);
PL.run('start', 'Recording start point (walk 1)', 0, null, null, 0, 'place');
for (const q of places) {
  if (seen.has(q.id)) { console.log('Warning: duplicate place id skipped:', q.id); continue; } seen.add(q.id);
  const img = IMAGES[q.name];
  PL.run(q.id, q.name, q.node, img && fs.existsSync(`${__dirname}/public/img/${img}.jpg`) ? `img/${img}.jpg` : null, q.block, q.floor, q.kind);
}
for (const r of require('./data/rooms.json')) if (!seen.has(r.id)) PL.run(r.id, `${r.name} (${r.block} ${r.room})`, null, null, r.block, null, 'room');
db.exec('COMMIT');
console.log(`${walks.length} walks, ${pts.length} points, ${joins} joins, ${links} stair/lift links, ${places.length} recorded places`);
