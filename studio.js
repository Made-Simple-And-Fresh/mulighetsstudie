"use strict";
// ===== Studio-visning (v27): kartet først i fullskjerm, panelet flyter over, hvit arkitektmodell i 3D =====
// Valgt av Espen: verktøy for oss internt, stor plass til 3D og kart/plankart (inspirert av Giraffe og Autodesk Forma).

const ST = { key: "ms_studio" };
const ST_CSS = `
@media (min-width:901px){
  body.studio.inreport .app{display:block;position:relative;height:calc(100vh - 56px)}
  body.studio .stage{position:absolute;inset:0;height:auto!important;border:0!important;border-radius:0}
  body.studio .pane{position:absolute;top:14px;left:14px;bottom:14px;width:410px;border:1px solid var(--line);border-radius:16px;
    box-shadow:0 10px 34px rgba(20,26,23,.16),0 1px 3px rgba(20,26,23,.08);background:rgba(255,255,255,.97);z-index:6;
    padding:20px 22px 34px;transition:transform .28s cubic-bezier(.3,.7,.2,1),opacity .2s}
  body.studio.pane-min .pane{transform:translateX(calc(-100% - 20px));opacity:0;pointer-events:none}
  body.studio .stage .mtools,body.studio .stage .infocard,body.studio .p3wrap .tools3{left:calc(var(--pl) + 12px)!important;transition:left .28s cubic-bezier(.3,.7,.2,1)}
  body.studio{--pl:438px}
  body.studio.pane-min{--pl:58px}
  body.studio .p3wrap .tools3{max-width:calc(100% - var(--pl) - 150px)}
  body.studio .p3wrap .sunbar{padding-left:calc(var(--pl) + 10px)}
  body.studio .p3wrap .cap{padding-left:calc(var(--pl) + 12px)}
  #stTog{display:none}
  body.studio #stTog{display:flex;position:absolute;z-index:7;top:26px;left:calc(var(--pl) - 22px);width:30px;height:30px;align-items:center;justify-content:center;
    border:1px solid var(--line);background:#fff;border-radius:9px;box-shadow:0 2px 8px rgba(20,26,23,.12);font-size:15px;color:var(--ink);cursor:pointer;transition:left .28s cubic-bezier(.3,.7,.2,1)}
  body.studio.pane-min #stTog{left:14px}
  #stTog:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
}
@media (prefers-reduced-motion:reduce){body.studio .pane,body.studio #stTog,body.studio .stage .mtools{transition:none}}
`;
function ST_css() {
  if ($("#stCss")) return;
  const s = document.createElement("style");
  s.id = "stCss";
  s.textContent = ST_CSS;
  document.head.appendChild(s);
}
function ST_on() {
  const v = H_store.get(ST.key, { studio: !0, min: !1 });
  document.body.classList.toggle("studio", v.studio !== !1);
  document.body.classList.toggle("pane-min", !!v.min);
  return v;
}
function ST_toggle() {
  const v = H_store.get(ST.key, { studio: !0, min: !1 });
  v.min = !v.min;
  H_store.set(ST.key, v);
  ST_on();
  const b = $("#stTog");
  b && ((b.textContent = v.min ? "›" : "‹"), b.setAttribute("aria-label", v.min ? "Vis panelet" : "Skjul panelet"), b.setAttribute("aria-expanded", String(!v.min)));
  // kart og 3D tilpasser seg ny bredde
  setTimeout(() => window.dispatchEvent(new Event("resize")), 300);
}

// ---------- hvit arkitektmodell i 3D ----------
const ST_MAQ = { wall: 0xf4f2ed, roof: 0xe4e1da, mur: 0xd9d6cf, det: 0xd2cec6, under: 0xf4f2ed, own: 0xfbfaf7 };
function ST_isMaq() {
  return "modell" === (D && D.layers && D.layers.bg3);
}
// bakgrunn «modell»: lys, nøytral flate med svak terrengskygge
const ST_getTex0 = getTex;
getTex = function (kind) {
  if ("modell" !== kind) return ST_getTex0(kind);
  D.tex = D.tex || {};
  if (D.tex.modell) return D.tex.modell;
  return (D.tex.modell = (async () => {
    const ext = texExt(), N = 2048, c = document.createElement("canvas");
    c.width = c.height = N;
    const x = c.getContext("2d");
    x.fillStyle = "#e9e6df";
    x.fillRect(0, 0, N, N);
    try {
      const t = await Promise.resolve(texTerreng(ext, N));
      x.globalAlpha = 0.3;
      x.globalCompositeOperation = "multiply";
      x.drawImage(t, 0, 0, N, N);
      x.globalAlpha = 1;
      x.globalCompositeOperation = "source-over";
    } catch (e) {}
    return c;
  })());
};
function ST_style() {
  const s = D && D._s3;
  if (!s) return;
  const maq = ST_isMaq();
  s.traverse((o) => {
    const k = o.userData && o.userData.bld;
    if (!k || !o.material || !o.material.color) return;
    const m = o.material;
    m.userData.c0 == null && ((m.userData.c0 = m.color.getHex()), (m.userData.m0 = m.map || null));
    if (maq) {
      m.color.setHex(o.userData.own && "wall" === k ? ST_MAQ.own : ST_MAQ[k] || ST_MAQ.wall);
      m.map = null;
    } else {
      m.color.setHex(m.userData.c0);
      m.map = m.userData.m0;
    }
    m.needsUpdate = !0;
  });
}
// merk byggene i scenen (hus.js legger dem til), så stilen kan byttes uten å bygge 3D på nytt
const ST_add0 = add3DBuildings;
add3DBuildings = function (s, m) {
  const n0 = s.children.length;
  ST_add0(s, m);
  // én kopi av materialet per mesh, så fargene kan settes hver for seg
  s.children.slice(n0).forEach((o) => {
    if (!o.isMesh || !o.material || !o.material.color || o.userData.bld) return;
    const hex = o.material.color.getHex();
    o.material = o.material.clone();
    o.userData.bld = hex === 0x6f6b66 || hex === 0x7d6f5e ? "roof" : "wall";
  });
  ST_style();
};

// ---------- kobling ----------
const ST_pane0 = paneize;
paneize = function () {
  try {
    ST_pane0();
  } finally {
    try {
      ST_css();
      ST_on();
      // standard i 3D: hvit modell
      D && D.layers && !D.layers.bg3 && (D.layers.bg3 = "modell");
      const bg = $("#t3bg");
      bg && !bg.querySelector('[data-v="modell"]') && bg.insertAdjacentHTML("afterbegin", '<button data-v="modell">Modell</button>');
      const st = $("#stage");
      if (st && !$("#stTog")) {
        const v = H_store.get(ST.key, { studio: !0, min: !1 });
        st.insertAdjacentHTML("beforeend", `<button id="stTog" class="noprint" aria-label="${v.min ? "Vis panelet" : "Skjul panelet"}" aria-expanded="${!v.min}" title="Vis eller skjul panelet">${v.min ? "›" : "‹"}</button>`);
        $("#stTog").onclick = ST_toggle;
      }
    } catch (e) {
      console.warn(e);
    }
  }
};
// stilbytte når man velger bakgrunn i 3D
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("#t3bg button");
  b && setTimeout(ST_style, 0);
});
document.addEventListener("keydown", (e) => {
  // «\\» skjuler/viser panelet (som i Figma)
  if ("\\" === e.key && document.body.classList.contains("inreport") && !/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || "")) ST_toggle();
});
