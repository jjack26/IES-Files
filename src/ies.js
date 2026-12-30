/* IES LM-63 photometric file parser and calculator.
   Handles LM-63-1986 (no header), 1991, 1995, 2002 and 2019 files.
   All numbers come from the file itself: nothing is estimated except
   where an interpolation between measured angles is needed. */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180;
  const TYPE = { 1: 'C', 2: 'B', 3: 'A' };

  function parse(text) {
    const warnings = [];
    text = String(text).replace(/^\uFEFF/, '');
    const lines = text.split(/\r\n|\r|\n/);
    let i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    let version = 'LM-63-1986';
    const head = (lines[i] || '').trim();
    if (/^IESNA/i.test(head)) {
      if (/2019/.test(head)) version = 'LM-63-2019';
      else if (/2002/.test(head)) version = 'LM-63-2002';
      else if (/1995/.test(head)) version = 'LM-63-1995';
      else if (/91/.test(head)) version = 'LM-63-1991';
      else version = head.slice(0, 40);
      i++;
    }
    const keywords = {};
    let lastKey = null, tiltLine = null;
    for (; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^TILT\s*=/i.test(t)) { tiltLine = t; i++; break; }
      const m = t.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (m) {
        const k = m[1].toUpperCase().trim(), v = m[2].trim();
        if (k === 'MORE' && lastKey) { keywords[lastKey] += ' ' + v; continue; }
        keywords[k] = keywords[k] !== undefined ? keywords[k] + ' ' + v : v;
        lastKey = k;
      } else if (t) {
        keywords._TEXT = (keywords._TEXT ? keywords._TEXT + ' ' : '') + t;
      }
    }
    if (!tiltLine) throw new Error('No TILT= line found, so this is not an IES (LM-63) photometric file.');
    const tilt = tiltLine.replace(/^TILT\s*=\s*/i, '').trim();
    const toks = lines.slice(i).join(' ').split(/[\s,]+/).filter(Boolean);
    let p = 0;
    const num = (label) => {
      if (p >= toks.length) throw new Error('The file ends early while reading ' + label + '.');
      const v = Number(toks[p++]);
      if (!isFinite(v)) throw new Error('"' + toks[p - 1] + '" is not a number (expected ' + label + ').');
      return v;
    };
    let tiltData = null;
    if (/^INCLUDE$/i.test(tilt)) {
      const geom = num('tilt geometry'), n = num('tilt angle count');
      const ang = [], fac = [];
      for (let k = 0; k < n; k++) ang.push(num('tilt angles'));
      for (let k = 0; k < n; k++) fac.push(num('tilt factors'));
      tiltData = { geom, ang, fac };
    } else if (!/^NONE$/i.test(tilt)) {
      warnings.push('TILT points to an outside file (' + tilt + ') that is not included, so tilt factors are ignored.');
    }
    const h = {};
    h.lamps = num('number of lamps');
    h.lumensPerLamp = num('lumens per lamp');
    h.multiplier = num('candela multiplier');
    h.nV = num('number of vertical angles');
    h.nH = num('number of horizontal angles');
    h.photType = num('photometric type');
    h.units = num('units type');
    h.width = num('luminous width');
    h.length = num('luminous length');
    h.height = num('luminous height');
    h.ballastFactor = num('ballast factor');
    h.blpf = num('ballast-lamp factor / future use');
    h.inputWatts = num('input watts');
    if (!Number.isInteger(h.nV) || h.nV < 1 || !Number.isInteger(h.nH) || h.nH < 1)
      throw new Error('Angle counts must be whole numbers above zero (got ' + h.nV + ' vertical, ' + h.nH + ' horizontal).');
    if (!TYPE[h.photType]) throw new Error('Photometric type must be 1, 2 or 3 (got ' + h.photType + ').');
    if (h.units !== 1 && h.units !== 2) warnings.push('Units type should be 1 (feet) or 2 (meters); got ' + h.units + '.');
    const V = [], H = [];
    for (let k = 0; k < h.nV; k++) V.push(num('vertical angles'));
    for (let k = 0; k < h.nH; k++) H.push(num('horizontal angles'));
    const raw = [];
    for (let a = 0; a < h.nH; a++) {
      const row = [];
      for (let b = 0; b < h.nV; b++) row.push(num('candela values (plane ' + (a + 1) + ' of ' + h.nH + ')'));
      raw.push(row);
    }
    if (p < toks.length) warnings.push((toks.length - p) + ' extra value(s) after the candela table were ignored.');
    const cd = raw.map(r => r.map(v => v * h.multiplier));
    const asc = (arr) => arr.every((v, k) => k === 0 || v > arr[k - 1]);
    if (!asc(V)) warnings.push('Vertical angles are not in increasing order.');
    if (!asc(H)) warnings.push('Horizontal angles are not in increasing order.');
    if (cd.some(r => r.some(v => v < 0))) warnings.push('Some candela values are negative.');
    const type = TYPE[h.photType];
    if (type === 'C') {
      if (!(V[0] === 0 || V[0] === 90)) warnings.push('Type C files should start vertical angles at 0° or 90° (starts at ' + V[0] + '°).');
      if (!(V[V.length - 1] === 90 || V[V.length - 1] === 180)) warnings.push('Type C files should end vertical angles at 90° or 180° (ends at ' + V[V.length - 1] + '°).');
    }
    if (h.lumensPerLamp > 0 && h.lamps < 1) warnings.push('Relative photometry with zero lamps.');
    const f = { version, keywords, tilt, tiltData, h, V, H, cd, type, warnings };
    f.sym = symmetry(f);
    f.calc = compute(f);
    return f;
  }

  function symmetry(f) {
    const H = f.H, a = H[0], b = H[H.length - 1];
    if (f.type !== 'C') {
      return { kind: (a === 0 ? 'mirror' : 'full'), label: a === 0 ? 'Symmetric about 0° (mirrored)' : 'As measured', vMirror: f.V[0] === 0 };
    }
    if (H.length === 1) return { kind: 'rot', label: 'Rotationally symmetric (one plane)' };
    if (a === 0 && b === 90) return { kind: 'quad', label: 'Quadrant symmetric (0–90°)' };
    if (a === 0 && b === 180) return { kind: 'bi0', label: 'Bilateral about the 0–180° plane' };
    if (a === 90 && b === 270) return { kind: 'bi90', label: 'Bilateral about the 90–270° plane' };
    if (a === 0 && b === 360) return { kind: 'full', label: 'Full 360°' };
    if (a === 0 && b > 270 && b < 360) return { kind: 'wrap', label: 'Full (closed back to 0° at 360°)' };
    return { kind: 'partial', label: 'Partial (' + a + '–' + b + '°), scaled' };
  }

  // Map any C angle (deg) to an angle inside the file's measured range using its symmetry.
  function mapC(f, c) {
    c = ((c % 360) + 360) % 360;
    switch (f.sym.kind) {
      case 'rot': return f.H[0];
      case 'quad': if (c > 180) c = 360 - c; if (c > 90) c = 180 - c; return c;
      case 'bi0': return c > 180 ? 360 - c : c;
      case 'bi90': if (c < 90) return 180 - c; if (c > 270) return 540 - c; return c;
      default: return c;
    }
  }

  function interp(xs, ys, x) {
    const n = xs.length;
    if (n === 1) return ys[0];
    if (x < xs[0] || x > xs[n - 1]) return null;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
    const x0 = xs[lo], x1 = xs[hi];
    if (x1 === x0) return ys[lo];
    return ys[lo] + (ys[hi] - ys[lo]) * (x - x0) / (x1 - x0);
  }

  // Interpolate a per-plane quantity (array over f.H) at an arbitrary C angle.
  function atC(f, perPlane, c) {
    const m = mapC(f, c);
    if (f.H.length === 1) return perPlane[0];
    const k = f.sym.kind;
    if (k === 'wrap' || k === 'full' || k === 'partial') {
      const xs = f.H.slice(), ys = perPlane.slice();
      if (k === 'wrap') { xs.push(360); ys.push(perPlane[0]); }
      const v = interp(xs, ys, m);
      return v === null ? 0 : v;
    }
    const v = interp(f.H, perPlane, m);
    return v === null ? 0 : v;
  }

  // Candela at (C, gamma) for type C; (H, V) for types A/B.
  function intensity(f, c, g) {
    if (f.type === 'C') {
      if (g < f.V[0] || g > f.V[f.V.length - 1]) return 0;
      const col = f.cd.map(row => interp(f.V, row, g));
      return atC(f, col, c);
    }
    // A / B: c = horizontal angle, g = vertical angle
    let hh = c, vv = g;
    if (f.H[0] === 0 && hh < 0) hh = -hh;
    if (f.V[0] === 0 && vv < 0) vv = -vv;
    const col = f.cd.map(row => interp(f.V, row, vv));
    if (col.some(v => v === null)) return 0;
    if (f.H.length === 1) return col[0];
    const v = interp(f.H, col, hh);
    return v === null ? 0 : v;
  }

  // Exact integral of a piecewise-linear I(g) * sin(g) over [lo, hi] degrees (type C).
  function planeFluxC(V, I, lo, hi) {
    let s = 0;
    for (let k = 0; k < V.length - 1; k++) {
      let a = V[k], b = V[k + 1];
      if (b <= lo || a >= hi || b === a) continue;
      const ia = I[k] + (I[k + 1] - I[k]) * (Math.max(a, lo) - a) / (b - a);
      const ib = I[k] + (I[k + 1] - I[k]) * (Math.min(b, hi) - a) / (b - a);
      a = Math.max(a, lo) * D2R; b = Math.min(b, hi) * D2R;
      const w = b - a;
      s += ia * (Math.cos(a) - Math.cos(b)) + (ib - ia) / w * (-w * Math.cos(b) + Math.sin(b) - Math.sin(a));
    }
    return s;
  }
  // Exact integral of piecewise-linear I(v) * cos(v) over the measured range (types A/B).
  function planeFluxAB(V, I) {
    let s = 0;
    for (let k = 0; k < V.length - 1; k++) {
      const a = V[k] * D2R, b = V[k + 1] * D2R, w = b - a;
      if (w <= 0) continue;
      const ia = I[k], ib = I[k + 1];
      s += ia * (Math.sin(b) - Math.sin(a)) + (ib - ia) / w * (w * Math.sin(b) + Math.cos(b) - Math.cos(a));
    }
    return s;
  }

  // Integrate a per-plane quantity G over the full 360° of C using the file's symmetry.
  function integrateC(f, G) {
    const k = f.sym.kind, H = f.H;
    if (k === 'rot') return 2 * Math.PI * G[0];
    let pts = [];
    if (k === 'quad') H.forEach(a => pts.push(a, 180 - a, 180 + a, 360 - a));
    else if (k === 'bi0') H.forEach(a => pts.push(a, 360 - a));
    else if (k === 'bi90') H.forEach(a => pts.push(a, (540 - a) % 360, 180 - a < 0 ? 540 - a : 180 - a));
    else if (k === 'full' || k === 'wrap') pts = H.slice();
    else {
      let s = 0;
      for (let j = 0; j < H.length - 1; j++) s += (G[j] + G[j + 1]) / 2 * (H[j + 1] - H[j]) * D2R;
      const span = H[H.length - 1] - H[0];
      return span > 0 ? s * 360 / span : 2 * Math.PI * G[0];
    }
    pts.push(0, 360);
    pts = [...new Set(pts.map(x => Math.round((((x % 360) + 360) % 360) * 1e6) / 1e6))];
    pts.push(360);
    pts = [...new Set(pts)].sort((a, b) => a - b);
    let s = 0;
    for (let j = 0; j < pts.length - 1; j++) {
      const a = pts[j], b = pts[j + 1];
      s += (atC(f, G, a) + atC(f, G, b % 360 === 0 && b > 0 ? 360 - 1e-9 : b)) / 2 * (b - a) * D2R;
    }
    return s;
  }

  function fluxBand(f, lo, hi) {
    if (f.type !== 'C') return null;
    const G = f.cd.map(row => planeFluxC(f.V, row, lo, hi));
    return integrateC(f, G);
  }

  // Walk a profile outward from its peak to where it drops below frac * peak.
  function spread(fn, frac, step) {
    step = step || 0.05;
    let peak = -1, at = 0;
    for (let t = -180; t <= 180 + 1e-9; t += step) { const v = fn(t); if (v > peak) { peak = v; at = t; } }
    if (peak <= 0) return null;
    const lim = frac * peak;
    const edge = (dir) => {
      let prev = peak, pt = at;
      for (let t = at + dir * step; Math.abs(t) <= 180 + 1e-9; t += dir * step) {
        const v = fn(t);
        if (v < lim) return pt + (t - pt) * (prev - lim) / (prev - v);
        prev = v; pt = t;
      }
      return null;
    };
    const l = edge(-1), r = edge(1);
    if (l === null || r === null) return { angle: null, peak, at };
    return { angle: r - l, left: l, right: r, peak, at };
  }

  function compute(f) {
    const c = {};
    let max = -1, maxH = 0, maxV = 0;
    f.cd.forEach((row, a) => row.forEach((v, b) => { if (v > max) { max = v; maxH = f.H[a]; maxV = f.V[b]; } }));
    c.maxCd = max; c.maxH = maxH; c.maxV = maxV;
    if (f.type === 'C') {
      const G = f.cd.map(row => planeFluxC(f.V, row, 0, 180));
      c.lumens = integrateC(f, G);
      c.zones = [[0, 30], [0, 40], [0, 60], [0, 90], [90, 180]].map(([lo, hi]) => ({ lo, hi, lm: fluxBand(f, lo, hi) }));
      c.down = fluxBand(f, 0, 90); c.up = fluxBand(f, 90, 180);
      c.nadir = intensity(f, 0, 0);
      const plane = (c0) => (t) => t >= 0 ? intensity(f, c0, t) : intensity(f, c0 + 180, -t);
      const cm = mapC(f, maxH);
      c.planes = [
        { name: 'C0–180', c0: 0 },
        { name: 'C90–270', c0: 90 },
      ];
      if (![0, 90, 180, 270].includes(((maxH % 360) + 360) % 360) && f.sym.kind !== 'rot')
        c.planes.push({ name: 'C' + fmt(maxH, 1) + ' (peak plane)', c0: maxH });
      c.planes.forEach(pl => { pl.beam = spread(plane(pl.c0), 0.5); pl.field = spread(plane(pl.c0), 0.1); pl.fn = plane(pl.c0); });
      void cm;
    } else {
      const G = f.cd.map(row => planeFluxAB(f.V, row));
      let s = 0;
      if (f.H.length === 1) s = G[0] * Math.PI; // single plane: assume rotational about aiming axis is not defined; use hemisphere width
      for (let j = 0; j < f.H.length - 1; j++) s += (G[j] + G[j + 1]) / 2 * (f.H[j + 1] - f.H[j]) * D2R;
      if (f.H[0] === 0 && f.H.length > 1) s *= 2;
      if (f.V[0] === 0) s *= 2;
      c.lumens = s;
      c.nadir = intensity(f, 0, 0);
      const horiz = (t) => intensity(f, t, maxV);
      const vert = (t) => intensity(f, maxH, t);
      c.planes = [
        { name: 'Horizontal (V=' + fmt(maxV, 1) + '°)', fn: horiz },
        { name: 'Vertical (H=' + fmt(maxH, 1) + '°)', fn: vert },
      ];
      c.planes.forEach(pl => { pl.beam = spread(pl.fn, 0.5); pl.field = spread(pl.fn, 0.1); });
      f.warnings.push('Type ' + f.type + ' lumens are integrated over the measured angles only.');
    }
    c.absolute = f.h.lumensPerLamp < 0;
    c.ratedLamp = c.absolute ? null : f.h.lamps * f.h.lumensPerLamp;
    c.efficiency = c.ratedLamp ? c.lumens / c.ratedLamp : null;
    c.efficacy = f.h.inputWatts > 0 ? c.lumens / f.h.inputWatts : null;
    c.bfLumens = f.h.ballastFactor && f.h.ballastFactor !== 1 ? c.lumens * f.h.ballastFactor : null;
    if (c.efficiency !== null && (c.efficiency > 1.02))
      f.warnings.push('Integrated lumens are ' + Math.round(c.efficiency * 100) + '% of rated lamp lumens, which is above 100%. Check the lumens-per-lamp value.');
    return c;
  }

  function fmt(v, d) { return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toString(); }

  function dims(f) {
    const u = f.h.units === 2 ? 'm' : 'ft';
    const w = f.h.width, l = f.h.length, ht = f.h.height;
    let shape = 'Rectangular';
    if (w < 0 && l < 0 && w === l) shape = ht < 0 ? 'Sphere' : (ht === 0 ? 'Circular' : 'Cylinder');
    else if (w === 0 && l === 0 && ht === 0) shape = 'Point';
    else if (w < 0 || l < 0) shape = 'Ellipse / round';
    return { u, w: Math.abs(w), l: Math.abs(l), h: Math.abs(ht), shape };
  }

  const api = { parse, intensity, fluxBand, dims, mapC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.IES = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
