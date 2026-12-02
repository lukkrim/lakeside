// Builds the static scene once per grid size: trunk, limbs, roots, twigs, where leaves can
// grow, the swing anchors, fairy-light bulbs and the hanging vines. Returns plain float
// arrays that the renderer uploads as textures; geometry the shader needs goes into G.
import { clamp, lerp, rng, bez } from '../core/utils.js';
import { G } from '../state/grid.js';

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
  function twig(x, y, ang, len, r, depth) {
    const steps = Math.ceil(len * H * 2), ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    for (let s = 0; s <= steps; s++) { const f = s / steps; stamp(lerp(x, ex, f), lerp(y, ey, f), r * (1 - 0.35 * f)); }
    if (depth > 0) for (const sgn of [-1, 1]) twig(ex, ey, ang + sgn * (0.35 + rand() * 0.35), len * (0.5 + rand() * 0.2), r * 0.75, depth - 1);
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
  function cstamp(px, pv, rc) {
    const cx = px * H, cy = pv * H, rr = rc * H;
    for (let y = Math.max(0, Math.floor(cy - rr)); y <= Math.min(H - 1, Math.ceil(cy + rr)); y++)
      for (let x = Math.max(0, Math.floor(cx - rr)); x <= Math.min(W - 1, Math.ceil(cx + rr)); x++) {
        const d = Math.hypot(x + .5 - cx, y + .5 - cy) / rr; if (d >= 1) continue;
        const i = (y * W + x) * 4 + 2; cell[i] = Math.max(cell[i], Math.min(1, (1 - d) * 1.7));
      }
  }
  limbs.forEach((L, li) => { for (let k = 0; k <= 140; k++) { const t = k / 140, [x, y] = bez(L.P, t); if (x < -0.2 || x > R + 0.2) continue; const rc = (0.085 + 0.065 * Math.sin(t * Math.PI)) * (li === 2 ? 0.9 : 1); cstamp(x, y - rc * 0.35, rc); } });
  cstamp(trunkX(0.05), 0.02, 0.2); cstamp(trunkX(0.05) - 0.15, -0.01, 0.17);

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
      const by = bez(L.P, t)[1] + limbR(L, t) * 0.5 + rand() * 0.05;
      let len = 0.05 + 0.33 * Math.pow(rand(), 0.7);
      len = Math.min(len, 0.74 - by);
      if (px > ropeL && px < ropeR) len = Math.min(len, 0.05);
      if (len < 0.025) continue;
      const k = (layer * W + x) * 4;
      col[k] = by * H; col[k + 1] = len * H; col[k + 2] = rand() * 6.283; col[k + 3] = rand() * 0.98;
    }
  });

  return { cell, cell2, col };
}
