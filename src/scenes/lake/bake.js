// Builds the static scene once per grid size: trunk, limbs, roots, twigs, where leaves can
// grow (and how far each cell is from wood), the swing anchors, fairy-light bulbs and the
// hanging vines. Returns plain float
// arrays that the renderer uploads as textures; geometry the shader needs goes into G.
import { clamp, lerp, rng, bez } from '../../core/utils.js';
import { G } from '../../state/grid.js';

export function bakeScene() {
  const { W, H, R } = G, N = W * H;
  const cell = new Float32Array(N * 4), cell2 = new Float32Array(N * 4), col = new Float32Array(W * 2 * 4);
  const rand = rng(20261202);
  const tx = G.tx = Math.max(R - 0.22, R * 0.86);
  const ts = clamp(0.5 + R * 0.3, 0.62, 1); // slimmer trunk on portrait screens
  const S = tx + 0.15;
  const trunkX = v => tx - (0.88 - v) * 0.07;

  // stamp a soft disc of wood (units: H-normalised)
  function stamp(px, pv, r) {
    const cx = px * H, cy = pv * H, rr = Math.max(r * H, 0.45);
    const x0 = Math.max(0, Math.floor(cx - rr - 1)), x1 = Math.min(W - 1, Math.ceil(cx + rr + 1));
    const y0 = Math.max(0, Math.floor(cy - rr - 1)), y1 = Math.min(H - 1, Math.ceil(cy + rr + 1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + .5 - cx, dy = y + .5 - cy, d = Math.sqrt(dx * dx + dy * dy);
      const cov = clamp(rr - d + 0.6, 0, 1); if (cov <= 0) continue;
      const i = (y * W + x) * 4;
      if (cov >= cell[i] && cell[i + 3] < 0.5) { cell[i] = cov; cell[i + 1] = clamp(0.5 + 0.5 * dx / rr, 0, 1); cell2[i + 3] = clamp(0.5 + 0.5 * dy / rr, 0, 1); }
    }
  }
  // trunk
  for (let y = 0; y < H; y++) {
    const v = (y + .5) / H;
    const cx = trunkX(v);
    const hw = (0.044 + 0.006 * Math.sin(v * 9 + 2) + (v > 0.66 ? (v - 0.66) * (v - 0.66) * 1.4 : 0) + (v < 0.22 ? (0.22 - v) * 0.06 : 0)) * ts;
    const L = cx - hw, Rr = cx + hw;
    for (let x = Math.max(0, Math.floor(L * H) - 1); x <= Math.min(W - 1, Math.ceil(Rr * H) + 1); x++) {
      const px = (x + .5) / H;
      const base = 0.875 + 0.014 * Math.sin(px * 90) + 0.01 * Math.sin(px * 37);
      if (v > base) continue;
      const cov = clamp(Math.min(px - L, Rr - px) * H + 0.5, 0, 1); if (cov <= 0) continue;
      const rel = clamp((px - L) / (Rr - L), 0, 1), i = (y * W + x) * 4;
      cell[i] = Math.max(cell[i], cov); cell[i + 1] = rel; cell2[i + 3] = 0.5; cell[i + 3] = 1; // round trunk: faces left..right
    }
  }
  const limbs = [
    { P: [[trunkX(0.34), 0.34], [tx - 0.22 * S, 0.10], [tx - 0.58 * S, 0.06], [tx - 1.05 * S, 0.27]], r0: 0.03, r1: 0.009 },
    { P: [[trunkX(0.18), 0.18], [tx - 0.28 * S, -0.02], [tx - 0.75 * S, -0.05], [tx - 1.25 * S, 0.08]], r0: 0.028, r1: 0.008 },
    { P: [[trunkX(0.14), 0.14], [tx + 0.08, 0.05], [tx + 0.2, 0.0], [tx + 0.42, -0.05]], r0: 0.026, r1: 0.012 },
  ];
  G.limbs = limbs;
  const limbR = (L, t) => lerp(L.r0, L.r1, Math.pow(t, 0.8));
  for (const L of limbs) for (let k = 0; k <= 700; k++) { const t = k / 700, [x, y] = bez(L.P, t); if (x < -0.1 || x > R + 0.1) continue; stamp(x, y, limbR(L, t)); }
  // roots
  for (let k = 0; k < 7; k++) {
    const side = k % 2 ? 1 : -1, sx = trunkX(0.84) + side * (0.02 + rand() * 0.03), sy = 0.83 + rand() * 0.02;
    const ex = sx + side * (0.06 + rand() * 0.08), ey = 0.875 + rand() * 0.03;
    for (let s = 0; s <= 40; s++) { const f = s / 40; stamp(lerp(sx, ex, f), lerp(sy, ey, f * f), lerp(0.014, 0.004, f)); }
  }
  // twigs (show in winter, mostly hidden by leaves otherwise)
  const tips = []; // twig ends: small leaf sprays grow here
  function twig(x, y, ang, len, r, depth, up = Math.sin(ang) < 0) {
    if (depth === 0 && up) tips.push([x + Math.cos(ang) * len, y + Math.sin(ang) * len]);
    const steps = Math.ceil(len * H * 2), ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    for (let s = 0; s <= steps; s++) { const f = s / steps; stamp(lerp(x, ex, f), lerp(y, ey, f), r * (1 - 0.35 * f)); }
    if (depth > 0) for (const sgn of [-1, 1]) twig(ex, ey, ang + sgn * (0.35 + rand() * 0.35), len * (0.5 + rand() * 0.2), r * 0.75, depth - 1, up);
  }
  limbs.forEach((L, li) => {
    const n = li === 2 ? 6 : 16;
    for (let c = 0; c < n; c++) {
      const t = 0.08 + 0.88 * rand(), [bx, by] = bez(L.P, t), up = rand() < 0.75;
      const ang = up ? -Math.PI / 2 + (rand() - 0.5) * 1.6 : Math.PI / 2 + (rand() - 0.5) * 1.1;
      twig(bx, by, ang, 0.04 + 0.09 * rand(), 0.0055, 2);
    }
  });
  // snow-catching top edges
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; if (cell[i] < 0.5) continue;
    if (y === 0 || cell[i - W * 4] < 0.3) cell2[i + 2] = 1;
  }
  // canopy potential
  const crand = rng(4242);
  function cstamp(px, pv, rc, w, sq = 1) {
    const cx = px * H, cy = pv * H, rr = rc * H, ry = rr * sq;
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(H - 1, Math.ceil(cy + ry)); y++)
      for (let x = Math.max(0, Math.floor(cx - rr)); x <= Math.min(W - 1, Math.ceil(cx + rr)); x++) {
        const d = Math.hypot((x + .5 - cx) / rr, (y + .5 - cy) / ry); if (d >= 1) continue;
        const i = (y * W + x) * 4 + 2, v = Math.min(1, (1 - d) * 1.5 * (w ?? 1)); cell[i] = 1 - (1 - cell[i]) * (1 - v); // overlapping clusters blend into one mass
      }
  }
  // one leaf cluster = a few overlapping, slightly flattened blobs, so none comes out as a ball
  function cluster(px, pv, rc, w) {
    const n = 3 + Math.floor(crand() * 3);
    for (let k = 0; k < n; k++) {
      const a = crand() * Math.PI * 2, o = rc * (0.25 + 0.45 * crand());
      cstamp(px + Math.cos(a) * o, pv + Math.sin(a) * o * 0.6, rc * (0.45 + 0.35 * crand()), w, 0.65 + 0.25 * crand());
    }
  }
  // Leaves grow as separate clusters, not as a tube around each limb: most sit on top of the
  // branch, they get smaller and sparser towards the trunk (the shaded inner crown is mostly
  // bare wood), and small sprays sit at the twig tips. The union of many uneven discs gives a
  // ragged, scalloped outline instead of smooth edges and rounded ends. Own seed, so the
  // layout is identical at every detail level.
  limbs.forEach((L, li) => {
    const n = li === 2 ? 75 : 150;
    for (let c = 0; c < n; c++) {
      const t = 0.06 + 0.94 * Math.pow(crand(), 0.75);
      const [x, y] = bez(L.P, t), [x2, y2] = bez(L.P, Math.min(1, t + 0.01));
      let nx = y - y2, ny = x2 - x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      if (ny > 0) { nx = -nx; ny = -ny; } // normal pointing up
      const outer = clamp((t - 0.08) / 0.3, 0, 1);
      const size = (0.06 + 0.07 * crand()) * (0.4 + 0.6 * outer) * (0.8 + 0.35 * Math.sin(t * Math.PI)) * (li === 2 ? 0.9 : 1);
      const up = (crand() * 1.3 - 0.2) * size, along = (crand() - 0.5) * 0.04;
      if (crand() > 0.3 + 0.7 * outer) continue; // gaps near the trunk
      cluster(x + nx * up + along, y + ny * up, size * 1.2, 0.8 + 0.45 * crand());
    }
  });
  for (const [x, y] of tips) if (crand() < 0.8) cluster(x + (crand() - 0.5) * 0.02, y - 0.01, 0.045 + 0.03 * crand(), 0.8);
  // the crown above the trunk: a loose heap of clusters rather than one big disc
  for (let c = 0; c < 60; c++) {
    const a = crand() * Math.PI * 2, rr = Math.sqrt(crand());
    const cx = trunkX(0.05) - 0.06 + Math.cos(a) * rr * 0.26, cy = 0.0 + Math.sin(a) * rr * 0.13;
    cluster(cx, cy, 0.09 + 0.07 * crand(), 0.85 + 0.45 * crand());
  }

  // fine raggedness: value noise in screen units, the same at every detail level
  const hn = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
  const vnoise = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hn(ix, iy), hn(ix + 1, iy), ux), lerp(hn(ix, iy + 1), hn(ix + 1, iy + 1), ux), uy); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4 + 2; if (cell[i] <= 0) continue;
    const u = (x + .5) / H, v = (y + .5) / H;
    const n = 0.6 * vnoise(u * 22, v * 26) + 0.4 * vnoise(u * 55 + 7, v * 60 + 3);
    cell[i] *= 0.72 + 0.52 * n;
  }

  // swing placement on the low limb
  const low = limbs[0];
  const spacing = Math.min(0.16, R * 0.26);
  const pc = Math.min(R * 0.5, trunkX(0.15) - 0.05 * ts - 0.06 - spacing / 2);
  function tAtX(xt) { let a = 0.02, b = 0.98; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (bez(low.P, m)[0] > xt) a = m; else b = m; } return (a + b) / 2; }
  const ta = tAtX(pc - spacing / 2), tb = tAtX(pc + spacing / 2);
  const A = bez(low.P, ta), B = bez(low.P, tb);
  A[1] += limbR(low, ta) * 0.6; B[1] += limbR(low, tb) * 0.6;
  const pivot = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], seatV = 0.70;
  G.swing = { A, B, pivot, L: seatV - pivot[1], half: spacing / 2, vw: seatV + 0.13 };

  // fairy lights draped along the low limb
  let bid = 0; const anchors = [];
  for (let t = 0.1; t <= 0.92; t += 0.075) { const [x, y] = bez(low.P, t); anchors.push([x, y + limbR(low, t) * 0.8]); }
  for (let a = 0; a < anchors.length - 1; a++) {
    const [x0, y0] = anchors[a], [x1, y1] = anchors[a + 1];
    for (let j = 0; j < 5; j++) {
      const f = (j + 0.5) / 5, bx = lerp(x0, x1, f) * H, by = (lerp(y0, y1, f) + 0.03 * 4 * f * (1 - f)) * H;
      const xi = Math.floor(bx), yi = Math.floor(by); if (xi < 0 || yi < 0 || xi >= W || yi >= H) continue;
      bid++; cell2[(yi * W + xi) * 4] = bid;
      for (let yy = yi - 3; yy <= yi + 3; yy++) for (let xx = xi - 3; xx <= xi + 3; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const d = Math.hypot(xx - xi, yy - yi) / 3.2; if (d >= 1) continue;
        const k = (yy * W + xx) * 4 + 1; cell2[k] = Math.max(cell2[k], (1 - d) * (1 - d));
      }
    }
  }

  // hanging vines: two layers, one per limb, anchored per column
  for (let i = 0; i < W * 2; i++) col[i * 4 + 3] = 9;
  const ropeL = Math.min(A[0], B[0]) - 0.03, ropeR = Math.max(A[0], B[0]) + 0.03;
  [0, 1].forEach(layer => {
    const L = limbs[layer], base = layer === 0 ? 0.085 : 0.05;
    for (let x = 0; x < W; x++) {
      const px = (x + .5) / H;
      // vines hang in clumps rather than an even curtain
      const clump = clamp(0.5 + 0.5 * (Math.sin(px * 7.3 + layer * 2.1) * 0.6 + Math.sin(px * 17.9 + 1 + layer) * 0.4), 0, 1);
      const prob = base * Math.pow(clump, 2.2) * 2.6;
      let a = 0.02, b = 0.99; const xs0 = bez(L.P, a)[0], xs1 = bez(L.P, b)[0];
      if (px > xs0 || px < xs1) continue;
      for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (bez(L.P, m)[0] > px) a = m; else b = m; }
      const t = (a + b) / 2; if (t < 0.08) continue;
      if (rand() > prob) continue;
      // start inside the branch (centre to just above its underside) so no vine floats free when bare
      const by = bez(L.P, t)[1] + limbR(L, t) * (0.1 + 0.5 * rand());
      let len = 0.06 + 0.35 * Math.pow(rand(), 0.7);
      len = Math.min(len, 0.74 - by);
      if (px > ropeL && px < ropeR) len = Math.min(len, 0.05);
      if (len < 0.025) continue;
      const k = (layer * W + x) * 4;
      col[k] = by * H; col[k + 1] = len * H; col[k + 2] = rand() * 6.283; col[k + 3] = rand() * 0.98;
    }
  });

  // how far each cell is from the nearest wood (trunk, limbs, twigs), in screen units, so the
  // last leaves of autumn can stay on the twigs instead of hanging in the air (tree.glsl.js)
  const wood = new Float32Array(N), BIG = 1e9, D = Math.SQRT2;
  for (let i = 0; i < N; i++) wood[i] = cell[i * 4] > 0.3 ? 0 : BIG;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {  // two-pass chamfer distance
    const i = y * W + x; let d = wood[i];
    if (x > 0) d = Math.min(d, wood[i - 1] + 1);
    if (y > 0) { d = Math.min(d, wood[i - W] + 1); if (x > 0) d = Math.min(d, wood[i - W - 1] + D); if (x < W - 1) d = Math.min(d, wood[i - W + 1] + D); }
    wood[i] = d;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; let d = wood[i];
    if (x < W - 1) d = Math.min(d, wood[i + 1] + 1);
    if (y < H - 1) { d = Math.min(d, wood[i + W] + 1); if (x < W - 1) d = Math.min(d, wood[i + W + 1] + D); if (x > 0) d = Math.min(d, wood[i + W - 1] + D); }
    wood[i] = d;
  }
  for (let i = 0; i < N; i++) wood[i] = Math.min(wood[i], H) / H;

  return { cell, cell2, col, wood };
}
