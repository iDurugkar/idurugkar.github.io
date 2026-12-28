// Interactive figure: sparse, dense, and shaping rewards on the visitation polytope
// of a 3-state chain MDP. No dependencies. Mount point: <div id="reward-polytope"></div>
//
// MDP: s0 (start) <-> s1 <-> s2 (absorbing goal). Actions: left / right.
// Policy: p = P(right | s0), q = P(right | s1), each a sigmoid of a logit.
// Rewards are on states, r(s); shaping is potential-based, F(s, s') = gamma*Phi(s') - Phi(s).

(function () {
  "use strict";

  // ---------- MDP core ----------
  const sig = x => 1 / (1 + Math.exp(-x));
  const logit = p => Math.log(p / (1 - p));
  const MU = [1, 0, 0];
  const Pmat = (p, q) => [[1 - p, p, 0], [1 - q, 0, q], [0, 0, 1]];
  const matvec = (M, v) => M.map(row => row.reduce((s, m, j) => s + m * v[j], 0));
  const vecmat = (v, M) => [0, 1, 2].map(j => v.reduce((s, vi, i) => s + vi * M[i][j], 0));

  // Solve x (I - gP) = b for row vector x.
  function solveRow(P, g, b) {
    const A = [0, 1, 2].map(i => [0, 1, 2].map(j => (i === j ? 1 : 0) - g * P[j][i]).concat([b[i]]));
    for (let c = 0; c < 3; c++) {
      let piv = c;
      for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      [A[c], A[piv]] = [A[piv], A[c]];
      for (let r = 0; r < 3; r++) if (r !== c) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k];
      }
    }
    return [0, 1, 2].map(i => A[i][3] / A[i][i]);
  }

  // Normalized discounted state visitation d^pi.
  const occupancy = (p, q, g) => solveRow(Pmat(p, q), g, MU).map(x => (1 - g) * x);

  // Objective the learner optimizes: full discounted return (H = Infinity) or H-step truncated return,
  // of r plus potential-based shaping.
  function objective(p, q, o) {
    const P = Pmat(p, q), PPhi = matvec(P, o.Phi);
    const f = o.r.map((ri, s) => ri + o.g * PPhi[s] - o.Phi[s]);
    if (!isFinite(o.H)) {
      const x = solveRow(P, o.g, MU);
      return x.reduce((s, xi, i) => s + xi * f[i], 0);
    }
    let dist = MU.slice(), J = 0, gt = 1;
    for (let t = 0; t < o.H; t++) {
      J += gt * dist.reduce((s, di, i) => s + di * f[i], 0);
      dist = vecmat(dist, P); gt *= o.g;
    }
    return J;
  }

  // Gradient w.r.t. the two logits (central differences; exact enough for a 2-parameter policy).
  function grad(th, o) {
    const e = 1e-5, G = [];
    for (let i = 0; i < 2; i++) {
      const a = th.slice(), b = th.slice(); a[i] += e; b[i] -= e;
      G.push((objective(sig(a[0]), sig(a[1]), o) - objective(sig(b[0]), sig(b[1]), o)) / (2 * e));
    }
    return G;
  }

  if (typeof document === "undefined") {
    if (typeof module !== "undefined") module.exports = { sig, occupancy, objective, grad };
    return;
  }

  const root = document.getElementById("reward-polytope");
  if (!root) return;

  // ---------- state ----------
  const G = 0.9;
  const PRESETS = {
    sparse: { label: "Sparse", r: [0, 0, 1], Phi: [0, 0, 0] },
    dense: { label: "Dense", r: [0, 0.5, 1], Phi: [0, 0, 0] },
    misspec: { label: "Dense (misspecified)", r: [0, 1, 0.3], Phi: [0, 0, 0] },
    shaped: { label: "Sparse + shaping", r: [0, 0, 1], Phi: [0, 5, 10] },
  };
  const S = {
    preset: "sparse", r: [0, 0, 1], Phi: [0, 0, 0],
    learner: "exact", H: 2, speed: 1.3, lr: 1,
    init: [-5, -5], th: [-5, -5], steps: 0, traj: [], running: false,
  };
  const opts = () => ({ g: G, r: S.r, Phi: S.Phi, H: S.learner === "exact" ? Infinity : S.H });
  const MAX_STEPS = 50000;
  const ZERO = 1e-9; // gradients below this are finite-difference noise

  // ---------- DOM ----------
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  root.classList.add("rp");
  root.innerHTML = `
    <div class="rp-controls">
      <div class="rp-row" role="group" aria-label="Reward preset">
        ${Object.entries(PRESETS).map(([k, v]) => `<button type="button" data-preset="${k}">${v.label}</button>`).join("")}
      </div>
      <div class="rp-row">
        <label><input type="radio" name="rp-learner" value="exact" checked> Exact gradient (full horizon)</label>
        <label><input type="radio" name="rp-learner" value="short"> Short horizon, H =
          <input type="range" min="1" max="10" step="1" value="2" data-k="H"> <span data-v="H">2</span></label>
      </div>
      <details class="rp-edit"><summary>Edit reward r(s) and potential &Phi;(s)</summary>
        <div class="rp-grid">
          ${[0, 1, 2].map(i => `<label>r(s${i}) <input type="range" min="-1" max="1" step="0.05" data-k="r${i}"> <span data-v="r${i}"></span></label>`).join("")}
          ${[0, 1, 2].map(i => `<label>&Phi;(s${i}) <input type="range" min="-10" max="10" step="0.5" data-k="Phi${i}"> <span data-v="Phi${i}"></span></label>`).join("")}
        </div>
      </details>
      <div class="rp-row">
        <button type="button" data-act="run">Run</button>
        <button type="button" data-act="reset">Reset</button>
        <label>speed <input type="range" min="0" max="2.7" step="0.1" value="1.3" data-k="speed"></label>
        <span class="rp-status" aria-live="polite"></span>
      </div>
    </div>
    <div class="rp-panels">
      <figure><svg class="rp-a" viewBox="0 0 360 360" role="img" aria-label="Visitation polytope"></svg>
        <figcaption>Visitation space: the set of achievable d<sup>&pi;</sup> (inside the simplex over states). Color: &lang;d, r&rang;. Arrows: how one gradient step moves d.</figcaption></figure>
      <figure><svg class="rp-b" viewBox="0 0 360 360" role="img" aria-label="Policy space"></svg>
        <figcaption>Policy space: p = P(right | s0), q = P(right | s1). Color: the objective the learner sees. Arrows: one gradient step. Click to set the starting policy.</figcaption></figure>
    </div>
    <div class="rp-tip" hidden></div>`;

  const svgA = root.querySelector(".rp-a"), svgB = root.querySelector(".rp-b");
  const tip = root.querySelector(".rp-tip"), status = root.querySelector(".rp-status");
  const runBtn = root.querySelector('[data-act="run"]');

  // ---------- theme ----------
  const RAMP = ["#cde2fb", "#b7d3f6", "#9ec5f4", "#86b6ef", "#6da7ec", "#5598e7", "#3987e5", "#2a78d6", "#256abf", "#1c5cab", "#184f95", "#104281", "#0d366b"];
  const isDark = () => document.documentElement.classList.contains("dark");
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const ink = () => css("--text-0") || (isDark() ? "#ddd" : "#222");
  const muted = () => css("--text-2") || "#888";
  const accent = () => css("--primary-color") || "#ef5350";
  const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const BANDS = 10;
  function bandColor(t) { // t in [0,1] -> banded sequential color; low values recede toward the surface
    const b = Math.min(BANDS - 1, Math.max(0, Math.floor(t * BANDS)));
    const idx = Math.round(b / (BANDS - 1) * (RAMP.length - 1));
    return hexRGB(isDark() ? RAMP[RAMP.length - 1 - idx] : RAMP[idx]);
  }

  // ---------- geometry ----------
  // Panel A: simplex over states, corners s0 bottom-left, s1 bottom-right, s2 top.
  const C = [[30, 290], [330, 290], [180, 40]];
  const toXY = d => [0, 1].map(k => d[0] * C[0][k] + d[1] * C[1][k] + d[2] * C[2][k]);
  function bary(x, y, T) { // barycentric coords of (x,y) in 2D triangle T
    const [[x1, y1], [x2, y2], [x3, y3]] = T;
    const det = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
    const a = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / det;
    const b = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / det;
    return [a, b, 1 - a - b];
  }
  // The polytope's vertices are the deterministic policies (LL and LR coincide: never leave s0).
  const VERT = [[0, 0], [1, 0], [1, 1]].map(([p, q]) => occupancy(p, q, G));
  const VXY = VERT.map(toXY);
  // Panel B: unit square, p right, q up.
  const B0 = [40, 20], BS = 290;
  const pqXY = (p, q) => [B0[0] + p * BS, B0[1] + (1 - q) * BS];
  const xyPQ = (x, y) => [(x - B0[0]) / BS, 1 - (y - B0[1]) / BS];

  function heatImage(w, h, val) { // val(i,j) -> number|null; returns {url, lo, hi}
    const vals = new Float64Array(w * h).fill(NaN);
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = val(i, j);
      if (v === null) continue;
      vals[j * w + i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
    }
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(w, h);
    const span = hi - lo;
    for (let k = 0; k < w * h; k++) {
      if (isNaN(vals[k])) continue;
      const c = bandColor(span > 1e-9 ? (vals[k] - lo) / span : 0.5);
      img.data.set([c[0], c[1], c[2], 255], 4 * k);
    }
    ctx.putImageData(img, 0, 0);
    return { url: cv.toDataURL(), lo, hi, flat: span <= 1e-9 * Math.max(1, Math.abs(hi)) };
  }

  function arrow(g, x, y, dx, dy, color, width = 1.2, halo = true) {
    const L = Math.hypot(dx, dy);
    if (halo && L >= 6) arrow(g, x, y, dx, dy, css("--bg-0") || (isDark() ? "#121212" : "#fff"), width + 1.6, false);
    if (L < 1.5) { el("circle", { cx: x, cy: y, r: 0.9, fill: color }, g); return; }
    const ux = dx / L, uy = dy / L, hx = x + dx, hy = y + dy, a = Math.min(4, L * 0.45);
    el("path", {
      d: `M${x},${y}L${hx},${hy}M${hx - a * ux + a * 0.6 * uy},${hy - a * uy - a * 0.6 * ux}L${hx},${hy}L${hx - a * ux - a * 0.6 * uy},${hy - a * uy + a * 0.6 * ux}`,
      stroke: color, "stroke-width": width, fill: "none", "stroke-linecap": "round",
    }, g);
  }
  const text = (g, x, y, s, attrs = {}) => { const t = el("text", Object.assign({ x, y, fill: ink(), "font-size": 12 }, attrs), g); t.textContent = s; return t; };
  const fmt = v => Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);

  function colorbar(g, x, y, w, lo, hi, flat, label) {
    if (flat) { text(g, x, y + 8, `constant (${fmt(lo)})`, { "font-size": 11, fill: muted() }); return; }
    for (let b = 0; b < BANDS; b++) {
      const c = bandColor((b + 0.5) / BANDS);
      el("rect", { x: x + b * w / BANDS, y, width: w / BANDS, height: 8, fill: `rgb(${c})` }, g);
    }
    text(g, x - 4, y + 8, fmt(lo), { "text-anchor": "end", "font-size": 10, fill: muted() });
    text(g, x + w + 4, y + 8, fmt(hi), { "font-size": 10, fill: muted() });
    text(g, x + w / 2, y - 3, label, { "text-anchor": "middle", "font-size": 10, fill: muted() });
  }

  // Quiver: grid of policies; velocity of one gradient step in (A) visitation space, (B) policy space.
  const QGRID = [0.03, 0.15, 0.3, 0.5, 0.7, 0.85, 0.97];
  function quiver() {
    const o = opts(), out = [];
    for (const p0 of QGRID) for (const q0 of QGRID) {
      let p = p0, q = q0;
      const th = [logit(p), logit(q)], Gr = grad(th, o).map(x => Math.abs(x) < ZERO ? 0 : x), e = 1e-4;
      const p2 = sig(th[0] + e * Gr[0]), q2 = sig(th[1] + e * Gr[1]);
      p = sig(th[0]); q = sig(th[1]); // same rounding as p2, q2, so a zero gradient gives exactly zero velocity
      const d = occupancy(p, q, G), d2 = occupancy(p2, q2, G);
      const a0 = toXY(d), a1 = toXY(d2), b0 = pqXY(p, q), b1 = pqXY(p2, q2);
      out.push({ a: [a0, [(a1[0] - a0[0]) / e, (a1[1] - a0[1]) / e]], b: [b0, [(b1[0] - b0[0]) / e, (b1[1] - b0[1]) / e]] });
    }
    return out;
  }

  // ---------- static layers (redrawn when reward / learner / theme changes) ----------
  let trajA, trajB;
  function drawStatic() {
    svgA.innerHTML = ""; svgB.innerHTML = "";
    const o = opts();

    // Panel A: simplex, polytope colored by <d, r> (shaping adds the same constant to every policy, so it is omitted).
    const W = 360, Hh = 360, R = 2;
    const heatA = heatImage(W * R, Hh * R, (i, j) => {
      const [a, b, c] = bary((i + 0.5) / R, (j + 0.5) / R, C);
      if (a < 0 || b < 0 || c < 0) return null;
      const d = [a, b, c], w = bary(...toXY(d), VXY);
      if (w[0] < -1e-9 || w[1] < -1e-9 || w[2] < -1e-9) return null;
      return d.reduce((s, di, k) => s + di * S.r[k], 0) / (1 - G);
    });
    el("polygon", { points: C.map(c => c.join(",")).join(" "), fill: "none", stroke: muted(), "stroke-width": 1, "stroke-dasharray": "3 3" }, svgA);
    el("image", { href: heatA.url, x: 0, y: 0, width: W, height: Hh, preserveAspectRatio: "none" }, svgA);
    el("polygon", { points: VXY.map(c => c.join(",")).join(" "), fill: "none", stroke: ink(), "stroke-width": 1.2 }, svgA);
    text(svgA, C[0][0] - 4, C[0][1] + 16, "s0 (start)", { "text-anchor": "start" });
    text(svgA, C[0][0] - 4, C[0][1] + 29, "= always left", { "font-size": 10, fill: muted() });
    text(svgA, C[1][0] + 4, C[1][1] + 16, "s1", { "text-anchor": "end" });
    text(svgA, C[2][0], C[2][1] - 10, "s2 (goal)", { "text-anchor": "middle" });
    VXY.forEach(v => el("circle", { cx: v[0], cy: v[1], r: 2.5, fill: ink() }, svgA));
    text(svgA, VXY[1][0], VXY[1][1] + 16, "right at s0 only", { "font-size": 10, fill: muted(), "text-anchor": "middle" });
    text(svgA, VXY[2][0] + 8, VXY[2][1] + 4, "always right", { "font-size": 10, fill: muted() });
    // reward direction projected onto the simplex plane
    const rbar = (S.r[0] + S.r[1] + S.r[2]) / 3, rc = S.r.map(x => x - rbar);
    const dir = [0, 1].map(k => rc[0] * C[0][k] + rc[1] * C[1][k] + rc[2] * C[2][k]);
    const dl = Math.hypot(...dir);
    if (dl > 1e-9) {
      const cx = 300, cy = 90;
      arrow(svgA, cx - 22 * dir[0] / dl, cy - 22 * dir[1] / dl, 44 * dir[0] / dl, 44 * dir[1] / dl, ink(), 2);
      text(svgA, cx, cy + 34, "direction of r", { "text-anchor": "middle", "font-size": 10, fill: muted() });
    }
    colorbar(svgA, 210, 340, 100, heatA.lo, heatA.hi, heatA.flat, "");
    text(svgA, 175, 348, "⟨d, r⟩/(1−γ)", { "text-anchor": "end", "font-size": 10, fill: muted() });

    // Panel B: policy square colored by the learner's objective.
    const N = 160;
    const heatB = heatImage(N, N, (i, j) => objective((i + 0.5) / N, 1 - (j + 0.5) / N, o));
    el("image", { href: heatB.url, x: B0[0], y: B0[1], width: BS, height: BS, preserveAspectRatio: "none" }, svgB);
    el("rect", { x: B0[0], y: B0[1], width: BS, height: BS, fill: "none", stroke: ink(), "stroke-width": 1 }, svgB);
    for (const v of [0, 0.5, 1]) {
      text(svgB, pqXY(v, 0)[0], B0[1] + BS + 13, v, { "text-anchor": "middle", "font-size": 10, fill: muted() });
      text(svgB, B0[0] - 5, pqXY(0, v)[1] + 3, v, { "text-anchor": "end", "font-size": 10, fill: muted() });
    }
    text(svgB, B0[0] + BS / 2, B0[1] + BS + 26, "p = P(right | s0)", { "text-anchor": "middle", "font-size": 11 });
    text(svgB, 12, B0[1] + BS / 2, "q = P(right | s1)", { "text-anchor": "middle", "font-size": 11, transform: `rotate(-90 12 ${B0[1] + BS / 2})` });
    const lab = S.learner === "exact" ? "J(π)" : `J_H(π), H = ${S.H}`;
    colorbar(svgB, 210, 340, 100, heatB.lo, heatB.hi, heatB.flat, "");
    text(svgB, heatB.flat ? 205 : 175, 348, lab, { "text-anchor": "end", "font-size": 10, fill: muted() });

    // Quivers, each normalized by its own largest arrow (so length = relative speed).
    const Q = quiver();
    const mA = Math.max(...Q.map(z => Math.hypot(...z.a[1]))), mB = Math.max(...Q.map(z => Math.hypot(...z.b[1])));
    const gA = el("g", {}, svgA), gB = el("g", {}, svgB);
    for (const z of Q) {
      if (mA > ZERO) arrow(gA, z.a[0][0], z.a[0][1], 22 * z.a[1][0] / mA, 22 * z.a[1][1] / mA, ink());
      if (mB > ZERO) arrow(gB, z.b[0][0], z.b[0][1], 30 * z.b[1][0] / mB, 30 * z.b[1][1] / mB, ink());
    }
    if (mB <= ZERO) text(svgB, B0[0] + BS / 2, B0[1] + BS / 2, "zero gradient everywhere", { "text-anchor": "middle", "font-size": 13 });

    trajA = el("g", {}, svgA); trajB = el("g", {}, svgB);
    drawTraj();
  }

  // ---------- trajectory ----------
  function drawTraj() {
    trajA.innerHTML = ""; trajB.innerHTML = "";
    const pts = S.traj, stride = Math.max(1, Math.floor(pts.length / 400));
    const sub = pts.filter((_, i) => i % stride === 0 || i === pts.length - 1);
    const pA = sub.map(([p, q]) => toXY(occupancy(p, q, G)).join(",")).join(" ");
    const pB = sub.map(([p, q]) => pqXY(p, q).join(",")).join(" ");
    const sty = { fill: "none", stroke: accent(), "stroke-width": 2, "stroke-linejoin": "round" };
    el("polyline", Object.assign({ points: pA }, sty), trajA);
    el("polyline", Object.assign({ points: pB }, sty), trajB);
    const [p, q] = [sig(S.th[0]), sig(S.th[1])];
    const surf = css("--bg-0") || (isDark() ? "#121212" : "#fff");
    for (const [g, xy] of [[trajA, toXY(occupancy(p, q, G))], [trajB, pqXY(p, q)]])
      el("circle", { cx: xy[0], cy: xy[1], r: 4.5, fill: accent(), stroke: surf, "stroke-width": 2 }, g);
    const Jtrue = objective(p, q, { g: G, r: S.r, Phi: [0, 0, 0], H: Infinity });
    status.textContent = `step ${S.steps}  ·  p = ${p.toFixed(3)}, q = ${q.toFixed(3)}  ·  J(π) under r = ${fmt(Jtrue)}`;
  }

  function reset() {
    S.th = S.init.slice(); S.steps = 0; S.converged = false; S.traj = [[sig(S.th[0]), sig(S.th[1])]];
    stop(); drawTraj();
  }
  function stop() { S.running = false; runBtn.textContent = "Run"; }
  function frame() {
    if (!S.running) return;
    const o = opts(), n = Math.round(Math.pow(10, S.speed));
    for (let k = 0; k < n && S.steps < MAX_STEPS; k++) {
      const Gr = grad(S.th, o);
      if (Math.hypot(...Gr) < ZERO) { S.converged = true; break; }
      S.th = [S.th[0] + S.lr * Gr[0], S.th[1] + S.lr * Gr[1]].map(x => Math.max(-12, Math.min(12, x)));
      S.steps++; S.traj.push([sig(S.th[0]), sig(S.th[1])]);
    }
    drawTraj();
    if (S.steps >= MAX_STEPS || S.converged) { stop(); if (S.converged) status.textContent += "  ·  gradient is zero"; return; }
    requestAnimationFrame(frame);
  }

  // ---------- controls ----------
  function syncInputs() {
    root.querySelectorAll("[data-preset]").forEach(b => b.setAttribute("aria-pressed", b.dataset.preset === S.preset));
    [0, 1, 2].forEach(i => {
      root.querySelector(`[data-k="r${i}"]`).value = S.r[i]; root.querySelector(`[data-v="r${i}"]`).textContent = S.r[i].toFixed(2);
      root.querySelector(`[data-k="Phi${i}"]`).value = S.Phi[i]; root.querySelector(`[data-v="Phi${i}"]`).textContent = S.Phi[i].toFixed(1);
    });
  }
  function changed() { syncInputs(); drawStatic(); reset(); }

  root.querySelectorAll("[data-preset]").forEach(b => b.addEventListener("click", () => {
    const P = PRESETS[b.dataset.preset];
    S.preset = b.dataset.preset; S.r = P.r.slice(); S.Phi = P.Phi.slice(); changed();
  }));
  root.querySelectorAll('input[name="rp-learner"]').forEach(r => r.addEventListener("change", () => { S.learner = r.value; changed(); }));
  root.querySelectorAll("input[type=range]").forEach(inp => inp.addEventListener("input", () => {
    const k = inp.dataset.k, v = parseFloat(inp.value);
    if (k === "speed") { S.speed = v; return; }
    if (k === "H") { S.H = v; root.querySelector('[data-v="H"]').textContent = v; if (S.learner === "short") changed(); return; }
    const m = k.match(/^(r|Phi)(\d)$/);
    S[m[1]][+m[2]] = v; S.preset = null; changed();
  }));
  runBtn.addEventListener("click", () => {
    if (S.running) { stop(); return; }
    S.running = true; runBtn.textContent = "Pause"; requestAnimationFrame(frame);
  });
  root.querySelector('[data-act="reset"]').addEventListener("click", reset);

  // Click in policy space sets the starting policy.
  const svgPoint = (svg, ev) => { const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
  const clamp = p => Math.min(0.9995, Math.max(0.0005, p));
  svgB.addEventListener("click", ev => {
    const { x, y } = svgPoint(svgB, ev), [p, q] = xyPQ(x, y);
    if (p < 0 || p > 1 || q < 0 || q > 1) return;
    S.init = [logit(clamp(p)), logit(clamp(q))]; reset();
  });

  // Hover tooltips.
  function showTip(ev, html) {
    tip.innerHTML = html; tip.hidden = false;
    const r = root.getBoundingClientRect();
    tip.style.left = `${ev.clientX - r.left + 12}px`; tip.style.top = `${ev.clientY - r.top + 12}px`;
  }
  svgB.addEventListener("mousemove", ev => {
    const { x, y } = svgPoint(svgB, ev), [p, q] = xyPQ(x, y);
    if (p < 0 || p > 1 || q < 0 || q > 1) { tip.hidden = true; return; }
    const d = occupancy(p, q, G);
    showTip(ev, `p = ${p.toFixed(2)}, q = ${q.toFixed(2)}<br>objective = ${fmt(objective(p, q, opts()))}<br>d = (${d.map(x => x.toFixed(2)).join(", ")})`);
  });
  svgA.addEventListener("mousemove", ev => {
    const { x, y } = svgPoint(svgA, ev), w = bary(x, y, VXY);
    if (Math.min(...w) < 0) { tip.hidden = true; return; }
    const d = bary(x, y, C);
    showTip(ev, `d = (${d.map(v => v.toFixed(2)).join(", ")})<br>⟨d, r⟩/(1−γ) = ${fmt(d.reduce((s, di, k) => s + di * S.r[k], 0) / (1 - G))}`);
  });
  [svgA, svgB].forEach(s => s.addEventListener("mouseleave", () => { tip.hidden = true; }));

  // Re-render on theme toggle.
  new MutationObserver(() => drawStatic()).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  changed();
})();
