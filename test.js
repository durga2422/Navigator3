// npm run import first; npm test (starts the server on a spare port)
const assert = require('assert');
process.env.PORT = 3999; require('./server');
const get = async u => (await fetch('http://localhost:3999' + u)).json();
setTimeout(async () => {
  const P = await get('/api/places'), id = n => P.find(p => p.name === n).id;
  const go = (a, b, x = '') => get(`/api/route?from=${a}&to=${b}${x}`);
  const top = id('J Block Third Floor');
  const up = await go(id('Administrative Block'), top), down = await go(top, id('Library Block'));
  for (const r of [up, down]) assert.equal(r.steps.filter(s => s.transition).length, 3, r.error);
  assert((await go(id('J Block Entrance'), top, '&accessible=1')).error);
  assert((await go('w1s1', id('F Block'))).path);
  console.log(up.metres + ' m\n' + up.steps.map(s => s.text).join('\n'));
  console.log('DOWN:\n' + down.steps.filter(s => s.transition).map(s => s.text).join('\n'));
  console.log('All tests passed'); process.exit(0);
}, 300);
