const express = require('express'), QR = require('qrcode');
const db = require('./db'), { dist, directions, floorName } = require('./geo');
const app = express(); app.use(express.static(__dirname + '/public'));
const pts = db.prepare('SELECT * FROM track_points ORDER BY id').all(), adj = pts.map(() => []);
for (const e of db.prepare('SELECT * FROM edges').all()) { adj[e.a].push([e.b, e.metres, e.kind]); adj[e.b].push([e.a, e.metres, e.kind]); }
function shortest(from, to, noStairs) { // Dijkstra across all floors
  const d = pts.map(() => Infinity), prev = [], todo = new Set([from]); d[from] = 0;
  while (todo.size) {
    const u = [...todo].reduce((p, q) => d[p] <= d[q] ? p : q); todo.delete(u);
    if (u === to) break;
    for (const [v, w, kind] of adj[u]) if (!(noStairs && kind.startsWith('stairs')) && d[u] + w < d[v]) { d[v] = d[u] + w; prev[v] = u; todo.add(v); }
  }
  if (d[to] === Infinity) return null;
  const path = [to]; while (path[0] !== from) path.unshift(prev[path[0]]);
  return { path: path.map(i => pts[i]), metres: d[to] };
}
function buildSteps(path, name) { // one run of directions per floor, stairs/lift step between runs
  const steps = []; let start = 0;
  for (let i = 1; i <= path.length; i++) {
    if (i < path.length && path[i].floor === path[i - 1].floor) continue;
    const run = path.slice(start, i), last = i === path.length;
    for (const s of directions(run, last ? name : null, start)) steps.push({ ...s, floor: run[0].floor, block: run[0].block });
    if (!last) {
      const a = path[i - 1], b = path[i], kind = adj[a.id].find(([v]) => v === b.id)?.[2] || 'stairs';
      const up = b.floor > a.floor, lift = kind === 'lift';
      steps.push({ text: `Proceed towards the ${lift ? 'lift' : 'staircase'}`, at: [a.lat, a.lon], i: i - 1, floor: a.floor, block: a.block, code: 'ahead', lift });
      const again = steps.some(s => s.transition);
      steps.push({ text: (lift ? `Take the lift ${up ? 'up' : 'down'}` : again ? `Continue ${up ? 'upstairs' : 'downstairs'}` : `Take the stairs ${up ? 'up' : 'down'}`) + ` to the ${floorName(b.floor)}`
        + (kind === 'stairs-est' ? ' (staircase entry not yet surveyed: follow the stair signs)' : ''),
        at: [a.lat, a.lon], i: i - 1, floor: a.floor, block: a.block, toFloor: b.floor, transition: true, code: 'stairs', lift, up, again, est: kind === 'stairs-est' });
    }
    start = i;
  }
  return steps;
}
const place = id => db.prepare('SELECT * FROM places WHERE id=?').get(String(id));
app.get('/api/places', (q, r) => r.json(db.prepare('SELECT * FROM places').all()));
app.get('/api/route', (q, r) => {
  const to = place(q.query.to);
  if (!to) return r.status(404).json({ error: 'Unknown destination.' });
  if (to.node === null) return r.status(404).json({ error: `A route to ${to.name} needs to be recorded.` });
  let from;
  if (q.query.lat) { // live GPS only identifies ground level, so snap to ground-floor points
    const me = { lat: +q.query.lat, lon: +q.query.lon }, gaps = pts.map(p => p.floor === 0 ? dist(p, me) : Infinity);
    from = gaps.indexOf(Math.min(...gaps));
    if (!(gaps[from] <= 25)) return r.status(404).json({ error: 'You are not near a recorded route. Choose your location from the list.' });
  } else from = place(q.query.from)?.node;
  if (from == null) return r.status(404).json({ error: 'No route has been recorded from that starting point.' });
  const found = shortest(from, to.node, q.query.accessible === '1');
  if (!found) return r.status(404).json({ error: `The recorded walks are not yet connected to ${to.name}. A linking route needs to be recorded.` });
  const metres = Math.round(found.path.slice(1).reduce((sum,p,i)=>sum+dist(p,found.path[i]),0));
  r.json({ path: found.path, metres, minutes: Math.ceil(found.metres / 70), destination: to,
    steps: found.path.length > 1 ? buildSteps(found.path, to.name) : [{ text: `You are already at ${to.name}`, code: 'arrive', name: to.name, at: [found.path[0].lat, found.path[0].lon], i: 0, floor: found.path[0].floor }] });
});
app.get('/api/qr/:id', async (q, r) => {
  const base = process.env.BASE_URL || `${q.get('x-forwarded-proto') || q.protocol}://${q.get('host')}`;
  r.type('png').send(await QR.toBuffer(`${base}/?start=${encodeURIComponent(q.params.id)}`, { width: 600 }));
});
app.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
