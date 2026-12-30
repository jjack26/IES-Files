// Checks the IES parser's photometric math against cases with known answers.
// Run: node tests/ies.test.js
const assert = require('assert');
const IES = require('../src/ies.js');
const PI = Math.PI, r = (a, b, s) => { const o = []; for (let x = a; x <= b + 1e-9; x += s) o.push(+x.toFixed(4)); return o; };
function mk({ hdr = 'IESNA:LM-63-2002', lpl = -1, mult = 1, V, H, fn, type = 1, watts = 10, lamps = 1, tilt = 'NONE', extra = '' }) {
  let s = (hdr ? hdr + '\n' : '') + '[MANUFAC] Test\n[LUMCAT] ABC-123\nTILT=' + tilt + '\n' + extra;
  s += `${lamps} ${lpl} ${mult} ${V.length} ${H.length} ${type} 1 0.5 4 0\n1 1 ${watts}\n` + V.join(' ') + '\n' + H.join(' ') + '\n';
  for (const h of H) s += V.map(v => fn(h, v).toFixed(6)).join(' ') + '\n';
  return s;
}
const close = (got, want, tol, name) => { assert.ok(Math.abs(got / want - 1) < tol, `${name}: got ${got}, want ${want}`); console.log('ok', name); };
const lamb = (h, v) => 1000 * Math.cos(v * PI / 180);

close(IES.parse(mk({ V: r(0, 180, 5), H: [0], fn: () => 1000 })).calc.lumens, 4 * PI * 1000, 1e-6, 'isotropic sphere');
for (const [name, H] of [['rotational', [0]], ['quadrant', r(0, 90, 22.5)], ['bilateral 0-180', r(0, 180, 10)], ['bilateral 90-270', r(90, 270, 15)], ['full 360', r(0, 360, 15)], ['open 0-345', r(0, 345, 15)]])
  close(IES.parse(mk({ V: r(0, 90, 2.5), H, fn: lamb })).calc.lumens, PI * 1000, 2e-3, 'Lambertian ' + name);
const spot = IES.parse(mk({ V: r(0, 90, 0.5), H: [0], fn: (h, v) => 5000 * Math.exp(-Math.pow(v / 15, 2) * Math.log(2)) }));
close(spot.calc.planes[0].beam.angle, 30, 2e-3, 'spot beam angle (50%)');
close(spot.calc.planes[0].field.angle, 30 * Math.sqrt(Math.log(10) / Math.log(2)), 2e-3, 'spot field angle (10%)');
const rel = IES.parse(mk({ lpl: 2000, lamps: 2, mult: 2, V: r(0, 90, 2.5), H: [0], fn: (h, v) => 500 * Math.cos(v * PI / 180) }));
close(rel.calc.efficiency, PI * 1000 / 4000, 2e-3, 'relative photometry efficiency with multiplier');
close(IES.parse(mk({ hdr: '', V: r(0, 90, 2.5), H: [0], fn: lamb })).calc.lumens, PI * 1000, 2e-3, 'LM-63-1986 (no header)');
close(IES.parse(mk({ tilt: 'INCLUDE', extra: '1\n3\n0 45 90\n1 0.95 0.9\n', V: r(0, 90, 2.5), H: [0], fn: lamb })).calc.lumens, PI * 1000, 2e-3, 'TILT=INCLUDE');
close(IES.parse(mk({ type: 2, V: r(-90, 90, 5), H: r(-90, 90, 5), fn: () => 1000 })).calc.lumens, 2 * PI * 1000, 1e-6, 'Type B uniform hemisphere');
assert.throws(() => IES.parse('not an ies file'), /TILT/); console.log('ok rejects non-IES text');
assert.throws(() => IES.parse(mk({ V: r(0, 90, 5), H: [0], fn: () => 1 }).slice(0, -30)), /ends early/); console.log('ok rejects truncated file');
console.log('all passed');
