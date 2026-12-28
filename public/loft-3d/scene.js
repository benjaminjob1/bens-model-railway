// Builds the loft, track, trains and scenery. Everything is in millimetres.
// Plan coordinates: x across the loft, y away from the end wall, z above the baseboard.
import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';
import layout from './layout.js';

export const B = layout.board;
export const SURF = B.leg + B.frame + B.top;            // baseboard surface above the floor
export const LOFT = { w: B.w, len: 7920, side: 565, flat: 135 };
export const ROOFS = { likely: 2036, cautious: 1615 };  // height of the flat top, two readings of the sketch
export const roofAt = (x, r) => {                       // roof height above the baseboard
  const d = Math.min(x, B.w - x), half = (B.w - LOFT.flat) / 2;
  return LOFT.side + (ROOFS[r] - LOFT.side) * Math.min(d / half, 1) - SURF;
};
export const touchAt = (h, r) => Math.max(0, (h + SURF - LOFT.side) * (B.w - LOFT.flat) / 2 / (ROOFS[r] - LOFT.side));
export const P = (x, y, z = 0) => new THREE.Vector3(x, SURF + z, -y);

const mats = {};
export const mat = (color, o = {}) => mats[color + JSON.stringify(o)] ??= new THREE.MeshStandardMaterial({ color, roughness: .85, metalness: 0, ...o });
const CARD = () => mat('#f7f5ef', { roughness: 1 });    // white card = not owned or not confirmed
const mesh = (g, m, n) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; if (n) o.name = n; return o; };
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); return o; };
const cyl = (r, h, m, x = 0, y = 0, z = 0, r2 = r, n = 14) => { const o = mesh(new THREE.CylinderGeometry(r2, r, h, n), m); o.position.set(x, y + h / 2, z); return o; };
const lie = (r, l, m, x, y, z = 0, n = 18) => { const o = mesh(new THREE.CylinderGeometry(r, r, l, n), m); o.rotation.z = Math.PI / 2; o.position.set(x, y, z); return o; };
const put = (o, x, y, a = 0, z = 0) => { o.position.copy(P(x, y, z)); o.rotation.y = a; return o; };
const group = (n, ...c) => { const g = new THREE.Group(); g.name = n; const k = c.flat(); if (k.length) g.add(...k); return g; };

/* ---------- routes ---------- */
export class Route {
  constructor({ closed, pts }) {
    this.closed = closed; this.p = pts; this.s = [0];
    for (let i = 1; i < pts.length; i++) this.s.push(this.s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.len = this.s.at(-1);
  }
  at(s) {
    const { p, len } = this; s = this.closed ? ((s % len) + len) % len : Math.min(Math.max(s, 0), len);
    let a = 0, b = p.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; this.s[m] <= s ? a = m : b = m; }
    const t = (s - this.s[a]) / (this.s[b] - this.s[a] || 1);
    return [p[a][0] + (p[b][0] - p[a][0]) * t, p[a][1] + (p[b][1] - p[a][1]) * t];
  }
  near(x, y) {
    let best = 0, d = 1e9;
    for (let s = 0; s < this.len; s += 10) { const q = this.at(s), e = Math.hypot(q[0] - x, q[1] - y); if (e < d) { d = e; best = s; } }
    return best;
  }
}

/* ---------- track ---------- */
const RAILTOP = 7.5;
function ribbon(pts, off, w, z0, z1) {                  // a bar with a rectangular section along a path
  const v = [], ix = [], n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    for (const [o, z] of [[off - w / 2, z0], [off - w / 2, z1], [off + w / 2, z1], [off + w / 2, z0]]) { const q = P(p[0] + nx * o, p[1] + ny * o, z); v.push(q.x, q.y, q.z); }
  });
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 4; k++) {
    const a = i * 4 + k, b = i * 4 + (k + 1) % 4, c = a + 4, d = b + 4; ix.push(a, c, b, b, c, d);
  }
  ix.push(0, 1, 2, 0, 2, 3); const e = (n - 1) * 4; ix.push(e, e + 2, e + 1, e, e + 3, e + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
  const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
function sleepers(piece) {
  const r = new Route({ closed: false, pts: piece.pts }), n = Math.round(r.len / 9), out = [];
  for (let i = 0; i < n; i++) {
    const s = (i + .5) * r.len / n, a = r.at(s - 1), b = r.at(s + 1), c = r.at(s);
    const g = new THREE.BoxGeometry(3.6, 3, 30).toNonIndexed();
    g.rotateY(Math.atan2(b[1] - a[1], b[0] - a[0])); const q = P(c[0], c[1], 3.2); g.translate(q.x, q.y, q.z); out.push(g);
  }
  return out;
}
function track(plan) {
  const g = group('Track', []), buy = group('Track to buy', []);
  const lots = { own: [[], [], []], buy: [[], [], []] };
  for (const p of plan.pieces) {
    const L = lots[p.buy ? 'buy' : 'own'];
    if (p.leg === 'main') L[0].push(ribbon(p.pts, 0, 38, 0, 1.8));
    else L[0].push(ribbon(p.pts, 0, 38, 0, 1.7));
    L[1].push(...sleepers(p));
    for (const o of [-8.9, 8.9]) L[2].push(ribbon(p.pts, o, 1.4, 4.6, RAILTOP));
  }
  const steel = mat('#cfcac0', { metalness: .15, roughness: .35 });
  const add = (G, L, ms) => L.forEach((a, i) => { if (a.length) { const m = mesh(mergeGeometries(a), ms[i], ['Ballast', 'Sleepers', 'Rails'][i]); m.castShadow = i === 2; G.add(m); } });
  add(g, lots.own, [mat('#8f877b'), mat('#2c2926'), steel]);
  add(buy, lots.buy, [mat('#8f877b'), new THREE.MeshStandardMaterial({ color: '#2c2926', roughness: .85, name: 'buy' }), steel]);
  g.add(buy); return g;
}

/* ---------- loft ---------- */
export function loft() {
  const G = group('Loft', []), wood = mat('#c79a63'), side = o => new THREE.MeshStandardMaterial({ color: '#d8cdb9', roughness: 1, ...o });
  const slab = (x0, y0, x1, y1, z0, z1, m, n) => { const o = box(x1 - x0, z1 - z0, y1 - y0, m); o.position.set((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2); o.name = n; return o; };
  const [hx0, hy0, hx1, hy1] = B.hole, [ox0, oy0, ox1, oy1] = B.opening;
  const ring = (a, z0, z1, m, n, Y1) => group(n, slab(0, 0, B.w, a[1], z0, z1, m), slab(0, a[3], B.w, Y1, z0, z1, m), slab(0, a[1], a[0], a[3], z0, z1, m), slab(a[2], a[1], B.w, a[3], z0, z1, m));
  // floor with the hatch opening, cut short of the full loft so the model stays large on screen
  G.add(ring([ox0, oy0, ox1, oy1], -22, 0, mat('#a98e6c'), 'Loft floor', 2700));
  const well = group('Hatch', []), wm = mat('#efe9dc');
  well.add(slab(ox0 - 35, oy0 - 35, ox1 + 35, oy0, -230, 6, wm), slab(ox0 - 35, oy1, ox1 + 35, oy1 + 35, -230, 6, wm), slab(ox0 - 35, oy0, ox0, oy1, -230, 6, wm), slab(ox1, oy0, ox1 + 35, oy1, -230, 6, wm));
  for (const x of [900, 1300]) { const r = slab(x, oy1 - 130, x + 28, oy1 - 60, -900, 560, mat('#b9bec2', { metalness: .5, roughness: .4 })); well.add(r); }
  for (let z = -800; z < 520; z += 250) well.add(slab(900, oy1 - 115, 1328, oy1 - 75, z, z + 26, mat('#b9bec2', { metalness: .5, roughness: .4 })));
  G.add(well);
  // baseboard: 14 mm top, 44 mm frame, 43 mm square legs
  const F = B.leg, bb = group('Baseboard', []);
  bb.add(ring(B.hole, SURF - B.top, SURF, wood, 'Baseboard top', B.d));
  const fr = (a, b, c, d) => slab(a, b, c, d, F, F + B.frame, mat('#b88a55'));
  bb.add(group('Baseboard frame', fr(0, 0, B.w, 20), fr(0, B.d - 20, B.w, B.d), fr(0, 20, 20, B.d - 20), fr(B.w - 20, 20, B.w, B.d - 20),
    fr(hx0 - 20, hy0 - 20, hx1 + 20, hy0), fr(hx0 - 20, hy1, hx1 + 20, hy1 + 20), fr(hx0 - 20, hy0, hx0, hy1), fr(hx1, hy0, hx1 + 20, hy1)));
  const legs = group('Legs (positions guessed)', []);
  for (const x of [22, hx0 - 63, hx1 + 20, B.w - 65]) for (const y of [22, hy1 + 20, B.d - 65]) if (y !== hy1 + 20 || (x > 100 && x < 2000)) legs.add(slab(x, y, x + 43, y + 43, 0, F, mat('#b88a55')));
  bb.add(legs); G.add(bb);
  // walls face inwards only, so the near side disappears when you look in from outside
  const wall = (pts, n, m) => {
    const g = new THREE.BufferGeometry(), v = []; for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) v.push(p[0], p[2], -p[1]);
    
    const a = new THREE.Vector3(...v.slice(0, 3)), nv = new THREE.Triangle(a, new THREE.Vector3(...v.slice(3, 6)), new THREE.Vector3(...v.slice(6, 9))).getNormal(new THREE.Vector3());
    if (nv.dot(new THREE.Vector3(B.w / 2, 700, -1300).sub(a)) < 0) for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) [v[i + 3 + k], v[i + 6 + k]] = [v[i + 6 + k], v[i + 3 + k]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const o = mesh(g, m, n); o.castShadow = false; return o;
  };
  const D = 2700, W = B.w, S = LOFT.side; G.userData.roofs = {};
  G.add(wall([[0, D, 0], [0, 0, 0], [0, 0, S], [0, D, S]], 'Side wall left', side()), wall([[W, 0, 0], [W, D, 0], [W, D, S], [W, 0, S]], 'Side wall right', side()));
  for (const k in ROOFS) {
    const H = ROOFS[k], a = (W - LOFT.flat) / 2, b = a + LOFT.flat, R = group(`Roof, ${k} height`, []), rm = side({ color: '#cdbfa7' });
    R.add(wall([[0, 0, 0], [W, 0, 0], [W, 0, S], [b, 0, H], [a, 0, H], [0, 0, S]], 'End wall', side({ color: '#e3dac8' })));
    R.add(wall([[0, D, S], [0, 0, S], [a, 0, H], [a, D, H]], 'Roof slope left', rm), wall([[W, 0, S], [W, D, S], [b, D, H], [b, 0, H]], 'Roof slope right', rm), wall([[a, D, H], [a, 0, H], [b, 0, H], [b, D, H]], 'Roof flat', rm));
    const lp = []; for (const y of [1, 900, 1800, D]) { const q = [[0, S], [a, H], [b, H], [W, S]]; for (let i = 0; i < 3; i++) lp.push(q[i][0], q[i][1], -y, q[i + 1][0], q[i + 1][1], -y); }
    for (const [x, h] of [[0, S], [a, H], [b, H], [W, S]]) lp.push(x, h, 0, x, h, -D);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    const ln = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#8d6f45' })); ln.name = 'Roof outline'; R.add(ln);
    G.userData.roofs[k] = R; G.add(R);
  }
  return G;
}

/* ---------- trains ---------- */
const BLK = '#1d1f21', wheel = mat('#26282a', { metalness: .3, roughness: .5 }), dark = mat('#1b1c1e');
const wheels = (g, xs, r, m = wheel, w = 19) => { for (const x of xs) for (const z of [-1, 1]) { const o = mesh(new THREE.CylinderGeometry(r, r, 2.6, 18), m); o.rotation.x = Math.PI / 2; o.position.set(x, r, z * w / 2); g.add(o); } };
const prof = (w, h, r) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - r); s.quadraticCurveTo(w / 2 * .9, h, 0, h); s.quadraticCurveTo(-w / 2 * .9, h, -w / 2, h - r); return s; };
const along = (shape, l, m, y) => { const g = new THREE.ExtrudeGeometry(shape, { depth: l, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -l / 2); g.rotateY(Math.PI / 2); const o = mesh(g, m); o.position.y = y; return o; };
function coach(c) {                                      // [length, lower, upper band, roof, cream ends?]
  const g = new THREE.Group(), L = c.l - 12, w = 36, glass = mat('#20303a', { roughness: .15, metalness: .2 });
  g.add(box(L, 15, w, mat(c.lo), 0, 10), box(L, 14, w, mat(c.up), 0, 25), along(prof(w, 12, 9), L, mat(c.roof), 39), box(L * .5, 7, 24, dark, 0, 4));
  if (c.line) g.add(box(L + .3, 1.6, w + .5, mat(c.line), 0, 24.4));
  const n = c.win ?? 11, gap = (L - 24) / n;
  for (let i = 0; i < n; i++) if (!c.brake || i > 2) g.add(box(gap * .7, 9, w + .7, glass, -L / 2 + 12 + gap * (i + .5), 27.5));
  for (const s of [-1, 1]) { g.add(box(38, 5, 24, dark, s * (L / 2 - 38), 5)); wheels(g, [s * (L / 2 - 38) - 16, s * (L / 2 - 38) + 16], 6.5); }
  return g;
}
function steam(c) {                                      // boiler towards +x
  const g = new THREE.Group(), L = c.l - 8, m = mat(c.col), h = c.r ?? 12, cab = c.cab ?? 28, f = L / 2, by = 27;
  g.add(box(L, 3, 32, dark, 0, 17), box(L - 6, 9, 14, dark, 0, 8));
  const bl = L - cab - 8; g.add(lie(h, bl * .8, m, f - 8 - bl * .6, by + 5), lie(h + .3, bl * .2, dark, f - 8 - bl * .1, by + 5));
  for (const k of [.3, .5, .7, .9]) g.add(lie(h + .4, 1, mat(c.band ?? '#c9a24a'), f - 8 - bl * k, by + 5));
  g.add(cyl(4, 11, dark, f - 8 - bl * .12, by + h + 2, 0, 4.6), cyl(4, 6, mat(c.dome ?? c.col), f - 8 - bl * .55, by + h + 2, 0, 3));
  g.add(box(cab, 20, 31, m, -f + cab / 2, 20), box(cab + 4, 3, 33, dark, -f + cab / 2, 46), box(cab * .8, 8, 31, m, -f + cab * .4, 38), box(cab * .45, 8, 31.8, mat('#1c2830'), -f + cab * .6, 35));
  if (c.tank === 'pannier') g.add(box(bl * .82, 17, 31, m, f - 12 - bl * .58, 26));
  if (c.tank === 'saddle') g.add(lie(h + 4.5, bl * .72, m, f - 10 - bl * .52, by + 6));
  if (c.defl) for (const z of [-15, 15]) g.add(box(20, 16, 1, m, f - 18, 28, z));
  const red = mat(c.wh ?? BLK, { roughness: .6 }); wheels(g, c.dw.map(x => f - x), c.dr ?? 9, red); if (c.lw) wheels(g, c.lw.map(x => f - x), 5.5, red);
  g.add(box(4, 5, 33, mat('#a3231f'), f - 1, 13), box((c.dw.at(-1) - c.dw[0]), 1.8, 1.5, mat('#c9c9c9', { metalness: .7, roughness: .3 }), f - (c.dw[0] + c.dw.at(-1)) / 2, 8, 12), box((c.dw.at(-1) - c.dw[0]), 1.8, 1.5, mat('#c9c9c9', { metalness: .7, roughness: .3 }), f - (c.dw[0] + c.dw.at(-1)) / 2, 8, -12));
  return g;
}
function tender(c) {
  const g = new THREE.Group(), L = c.l - 6; g.add(box(L, 22, 32, mat(c.col), 0, 15), box(L, 4, 28, dark, 0, 11), box(L * .7, 4, 26, mat('#111214'), L * .1, 36)); wheels(g, [-L / 3, 0, L / 3], 7); return g;
}
function diesel(c) {
  const g = new THREE.Group(), L = c.l - 10, m = mat(c.col), y = mat('#f0b81e'), gl = mat('#1a262e', { roughness: .2 });
  g.add(along(prof(36, 40, 10), L - 44, m, 11));
  for (const s of [-1, 1]) {
    g.add(box(9, 24, 33, y, s * (L / 2 - 5), 11), box(14, 24, 35, m, s * (L / 2 - 16), 11), along(prof(36, 40, 10), 14, m, 11).translateX(s * (L / 2 - 28)), box(2, 8, 28, gl, s * (L / 2 - 20.5), 37));
    g.add(box(52, 6, 26, dark, s * (L / 2 - 52), 6)); wheels(g, [-20, 0, 20].map(d => s * (L / 2 - 52) + d), 7);
  }
  g.add(box(L * .32, 8, 28, dark, 0, 5), box(30, 9, 36.6, gl, L * .1, 28), box(18, 1.5, 18, dark, -L * .15, 50.5)); return g;
}
function wagon(c) {
  const g = new THREE.Group(), L = c.l - 14, m = mat(c.col); g.add(box(L, 5, 28, dark, 0, 11)); wheels(g, [-L * .3, L * .3], 6.5);
  if (c.k === 'tank') { g.add(lie(14, L - 3, m, 0, 31), cyl(4, 5, m, 0, 43)); if (c.band) g.add(lie(14.3, L * .5, mat(c.band), 0, 31)); }
  else if (c.k === 'van') g.add(box(L, 25, 32, m, 0, 16), along(prof(34, 7, 6), L + 1, mat(c.roof ?? '#8d8f90'), 41), box(L * .28, 21, 32.8, mat(c.band ?? c.col), 0, 18));
  else if (c.k === 'flat') g.add(box(L, 6, 31, m, 0, 16));
  else { for (const z of [-15, 15]) g.add(box(L, 18, 1.6, m, 0, 16, z)); for (const s of [-1, 1]) g.add(box(1.6, 18, 31, m, s * (L / 2 - 1), 16)); g.add(box(L - 3, 11, 28, mat(c.load ?? '#17181a'), 0, 16)); }
  return g;
}
const make = { coach, steam, tender, diesel, wagon };
const green = '#1d4a33', BG = { lo: '#1f4f78', up: '#dfe0da', roof: '#6f7476', line: '#e9e9e4' }, PUL = { lo: '#4a2c20', up: '#e6d6a8', roof: '#d6d3ca', win: 9, line: '#c9a24a' };
const V = (t, l, o, n) => ({ t, l, n, ...o });
// lengths over couplings come from the inventory; shapes and colours are simplified
const evening = [V('steam', 169, { col: '#1c4431', dw: [44, 66, 88, 110, 132], lw: [22], dr: 9.5, r: 13, defl: 1 }, 'Evening Star'), V('tender', 105, { col: '#1c4431' }, 'Evening Star tender')];
const castle = [V('steam', 165, { col: '#22512f', dw: [62, 88, 114], lw: [20, 40], dr: 12.5, r: 13, dome: '#c98a3a' }, 'Caerphilly Castle'), V('tender', 100, { col: '#22512f' }, 'Caerphilly Castle tender')];
const b12 = [V('steam', 150, { col: '#3f7a3a', dw: [58, 82, 106], lw: [18, 36], dr: 12, r: 12, band: '#e8e8e8' }, 'LNER 8556'), V('tender', 95, { col: '#3f7a3a' }, 'LNER 8556 tender')];
const d6830 = [V('diesel', 268, { col: '#1f4f78' }, 'D6830')], j52 = [V('steam', 134, { col: '#1c1d1f', tank: 'saddle', dw: [38, 66, 94], dr: 9, r: 10, band: '#a3231f' }, 'LNER 3972')];
const pannier = [V('steam', 134, { col: '#22512f', tank: 'pannier', dw: [38, 66, 94], dr: 9, r: 10 }, 'GWR 9410')], pug = [V('steam', 115, { col: '#1c1d1f', tank: 'saddle', dw: [44, 74], dr: 8, r: 9, cab: 24 }, 'Smokey Joe')];
const inter = [V('coach', 272, { ...BG, brake: 1 }, 'Brake coach M14052'), V('coach', 272, BG, 'Coach M5120'), V('coach', 279, { ...BG, win: 8 }, 'Buffet 1805'), V('coach', 272, BG, 'Coach M5120, second')];
const pull = [V('coach', 270, PUL, 'Pullman Belinda'), V('coach', 275, PUL, 'Pullman Sheila'), V('coach', 275, { ...PUL, brake: 1 }, 'Pullman Car No 77')];
const w = (l, k, col, n, o) => V('wagon', l, { k, col, ...o }, n);
const wag = {
  arrows: w(117, 'van', '#2f6fb0', 'Red Arrows van', { band: '#d8d8d8', roof: '#d8d8d8' }), texaco: w(123, 'tank', '#c62a25', 'Texaco tank wagon'), ne: w(107, 'van', '#6b3a2a', 'NE van'), bp: w(93, 'tank', '#2f7bb5', 'BP tank wagon'),
  war: w(97, 'open', '#26282b', 'Warrener wagon'), bli: w(93, 'open', '#2b4a6b', 'Blidworth wagon'), ste: w(86, 'open', '#2f5fa0', 'E A Stevenson wagon'), ron: w(93, 'tank', '#2f7bb5', 'Ronuk tank wagon', { band: '#e6e6e0' }), pra: w(90, 'tank', '#a9793f', 'Pratts tank wagon'), clay: w(86, 'open', '#9a9c98', 'GW clay wagon', { load: '#eceae2' }),
};
export const TRAINS = {
  inter: { name: 'D6830 with the blue and grey coaches', v: [...d6830, ...inter] },
  pullman: { name: 'Caerphilly Castle with the Pullmans', v: [...castle, ...pull] },
  goods: { name: 'Evening Star with ten wagons', v: [...evening, ...['arrows', 'texaco', 'ne', 'bp', 'war', 'bli', 'ste', 'ron', 'pra', 'clay'].map(k => wag[k])] },
  b12: { name: 'LNER 8556 with the red and cream coach', v: [...b12, V('coach', 276, { lo: '#a5282c', up: '#ecdcae', roof: '#6f7476', brake: 1 }, 'Coach 34100')] },
  local: { name: 'GWR 9410 with the Cornish Riviera coach', v: [...pannier, V('coach', 265, { lo: '#4a2c20', up: '#e6d6a8', roof: '#d6d3ca', brake: 1 }, 'Cornish Riviera coach')] },
  shunt: { name: 'LNER 3972 with four wagons', v: [...j52, wag.ne, wag.bp, wag.war, wag.bli] },
  pug: { name: 'Smokey Joe with two wagons', v: [...pug, wag.pra, wag.ste] },
};
for (const t of Object.values(TRAINS)) t.len = Math.round(t.v.reduce((a, v) => a + v.l, 0));
export function train(key) {
  const T = TRAINS[key], g = group(T.name, []); g.userData = { v: T.v, len: T.len };
  for (const v of T.v) { const o = make[v.t](v); o.name = v.n; g.add(o); } return g;
}
export function place(g, route, s) {                     // s is the front of the train
  for (let i = 0, f = s; i < g.children.length; i++) {
    const v = g.userData.v[i], c = f - v.l / 2, d = v.l * (v.t === 'coach' || v.t === 'diesel' ? .34 : .28), a = route.at(c + d), b = route.at(c - d), o = g.children[i];
    o.position.copy(P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, RAILTOP)); o.rotation.y = Math.atan2(a[1] - b[1], a[0] - b[0]); f -= v.l;
  }
}

/* ---------- scenery ---------- */
function house(l, d, h, n) {                              // white card building with a pitched roof
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(d / 2, h * .62); s.lineTo(0, h); s.lineTo(-d / 2, h * .62);
  const g = group(n, along(s, l, CARD(), 0)), e = mat('#e2ded3', { roughness: 1 }), k = Math.max(2, Math.round(l / 55)), t = Math.atan2(h * .38, d / 2), rl = Math.hypot(h * .38, d / 2) + 7;
  for (const z of [-1, 1]) { const r = box(l + 10, 2, rl, e); r.rotation.x = z * t; r.position.set(0, h * .81 + 1.5, z * d / 4 * 1.03); g.add(r); for (let i = 0; i < k; i++) g.add(box(16, 20, .8, mat('#c9c5ba'), -l / 2 + l / k * (i + .5), h * .2, z * (d / 2 + .2))); }
  g.add(box(9, 22, 9, e, l * .3, h * .85)); return g;
}
const hut = (c, dr) => group('Lineside hut', box(38, 26, 28, mat(c)), (() => { const r = along(prof(33, 10, 8), 42, mat('#4c4a48'), 26); return r; })(), box(11, 20, .8, mat(dr), 0, 0, 14.3));
const pole = n => group('Telegraph pole', cyl(1.5, 105, mat('#4a3a2c'), 0, 0, 0, 1.1, 8), ...Array.from({ length: n }, (_, i) => box(2, 2, 26, mat('#4a3a2c'), 0, 98 - i * 7)));
const car = c => group('Model car', box(53, 8, 21, mat(c, { roughness: .4 }), 0, 3), box(28, 8, 18, mat('#28333a', { roughness: .2 }), -2, 11), box(25, 1.5, 17, mat(c, { roughness: .4 }), -2, 19));
const tower = () => group('Water tower', ...[-13, 13].flatMap(x => [-13, 13].map(z => box(4, 62, 4, mat('#53504b'), x, 0, z))), cyl(24, 34, mat('#5d3f33', { roughness: .6 }), 0, 62, 0, 24, 20), cyl(25, 3, dark, 0, 96, 0, 25, 20));
const crane = () => group('Water crane', cyl(3, 56, mat('#2f5b43')), box(28, 4, 4, mat('#2f5b43'), 12, 54), cyl(2, 26, mat('#b03029'), 25, 28));
const gauge = c => group('Loading gauge', cyl(2, 72, mat(c), 0, 0, 26), box(2.5, 2.5, 42, mat(c), 0, 70, 8), box(1.5, 1.5, 34, mat('#444'), 0, 62, 0));
const buffer = b => group(b ? 'Buffer stop to buy' : 'Buffer stop', box(5, 8, 30, b ? CARD() : mat('#b3261e'), 0, 14), box(4, 16, 4, dark, 0, 0, -9), box(4, 16, 4, dark, 0, 0, 9), box(16, 3, 22, dark, -5, 2));
const mail = () => group('Hornby Dublo mail set', box(245, 5, 55, mat('#4a2f22')), box(60, 34, 38, mat('#e8b41c'), -70, 5, 2), box(66, 3, 44, mat('#4a2f22'), -70, 39, 2), box(4, 44, 4, dark, 40, 5, -14), box(60, 3, 14, dark, 60, 5, -12));
function crossing() { return group('Level crossing', box(70, 5, 92, mat('#6d6a66')), box(58, 8.2, 13, mat('#54514d')), ...[-1, 1].map(z => box(74, 2.5, 2.5, mat('#f4f4f0'), 0, 24, z * 44)), ...[-1, 1].map(z => box(74, 2.5, 2.5, mat('#f4f4f0'), 0, 13, z * 44)), ...[-37, 0, 37].flatMap(x => [-1, 1].map(z => box(2.5, 26, 2.5, mat('#f4f4f0'), x, 0, z * 44)))); }
function tree(h, kind, c) {
  const g = group('Tree', cyl(h * .025, h * .3, mat('#5b4030'), 0, 0, 0, h * .02, 7));
  if (kind) for (let i = 0; i < 4; i++) { const o = mesh(new THREE.ConeGeometry(h * (.22 - i * .045), h * .34, 9), mat(c)); o.position.y = h * (.3 + i * .18); g.add(o); }
  else for (const [x, y, z, r] of [[0, .62, 0, .27], [.13, .5, .06, .2], [-.13, .52, -.07, .2], [.02, .8, -.02, .19]]) { const o = mesh(new THREE.IcosahedronGeometry(h * r, 1), mat(c, { flatShading: true })); o.position.set(x * h, y * h, z * h); g.add(o); }
  return g;
}
const H = Math.PI / 2;
// Positions are suggestions. card = not owned or not confirmed; [x, y, width across, depth away, height]
export const SETS = {
  c: {
    plat: [[700, 30, 820, 76, 'Platform'], [720, 219, 480, 66, 'Loop platform']], road: [[1895, 696, 330, 46], [1660, 500, 40, 440], [1700, 696, 200, 46]],
    houses: [[1790, 600, 130, 62, 88, H], [1790, 850, 150, 64, 95, H], [960, 340, 300, 70, 105, 0], [430, 1005, 260, 130, 110, H], [1050, 1575, 260, 100, 100, 0]],
    labels: [['Platform, 820 mm', 1110, 60, 20], ['Station building, space only', 960, 340, 130], ['Village, space only', 1790, 730, 120], ['Space for a building', 430, 1005, 130], ['Goods shed, space only', 1050, 1575, 125], ['Yard', 640, 1700, 40], ['Passing loop', 262, 760, 40], ['Mail set, untested', 1130, 1868, 70]],
    cross: [2036, 719, H], mail: [1130, 1870, Math.PI], tower: [330, 1230], crane: [745, 1590, 0], gauges: [[800, 1744, 0], [620, 1678, 0]], huts: [[1330, 1590, 0], [1690, 1560, .4], [570, 330, 0], [1880, 1290, H], [335, 1330, H]],
    poles: [[1935, 960], [1935, 1150], [1935, 1340], [1800, 1660], [350, 700], [1560, 1690]], cars: [[1682, 640, H, '#b3261e'], [1682, 860, -H, '#d8b21c'], [1800, 727, 0, '#2f6fb0'], [2130, 711, 0, '#5b8f5a']],
  },
  b: {
    plat: [[700, 30, 820, 76, 'Outer platform'], [700, 219, 820, 66, 'Inner platform']], road: [[1660, 660, 40, 500]],
    houses: [[1780, 800, 150, 62, 88, H], [1780, 1000, 170, 64, 95, H], [1120, 340, 320, 80, 105, 0], [505, 1050, 250, 110, 100, H], [1110, 1585, 330, 80, 95, 0]],
    labels: [['Outer platform, 820 mm', 1110, 60, 20], ['Station building, space only', 1120, 340, 130], ['Village, space only', 1780, 900, 120], ['Goods shed, space only', 505, 1050, 125], ['Space for a building', 1110, 1585, 120], ['Siding', 330, 800, 40]],
    tower: [500, 760], crane: [380, 640, H], gauges: [[321, 800, -H]], huts: [[720, 1600, 0], [1500, 1590, 0], [590, 330, 0], [1800, 1290, H], [440, 1330, H]],
    poles: [[1870, 700], [1870, 900], [1870, 1100], [1870, 1300], [1650, 1640], [560, 1640]], cars: [[1682, 760, H, '#b3261e'], [1682, 960, -H, '#d8b21c'], [1682, 1100, H, '#2f6fb0'], [1665, 700, H, '#5b8f5a']],
  },
  a: {
    plat: [[353, 650, 72, 1100, 'Platform']], road: [[1087, 0, 46, 440], [900, 420, 420, 40]],
    houses: [[1000, 320, 140, 66, 90, 0], [1220, 320, 140, 66, 95, 0], [485, 1175, 290, 90, 105, H], [500, 1640, 160, 90, 95, H], [1735, 655, 150, 120, 110, 0]],
    labels: [['Platform, 1,100 mm', 389, 1420, 20], ['Station building, space only', 485, 1175, 130], ['Space for a building', 500, 1640, 120], ['Village, space only', 1110, 320, 120], ['Space for a building', 1735, 655, 130], ['Storage roads', 2045, 1400, 40], ['Sidings', 165, 1720, 40]],
    cross: [1110, 69, 0], tower: [430, 560], crane: [389, 600, H], gauges: [[198, 1560, -H]], huts: [[1700, 1000, H], [1880, 1300, H], [700, 300, 0], [1540, 300, 0], [1200, 1600, 0]],
    poles: [[1920, 700], [1920, 900], [1920, 1100], [1920, 1300], [800, 180], [1450, 180]], cars: [[1102, 200, H, '#b3261e'], [1000, 440, 0, '#d8b21c'], [1250, 440, 0, '#2f6fb0'], [1118, 380, -H, '#5b8f5a']],
  },
};
function rnd(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function buildPlan(k) {
  const plan = layout.plans[k], S = SETS[k], G = group(`Plan ${k.toUpperCase()}`, []), routes = {}; for (const n in plan.routes) routes[n] = new Route(plan.routes[n]);
  const tr = track(plan); G.add(tr);
  const stops = group('Buffer stops', []); G.add(stops);
  for (const s of plan.stops) { const near = Object.values(routes).find(r => Math.hypot(r.p[0][0] - s.x, r.p[0][1] - s.y) < 4 || Math.hypot(r.p.at(-1)[0] - s.x, r.p.at(-1)[1] - s.y) < 4), head = Math.hypot(near.p[0][0] - s.x, near.p[0][1] - s.y) < 4, q = head ? near.p[1] : near.p.at(-2); stops.add(put(buffer(s.buy), s.x, s.y, Math.atan2(s.y - q[1], s.x - q[0]), 2)); }
  const cards = group('White card: not owned or not confirmed', []), scen = group('Scenery', []), own = group('Owned lineside items', []); G.add(cards, scen, own);
  for (const [x, y, w, d, n] of S.plat) { const o = box(w, 17, d, CARD()); o.name = n; o.position.copy(P(x + w / 2, y + d / 2, 8.5)); cards.add(o); }
  for (const [x, y, l, d, h, a] of S.houses) cards.add(put(house(l, d, h, 'Building space'), x, y, a));
  // grass mat, cut around the opening
  const [a, b, c, d] = B.hole, gm = mat('#6d8f45', { roughness: 1 }), e = 6;
  for (const [x0, y0, x1, y1] of [[e, e, B.w - e, b - 4], [e, d + 4, B.w - e, B.d - e], [e, b - 4, a - 4, d + 4], [c + 4, b - 4, B.w - e, d + 4]]) { const o = box(x1 - x0, 1.2, y1 - y0, gm); o.name = 'Grass'; o.castShadow = false; o.position.copy(P((x0 + x1) / 2, (y0 + y1) / 2, .6)); scen.add(o); }
  for (const [x, y, w, d] of S.road) { const o = box(w, 1, d, mat('#77756f')); o.name = 'Road'; o.castShadow = false; o.position.copy(P(x + w / 2, y + d / 2, 1.6)); scen.add(o); }
  if (S.cross) own.add(put(crossing(), ...S.cross)); if (S.mail) own.add(put(mail(), ...S.mail));
  own.add(put(tower(), ...S.tower), put(crane(), ...S.crane)); S.gauges.forEach((q, i) => own.add(put(gauge(i ? '#eee9dc' : '#6b4a33'), ...q)));
  const hc = [['#d9b93a', '#2f6b45'], ['#d9b93a', '#2f6b45'], ['#2b2b2c', '#555'], ['#8a6846', '#5b4630'], ['#8a6846', '#5b4630']]; S.huts.forEach((q, i) => own.add(put(hut(...hc[i]), ...q)));
  S.poles.forEach((q, i) => own.add(put(pole(i === 5 ? 4 : 2), q[0], q[1], q[0] > 1800 || q[0] < 420 ? 0 : H))); S.cars.forEach(q => own.add(put(car(q[3]), q[0], q[1], q[2], 2)));
  // trees: 29 owned, kept off track, buildings and roads, and under the cautious roof reading
  const R = rnd(k.charCodeAt(0) * 971), pts = plan.pieces.flatMap(p => { const r = new Route({ closed: false, pts: p.pts }), o = []; for (let s = 0; s <= r.len; s += 20) o.push(r.at(s)); return o; }), done = [], cols = ['#3f6a35', '#52783a', '#6d8436', '#2f5a3a', '#8a7a3a'], fir = ['#2b5238', '#355f3c'];
  const hits = (x, y, r) => x < r || y < r || x > B.w - r || y > B.d - r || (x > a - r - 10 && x < c + r + 10 && y > b - r - 10 && y < d + r + 10) || pts.some(p => Math.hypot(p[0] - x, p[1] - y) < r + 30)
    || S.plat.some(q => x > q[0] - r && x < q[0] + q[2] + r && y > q[1] - r && y < q[1] + q[3] + r) || S.road.some(q => x > q[0] - r && x < q[0] + q[2] + r && y > q[1] - r && y < q[1] + q[3] + r)
    || S.houses.some(q => { const t = q[5] ? [q[3], q[2]] : [q[2], q[3]]; return Math.abs(x - q[0]) < t[0] / 2 + r + 6 && Math.abs(y - q[1]) < t[1] / 2 + r + 6; }) || own.children.some(o => Math.hypot(o.position.x - x, -o.position.z - y) < r + (o.name.includes('mail') ? 130 : 32)) || done.some(q => Math.hypot(q[0] - x, q[1] - y) < (r + q[2]) * .8);
  for (let n = 0, t = 0; n < 29 && t < 9000; t++) {
    const big = n < 5 ? 165 : n < 14 ? 135 : n < 22 ? 100 : 70, h = big * (.9 + R() * .2), kind = n % 4 === 1, r = h * (kind ? .24 : .37), x = R() * B.w, y = R() * B.d;
    if (hits(x, y, r) || roofAt(x < B.w / 2 ? x - r * .7 : x + r * .7, 'cautious') < h + 25) continue;
    done.push([x, y, r]); scen.add(put(tree(h, kind, (kind ? fir : cols)[Math.floor(R() * (kind ? 2 : 5))]), x, y, R() * 6)); n++;
  }
  G.userData = { routes, trees: done.length, labels: S.labels, buy: plan.pieces.filter(p => p.buy && p.leg === 'main'), track: tr, scen, own, cards }; return G;
}
