"use strict";
// ===== Huset på tomta (v25): detaljert og mest mulig likt virkeligheten =====
// Brukes på alle mulighetsstudier, for byggene som står på tomta:
// 1) egne laserdata i 0,25 m oppløsning (DOM og DTM fra hoydedata.no) rundt husene
// 2) takform tilpasset på de fine dataene (saltak, valm, pult, L/T-hus)
// 3) takutstikk: FKB-omrisset er takkanten, veggene trekkes inn under taket
// 4) takplate med vindski/sternbord, grunnmur på skrått terreng
// 5) piper og arker funnet i laserdata (det som stikker opp av takflaten)
// 6) takfarge fra flyfotoet, kledning og takstein som tekstur

const HUS = { res: 0.25, th: 0.22 };
const H_store = {
  get(k, d) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || "null");
      return v == null ? d : v;
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  },
};
const H_DEF = { ov: 0.5, wall: "#efece5", clad: "ligg", roof: "foto" };
const H_COL = { hvit: "#efece5", lysgrå: "#c9cbc6", grå: "#8f9390", antrasitt: "#45484a", svart: "#2a2b2c", rød: "#8e2f25", okergul: "#d2a24c", brun: "#6b4a32", grønn: "#5d6b52" };
const H_ROOF = { foto: "Fra flyfoto", svart: "#2b2c2e", grå: "#5f6264", rød: "#8a3b2b", brun: "#5a4334", grønn: "#4f6248" };
const H_key = () => "ms_hus_" + studyKey();
function H_set() {
  D._husSet = D._husSet || { ...H_DEF, ...H_store.get(H_key(), {}) };
  return D._husSet;
}
function H_own(b) {
  if (!D || !D.plot || !b || !b.g) return !1;
  if (b.on) return !0;
  const a = b.area || Geo.area(b.g);
  return a > 6 && Geo.area(Geo.inter(b.g, Geo.buffer(D.plot, 1.5) || D.plot)) > 0.4 * a;
}

// ---------- høyoppløselige laserdata rundt husene på tomta ----------
async function H_load() {
  if (!D || !D.F || !D.F.bygg || D._hr !== undefined) return D._hr;
  const own = D.F.bygg.filter(H_own);
  if (!own.length) return null;
  D._hr = null;
  const P = own.flatMap((b) => P2(b.g).flat(2)),
    pad = 6,
    x0 = Math.floor(Math.min(...P.map((p) => p[0])) - pad),
    x1 = Math.ceil(Math.max(...P.map((p) => p[0])) + pad),
    y0 = Math.floor(Math.min(...P.map((p) => p[1])) - pad),
    y1 = Math.ceil(Math.max(...P.map((p) => p[1])) + pad);
  if ((x1 - x0) * (y1 - y0) > 300 * 300) return null;
  const res = HUS.res,
    W = Math.round((x1 - x0) / res),
    H = Math.round((y1 - y0) / res),
    u = (s) =>
      `https://hoydedata.no/arcgis/rest/services/${s}/ImageServer/exportImage?` +
      new URLSearchParams({ bbox: [x0 + O[0], y0 + O[1], x1 + O[0], y1 + O[1]].join(","), bboxSR: 25833, imageSR: 25833, size: W + "," + H, format: "bsq", pixelType: "F32", noData: "-9999", interpolation: "RSP_BilinearInterpolation", f: "image" }),
    parse = (b) => {
      if (!b || b.length < W * H * 4) return null;
      const f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + W * H * 4));
      let n = 0;
      for (let i = 0; i < f.length; i++) f[i] > -500 && f[i] < 3e3 ? n++ : (f[i] = NaN);
      return n > 0.5 * f.length ? f : null;
    };
  try {
    const [dom, dtm] = await Promise.all([NET.get(u("DOM"), { type: "bin", timeout: 60 }), NET.get(u("DTM"), { type: "bin", timeout: 60 })]);
    const s = parse(dom), z = parse(dtm);
    if (!s || !z) return null;
    D._hr = { x0, y1, res, W, H, s, z };
  } catch (e) {
    D._hr = null;
  }
  return D._hr;
}
function H_at(G, x, y, arr) {
  const a = (x - G.x0) / G.res - 0.5,
    b = (G.y1 - y) / G.res - 0.5,
    i = Math.floor(a),
    j = Math.floor(b);
  if (i < 0 || j < 0 || i >= G.W - 1 || j >= G.H - 1) return NaN;
  const u = a - i, v = b - j, W = G.W,
    q = [arr[j * W + i], arr[j * W + i + 1], arr[(j + 1) * W + i], arr[(j + 1) * W + i + 1]],
    w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
  let s = 0, t = 0;
  q.forEach((z, k) => z == z && ((s += z * w[k]), (t += w[k])));
  return t > 0 ? s / t : NaN;
}

// ---------- geometri-hjelpere ----------
const H_area = (R) => {
  let a = 0;
  for (let i = 0; i < R.length; i++) {
    const p = R[i], q = R[(i + 1) % R.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};
function H_ccw(R) {
  return H_area(R) < 0 ? R.slice().reverse() : R;
}
function H_roofFn(V, tris) {
  const T = tris.map((t) => [V[t[0]], V[t[1]], V[t[2]]]);
  const bb = T.map((t) => [Math.min(t[0][0], t[1][0], t[2][0]), Math.min(t[0][1], t[1][1], t[2][1]), Math.max(t[0][0], t[1][0], t[2][0]), Math.max(t[0][1], t[1][1], t[2][1])]);
  return (x, y) => {
    let best = -1 / 0, near = null, nd = 1 / 0;
    for (let k = 0; k < T.length; k++) {
      const [a, b, c] = T[k], B = bb[k];
      if (x < B[0] - 0.02 || x > B[2] + 0.02 || y < B[1] - 0.02 || y > B[3] + 0.02) continue;
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d,
        l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d,
        l3 = 1 - l1 - l2;
      if (l1 >= -1e-3 && l2 >= -1e-3 && l3 >= -1e-3) best = Math.max(best, l1 * a[2] + l2 * b[2] + l3 * c[2]);
    }
    if (best > -1 / 0) return best;
    // utenfor alle trekanter: nærmeste hjørne
    T.forEach((t) => t.forEach((p) => {
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      d < nd && ((nd = d), (near = p[2]));
    }));
    return near;
  };
}
// tett punkter langs en ring og behold bare knekkpunktene i høyden
function H_dense(R, zf, step = 0.25) {
  const out = [];
  for (let i = 0; i < R.length; i++) {
    const a = R[i], b = R[(i + 1) % R.length], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L2 / step)), seg = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      seg.push([p[0], p[1], zf(p[0], p[1]), t * L2]);
    }
    // forenkle: fjern punkter som ligger på rett linje i (s, z)
    let keep = seg.slice();
    for (let it = 0; it < 3; it++) {
      const nk = [keep[0]];
      for (let k = 1; k < keep.length - 1; k++) {
        const p = nk[nk.length - 1], q = keep[k], r = keep[k + 1], t = (q[3] - p[3]) / Math.max(1e-6, r[3] - p[3]);
        Math.abs(q[2] - (p[2] + t * (r[2] - p[2]))) > 0.03 && nk.push(q);
      }
      nk.push(keep[keep.length - 1]);
      keep = nk;
    }
    keep.slice(0, -1).forEach((p) => out.push([p[0], p[1]]));
  }
  return out;
}
function H_inset(b, ov) {
  if (!(ov > 0.05)) return null;
  const g = Geo.buffer(b.g, -ov);
  if (!g) return null;
  const R = P2(g).map((p) => p[0]).sort((a, c) => Math.abs(H_area(c)) - Math.abs(H_area(a)))[0];
  if (!R || R.length < 4) return null;
  const r = typeof rdp === "function" ? rdp(R.slice(0, -1), 0.04) : R.slice(0, -1);
  return r.length >= 3 && Math.abs(H_area(r)) > 4 ? H_ccw(r) : null;
}

// rett opp omrisset: fjern doble punkter og trappetrinn, og la vegger som nesten følger
// hovedretningen bli helt rette og vinkelrette (slik husene faktisk er bygget)
function H_lineX(p1, d1, p2, d2) {
  const cr = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(cr) < 0.08) return null;
  const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / cr;
  return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}
function H_ok(R, R0, tolA) {
  if (!R || R.length < 3) return !1;
  const a = Math.abs(H_area(R)), a0 = Math.abs(H_area(R0));
  if (!(a > 0.5 * a0 * (1 - tolA)) || a > a0 * (1 + tolA)) return !1;
  try {
    return !turf.kinks(turf.polygon([[...R, R[0]]])).features.length;
  } catch (e) {
    return !1;
  }
}
// forenkling av en lukket ring (Douglas–Peucker delt i det fjerneste punktet)
function H_rdpOpen(P, tol) {
  if (P.length < 3) return P.slice();
  const a = P[0], b = P[P.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L0 = Math.hypot(dx, dy);
  let mi = 0, md = 0;
  for (let i = 1; i < P.length - 1; i++) {
    const p = P[i], d = L0 > 1e-9 ? Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / L0 : Math.hypot(p[0] - a[0], p[1] - a[1]);
    d > md && ((md = d), (mi = i));
  }
  return md > tol ? [...H_rdpOpen(P.slice(0, mi + 1), tol).slice(0, -1), ...H_rdpOpen(P.slice(mi), tol)] : [a, b];
}
function H_rdpRing(R, tol) {
  if (R.length < 4) return R.slice();
  let k = 0, dm = -1;
  R.forEach((p, i) => {
    const d = Math.hypot(p[0] - R[0][0], p[1] - R[0][1]);
    d > dm && ((dm = d), (k = i));
  });
  const A = H_rdpOpen(R.slice(0, k + 1), tol), B = H_rdpOpen(R.slice(k).concat([R[0]]), tol);
  const out = A.slice(0, -1).concat(B.slice(0, -1));
  return out.length >= 3 ? out : R.slice();
}
function H_regular(R0, tol = 0.15, aTol = 0.12, snap = 12) {
  let R = [];
  R0.forEach((p) => (!R.length || Math.hypot(p[0] - R[R.length - 1][0], p[1] - R[R.length - 1][1]) > 0.05) && R.push(p));
  R.length > 2 && Math.hypot(R[0][0] - R[R.length - 1][0], R[0][1] - R[R.length - 1][1]) < 0.05 && R.pop();
  if (R.length < 3) return R0;
  R = H_rdpRing(R, tol);
  R = R.length >= 3 ? H_ccw(R) : R0;
  const base = R;
  try {
    const th = rfAxis(R), E = [];
    for (let i = 0; i < R.length; i++) {
      const a = R[i], b = R[(i + 1) % R.length], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L2 < 0.01) continue;
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]), d = (((ang - th) * 180) / Math.PI) % 90;
      d < -45 && (d += 90);
      d > 45 && (d -= 90);
      Math.abs(d) < snap && (ang -= (d * Math.PI) / 180);
      E.push({ m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: [Math.cos(ang), Math.sin(ang)], L: L2, a });
    }
    // slå sammen etterfølgende parallelle kanter (samme linje)
    const M = [];
    E.forEach((e) => {
      const q = M[M.length - 1];
      if (q && Math.abs(q.d[0] * e.d[1] - q.d[1] * e.d[0]) < 0.02 && q.d[0] * e.d[0] + q.d[1] * e.d[1] > 0) {
        const w = q.L + e.L;
        q.m = [(q.m[0] * q.L + e.m[0] * e.L) / w, (q.m[1] * q.L + e.m[1] * e.L) / w];
        q.L = w;
      } else M.push({ ...e });
    });
    const out = [];
    for (let i = 0; i < M.length; i++) {
      const p = M[(i - 1 + M.length) % M.length], c = M[i], x = H_lineX(p.m, p.d, c.m, c.d);
      out.push(x || c.a);
    }
    const r2 = out.filter((p, i) => Math.hypot(p[0] - out[(i + 1) % out.length][0], p[1] - out[(i + 1) % out.length][1]) > 0.2);
    if (H_ok(r2, base, aTol)) return H_ccw(r2);
  } catch (e) {}
  return base;
}
// trekk veggene inn under takutstikket (parallelle linjer, skarpe hjørner)
function H_offsetLocal(R, d) {
  if (!(d > 0.05)) return null;
  const n = R.length, L2 = [];
  for (let i = 0; i < n; i++) {
    const a = R[i], b = R[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dir = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    L2.push({ p: [a[0] - dir[1] * d, a[1] + dir[0] * d], d: dir });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = L2[(i - 1 + n) % n], c = L2[i];
    out.push(H_lineX(p.p, p.d, c.p, c.d) || c.p);
  }
  const a0 = Math.abs(H_area(R)), a1 = Math.abs(H_area(out));
  let per = 0;
  for (let i = 0; i < n; i++) per += Math.hypot(R[(i + 1) % n][0] - R[i][0], R[(i + 1) % n][1] - R[i][1]);
  const exp = a0 - per * d;
  if (!(exp > 4) || Math.abs(a1 - exp) > 0.25 * exp) return null;
  try {
    if (turf.kinks(turf.polygon([[...out, out[0]]])).features.length) return null;
  } catch (e) {
    return null;
  }
  return H_ccw(out);
}
function H_pipR(p, R) {
  return pip(p, R.concat([R[0]]));
}
function H_edgeDist(p, R) {
  let m = 1 / 0;
  for (let i = 0; i < R.length; i++) m = Math.min(m, segDist(p, R[i], R[(i + 1) % R.length]));
  return m;
}

// ---------- piper og arker: det som stikker opp av takflaten ----------
function H_details(R, roofZ, zS, th) {
  const xs = R.map((p) => p[0]), ys = R.map((p) => p[1]), res = HUS.res,
    x0 = Math.min(...xs), y0 = Math.min(...ys), nx = Math.ceil((Math.max(...xs) - x0) / res), ny = Math.ceil((Math.max(...ys) - y0) / res);
  if (nx * ny > 250000) return [];
  const M = new Int8Array(nx * ny), Z = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * res, y = y0 + (j + 0.5) * res;
      if (!H_pipR([x, y], R) || H_edgeDist([x, y], R) < 0.35) continue;
      // mot høyeste tak like ved (ellers blir kanten av et taksprang tolket som piper)
      const z = zS(x, y), r = z - Math.max(roofZ(x, y), roofZ(x + 0.75, y), roofZ(x - 0.75, y), roofZ(x, y + 0.75), roofZ(x, y - 0.75));
      r == r && r > 0.6 && ((M[j * nx + i] = 1), (Z[j * nx + i] = z));
    }
  const seen = new Uint8Array(nx * ny), comps = [];
  for (let k = 0; k < M.length; k++) {
    if (!M[k] || seen[k]) continue;
    const st = [k], c = [];
    seen[k] = 1;
    while (st.length) {
      const q = st.pop(), i = q % nx, j = (q / nx) | 0;
      c.push(q);
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj]) => {
        const ii = i + di, jj = j + dj, kk = jj * nx + ii;
        ii >= 0 && jj >= 0 && ii < nx && jj < ny && M[kk] && !seen[kk] && ((seen[kk] = 1), st.push(kk));
      });
    }
    comps.push(c);
  }
  const th0 = rfAxis(R), cs = Math.cos(th0), sn = Math.sin(th0), out = [];
  comps.forEach((c) => {
    const A = c.length * res * res;
    if (A < 0.15 || A > 25) return;
    const P = c.map((q) => {
      const x = x0 + ((q % nx) + 0.5) * res, y = y0 + (((q / nx) | 0) + 0.5) * res;
      return { x, y, a: x * cs + y * sn, b: -x * sn + y * cs, z: Z[q], r: Z[q] - roofZ(x, y) };
    });
    const a0 = Math.min(...P.map((p) => p.a)) - res / 2, a1 = Math.max(...P.map((p) => p.a)) + res / 2,
      b0 = Math.min(...P.map((p) => p.b)) - res / 2, b1 = Math.max(...P.map((p) => p.b)) + res / 2,
      fill = A / ((a1 - a0) * (b1 - b0)),
      zs = P.map((p) => p.z).sort((p, q) => p - q),
      mean = zs.reduce((s, z) => s + z, 0) / zs.length,
      sd = Math.sqrt(zs.reduce((s, z) => s + (z - mean) ** 2, 0) / zs.length),
      rmax = Math.max(...P.map((p) => p.r));
    const back = (a, b) => [a * cs - b * sn, a * sn + b * cs];
    if (A <= 2.5 && fill > 0.5 && rmax > 0.8 && rmax < 3.5 && sd < 0.45) {
      // pipe: rett boks, minst 0,45 m
      const ma = (a0 + a1) / 2, mb = (b0 + b1) / 2, wa = Math.max(0.45, a1 - a0), wb = Math.max(0.45, b1 - b0);
      const C = [[ma - wa / 2, mb - wb / 2], [ma + wa / 2, mb - wb / 2], [ma + wa / 2, mb + wb / 2], [ma - wa / 2, mb + wb / 2]].map((q) => back(q[0], q[1]));
      out.push({ k: "pipe", C, top: zs[Math.floor(0.85 * (zs.length - 1))] + 0.05, A });
    } else if (A > 2.5 && fill > 0.55) {
      // ark: takflaten på arken er et plan med lite avvik (trær er ujevne)
      let sa = 0, sb = 0, sz = 0, saa = 0, sbb = 0, sab = 0, saz = 0, sbz = 0;
      const n = P.length;
      P.forEach((p) => ((sa += p.a), (sb += p.b), (sz += p.z), (saa += p.a * p.a), (sbb += p.b * p.b), (sab += p.a * p.b), (saz += p.a * p.z), (sbz += p.b * p.z)));
      const ma = sa / n, mb = sb / n, mz = sz / n,
        Caa = saa / n - ma * ma, Cbb = sbb / n - mb * mb, Cab = sab / n - ma * mb, Caz = saz / n - ma * mz, Cbz = sbz / n - mb * mz,
        det = Caa * Cbb - Cab * Cab;
      if (Math.abs(det) < 1e-9) return;
      const ka = (Caz * Cbb - Cbz * Cab) / det, kb = (Cbz * Caa - Caz * Cab) / det,
        pz = (a, b) => mz + ka * (a - ma) + kb * (b - mb),
        rms = Math.sqrt(P.reduce((s, p) => s + (p.z - pz(p.a, p.b)) ** 2, 0) / n);
      if (rms > 0.22 || Math.hypot(ka, kb) > 0.9) return;
      const Q = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
      const C = Q.map((q) => back(q[0], q[1])), Zt = Q.map((q) => pz(q[0], q[1]));
      if (Zt.some((z, i) => z < roofZ(C[i][0], C[i][1]) - 0.2) && Zt.every((z, i) => z < roofZ(C[i][0], C[i][1]) + 0.4)) return;
      out.push({ k: "ark", C, Zt, A, rms });
    }
  });
  // høyst 4 piper (de høyeste), resten er som regel ventiler og støy
  const pp = out.filter((d) => "pipe" === d.k).sort((a, b) => b.top - a.top).slice(0, 4);
  return out.filter((d) => "pipe" !== d.k || pp.includes(d));
}


// ---------- datadrevet tak: takflatene finnes direkte i laserdata ----------
// Arbeidsflyt: 1) høyder i 0,5 m-ruter inne i omrisset, 2) lokale plan og regionvekst (samme helning og høyde
// = samme takflate), 3) slå sammen like flater, gi alle ruter en flate, 4) tak som ruter på flatenes plan,
// klippet mot omrisset, med loddrette sprang der flatene ligger i ulik høyde (taksprang, høye og lave deler).
// rutenettet legges langs husets hovedretning, så grensene mellom takflatene blir rette linjer
function H_dataRoof(ring, zG, zS) {
  const th = rfAxis(ring), c = Math.cos(th), s = Math.sin(th),
    rot = (p) => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c],
    inv = (q) => [q[0] * c - q[1] * s, q[0] * s + q[1] * c];
  // først strenge krav (tette laserdata i by), så løsere (glisne data på landet, smale fløyer)
  const sets = [
    { seed: 0.12, dz: 0.18, dn: 0.18, minCover: 0.55 },
    { seed: 0.22, dz: 0.28, dn: 0.3, minCover: 0.45 },
    { seed: 0.35, dz: 0.4, dn: 0.45, minCover: 0 },
  ];
  let res = null;
  for (const P of sets) {
    res = H_dataRoof0(ring.map(rot), (u, v) => zG(...inv([u, v])), (u, v) => zS(...inv([u, v])), P);
    if (res && !res.lowCover) break;
    res = null;
  }
  if (!res) return null;
  res.V = res.V.map((p) => [...inv(p), p[2]]);
  const rz = res.roofZ;
  res.roofZ = (x, y) => rz(...rot([x, y]));
  return res;
}
function H_dataRoof0(ring, zG, zS, P = { seed: 0.12, dz: 0.18, dn: 0.18 }) {
  const r = 0.5, xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]),
    x0 = Math.min(...xs) - r, y0 = Math.min(...ys) - r,
    nx = Math.ceil((Math.max(...xs) + r - x0) / r), ny = Math.ceil((Math.max(...ys) + r - y0) / r);
  if (nx * ny > 60000) return null;
  const N = nx * ny, Z = new Float32Array(N).fill(NaN), use = new Uint8Array(N), cov = new Uint8Array(N),
    cx = (i) => x0 + (i + 0.5) * r, cy = (j) => y0 + (j + 0.5) * r, RR = ring.concat([ring[0]]);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = cx(i), y = cy(j), inn = pip([x, y], RR), ed = H_edgeDist([x, y], ring);
      if (!inn && ed > 0.4) continue;
      cov[k] = 1;
      if (!inn || ed < 0.3) continue;
      const q = [zS(x - 0.12, y - 0.12), zS(x + 0.12, y - 0.12), zS(x - 0.12, y + 0.12), zS(x + 0.12, y + 0.12)].filter((v) => v == v).sort((a, b) => a - b);
      if (q.length < 2) continue;
      const z = (q[(q.length - 1) >> 1] + q[q.length >> 1]) / 2;
      z - zG(x, y) > 1.5 && ((Z[k] = z), (use[k] = 1));
    }
  const nUse = use.reduce((a, b) => a + b, 0);
  if (nUse < 16) return null;
  // lokale plan (5×5) – helning og avvik per rute
  const A = new Float32Array(N), B = new Float32Array(N), Rs = new Float32Array(N).fill(9);
  const fit = (P) => {
    const n = P.length;
    if (n < 3) return null;
    let sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
    P.forEach(([x, y, z]) => ((sx += x), (sy += y), (sz += z), (sxx += x * x), (syy += y * y), (sxy += x * y), (sxz += x * z), (syz += y * z)));
    const mx = sx / n, my = sy / n, mz = sz / n, cxx = sxx / n - mx * mx, cyy = syy / n - my * my, cxy = sxy / n - mx * my, cxz = sxz / n - mx * mz, cyz = syz / n - my * mz, d = cxx * cyy - cxy * cxy;
    if (Math.abs(d) < 1e-9) return { a: 0, b: 0, mx, my, mz, rms: 0 };
    const a = (cxz * cyy - cyz * cxy) / d, b = (cyz * cxx - cxz * cxy) / d;
    let e = 0;
    P.forEach(([x, y, z]) => (e += (z - (mz + a * (x - mx) + b * (y - my))) ** 2));
    return { a, b, mx, my, mz, rms: Math.sqrt(e / n) };
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (!use[k]) continue;
      const P = [];
      for (let dj = -2; dj <= 2; dj++)
        for (let di = -2; di <= 2; di++) {
          const ii = i + di, jj = j + dj, kk = jj * nx + ii;
          ii >= 0 && jj >= 0 && ii < nx && jj < ny && use[kk] && Math.abs(Z[kk] - Z[k]) < 0.8 && P.push([di * r, dj * r, Z[kk]]);
        }
      const f = fit(P);
      f && P.length >= 8 && ((A[k] = f.a), (B[k] = f.b), (Rs[k] = f.rms));
    }
  // regionvekst
  const lab = new Int32Array(N).fill(-1), regs = [];
  const order = [...Array(N).keys()].filter((k) => use[k] && Rs[k] < P.seed).sort((p, q) => Rs[p] - Rs[q]);
  for (const sd of order) {
    if (lab[sd] >= 0) continue;
    const id = regs.length, cells = [sd], st = [sd];
    let pl = { a: A[sd], b: B[sd], mx: cx(sd % nx), my: cy((sd / nx) | 0), mz: Z[sd] };
    lab[sd] = id;
    const pz = (x, y) => pl.mz + pl.a * (x - pl.mx) + pl.b * (y - pl.my);
    let next = 16;
    while (st.length) {
      const q = st.pop(), i = q % nx, j = (q / nx) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj, kk = jj * nx + ii;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny || !use[kk] || lab[kk] >= 0) continue;
        if (Math.abs(Z[kk] - pz(cx(ii), cy(jj))) > P.dz) continue;
        if (Rs[kk] < 0.3 && Math.hypot(A[kk] - pl.a, B[kk] - pl.b) > P.dn) continue;
        lab[kk] = id;
        cells.push(kk);
        st.push(kk);
        if (cells.length >= next) {
          next *= 2;
          const f = fit(cells.map((c) => [cx(c % nx), cy((c / nx) | 0), Z[c]]));
          f && (pl = f);
        }
      }
    }
    if (cells.length < 12) {
      cells.forEach((c) => (lab[c] = -1));
      continue;
    }
    const f = fit(cells.map((c) => [cx(c % nx), cy((c / nx) | 0), Z[c]])) || pl;
    regs.push({ id, cells, pl: f });
  }
  if (!regs.length) return null;
  // dekning: hvor mye av taket som fant en flate (lav dekning = for strenge krav for disse laserdataene)
  const cover = regs.reduce((s2, g) => s2 + g.cells.length, 0) / nUse;
  if (cover < P.minCover) return { lowCover: cover };
  const pzR = (g, x, y) => g.pl.mz + g.pl.a * (x - g.pl.mx) + g.pl.b * (y - g.pl.my);
  // slå sammen nabo-flater med samme plan (flate tak blir ofte delt)
  const par = regs.map((g, i) => i), fnd = (i) => (par[i] === i ? i : (par[i] = fnd(par[i])));
  for (let k = 0; k < N; k++) {
    const g = lab[k];
    if (g < 0) continue;
    const i = k % nx, j = (k / nx) | 0;
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      const kk = (j + dj) * nx + i + di;
      if (i + di >= nx || j + dj >= ny) continue;
      const h = lab[kk];
      if (h < 0 || fnd(h) === fnd(g)) continue;
      const G1 = regs[g], G2 = regs[h], x = cx(i), y = cy(j);
      Math.abs(pzR(G1, x, y) - pzR(G2, x, y)) < 0.15 && Math.hypot(G1.pl.a - G2.pl.a, G1.pl.b - G2.pl.b) < 0.06 && (par[fnd(h)] = fnd(g));
    }
  }
  const M = {};
  regs.forEach((g, i) => (M[fnd(i)] = M[fnd(i)] || []).push(...g.cells));
  let R2 = Object.values(M).map((cells) => {
    const f = fit(cells.map((c) => [cx(c % nx), cy((c / nx) | 0), Z[c]]));
    // robust: ny tilpasning uten de verste rutene
    const keep = cells.filter((c) => Math.abs(Z[c] - (f.mz + f.a * (cx(c % nx) - f.mx) + f.b * (cy((c / nx) | 0) - f.my))) < 0.3);
    const f2 = fit(keep.map((c) => [cx(c % nx), cy((c / nx) | 0), Z[c]])) || f;
    // nesten flatt = flatt
    if (Math.hypot(f2.a, f2.b) < 0.05) {
      const zz = keep.map((c) => Z[c]).sort((a, b) => a - b);
      (f2.a = 0), (f2.b = 0), (f2.mz = zz[zz.length >> 1]);
    }
    return { cells, pl: f2 };
  });
  R2.sort((a, b) => b.cells.length - a.cells.length);
  lab.fill(-1);
  R2.forEach((g, i) => g.cells.forEach((c) => (lab[c] = i)));
  // alle ruter i omrisset får en flate: nærmeste merkede nabo som passer best
  for (let pass = 0; pass < 60; pass++) {
    let ch = 0;
    const L2 = lab.slice();
    for (let k = 0; k < N; k++) {
      if (!cov[k] || lab[k] >= 0) continue;
      const i = k % nx, j = (k / nx) | 0;
      let best = -1, be = 1 / 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const ii = i + di, jj = j + dj, kk = jj * nx + ii;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny || lab[kk] < 0) continue;
        const e = use[k] ? Math.abs(Z[k] - pzR(R2[lab[kk]], cx(i), cy(j))) : 0;
        e < be && ((be = e), (best = lab[kk]));
      }
      best >= 0 && ((L2[k] = best), ch++);
    }
    lab.set(L2);
    if (!ch) break;
  }

  // små flater (under 10 m²) er som regel støy langs sprang og kanter: gi rutene til en stor nabo-flate
  const bigG = R2.map((g, i) => (g.cells.length * r * r >= 10 ? i : -1)).filter((i) => i >= 0);
  if (bigG.length) {
    const isBig = new Uint8Array(R2.length);
    bigG.forEach((i) => (isBig[i] = 1));
    for (let k = 0; k < N; k++) lab[k] >= 0 && !isBig[lab[k]] && (lab[k] = -1);
    for (let pass = 0; pass < 80; pass++) {
      let ch = 0;
      const L2 = lab.slice();
      for (let k = 0; k < N; k++) {
        if (!cov[k] || lab[k] >= 0) continue;
        const i = k % nx, j = (k / nx) | 0;
        let best = -1, be = 1 / 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ii = i + di, jj = j + dj, kk = jj * nx + ii;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= ny || lab[kk] < 0) continue;
          const e = use[k] ? Math.abs(Z[k] - pzR(R2[lab[kk]], cx(i), cy(j))) : 0;
          e < be && ((be = e), (best = lab[kk]));
        }
        best >= 0 && ((L2[k] = best), ch++);
      }
      lab.set(L2);
      if (!ch) break;
    }
    // jevn ut grensene (flertall i 3×3), to runder
    for (let pass = 0; pass < 2; pass++) {
      const L2 = lab.slice();
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const k = j * nx + i;
          if (!cov[k] || lab[k] < 0) continue;
          const cnt = {};
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const l = lab[k + dj * nx + di]; l >= 0 && (cnt[l] = (cnt[l] || 0) + 1); }
          let bl = lab[k], bc = 0;
          Object.entries(cnt).forEach(([l, c]) => c > bc && ((bc = c), (bl = +l)));
          bc >= 6 && (L2[k] = bl);
        }
      lab.set(L2);
    }
    R2.forEach((g, i) => (g.cells = []));
    for (let k = 0; k < N; k++) lab[k] >= 0 && use[k] && R2[lab[k]].cells.push(k);
  }
  // ---- takflatene som rene polygoner: ruter → polygon → rette kanter → klipp mot omrisset
  let PL = null;
  try {
    PL = H_arrRoof(R2, lab, use, cov, nx, ny, x0, y0, r, ring, pzR);
  } catch (e) {
    console.warn("linjetak", e);
  }
  try {
    PL = PL || H_polyRoof(R2, lab, cov, nx, ny, x0, y0, r, ring, pzR);
  } catch (e) {
    console.warn("polygontak", e);
  }
  if (PL) {
    let e2 = 0, n2 = 0;
    for (let k = 0; k < N; k++) {
      if (!use[k]) continue;
      const z = PL.roofZ(cx(k % nx), cy((k / nx) | 0));
      z == z && ((e2 += Math.abs(Z[k] - z)), n2++);
    }
    const areaOf2 = (g) => g.cells.length * r * r, tot2 = R2.reduce((s2, g) => s2 + areaOf2(g), 0),
      flatA2 = R2.filter((g) => !g.pl.a && !g.pl.b).reduce((s2, g) => s2 + areaOf2(g), 0);
    return {
      V: PL.V, tris: PL.tris, steps: PL.steps, roofZ: PL.roofZ, mae: n2 ? e2 / n2 : 9,
      flatShare: tot2 ? flatA2 / tot2 : 0,
      levels: new Set(PL.used.filter((g) => !g.pl.a && !g.pl.b && g.A > 8).map((g) => Math.round(g.pl.mz * 2) / 2)).size,
      nFlater: PL.used.length,
      zTop: Math.max(...PL.V.map((v) => v[2])),
    };
  }
  // reserve: takflater som ruter, klippet mot omrisset
  const V = [], tris = [], steps = [], vk = {};
  const zc = (g, x, y) => pzR(R2[g], x, y);
  const vert = (x, y, z) => (V.push([x, y, z]), V.length - 1);
  const sq = (i, j) => [[x0 + i * r, y0 + j * r], [x0 + (i + 1) * r, y0 + j * r], [x0 + (i + 1) * r, y0 + (j + 1) * r], [x0 + i * r, y0 + (j + 1) * r]];
  const inRing = (p) => pip(p, RR);
  let ringLL = null;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i, g = lab[k];
      if (g < 0 || !cov[k]) continue;
      const S2 = sq(i, j);
      if (S2.every(inRing) && H_edgeDist([cx(i), cy(j)], ring) > 0.36) {
        const id = S2.map((p) => vert(p[0], p[1], zc(g, p[0], p[1])));
        tris.push([id[0], id[1], id[2]], [id[0], id[2], id[3]]);
      } else {
        // kantrute: klipp mot omrisset
        ringLL = ringLL || turf.polygon([[...ring, ring[0]]]);
        const I = safe(() => turf.intersect(turf.polygon([[...S2, S2[0]]]), ringLL));
        if (!I) continue;
        P2like(I).forEach((poly) => {
          const pts = poly[0].slice(0, -1);
          if (pts.length < 3 || Math.abs(H_area(pts)) < 1e-4) return;
          const id = pts.map((p) => vert(p[0], p[1], zc(g, p[0], p[1])));
          THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []).forEach((t) => tris.push([id[t[0]], id[t[1]], id[t[2]]]));
        });
      }
    }
  // loddrette sprang mellom flater i ulik høyde
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i, g = lab[k];
      if (g < 0 || !cov[k]) continue;
      [[1, 0], [0, 1]].forEach(([di, dj]) => {
        const ii = i + di, jj = j + dj;
        if (ii >= nx || jj >= ny) return;
        const kk = jj * nx + ii, h = lab[kk];
        if (h < 0 || h === g || !cov[kk]) return;
        const e1 = di ? [x0 + ii * r, y0 + j * r] : [x0 + i * r, y0 + jj * r], e2 = di ? [x0 + ii * r, y0 + (j + 1) * r] : [x0 + (i + 1) * r, y0 + jj * r];
        if (!inRing([(e1[0] + e2[0]) / 2, (e1[1] + e2[1]) / 2])) return;
        const a1 = zc(g, ...e1), a2 = zc(g, ...e2), b1 = zc(h, ...e1), b2 = zc(h, ...e2);
        if (Math.max(Math.abs(a1 - b1), Math.abs(a2 - b2)) < 0.08) return;
        const id = [vert(...e1, a1), vert(...e2, a2), vert(...e2, b2), vert(...e1, b1)];
        steps.push([id[0], id[1], id[2]], [id[0], id[2], id[3]]);
      });
    }
  // høyde på taket i et punkt: flaten i ruta (nærmeste merkede rute utenfor)
  const roofZ = (x, y) => {
    let i = Math.floor((x - x0) / r), j = Math.floor((y - y0) / r);
    i = Math.max(0, Math.min(nx - 1, i));
    j = Math.max(0, Math.min(ny - 1, j));
    let k = j * nx + i;
    if (lab[k] < 0) {
      let bd = 1 / 0;
      for (let d = 1; d < 6 && bd === 1 / 0; d++)
        for (let dj = -d; dj <= d; dj++)
          for (let di = -d; di <= d; di++) {
            const ii = i + di, jj = j + dj, kk = jj * nx + ii;
            if (ii < 0 || jj < 0 || ii >= nx || jj >= ny || lab[kk] < 0) continue;
            const dd = di * di + dj * dj;
            dd < bd && ((bd = dd), (k = kk));
          }
      if (lab[k] < 0) return NaN;
    }
    return zc(lab[k], x, y);
  };
  // avvik mot laserdata (for valg av metode)
  let e = 0, n = 0;
  for (let k = 0; k < N; k++) if (use[k] && lab[k] >= 0) (e += Math.abs(Z[k] - zc(lab[k], cx(k % nx), cy((k / nx) | 0)))), n++;
  const areaOf = (g) => g.cells.length * r * r, tot = R2.reduce((s2, g) => s2 + areaOf(g), 0),
    flatA = R2.filter((g) => !g.pl.a && !g.pl.b).reduce((s2, g) => s2 + areaOf(g), 0),
    levels = new Set(R2.filter((g) => !g.pl.a && !g.pl.b && areaOf(g) > 8).map((g) => Math.round(g.pl.mz * 2) / 2)).size,
    pitch = R2.filter((g) => (g.pl.a || g.pl.b) && areaOf(g) > 4).map((g) => [Math.round((Math.atan(Math.hypot(g.pl.a, g.pl.b)) * 180) / Math.PI), areaOf(g)]);
  return { V, tris, steps, roofZ, mae: n ? e / n : 9, flatShare: tot ? flatA / tot : 0, levels, pitch, nFlater: R2.length, zTop: Math.max(...V.map((v) => v[2])) };
}


// ---------- takflater som i 3D BAG / roofer: linjer der flatene møtes deler omrisset ----------
// Mønelinjer og kilrenner er skjæringslinjen mellom to plan (eksakt), sprang er en rett linje tilpasset grensen.
// Omrisset deles av alle linjene, og hver bit får flaten flest laserpunkter i biten tilhører. Like naboer slås sammen.
function H_arrRoof(R2, lab, use, cov, nx, ny, x0, y0, r, ring, pzR) {
  const cx = (i) => x0 + (i + 0.5) * r, cy = (j) => y0 + (j + 0.5) * r;
  const big = R2.map((g, i) => ({ g, i, A: g.cells.length * r * r })).filter((x) => x.A >= 4);
  if (big.length < 2) return null;
  // naboer: grenseruter per par
  const pairs = {};
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i, g = lab[k];
      if (g < 0 || !use[k]) continue;
      [[1, 0], [0, 1]].forEach(([di, dj]) => {
        const ii = i + di, jj = j + dj;
        if (ii >= nx || jj >= ny) return;
        const kk = jj * nx + ii, h = lab[kk];
        if (h < 0 || h === g || !use[kk]) return;
        const key = g < h ? g + "_" + h : h + "_" + g;
        (pairs[key] = pairs[key] || []).push([(cx(i) + cx(ii)) / 2, (cy(j) + cy(jj)) / 2]);
      });
    }
  const lines = [];
  const coef = (g) => [g.pl.a, g.pl.b, g.pl.mz - g.pl.a * g.pl.mx - g.pl.b * g.pl.my];
  Object.entries(pairs).forEach(([key, pts]) => {
    if (pts.length < 6) return;
    const [g, h] = key.split("_").map(Number), G1 = R2[g], G2 = R2[h];
    if (!G1.cells.length || !G2.cells.length) return;
    const dz = pts.reduce((s2, p) => s2 + Math.abs(pzR(G1, p[0], p[1]) - pzR(G2, p[0], p[1])), 0) / pts.length;
    const [a1, b1, c1] = coef(G1), [a2, b2, c2] = coef(G2), da = a1 - a2, db = b1 - b2;
    if (dz < 0.35 && Math.hypot(da, db) > 0.08) {
      // skjæringslinje: da*x + db*y + (c1-c2) = 0
      const n = Math.hypot(da, db);
      lines.push({ n: [da / n, db / n], d: -(c1 - c2) / n, w: pts.length, kind: "mone" });
    } else {
      // sprang: rett linje gjennom grensepunktene, rettet inn etter husets akser (rutenettet er alt rotert)
      const mx = pts.reduce((s2, p) => s2 + p[0], 0) / pts.length, my = pts.reduce((s2, p) => s2 + p[1], 0) / pts.length;
      let sxx = 0, syy = 0, sxy = 0;
      pts.forEach((p) => ((sxx += (p[0] - mx) ** 2), (syy += (p[1] - my) ** 2), (sxy += (p[0] - mx) * (p[1] - my))));
      let ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      const deg = ((ang * 180) / Math.PI + 180) % 90;
      deg < 15 ? (ang = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2)) : deg > 75 && (ang = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2));
      const n = [-Math.sin(ang), Math.cos(ang)];
      lines.push({ n, d: n[0] * mx + n[1] * my, w: pts.length, kind: "sprang" });
    }
  });
  if (!lines.length) return null;
  lines.sort((a, b) => b.w - a.w);
  // del omrisset med linjene
  const T = (pts) => turf.polygon([[...pts, pts[0]]]);
  let faces = [T(ring)];
  const BIG = 2000;
  lines.slice(0, 24).forEach((L2) => {
    const t = [-L2.n[1], L2.n[0]], p0 = [L2.n[0] * L2.d, L2.n[1] * L2.d];
    const half = (sg) => T([
      [p0[0] - t[0] * BIG, p0[1] - t[1] * BIG],
      [p0[0] + t[0] * BIG, p0[1] + t[1] * BIG],
      [p0[0] + t[0] * BIG + sg * L2.n[0] * BIG, p0[1] + t[1] * BIG + sg * L2.n[1] * BIG],
      [p0[0] - t[0] * BIG + sg * L2.n[0] * BIG, p0[1] - t[1] * BIG + sg * L2.n[1] * BIG],
    ]);
    const H1 = half(1), H2 = half(-1), nf = [];
    faces.forEach((f) => {
      const ds = P2like(f).flatMap((poly) => poly[0]).map((p) => p[0] * L2.n[0] + p[1] * L2.n[1] - L2.d);
      if (Math.min(...ds) > -0.05 || Math.max(...ds) < 0.05) return void nf.push(f);
      [H1, H2].forEach((H) => {
        const q = safe(() => turf.intersect(f, H));
        q && P2like(q).forEach((poly) => polyA(turf.polygon(poly)) > 0.05 && nf.push(turf.polygon(poly)));
      });
    });
    faces = nf.length > 400 ? faces : nf;
  });
  // hver bit får flaten med flest laserruter i biten
  const FL = faces.map((f) => {
    const bb = turf.bbox(f), cnt = {};
    let n = 0;
    for (let j = Math.max(0, Math.floor((bb[1] - y0) / r)); j <= Math.min(ny - 1, Math.ceil((bb[3] - y0) / r)); j++)
      for (let i = Math.max(0, Math.floor((bb[0] - x0) / r)); i <= Math.min(nx - 1, Math.ceil((bb[2] - x0) / r)); i++) {
        const k = j * nx + i;
        if (lab[k] < 0 || !cov[k]) continue;
        if (!safe(() => turf.booleanPointInPolygon([cx(i), cy(j)], f))) continue;
        cnt[lab[k]] = (cnt[lab[k]] || 0) + (use[k] ? 1 : 0.3);
        n++;
      }
    let best = -1, bc = 0;
    Object.entries(cnt).forEach(([g, c]) => c > bc && ((bc = c), (best = +g)));
    if (best < 0) {
      const c = safe(() => turf.pointOnFeature(f).geometry.coordinates);
      if (c) {
        const i = Math.max(0, Math.min(nx - 1, Math.floor((c[0] - x0) / r))), j = Math.max(0, Math.min(ny - 1, Math.floor((c[1] - y0) / r)));
        best = lab[j * nx + i];
      }
    }
    return { f, gi: best >= 0 ? best : big[0].i };
  });
  // slå sammen biter med samme flate
  const byG = {};
  FL.forEach((x) => (byG[x.gi] = byG[x.gi] || []).push(x.f));
  const pieces = [], used = [];
  Object.entries(byG).forEach(([gi, fs]) => {
    let u = fs[0];
    for (let k = 1; k < fs.length; k++) u = safe(() => turf.union(u, fs[k])) || u;
    pieces.push({ gi: +gi, g: R2[+gi], f: u });
    used.push(R2[+gi]);
  });
  const ringA = Math.abs(H_area(ring));
  if (Math.abs(pieces.reduce((s2, p) => s2 + polyA(p.f), 0) - ringA) > 0.1 * ringA) return null;
  const out = H_piecesOut(pieces, R2, pzR, used, r);
  out.nLines = lines.length;
  return out;
}
function H_polyRoof(R2, lab, cov, nx, ny, x0, y0, r, ring, pzR) {
  const T = (pts) => turf.polygon([[...pts, pts[0]]]);
  const ringP = T(ring), ringA = Math.abs(H_area(ring));
  const pieces = [];
  // hver flate: rader med ruter → polygon (planar, lokale koordinater)
  const regPolys = R2.map((g, gi) => {
    let acc = null;
    for (let j = 0; j < ny; j++) {
      let i = 0;
      while (i < nx) {
        const k = j * nx + i;
        if (lab[k] !== gi || !cov[k]) { i++; continue; }
        let e = i;
        while (e + 1 < nx && lab[j * nx + e + 1] === gi && cov[j * nx + e + 1]) e++;
        const rc = T([[x0 + i * r, y0 + j * r], [x0 + (e + 1) * r, y0 + j * r], [x0 + (e + 1) * r, y0 + (j + 1) * r], [x0 + i * r, y0 + (j + 1) * r]]);
        acc = acc ? safe(() => turf.union(acc, rc)) || acc : rc;
        i = e + 1;
      }
    }
    return { g, gi, poly: acc, A: g.cells.length * r * r };
  });
  // rette kanter (som på ekte tak), små flater (under 4 m²) slås inn i naboen
  const clean = (P) => {
    const out = [];
    P2like(P).forEach((poly) => {
      const outer = H_regular(poly[0].slice(0, -1), 0.4, 0.2, 15);
      if (!outer || outer.length < 3 || Math.abs(H_area(outer)) < 1) return;
      const holes = poly.slice(1).map((h) => h.slice(0, -1)).filter((h) => Math.abs(H_area(h)) > 2).map((h) => H_regular(h, 0.4, 0.25, 15));
      out.push(turf.polygon([[...outer, outer[0]], ...holes.filter((h) => h && h.length >= 3).map((h) => [...h, h[0]])]));
    });
    return out;
  };
  const used = [];
  let acc = null;
  // små flater får rette kanter først; den største flaten fyller resten av omrisset
  // (da passer stykkene nøyaktig sammen og grensen mellom dem blir rett)
  const cand = regPolys.filter((x) => x.poly && x.A >= 4).sort((a, b) => a.A - b.A);
  if (!cand.length) return null;
  const base = cand.pop();
  const clean2 = (P) => {
    const out = [];
    P2like(P).forEach((poly) => {
      const outer = H_regular(poly[0].slice(0, -1), 0.8, 0.3, 20);
      if (!outer || outer.length < 3 || Math.abs(H_area(outer)) < 2) return;
      out.push(turf.polygon([[...outer, outer[0]]]));
    });
    return out;
  };
  cand.forEach((x) => {
    clean2(x.poly).forEach((pc) => {
      let q = safe(() => turf.intersect(pc, ringP));
      q && acc && (q = safe(() => turf.difference(q, acc)));
      if (!q || polyA(q) < 1) return;
      acc = acc ? safe(() => turf.union(acc, q)) || acc : q;
      pieces.push({ gi: x.gi, g: x.g, f: q });
      used.includes(x.g) || used.push(x.g);
    });
  });
  const rest = acc ? safe(() => turf.difference(ringP, acc)) : ringP;
  rest && polyA(rest) > 0.5 && (pieces.push({ gi: base.gi, g: base.g, f: rest }), used.push(base.g));
  if (!pieces.length) return null;
  if (Math.abs(pieces.reduce((s2, p) => s2 + polyA(p.f), 0) - ringA) > 0.15 * ringA) return null;
  return H_piecesOut(pieces, R2, pzR, used, r);
}
// trekanter, høyder og taksprang for ferdige takstykker
function H_piecesOut(pieces, R2, pzR, used, r) {
  const V = [], tris = [], steps = [];
  const zc = (gi, x, y) => pzR(R2[gi], x, y);
  pieces.forEach((pc) => {
    P2like(pc.f).forEach((poly) => {
      const outer = poly[0].slice(0, -1), holes = poly.slice(1).map((h) => h.slice(0, -1));
      if (outer.length < 3) return;
      const all = outer.concat(...holes), b0 = V.length;
      all.forEach((p) => V.push([p[0], p[1], zc(pc.gi, p[0], p[1])]));
      THREE.ShapeUtils.triangulateShape(outer.map((p) => new THREE.Vector2(p[0], p[1])), holes.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])))).forEach((t) => {
        const a = V[b0 + t[0]], b = V[b0 + t[1]], c = V[b0 + t[2]];
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? tris.push([b0 + t[0], b0 + t[1], b0 + t[2]]) : tris.push([b0 + t[0], b0 + t[2], b0 + t[1]]);
      });
    });
    pc.bb = turf.bbox(pc.f);
  });
  const owner = (x, y) => {
    for (const pc of pieces) {
      const b = pc.bb;
      if (x < b[0] - 1e-6 || x > b[2] + 1e-6 || y < b[1] - 1e-6 || y > b[3] + 1e-6) continue;
      if (safe(() => turf.booleanPointInPolygon([x, y], pc.f))) return pc.gi;
    }
    return -1;
  };
  // loddrette sprang langs grensene mellom flatene (bare én gang, fra den høye siden)
  pieces.forEach((pc) => {
    P2like(pc.f).forEach((poly) =>
      poly.forEach((ringE) => {
        for (let i = 0; i < ringE.length - 1; i++) {
          const a = ringE[i], b = ringE[i + 1], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (L2 < 0.05) continue;
          const nrm = [-(b[1] - a[1]) / L2, (b[0] - a[0]) / L2], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const o1 = owner(m[0] + nrm[0] * 0.15, m[1] + nrm[1] * 0.15), o2 = owner(m[0] - nrm[0] * 0.15, m[1] - nrm[1] * 0.15);
          const other = o1 === pc.gi ? o2 : o2 === pc.gi ? o1 : -1;
          if (other < 0 || other === pc.gi) continue;
          const za = zc(pc.gi, a[0], a[1]), zb = zc(pc.gi, b[0], b[1]), wa = zc(other, a[0], a[1]), wb = zc(other, b[0], b[1]);
          if ((za + zb) / 2 <= (wa + wb) / 2 + 0.08) continue;
          const k = V.length;
          V.push([a[0], a[1], za], [b[0], b[1], zb], [b[0], b[1], wb], [a[0], a[1], wa]);
          steps.push([k, k + 1, k + 2], [k, k + 2, k + 3]);
        }
      }),
    );
  });
  const roofZ = (x, y) => {
    let gi = owner(x, y);
    if (gi < 0) {
      // like utenfor: nærmeste stykke
      let bd = 1 / 0;
      pieces.forEach((pc) => {
        const d = Math.max(pc.bb[0] - x, 0, x - pc.bb[2]) + Math.max(pc.bb[1] - y, 0, y - pc.bb[3]);
        d < bd && ((bd = d), (gi = pc.gi));
      });
    }
    return gi >= 0 ? zc(gi, x, y) : NaN;
  };
  return { V, tris, steps, roofZ, used: used.map((g) => ({ ...g, A: g.cells.length * r * r })) };
}
const P2like = (f) => {
  const g = f && (f.geometry || f);
  return g ? ("Polygon" === g.type ? [g.coordinates] : "MultiPolygon" === g.type ? g.coordinates : []) : [];
};
const polyA = (f) => P2like(f).reduce((s, poly) => s + Math.abs(H_area(poly[0])) - poly.slice(1).reduce((t, h) => t + Math.abs(H_area(h)), 0), 0);
// samme avviksmål for modelltaket, så metodene kan sammenlignes
function H_mae(ring, roofZ, zS, zG) {
  const RR = ring.concat([ring[0]]), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  let e = 0, n = 0;
  for (let x = Math.min(...xs) + 0.25; x < Math.max(...xs); x += 0.5)
    for (let y = Math.min(...ys) + 0.25; y < Math.max(...ys); y += 0.5) {
      if (!pip([x, y], RR) || H_edgeDist([x, y], ring) < 0.3) continue;
      const z = zS(x, y);
      if (!(z == z) || z - zG(x, y) < 1.5) continue;
      const m = roofZ(x, y);
      m == m && ((e += Math.abs(z - m)), n++);
    }
  return n ? e / n : 9;
}

// ---------- hovedfunksjon: detaljert hus ----------
function H_mesh(b, zG, zS, hDef) {
  const S = H_set(), th = HUS.th;
  let ring = H_regular(H_ccw(P2(b.g)[0][0].slice(0, -1)));
  if (ring.length < 3) return null;
  let m = null;
  try {
    m = roofModel(ring, zG, zS, hDef);
  } catch (e) {}
  // to metoder: rene takformer (modell) og takflater målt direkte (data). Velg den som passer laserdata best;
  // modellen foretrekkes når den er nesten like god (rene møner og gavler).
  const MR = m ? { V: m.V, tris: m.F.slice(m.wallF, m.roofEnd), steps: [] } : null;
  MR && ((MR.roofZ = H_roofFn(MR.V, MR.tris)), (MR.mae = m.parts.some((p) => p.guess) ? 9 : H_mae(ring, MR.roofZ, zS, zG)));
  let DR = null;
  try {
    DR = H_dataRoof(ring, zG, zS);
  } catch (e) {
    console.warn(e);
  }
  const useData = !!DR && (!MR || DR.mae + 0.04 < MR.mae || (MR.mae > 0.25 && DR.mae < MR.mae));
  if (!MR && !DR) return null;
  const C = useData ? DR : MR,
    roofTris = C.tris,
    roofZ = C.roofZ,
    V = [], Fm = [], Fw = [], Fd = [], Fr = [], Fu = [], Fdr = [];
  // flate tak har som regel ikke takutstikk
  const ov = useData && DR.flatShare > 0.6 ? 0 : S.ov,
    wallR = H_offsetLocal(ring, ov) || H_inset(b, ov) || ring,
    realOv = wallR === ring ? 0 : ov;
  // vegger: tett langs veggen, topp = undersiden av takplaten
  const WR = H_dense(wallR, (x, y) => roofZ(x, y) - th),
    zt = WR.map((p) => roofZ(p[0], p[1]) - th),
    zg = WR.map((p) => zG(p[0], p[1])),
    gmin = Math.min(...zg), gmax = Math.max(...zg),
    floor = Math.min(gmax + 0.25, Math.min(...zt) - 2.1),
    n = WR.length,
    base = V.length;
  WR.forEach((p, i) => V.push([p[0], p[1], Math.min(zg[i] - 0.3, floor - 0.05)]));
  WR.forEach((p) => V.push([p[0], p[1], floor]));
  WR.forEach((p, i) => V.push([p[0], p[1], Math.max(zt[i], floor + 0.3)]));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    Fm.push([base + i, base + j, base + n + j], [base + i, base + n + j, base + n + i]);
    Fw.push([base + n + i, base + n + j, base + 2 * n + j], [base + n + i, base + 2 * n + j, base + 2 * n + i]);
  }
  // tak: flatene fra takmodellen, pluss underside og vindski/sternbord langs takkanten
  const rb = V.length;
  C.V.forEach((v) => V.push(v.slice()));
  roofTris.forEach((t) => Fr.push([rb + t[0], rb + t[1], rb + t[2]]));
  // taksprang (vegg mellom høy og lav del)
  C.steps.forEach((t) => Fw.push([rb + t[0], rb + t[1], rb + t[2]]));
  const ub = V.length;
  C.V.forEach((v) => V.push([v[0], v[1], v[2] - th]));
  roofTris.forEach((t) => Fu.push([ub + t[0], ub + t[2], ub + t[1]]));
  const ER = H_dense(ring, roofZ),
    en = ER.length,
    eb = V.length;
  ER.forEach((p) => V.push([p[0], p[1], roofZ(p[0], p[1]) - th]));
  ER.forEach((p) => V.push([p[0], p[1], roofZ(p[0], p[1])]));
  for (let i = 0; i < en; i++) {
    const j = (i + 1) % en;
    Fu.push([eb + i, eb + j, eb + en + j], [eb + i, eb + en + j, eb + en + i]);
  }
  // piper og arker
  let pipes = 0, arker = 0;
  try {
    H_details(ring, roofZ, zS, th).forEach((d) => {
      const C = d.C, k0 = V.length, zb = C.map((p) => roofZ(p[0], p[1]) - 0.1);
      if ("pipe" === d.k) {
        pipes++;
        C.forEach((p, i) => V.push([p[0], p[1], zb[i]]));
        C.forEach((p) => V.push([p[0], p[1], d.top]));
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          Fd.push([k0 + i, k0 + j, k0 + 4 + j], [k0 + i, k0 + 4 + j, k0 + 4 + i]);
        }
        Fd.push([k0 + 4, k0 + 5, k0 + 6], [k0 + 4, k0 + 6, k0 + 7]);
      } else {
        arker++;
        C.forEach((p, i) => V.push([p[0], p[1], zb[i]]));
        C.forEach((p, i) => V.push([p[0], p[1], d.Zt[i] - th]));
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          Fw.push([k0 + i, k0 + j, k0 + 4 + j], [k0 + i, k0 + 4 + j, k0 + 4 + i]);
        }
        const k1 = V.length;
        C.forEach((p, i) => V.push([p[0], p[1], d.Zt[i]]));
        Fdr.push([k1, k1 + 1, k1 + 2], [k1, k1 + 2, k1 + 3]);
      }
    });
  } catch (e) {}
  // bunn
  const bb = V.length;
  WR.forEach((p, i) => V.push([p[0], p[1], Math.min(zg[i] - 0.3, floor - 0.05)]));
  const Fb = [];
  THREE.ShapeUtils.triangulateShape(WR.map((p) => new THREE.Vector2(p[0], p[1])), []).forEach((t) => Fb.push([bb + t[0], bb + t[2], bb + t[1]]));
  const F = [...Fm, ...Fw, ...Fd, ...Fr, ...Fdr, ...Fu, ...Fb],
    g1 = Fm.length, g2 = g1 + Fw.length, wallF = g2 + Fd.length, g4 = wallF + Fr.length + Fdr.length, roofEnd = g4 + Fu.length;
  const top = Math.max(...V.map((q) => q[2]));
  const pitchFromTris = () => {
    const A2 = [];
    roofTris.forEach((t) => {
      const a = C.V[t[0]], b2 = C.V[t[1]], c = C.V[t[2]],
        u1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], u2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        n2 = [u1[1] * u2[2] - u1[2] * u2[1], u1[2] * u2[0] - u1[0] * u2[2], u1[0] * u2[1] - u1[1] * u2[0]],
        l = Math.hypot(...n2), ang = (Math.acos(Math.min(1, Math.abs(n2[2]) / (l || 1))) * 180) / Math.PI;
      l > 1e-4 && A2.push([Math.round(ang), l / 2]);
    });
    const W = {};
    A2.forEach(([g, w]) => (W[Math.round(g / 2) * 2] = (W[Math.round(g / 2) * 2] || 0) + w));
    const tot = A2.reduce((s2, x) => s2 + x[1], 0);
    return Object.entries(W).filter(([g, w]) => w > 0.15 * tot).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([g]) => +g);
  };
  const dType = () =>
    DR.flatShare > 0.85 ? (DR.levels > 1 ? `flatt tak i ${DR.levels} høyder` : "flatt tak") : DR.flatShare > 0.3 ? "sammensatt tak (flatt og skrått)" : `skrått tak med ${DR.nFlater} takflater`;
  return {
    V, F, wallF, roofEnd, top, gmin,
    grp: { mur: [0, g1], wall: [g1, g2], det: [g2, wallF], roof: [wallF, g4], under: [g4, roofEnd] },
    hus: {
      type: useData ? dType() : [...new Set(m.parts.map((p) => p.type))].join(" + "),
      metode: useData ? "data" : "modell",
      avvik: C.mae,
      pitch: pitchFromTris().filter((g) => g > 2),
      eave: Math.min(...zt) + th - gmin,
      ridge: (useData ? DR.zTop : m.top) - gmin,
      floorOver: floor - gmin,
      ov: realOv,
      pipes, arker,
      guess: !useData && m.parts.some((p) => p.guess),
      parts: useData ? DR.nFlater : m.parts.length,
    },
  };
}



// ---------- flyfoto: hvilken vei går mønet? ----------
// På et saltak er den ene takflaten i sol og den andre i skygge. Langs riktig retning finnes et tydelig sprang i lysstyrke.
async function H_fotoPrep() {
  if (D._fotoImg !== undefined) return D._fotoImg;
  D._fotoImg = null;
  try {
    const c = await getTex("foto"), x = c.getContext("2d");
    D._fotoImg = { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height, e: texExt() };
  } catch (e) {}
  return D._fotoImg;
}
function H_fotoAxis(R) {
  const I = D._fotoImg;
  if (!I || R.length < 3) return null;
  const th = rfAxis(R), c = Math.cos(th), s = Math.sin(th), RR = R.concat([R[0]]),
    xs = R.map((p) => p[0]), ys = R.map((p) => p[1]), P = [];
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.3)
    for (let y = Math.min(...ys); y < Math.max(...ys); y += 0.3) {
      if (!pip([x, y], RR) || H_edgeDist([x, y], R) < 0.6) continue;
      const px = Math.floor(((x - I.e.x0) / I.e.w) * I.w), py = Math.floor(((I.e.y1 - y) / I.e.h) * I.h);
      if (px < 0 || py < 0 || px >= I.w || py >= I.h) continue;
      const k = 4 * (py * I.w + px);
      P.push([x * c + y * s, -x * s + y * c, 0.3 * I.d[k] + 0.59 * I.d[k + 1] + 0.11 * I.d[k + 2]]);
    }
  if (P.length < 30) return null;
  const score = (ix) => {
    // sorter etter koordinaten på tvers av en mulig møneretning og finn det beste delepunktet
    const Q = P.map((p) => [p[ix], p[2]]).sort((a, b) => a[0] - b[0]), n = Q.length;
    let tot = 0;
    Q.forEach((q) => (tot += q[1]));
    let best = 0, acc = 0;
    for (let i = Math.floor(0.25 * n); i < Math.floor(0.75 * n); i++) {
      acc = Q.slice(0, i).reduce((s2, q) => s2 + q[1], 0);
      const m1 = acc / i, m2 = (tot - acc) / (n - i);
      best = Math.max(best, Math.abs(m1 - m2));
      i += Math.max(1, Math.floor(n / 60)) - 1;
    }
    return best;
  };
  const su = score(1), sv = score(0); // su: mønet langs u (sprang på tvers, i v)
  const hi = Math.max(su, sv), lo = Math.min(su, sv);
  if (hi < 10 || hi < 1.35 * lo) return null;
  return { along: su > sv ? "u" : "v", th, score: hi };
}

// ---------- tak ut fra egne mål (eller anslått) ----------
// Valmtak: høyden øker med avstanden til nærmeste vegg. Saltak: som valm, men endeveggene (korte gavler) teller ikke.
function H_synthZ(R, zG, o) {
  const n = R.length, E = [];
  for (let i = 0; i < n; i++) {
    const a = R[i], b = R[(i + 1) % n], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    E.push({ a, b, L: L2 });
  }
  const conv = (i) => {
    const p = R[(i - 1 + n) % n], q = R[i], r = R[(i + 1) % n];
    return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) > 0;
  };
  const end = E.map((e, i) => conv(i) && conv((i + 1) % n));
  const form = o.form || "saltak";
  // møneretning: husets hovedakse (eller på tvers); endevegger på tvers av mønet blir gavler
  let th = rfAxis(R);
  "tvers" === form && (th += Math.PI / 2);
  const inc = E.map((e, i) => {
    if ("valm" === form || "pult" === form || "flatt" === form) return !0;
    const ang = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]);
    let dd = Math.abs((((ang - th) * 180) / Math.PI) % 180);
    dd > 90 && (dd = 180 - dd);
    // på tvers av mønet (mer enn 55°) og med to utadgående hjørner = gavl
    return !(dd > 55 && end[i]);
  });
  const zBase = Math.min(...R.map((p) => zG(p[0], p[1]))) + (o.eave || 2.6), tp = Math.tan(((o.pitch || 30) * Math.PI) / 180),
    zTop = o.ridge ? Math.min(...R.map((p) => zG(p[0], p[1]))) + o.ridge : 1 / 0;
  let low = null;
  "pult" === form && (low = E.slice().sort((a, b) => b.L - a.L)[0]);
  return (x, y) => {
    if ("flatt" === form) return zBase;
    let d;
    if (low) {
      const dx = low.b[0] - low.a[0], dy = low.b[1] - low.a[1];
      d = Math.abs(dy * (x - low.a[0]) - dx * (y - low.a[1])) / (low.L || 1);
    } else {
      d = 1 / 0;
      E.forEach((e, i) => inc[i] && (d = Math.min(d, segDist([x, y], e.a, e.b))));
      d === 1 / 0 && (d = 0);
    }
    return Math.min(zTop, zBase + tp * d);
  };
}
const H_bkey = (b) => {
  const R = P2(b.g)[0][0];
  return Math.round(R.reduce((s2, p) => s2 + p[0], 0) / R.length) + "_" + Math.round(R.reduce((s2, p) => s2 + p[1], 0) / R.length);
};
const H_FORMS = { auto: "Fra laserdata", saltak: "Saltak", tvers: "Saltak, møne på tvers", valm: "Valmtak", pult: "Pulttak", flatt: "Flatt tak" };

// ---------- deler av huset som er nyere enn laserdataene ----------
// Kartomrisset (FKB) oppdateres oftere enn laserskanningen. Der omrisset har bygg, men laserdataene bare viser bakke,
// lager vi høyder for et saltak med samme takfot og takvinkel som resten av huset, langs delens lengste retning.
function H_fillMissing(b, G, zS, zG) {
  const R = H_ccw(P2(b.g)[0][0].slice(0, -1)), RR = R.concat([R[0]]), r = 0.5,
    xs = R.map((p) => p[0]), ys = R.map((p) => p[1]),
    x0 = Math.min(...xs), y0 = Math.min(...ys), nx = Math.ceil((Math.max(...xs) - x0) / r), ny = Math.ceil((Math.max(...ys) - y0) / r);
  if (nx * ny > 60000) return null;
  const miss = new Uint8Array(nx * ny), hs = [];
  let nIn = 0, nMiss = 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * r, y = y0 + (j + 0.5) * r;
      if (!pip([x, y], RR) || H_edgeDist([x, y], R) < 0.5) continue;
      nIn++;
      const h = zS(x, y) - zG(x, y);
      if (!(h == h)) continue;
      h < 1.2 ? ((miss[j * nx + i] = 1), nMiss++) : hs.push(h);
    }
  if (!nIn || nMiss < 0.12 * nIn || nMiss * r * r < 6 || hs.length < 8) return null;
  hs.sort((a, b2) => a - b2);
  const eaveRel = Math.max(2.3, hs[Math.floor(0.12 * (hs.length - 1))]), ridgeRel = hs[Math.floor(0.97 * (hs.length - 1))];
  // manglende ruter → stykker (rader slås sammen) → rette kanter
  let acc = null;
  for (let j = 0; j < ny; j++) {
    let i = 0;
    while (i < nx) {
      if (!miss[j * nx + i]) { i++; continue; }
      let e = i;
      while (e + 1 < nx && miss[j * nx + e + 1]) e++;
      const rc = turf.polygon([[[x0 + i * r, y0 + j * r], [x0 + (e + 1) * r, y0 + j * r], [x0 + (e + 1) * r, y0 + (j + 1) * r], [x0 + i * r, y0 + (j + 1) * r], [x0 + i * r, y0 + j * r]]]);
      acc = acc ? safe(() => turf.union(acc, rc)) || acc : rc;
      i = e + 1;
    }
  }
  if (!acc) return null;
  const ringP = turf.polygon([RR]);
  const parts = [];
  P2like(acc).forEach((poly) => {
    // utvid litt mot omrisset (kantrutene ble hoppet over), klipp mot omrisset
    const reg = H_regular(poly[0].slice(0, -1), 0.6, 0.35, 20);
    const f = turf.polygon([[...reg, reg[0]]]);
    const A = polyA(f);
    if (A < 4) return;
    // hovedretning og bredde
    const pts = reg, th = rfAxis(pts), c = Math.cos(th), s2 = Math.sin(th);
    const us = pts.map((p) => p[0] * c + p[1] * s2), vs = pts.map((p) => -p[0] * s2 + p[1] * c);
    let u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
    // mønet: retning fra flyfotoet hvis det er tydelig, ellers langs den lengste siden
    let along = u1 - u0 >= v1 - v0;
    const fa = H_fotoAxis(pts);
    fa && (along = "u" === fa.along);
    parts.push({ f, A, c, s: s2, u0, u1, v0, v1, along, bb: turf.bbox(f) });
  });
  if (!parts.length) return null;
  const roofPitch = Math.max(0.35, Math.min(0.9, (ridgeRel - eaveRel) / 2.5));
  const synth = (x, y) => {
    for (const p of parts) {
      if (x < p.bb[0] - 0.6 || x > p.bb[2] + 0.6 || y < p.bb[1] - 0.6 || y > p.bb[3] + 0.6) continue;
      const u = x * p.c + y * p.s, v = -x * p.s + y * p.c;
      const half = p.along ? (p.v1 - p.v0) / 2 : (p.u1 - p.u0) / 2, mid = p.along ? (p.v0 + p.v1) / 2 : (p.u0 + p.u1) / 2, q = p.along ? v : u;
      const rise = Math.min(roofPitch * half, Math.max(0.6, ridgeRel - eaveRel));
      const d = Math.max(0, half - Math.abs(q - mid));
      return zG(x, y) + eaveRel + (half > 0 ? (rise * d) / half : 0);
    }
    return null;
  };
  const zS2 = (x, y) => {
    const z = zS(x, y);
    if (z == z && z - zG(x, y) >= 1.2) return z;
    const t = synth(x, y);
    return t == null ? z : t;
  };
  const pitchDeg = Math.max(18, Math.min(45, (Math.atan(Math.max(0.3, ridgeRel - eaveRel) / 2.5) * 180) / Math.PI));
  return { zS2, missA: nMiss * r * r, share: nMiss / nIn, parts: parts.length, eaveRel, ridgeRel, pitchDeg };
}

// ---------- kobling mot app.js: alle bygg på tomta går via det detaljerte huset ----------

// ---------- kommunekartet (FKB-Bygning): takkanter og mønelinjer ----------
// Kartverkets FKB-WMS «bygningsavgrensning» tegner takkanter svart og mønelinjer grått. Kartet oppdateres fra
// flyfoto oftere enn laserdataene, så møneretning og plassering er riktig også for nyere tilbygg.
const FKB_LINES = "https://wms.geonorge.no/skwms1/wms.fkb";
async function H_fkbPrep() {
  if (!D || !D.F || !D.F.bygg) return null;
  if (D._fkbL !== undefined) return D._fkbL;
  const own = D.F.bygg.filter(H_own);
  if (!own.length) return null;
  D._fkbL = null;
  const P = own.flatMap((b) => P2(b.g).flat(2)),
    pad = 6,
    x0 = Math.floor(Math.min(...P.map((p) => p[0])) - pad),
    x1 = Math.ceil(Math.max(...P.map((p) => p[0])) + pad),
    y0 = Math.floor(Math.min(...P.map((p) => p[1])) - pad),
    y1 = Math.ceil(Math.max(...P.map((p) => p[1])) + pad);
  const res = Math.max(0.06, Math.max(x1 - x0, y1 - y0) / 2400),
    W = Math.round((x1 - x0) / res),
    H = Math.round((y1 - y0) / res),
    u = FKB_LINES + "?" + new URLSearchParams({ service: "WMS", version: "1.3.0", request: "GetMap", layers: "bygningsavgrensning", styles: "", crs: "EPSG:25833", bbox: [x0 + O[0], y0 + O[1], x1 + O[0], y1 + O[1]].join(","), width: W, height: H, format: "image/png", transparent: "true" });
  try {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.src = u;
    await Promise.race([im.decode(), new Promise((_, rej) => setTimeout(() => rej("tid"), 20000))]);
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const cx = c.getContext("2d");
    cx.drawImage(im, 0, 0);
    const d = cx.getImageData(0, 0, W, H).data, grey = [];
    let dark = 0;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const k = 4 * (j * W + i), r = d[k];
        if (d[k + 3] < 100) continue;
        if (r < 35) dark++;
        else if (r <= 140 && Math.abs(r - d[k + 1]) < 12 && Math.abs(r - d[k + 2]) < 12) grey.push([x0 + (i + 0.5) * res, y1 - (j + 0.5) * res]);
      }
    D._fkbL = { segs: H_fkbSegs(grey, res), dark, res, n: grey.length };
  } catch (e) {
    console.warn("Kommunekartet (FKB) svarte ikke", e);
  }
  return D._fkbL;
}
// rette linjestykker i de grå pikslene (RANSAC, fast frø så resultatet blir likt hver gang)
function H_fkbSegs(P, res) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647),
    tol = Math.max(0.09, 1.3 * res), out = [];
  let pts = P.slice();
  for (let it = 0; it < 40 && pts.length > 12; it++) {
    let best = null;
    for (let k = 0; k < 500; k++) {
      const a = pts[(rnd() * pts.length) | 0], b = pts[(rnd() * pts.length) | 0], L0 = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L0 < 0.8) continue;
      const nx = -(b[1] - a[1]) / L0, ny = (b[0] - a[0]) / L0;
      let c = 0;
      for (const p of pts) Math.abs((p[0] - a[0]) * nx + (p[1] - a[1]) * ny) < tol && c++;
      (!best || c > best.c) && (best = { a, nx, ny, c });
    }
    if (!best || best.c < 12) break;
    // inliere langs linja, delt opp der det er hull
    const tx = best.ny, ty = -best.nx, IN = [];
    pts.forEach((p, idx) => {
      Math.abs((p[0] - best.a[0]) * best.nx + (p[1] - best.a[1]) * best.ny) < tol && IN.push({ p, idx, u: (p[0] - best.a[0]) * tx + (p[1] - best.a[1]) * ty });
    });
    IN.sort((a, b) => a.u - b.u);
    const runs = [];
    let cur = [IN[0]];
    for (let i = 1; i < IN.length; i++) IN[i].u - IN[i - 1].u > 0.45 ? (runs.push(cur), (cur = [IN[i]])) : cur.push(IN[i]);
    runs.push(cur);
    const used = new Set();
    let got = 0;
    runs.forEach((r) => {
      const len = r[r.length - 1].u - r[0].u;
      if (len < 1.4 || r.length < (0.6 * len) / res) return;
      // finjuster retningen (PCA)
      const mx = r.reduce((s, q) => s + q.p[0], 0) / r.length, my = r.reduce((s, q) => s + q.p[1], 0) / r.length;
      let sxx = 0, syy = 0, sxy = 0;
      r.forEach((q) => {
        const dx = q.p[0] - mx, dy = q.p[1] - my;
        sxx += dx * dx;
        syy += dy * dy;
        sxy += dx * dy;
      });
      const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(th), uy = Math.sin(th);
      let lo = 1 / 0, hi = -1 / 0;
      r.forEach((q) => {
        const s = (q.p[0] - mx) * ux + (q.p[1] - my) * uy;
        s < lo && (lo = s);
        s > hi && (hi = s);
        used.add(q.idx);
      });
      out.push({ a: [mx + lo * ux, my + lo * uy], b: [mx + hi * ux, my + hi * uy], L: hi - lo });
      got++;
    });
    // ingen gode stykker på denne linja: fjern likevel pikslene så vi ikke prøver samme linje igjen
    got || IN.forEach((q) => used.add(q.idx));
    pts = pts.filter((_, i) => !used.has(i));
  }
  return out;
}
// avstand fra p langs retning d til omrisset
function H_ray(p, d, R) {
  let best = 1 / 0;
  for (let i = 0; i < R.length; i++) {
    const a = R[i], b = R[(i + 1) % R.length], ex = b[0] - a[0], ey = b[1] - a[1], den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den, s = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / den;
    t > 1e-6 && s >= -1e-6 && s <= 1 + 1e-6 && t < best && (best = t);
  }
  return best;
}
// takflater ut fra mønelinjene i kommunekartet. zM: målt overflate (laserdata) der den finnes
function H_fkbRoof(R, zG, zM, opt = {}) {
  const F = D._fkbL;
  if (!F || !F.segs.length) return null;
  const near = (p) => H_pipR(p, R) || H_edgeDist(p, R) < 0.8,
    ax = rfAxis(R),
    rel = (p) => (zM ? zM(p[0], p[1]) - zG(p[0], p[1]) : NaN),
    zBase = Math.min(...R.map((p) => zG(p[0], p[1])));
  const RG = [];
  F.segs.forEach((s) => {
    if (s.L < 1.5 || !near(s.a) || !near(s.b) || !H_pipR([(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], R)) return;
    // bare linjer langs eller på tvers av husets akser er møner (skrå linjer er grater og kilrenner)
    let dd = (((Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]) - ax) * 180) / Math.PI) % 90;
    dd < 0 && (dd += 90);
    if (Math.min(dd, 90 - dd) > 14) return;
    const tx = (s.b[0] - s.a[0]) / s.L, ty = (s.b[1] - s.a[1]) / s.L;
    let a = s.a.slice(), b = s.b.slice();
    // møner som slutter like før veggen går helt ut til gavlen
    const ea = H_ray(a, [-tx, -ty], R), eb = H_ray(b, [tx, ty], R);
    ea < 1.2 && ((a = [a[0] - tx * ea, a[1] - ty * ea]));
    eb < 1.2 && ((b = [b[0] + tx * eb, b[1] + ty * eb]));
    // ende mot en vegg er gavl (taket slutter der), ellers valm. Et tydelig sprang ned i laserdata
    // rett utenfor enden betyr også gavl mot en lavere del av huset
    const drop = (p, sx, sy) => {
      if (!zM || opt.leftLaser === !1) return !1;
      const zi = zM(p[0] - sx * 0.4, p[1] - sy * 0.4), zo = zM(p[0] + sx * 1.2, p[1] + sy * 1.2);
      return zi == zi && zo == zo && zi - zo > 1;
    };
    const gA = ea < 1.2 || drop(a, -tx, -ty), gB = eb < 1.2 || drop(b, tx, ty);
    const L2 = Math.hypot(b[0] - a[0], b[1] - a[1]), ws = [[], []];
    for (let k = 1; k <= 5; k++) {
      const p = [a[0] + ((b[0] - a[0]) * k) / 6, a[1] + ((b[1] - a[1]) * k) / 6];
      ws[0].push(H_ray(p, [-ty, tx], R));
      ws[1].push(H_ray(p, [ty, -tx], R));
    }
    const med = (v) => v.filter(isFinite).sort((x, y) => x - y)[Math.floor(v.filter(isFinite).length / 2)];
    // halv takbredde: korteste side, så en sidefløy ikke gjør hovedtaket for bredt
    const w = Math.min(med(ws[0]) || 1 / 0, med(ws[1]) || 1 / 0);
    if (!(w > 0.8 && w < 12)) return;
    // kommunekartet tegner også kvister, takopplett og delelinjer grått: der laserdata finnes,
    // må linja være en topp (høyere enn begge sider) for å regnes som møne
    if (zM) {
      const dn = Math.min(1.5, 0.6 * w);
      let ok = 0, all = 0;
      for (let k = 1; k <= 7; k++) {
        const p = [a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8],
          zc = Math.max(zM(p[0], p[1]), zM(p[0] - ty * 0.25, p[1] + tx * 0.25), zM(p[0] + ty * 0.25, p[1] - tx * 0.25)),
          z1 = zM(p[0] - ty * dn, p[1] + tx * dn), z2 = zM(p[0] + ty * dn, p[1] - tx * dn);
        if (!(zc == zc && z1 == z1 && z2 == z2) || rel(p) < 1.5) continue;
        all++;
        zc - Math.max(z1, z2) > 0.2 && ok++;
      }
      if (all >= 3 && ok < 0.5 * all) return;
    }
    // høyder fra laserdata langs mønet og ved takfoten
    const zr = [], ze = [];
    for (let s2 = 0.3; s2 < L2 - 0.3; s2 += 0.4) {
      const p = [a[0] + tx * s2, a[1] + ty * s2], v = rel(p);
      v > 1.5 && zr.push(zM(p[0], p[1]));
      [1, -1].forEach((sg) => {
        const q = [p[0] - sg * ty * (w - 0.5), p[1] + sg * tx * (w - 0.5)];
        H_pipR(q, R) && rel(q) > 1.2 && ze.push(zM(q[0], q[1]));
      });
    }
    const pct = (v, f) => v.slice().sort((x, y) => x - y)[Math.min(v.length - 1, Math.floor(f * v.length))];
    let Zr = zr.length >= 4 ? pct(zr, 0.8) : NaN, pitch = NaN;
    if (Zr == Zr && ze.length >= 4) {
      const Ze = pct(ze, 0.5);
      pitch = (Math.atan2(Zr - Ze, w - 0.5) * 180) / Math.PI;
      (pitch < 8 || pitch > 55) && (pitch = NaN);
    }
    RG.push({ a, b, L: L2, tx, ty, w, Zr, pitch, gA, gB });
  });
  if (!RG.length) return null;
  // takvinkel og takfot: målt der laserdata finnes, ellers fra resten av huset (eller vanlige verdier)
  const mp = RG.filter((r) => r.pitch == r.pitch).map((r) => r.pitch).sort((x, y) => x - y),
    pDef = mp.length ? mp[Math.floor(mp.length / 2)] : 27,
    eRel = RG.filter((r) => r.Zr == r.Zr).map((r) => r.Zr - zBase - Math.tan(((r.pitch == r.pitch ? r.pitch : pDef) * Math.PI) / 180) * r.w).sort((x, y) => x - y),
    eDef = Math.max(2.3, eRel.length ? eRel[Math.floor(eRel.length / 2)] : 2.6);
  RG.forEach((r) => {
    r.pitch == r.pitch || (r.pitch = pDef);
    r.tp = Math.tan((r.pitch * Math.PI) / 180);
    r.est = !(r.Zr == r.Zr);
    // takfoten aldri under 2,3 m (laserdata kan være fra et eldre, lavere hus)
    r.Zr = r.est ? zBase + eDef + r.tp * r.w : Math.max(r.Zr, zBase + 2.3 + r.tp * r.w);
  });
  const zFloor = zBase + eDef;
  // hvert møne dekker sin del av huset: ut til takfoten på sidene, til gavlen eller som valm i endene.
  // Deler uten møne (lave fløyer, flate tak) tar høyden fra laserdata der de finnes
  const z = (x, y) => {
    let m = -1 / 0;
    for (const r of RG) {
      const dx = x - r.a[0], dy = y - r.a[1], u = dx * r.tx + dy * r.ty, v = Math.abs(-dx * r.ty + dy * r.tx);
      if (v > r.w + 0.6 || (r.gA && u < -0.4) || (r.gB && u > r.L + 0.4)) continue;
      const d = Math.max(v, r.gA ? 0 : -u, r.gB ? 0 : u - r.L);
      d <= r.w + 0.6 && (m = Math.max(m, r.Zr - r.tp * d));
    }
    if (m > -1 / 0) return m;
    // laserdata som er eldre enn huset brukes ikke for delene uten møne
    if (zM && opt.leftLaser !== !1) {
      const v = zM(x, y);
      if (v == v && v - zG(x, y) > 1.2) return v;
    }
    return zFloor;
  };
  const measured = RG.filter((r) => !r.est).length;
  return { z, n: RG.length, measured, pitch: Math.round(pDef), eave: eDef, mae: zM && measured ? H_mae(R, z, zM, zG) : null, RG };
}

const H_orig = { bldMesh, add3DBuildings, paneize, bsakHTML };
bldMesh = function (b, zG, zS) {
  // egne mål virker også uten de detaljerte laserdataene (f.eks. når høydedata.no er nede)
  if (H_own(b) && !D._hr) {
    const ovr0 = (H_set().ovr || {})[H_bkey(b)];
    if (ovr0 && ovr0.form && "auto" !== ovr0.form) {
      try {
        const ringR = H_regular(H_ccw(P2(b.g)[0][0].slice(0, -1))), me = H_mesh(b, zG, H_synthZ(ringR, zG, ovr0), 6);
        if (me) {
          me.hus.metode = "egne";
          me.hus.type = H_FORMS[ovr0.form].toLowerCase();
          me.hus.ovr = ovr0;
          me.hus.key = H_bkey(b);
          b._hus = me.hus;
          return me;
        }
      } catch (e) {
        console.warn(e);
      }
    } else if (D._fkbL) {
      // uten laserdata: takform fra kommunekartet, høyder anslått
      try {
        const ringR = H_regular(H_ccw(P2(b.g)[0][0].slice(0, -1))), fk = H_fkbRoof(ringR, zG, null), me = fk && H_mesh(b, zG, fk.z, 6);
        if (me) {
          me.hus.metode = "kart";
          me.hus.kart = { n: fk.n, measured: 0 };
          me.hus.key = H_bkey(b);
          b._hus = me.hus;
          return me;
        }
      } catch (e) {
        console.warn(e);
      }
    }
  }
  if (H_own(b) && D._hr) {
    try {
      const G = D._hr, R = P2(b.g)[0][0],
        cx = R.reduce((s, p) => s + p[0], 0) / R.length, cy = R.reduce((s, p) => s + p[1], 0) / R.length,
        gHR = H_at(G, cx, cy, G.z),
        off = zG(cx, cy) - gHR;
      if (off == off) {
        let zHR = (x, y) => {
          const v = H_at(G, x, y, G.s);
          return v == v ? v + off : zS ? zS(x, y) : NaN;
        };
        // egne mål for taket overstyrer laserdata
        const ovr = (H_set().ovr || {})[H_bkey(b)];
        let fill = null, kart = null, kartAlt = null;
        if (ovr && ovr.form && "auto" !== ovr.form) {
          const ringR = H_regular(H_ccw(P2(b.g)[0][0].slice(0, -1)));
          zHR = H_synthZ(ringR, zG, ovr);
        } else {
          // deler som er bygget etter laserskanningen
          const zRaw = zHR;
          try {
            fill = H_fillMissing(b, G, zHR, zG);
          } catch (e) {}
          fill && (zHR = fill.zS2);
          // kommunekartet har mønelinjene: bruk dem når laserdataene mangler deler av huset, eller når de passer godt
          try {
            const sh = fill ? fill.share : 0, fk = H_fkbRoof(H_regular(H_ccw(P2(b.g)[0][0].slice(0, -1))), zG, zRaw, { leftLaser: sh <= 0.05 });
            fk && (sh > 0.05 || !fk.measured || (fk.mae != null && fk.mae < 0.3)) ? ((zHR = fk.z), (kart = fk)) : fk && fk.mae != null && (kartAlt = fk);
          } catch (e) {
            console.warn("Kommunekart-tak feilet", e);
          }
          // stor del mangler i laserdataene: hele huset som rent saltak, møneretning fra flyfotoet,
          // takfot og takvinkel fra delen laserdataene dekker
          if (!kart && fill && fill.share > 0.15) {
            const ringR = H_regular(H_ccw(P2(b.g)[0][0].slice(0, -1))), fa = H_fotoAxis(ringR);
            zHR = H_synthZ(ringR, zG, { form: fa && "v" === fa.along ? "tvers" : "saltak", pitch: Math.round(fill.pitchDeg), eave: +fill.eaveRel.toFixed(1) });
            fill.whole = fa ? "flyfoto" : "lengste side";
          }
        }
        const ar = b.area || Geo.area(b.g), hd = b.h || (b.lev ? 3 * b.lev : 6);
        let me = H_mesh(b, zG, zHR, Math.min(hd, ar < 40 ? 3.6 : 7.5));
        // rene takflater fra kommunekartet foretrekkes når de er nesten like nær laserdata som de målte flatene
        if (me && kartAlt && kartAlt.mae <= me.hus.avvik + 0.25) {
          const me2 = H_mesh(b, zG, kartAlt.z, Math.min(hd, ar < 40 ? 3.6 : 7.5));
          me2 && ((me = me2), (kart = kartAlt));
        }
        if (me) {
          fill && ((me.hus.nyere = fill.missA), (me.hus.nyereShare = fill.share), fill.whole && ((me.hus.metode = "anslatt"), (me.hus.retning = fill.whole)));
          kart && ((me.hus.metode = "kart"), (me.hus.kart = { n: kart.n, measured: kart.measured, mae: kart.mae }), kart.mae != null && (me.hus.avvik = kart.mae));
          ovr && ovr.form && "auto" !== ovr.form && ((me.hus.metode = "egne"), (me.hus.ovr = ovr), (me.hus.nyere = 0), (me.hus.type = H_FORMS[ovr.form].toLowerCase()));
          me.hus.key = H_bkey(b);
          b._hus = me.hus;
          return me;
        }
      }
    } catch (e) {
      console.warn("Detaljert hus feilet", e);
    }
  }
  return H_orig.bldMesh(b, zG, zS);
};

// teksturer (hvit base, fargen kommer fra materialet)
function H_tex(kind) {
  HUS.tx = HUS.tx || {};
  if (HUS.tx[kind]) return HUS.tx[kind];
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, 256, 256);
  if ("ligg" === kind || "staa" === kind) {
    // kledning: bord på ca. 0,18 m (256 px = 2,56 m)
    for (let i = 0; i < 256; i += 18) {
      x.fillStyle = "rgba(0,0,0,.16)";
      "ligg" === kind ? x.fillRect(0, i, 256, 2) : x.fillRect(i, 0, 2, 256);
      x.fillStyle = "rgba(255,255,255,.5)";
      "ligg" === kind ? x.fillRect(0, i + 2, 256, 1) : x.fillRect(i + 2, 0, 1, 256);
    }
  } else if ("puss" === kind) {
    for (let i = 0; i < 2500; i++) {
      x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
      x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
  } else if ("stein" === kind) {
    // takstein/takplater: rader på ca. 0,34 m
    for (let r = 0, j = 0; r < 256; r += 22, j++) {
      x.fillStyle = "rgba(0,0,0,.28)";
      x.fillRect(0, r, 256, 2);
      x.fillStyle = "rgba(0,0,0,.10)";
      x.fillRect(0, r + 2, 256, 5);
      for (let k = (j % 2) * 10; k < 256; k += 20) x.fillRect(k, r, 1, 22);
    }
  } else if ("mur" === kind) {
    for (let i = 0; i < 1800; i++) {
      x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
      x.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return (HUS.tx[kind] = t);
}
// ikke-indeksert geometri med UV i meter (veggbord følger veggen, takrader følger fallet)
function H_geom(V, F, mode, toPos, S) {
  const pos = [], uv = [], sc = 1 / 2.56;
  F.forEach((f) => {
    const a = V[f[0]], b = V[f[1]], c = V[f[2]],
      u1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], u2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      nx = u1[1] * u2[2] - u1[2] * u2[1], ny = u1[2] * u2[0] - u1[0] * u2[2], nz = u1[0] * u2[1] - u1[1] * u2[0],
      nl = Math.hypot(nx, ny, nz) || 1, h = Math.hypot(nx, ny);
    [a, b, c].forEach((p) => {
      pos.push(...toPos(p));
      if ("wall" === mode) {
        const t = h > 1e-6 ? [-ny / h, nx / h] : [1, 0];
        uv.push((p[0] * t[0] + p[1] * t[1]) * sc, p[2] * sc);
      } else {
        const d = h > 1e-6 ? [nx / h, ny / h] : [0, 1], cz = Math.max(0.35, Math.abs(nz) / nl);
        uv.push((p[0] * -d[1] + p[1] * d[0]) * sc, ((p[0] * d[0] + p[1] * d[1]) / cz) * sc);
      }
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
// takfarge: snittfargen i flyfotoet inne på taket (grønt betyr trær, da brukes en nøytral farge)
async function H_roofColor(b) {
  try {
    const c = await getTex("foto"), e = texExt(), x = c.getContext("2d"), R = H_inset(b, 0.8) || H_ccw(P2(b.g)[0][0].slice(0, -1));
    const xs = R.map((p) => p[0]), ys = R.map((p) => p[1]);
    let r = 0, g = 0, bl = 0, n = 0;
    const img = x.getImageData(0, 0, c.width, c.height).data;
    for (let X = Math.min(...xs); X < Math.max(...xs); X += 0.5)
      for (let Y = Math.min(...ys); Y < Math.max(...ys); Y += 0.5) {
        if (!H_pipR([X, Y], R)) continue;
        const px = Math.floor(((X - e.x0) / e.w) * c.width), py = Math.floor(((e.y1 - Y) / e.h) * c.height);
        if (px < 0 || py < 0 || px >= c.width || py >= c.height) continue;
        const k = 4 * (py * c.width + px);
        r += img[k]; g += img[k + 1]; bl += img[k + 2]; n++;
      }
    if (n < 6) return null;
    (r /= n), (g /= n), (bl /= n);
    if (g > r + 12 && g > bl + 6) return null;
    return new THREE.Color(r / 255, g / 255, bl / 255);
  } catch (e) {
    return null;
  }
}
add3DBuildings = function (s, m) {
  const own = D.F.bygg.filter(H_own);
  if (!own.length || !D._hr) return H_orig.add3DBuildings(s, m);
  // de andre byggene som før (vi tegner bare husene på tomta selv)
  const keep = D.F.bygg;
  D.F.bygg = keep.filter((b) => !H_own(b));
  try {
    H_orig.add3DBuildings(s, m);
  } finally {
    D.F.bygg = keep;
  }
  const S = H_set(),
    d = m(0, 0) - zAt(0, 0),
    zS = D.Tdom ? (x, y) => zAt(x, y, D.Tdom) + d : null,
    toPos = (v) => [v[0], v[2], -v[1]],
    edgeM = new THREE.LineBasicMaterial({ color: 0x2f2d2a, transparent: !0, opacity: 0.6 }),
    clad = S.clad || "ligg",
    wallM = new THREE.MeshLambertMaterial({ color: new THREE.Color(S.wall), map: H_tex(clad), side: THREE.DoubleSide }),
    murM = new THREE.MeshLambertMaterial({ color: 0x9c9d98, map: H_tex("mur"), side: THREE.DoubleSide }),
    detM = new THREE.MeshLambertMaterial({ color: 0x5b4c46, side: THREE.DoubleSide }),
    undM = new THREE.MeshLambertMaterial({ color: 0xf2f0ea, side: THREE.DoubleSide }),
    roofM = new THREE.MeshLambertMaterial({ color: new THREE.Color(H_ROOF[S.roof] && "foto" !== S.roof ? H_ROOF[S.roof] : "#55575a"), map: H_tex("stein"), side: THREE.DoubleSide });
  own.forEach((b) => {
    let me;
    try {
      me = bldMesh(b, m, zS);
    } catch (e) {
      me = null;
    }
    if (!me) return;
    const add = (F, mat, mode, edges, kind) => {
      if (!F.length) return;
      const g = H_geom(me.V, F, mode, toPos, S),
        o = new THREE.Mesh(g, mat);
      o.castShadow = o.receiveShadow = !0;
      o.userData.bld = kind || ("roof" === mode ? "roof" : "wall");
      o.userData.own = !0;
      s.add(o);
      edges && s.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), edgeM));
    };
    if (me.grp) {
      const G = me.grp, sl = (r) => me.F.slice(r[0], r[1]);
      add(sl(G.mur), murM, "wall", !0, "mur");
      add(sl(G.wall), wallM, "wall", !0, "wall");
      add(sl(G.det), detM, "wall", !0, "det");
      add(sl(G.roof), roofM, "roof", !0, "roof");
      add(sl(G.under), undM, "wall", !1, "under");
      "foto" === S.roof &&
        H_roofColor(b).then((c) => {
          if (!c) return;
          roofM.userData.c0 = c.getHex();
          typeof ST_isMaq === "function" && ST_isMaq() ? 0 : (roofM.color.copy(c), (roofM.needsUpdate = !0));
        });
    } else {
      add(me.F.slice(0, me.wallF), wallM, "wall", !0);
      add(me.F.slice(me.wallF, me.roofEnd), roofM, "roof", !0);
    }
  });
  D._s3 = s;
  D._m3 = m;
  H_tb3D();
};

// tilbygget fra Tilbygg-modulen i 3D (enkelt volum med pulttak, carport åpen)
function H_tb3D() {
  const s = D._s3, m = D._m3;
  if (!s || !m) return;
  D._tbGrp && (s.remove(D._tbGrp), D._tbGrp.traverse((x) => x.geometry && x.geometry.dispose()));
  if (!D.mod || !D.mod.tb || !D.mod.tb.parts || typeof M_tbEval !== "function") return;
  let E = null;
  try {
    E = M_tbEval();
  } catch (e) {}
  if (!E) return;
  const grp = new THREE.Group(), S = H_set(),
    toPos = (v) => [v[0], v[2], -v[1]],
    wallM = new THREE.MeshLambertMaterial({ color: new THREE.Color(S.wall), map: H_tex(S.clad || "ligg"), side: THREE.DoubleSide }),
    roofM = new THREE.MeshLambertMaterial({ color: 0x4a4c4f, map: H_tex("stein"), side: THREE.DoubleSide }),
    newM = new THREE.LineBasicMaterial({ color: 0x6d4aa8 }),
    hus = E.B.b._hus;
  E.parts.forEach((x) => {
    const C = x.r.pts, s0 = x.side,
      gz = C.map((p) => m(p[0], p[1])),
      g0 = Math.max(...gz) + 0.2,
      eaveAbs = hus ? Math.min(g0 + 2.6 * (x.p.et === "2" ? 2 : 1), (Math.min(...gz) + hus.eave) - 0.3) : g0 + 2.6,
      wallH = x.p.use === "carport" ? 2.4 : Math.max(2.4, eaveAbs - g0),
      fall = x.p.use === "carport" ? 0.05 : 0.18,
      // C[0],C[1] ligger mot huset, C[2],C[3] ute: taket faller utover
      zTop = [g0 + wallH, g0 + wallH, g0 + wallH - fall * x.p.d, g0 + wallH - fall * x.p.d],
      V = [], Fw = [], Fr = [];
    C.forEach((p, i) => V.push([p[0], p[1], gz[i] - 0.2]));
    C.forEach((p, i) => V.push([p[0], p[1], zTop[i]]));
    if (x.p.use !== "carport")
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        Fw.push([i, j, 4 + j], [i, 4 + j, 4 + i]);
      }
    else
      C.forEach((p, i) => {
        // stolper
        const k = V.length, q = 0.08, dz = gz[i] - 0.2, tz = zTop[i];
        [[-q, -q], [q, -q], [q, q], [-q, q]].forEach((o) => V.push([p[0] + o[0], p[1] + o[1], dz]));
        [[-q, -q], [q, -q], [q, q], [-q, q]].forEach((o) => V.push([p[0] + o[0], p[1] + o[1], tz]));
        for (let a = 0; a < 4; a++) {
          const b = (a + 1) % 4;
          Fw.push([k + a, k + b, k + 4 + b], [k + a, k + 4 + b, k + 4 + a]);
        }
      });
    const k = V.length;
    C.forEach((p, i) => V.push([p[0], p[1], zTop[i] + 0.2]));
    Fr.push([k, k + 1, k + 2], [k, k + 2, k + 3]);
    const gW = H_geom(V, Fw, "wall", toPos), gR = H_geom(V, Fr, "roof", toPos);
    [new THREE.Mesh(gW, wallM), new THREE.Mesh(gR, roofM)].forEach((o) => ((o.castShadow = o.receiveShadow = !0), grp.add(o)));
    grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(gW, 28), newM));
    grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(gR, 28), newM));
  });
  s.add(grp);
  D._tbGrp = grp;
}

// ---------- panel: fakta om huset og innstillinger for 3D ----------
function H_factsHTML() {
  let own = (D.F.bygg || []).filter((b) => H_own(b) && b._hus);
  if (!own.length && D._hr === null) {
    // laserdata mangler: vis byggene likevel, så egne mål kan legges inn
    own = (D.F.bygg || []).filter(H_own).map((b) => ((b._hus = b._hus || { type: "laserdata ikke tilgjengelig", metode: "ingen", avvik: 0, pitch: [], eave: 0, ridge: 0, key: H_bkey(b), stub: !0 }), b));
  }
  if (!own.length) return D._hr === null ? "" : `<p class="msub" id="husFacts">Henter laserdata i 0,25 m for huset …</p>`;
  const S = H_set();
  const rows = own
    .sort((a, b) => b.area - a.area)
    .map((b) => {
      const h = b._hus;
      return `<div class="hf"><b>${fmt(b.area)} m² bygg</b> · ${esc(h.type || "tak")}${h.pitch.length ? ", ca. " + [...new Set(h.pitch)].join("/") + "°" : ""}<button class="ib hsEd" data-hk="${esc(h.key || "")}" style="float:right">Juster tak</button><br><span>${h.stub ? "Høydedata.no svarte ikke, så huset vises enkelt. Legg inn mål under «Juster tak», eller last siden på nytt senere" : h.metode === "egne" ? "Taket er laget ut fra dine mål" : h.metode === "kart" ? `Møneretning og takform fra kommunekartet (FKB-Bygning)${h.kart && h.kart.measured ? `, høyder fra laserdata${h.avvik != null ? ", avvik ca. " + fmt(100 * h.avvik) + " cm" : ""}` : ", høyder anslått. Bruk «Juster tak» med mål fra tegningene for sikre høyder"}` : h.metode === "anslatt" ? `Laserdataene er eldre enn deler av huset, så taket er anslått: møneretning fra ${h.retning === "flyfoto" ? "flyfotoet" : "husets lengste side"}, takfot og takvinkel fra den delen laserdataene dekker. Bruk «Juster tak» med mål fra tegningene for et sikkert resultat` : h.metode === "data" ? "Takflatene er målt direkte i laserdata, avvik ca. " + fmt(100 * h.avvik) + " cm" : "Takform tilpasset laserdata, avvik ca. " + fmt(100 * h.avvik) + " cm"}${h.stub ? "" : `. Takfot ca. ${fm1(h.eave)} m og ${h.pitch.length ? "møne" : "høyeste tak"} ca. ${fm1(h.ridge)} m over laveste terreng`}${h.pipes ? `, ${h.pipes} pipe${h.pipes > 1 ? "r" : ""}` : ""}${h.arker ? `, ${h.arker} ark${h.arker > 1 ? "er" : ""}` : ""}${h.floorOver > 0.6 ? `, grunnmur opp til ca. ${fm1(h.floorOver)} m` : ""}.${h.guess ? " Laserdata dekket lite av taket, så formen er anslått." : ""}${h.nyere && h.metode !== "anslatt" ? ` Ca. ${fmt(h.nyere)} m² av bygget finnes ikke i laserdataene (bygget senere), så taket der er ${h.metode === "kart" ? "tegnet ut fra mønelinjene i kommunekartet" : "anslått ut fra resten av huset og flyfotoet"}.` : ""}</span><div class="hsForm" data-hf="${esc(h.key || "")}" hidden></div></div>`;
    })
    .join("");
  return `<div id="husFacts" class="husf"><h3 class="dlh" style="margin-bottom:4px">Huset på tomta i 3D</h3>
  <p class="msub" style="margin:0 0 6px">Laget fra laserdata i 0,25 m med takutstikk, piper og grunnmur. Tallene er målt fra laserdata og bør kontrolleres ved oppmåling.</p>${rows}
  <div class="hset"><label>Fasade<select id="hsWall">${Object.entries(H_COL).map(([k, v]) => `<option value="${v}" ${S.wall === v ? "selected" : ""}>${k}</option>`).join("")}</select></label>
  <label>Kledning<select id="hsClad"><option value="ligg" ${S.clad === "ligg" ? "selected" : ""}>liggende</option><option value="staa" ${S.clad === "staa" ? "selected" : ""}>stående</option><option value="puss" ${S.clad === "puss" ? "selected" : ""}>puss / glatt</option></select></label>
  <label>Tak<select id="hsRoof">${Object.entries(H_ROOF).map(([k, v]) => `<option value="${k}" ${S.roof === k ? "selected" : ""}>${"foto" === k ? v.toLowerCase() : k}</option>`).join("")}</select></label>
  <label>Takutstikk<select id="hsOv">${[0, 0.3, 0.5, 0.7, 0.9].map((v) => `<option value="${v}" ${+S.ov === v ? "selected" : ""}>${fm1(v)} m</option>`).join("")}</select></label></div>
  <button class="ib" id="hs3d">Se huset i 3D</button></div>`;
}
function H_wireFacts() {
  const ch = (id, k, numV) => {
    const el = $("#" + id);
    el &&
      (el.onchange = () => {
        const S = H_set();
        S[k] = numV ? +el.value : el.value;
        H_store.set(H_key(), S);
        (D.F.bygg || []).forEach((b) => delete b._hus);
        R3 ? init3D() : H_compute();
        H_compute();
        H_renderFacts();
        toast("Huset er oppdatert i 3D");
      });
  };
  ch("hsWall", "wall");
  ch("hsClad", "clad");
  ch("hsRoof", "roof");
  ch("hsOv", "ov", !0);
  document.querySelectorAll(".hsEd").forEach((btn) => (btn.onclick = () => H_editForm(btn.dataset.hk)));
  $("#hs3d") && ($("#hs3d").onclick = () => (setView("3d"), setTimeout(() => R3 && R3.focusHouse && R3.focusHouse(), 300)));
}

function H_editForm(k) {
  const box = document.querySelector(`.hsForm[data-hf="${CSS.escape(k)}"]`);
  if (!box) return;
  if (!box.hidden) return void (box.hidden = !0);
  const S = H_set(), o = (S.ovr || {})[k] || {}, b = D.F.bygg.find((x) => H_own(x) && x._hus && x._hus.key === k), h = (b && b._hus) || {};
  box.hidden = !1;
  box.innerHTML = `<div class="hset" style="margin-top:8px">
    <label>Takform<select data-f="form">${Object.entries(H_FORMS).map(([v, t]) => `<option value="${v}" ${(o.form || "auto") === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <label>Takvinkel (°)<input type="number" data-f="pitch" min="0" max="60" step="1" value="${o.pitch ?? (h.pitch && h.pitch[0]) ?? 30}"></label>
    <label>Takfot over terreng (m)<input type="number" data-f="eave" min="1.8" max="15" step="0.1" value="${o.eave ?? (h.eave ? h.eave.toFixed(1) : 2.6)}"></label>
    <label>Møne over terreng (m), valgfritt<input type="number" data-f="ridge" min="2" max="25" step="0.1" value="${o.ridge ?? ""}" placeholder="ingen grense"></label></div>
    <p class="msub" style="margin:2px 0 8px">Mål fra tegninger eller oppmåling gir riktigst modell. Saltak følger husets fløyer, med gavl i endene.</p>
    <div style="display:flex;gap:8px"><button class="btn sm dark hsOk">Bruk målene</button><button class="btn sm quiet hsAuto">Tilbake til laserdata</button></div>`;
  const save = (val) => {
    const S2 = H_set();
    S2.ovr = S2.ovr || {};
    val ? (S2.ovr[k] = val) : delete S2.ovr[k];
    H_store.set(H_key(), S2);
    (D.F.bygg || []).forEach((x) => delete x._hus);
    R3 ? init3D() : 0;
    H_compute();
    H_renderFacts();
    toast(val ? "Taket er laget ut fra målene dine" : "Taket følger laserdata igjen");
  };
  box.querySelector(".hsOk").onclick = () => {
    const g = (f) => box.querySelector(`[data-f="${f}"]`).value;
    const form = g("form");
    if ("auto" === form) return save(null);
    save({ form, pitch: +g("pitch") || 30, eave: +g("eave") || 2.6, ridge: g("ridge") ? +g("ridge") : null });
  };
  box.querySelector(".hsAuto").onclick = () => save(null);
}
function H_renderFacts() {
  let el = $("#husFacts");
  if (!el) {
    const anchor = $("#modGrid") || $("#tfTeaser");
    if (!anchor) return;
    anchor.insertAdjacentHTML("afterend", '<div id="husFacts"></div>');
    el = $("#husFacts");
  }
  (D.F.bygg || []).some((b) => H_own(b) && !b._hus) && H_compute();
  el.outerHTML = H_factsHTML() || '<div id="husFacts"></div>';
  H_wireFacts();
}
// beregn husene (uten 3D) så tallene kan vises i panelet med en gang
function H_compute() {
  if (!D._hr && !Object.keys(H_set().ovr || {}).length && !(D._fkbL && D._fkbL.segs.length)) return;
  const d = 0, zG = (x, y) => zAt(x, y);
  D.F.bygg.filter(H_own).forEach((b) => {
    if (b._hus && !b._hus.stub) return;
    b._hus && b._hus.stub && delete b._hus;
    try {
      bldMesh(b, zG, D.Tdom ? (x, y) => zAt(x, y, D.Tdom) + d : null);
    } catch (e) {}
  });
}
paneize = function () {
  try {
    H_orig.paneize();
  } finally {
    try {
      H_pane();
    } catch (e) {
      console.warn(e);
    }
  }
};
function H_pane(tries = 0) {
  if (!D || !D.plot || !$("#pSecs")) return;
  // byggene kan komme litt etter første visning: prøv igjen
  if (!(D.F.bygg || []).some(H_own) && tries < 10) {
    const d0 = D;
    return void setTimeout(() => D === d0 && H_pane(tries + 1), 2500);
  }
  if (!$("#modCssH")) {
    const st = document.createElement("style");
    st.id = "modCssH";
    st.textContent = `.husf{margin:18px 0 6px}.husf .hf{font-size:13.5px;padding:7px 0;border-bottom:1px solid var(--line)}.husf .hf span{color:var(--muted);font-size:12.5px}
.hset{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0 6px}.hset label{display:flex;flex-direction:column;gap:3px;font-size:12.5px;color:var(--muted)}
.hset select,.hset input{font:inherit;font-size:13.5px;color:var(--ink);border:1px solid var(--line2);border-radius:8px;padding:6px 8px;background:#fff}@media print{.hset,#hs3d{display:none}}`;
    document.head.appendChild(st);
  }
  // byggene kan ha blitt byttet ut (justert mot laserdata): regn ut på nytt
  D._hr && (D.F.bygg || []).some((b) => H_own(b) && !b._hus) && H_compute();
  // fakta under nøkkeltallene (før detaljlisten)
  const anchor = $("#modGrid") || $("#tfTeaser");
  anchor && !$("#husFacts") && anchor.insertAdjacentHTML("afterend", H_factsHTML() || '<div id="husFacts"></div>');
  H_wireFacts();
  if (D._hr === undefined) {
    H_load().then(async (G) => {
      if (!G) {
        // høydedata.no svarer av og til sent: prøv igjen to ganger
        const d0 = D;
        D._hrTry = (D._hrTry || 0) + 1;
        D._hrTry <= 2 && D._hr === null && setTimeout(() => D === d0 && ((D._hr = undefined), H_pane()), 6000 * D._hrTry);
        // takform fra kommunekartet også uten laserdata
        H_fkbPrep().then((f) => {
          if (D !== d0 || !f || !f.segs.length || D._hr) return;
          (D.F.bygg || []).forEach((x) => H_own(x) && delete x._hus);
          H_compute();
          H_renderFacts();
          R3 && init3D();
        });
        return H_renderFacts();
      }
      try {
        await Promise.all([H_fotoPrep(), H_fkbPrep()]);
      } catch (e) {}
      (D.F.bygg || []).forEach((x) => delete x._hus);
      H_compute();
      H_renderFacts();
      const d0 = D;
      setTimeout(() => D === d0 && H_renderFacts(), 6000);
      // 3D allerede åpen: bygg på nytt med det detaljerte huset
      R3 && init3D();
    });
  }
}
// kamera rett på huset
const H_init3D0 = init3D;
init3D = function () {
  H_init3D0();
  if (!R3) return;
  const rf = R3.refresh;
  R3.refresh = function () {
    rf.apply(this, arguments);
    try {
      H_tb3D();
    } catch (e) {}
  };
  R3.focusHouse = () => {
    const b = D.F.bygg.filter(H_own).sort((a, c) => c.area - a.area)[0];
    b && R3.focus && R3.focus();
  };
};
