"use strict";
// ===== Moduler (v24): Kommunesaker og dispensasjoner, Tilbygg og Nabo =====
// Lastes etter app.js og bruker de samme globale hjelperne (D, Geo, L, LL, P2, esc, fmt, turf, API …).

const MOD = {
  keys: { saker: "Kommunesaker og dispensasjoner", tilbygg: "Tilbygg", nabo: "Nabo" },
  active: null,
  cache: {},
};

// ---------- felles ----------
const M_fm = (v, d = 1) => fmt(v, d);
const M_chip = (cls, t) => `<span class="chip ${cls}">${t}</span>`;
const M_ptLL = (p) => turf.point(p);
const M_polyLocal = (pts) => turf.polygon([[...pts.map(LL), LL(pts[0])]]);
const M_pathD = (g) =>
  P2(g)
    .map((poly) => poly.map((r) => "M" + r.map((p) => p[0].toFixed(2) + " " + (-p[1]).toFixed(2)).join("L") + "Z").join(""))
    .join("");
const M_scale = () => (typeof VB0 !== "undefined" && VB0 ? Math.max(VB0[2], VB0[3]) / 100 : 1);
const M_knr = () => String(D && D.p ? D.p.knr : "").padStart(4, "0");
const M_store = {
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
const M_modKey = () => "ms_mod_" + studyKey();
function M_save() {
  if (!D || !D.mod) return;
  M_store.set(M_modKey(), { v: 1, tb: D.mod.tb, disp: D.mod.disp, naboR: D.mod.naboR });
}
async function M_fetchText(u, ms = 20000) {
  const c = new AbortController(),
    t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(u, { signal: c.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}
function M_center() {
  return turf.centroid(D.plot).geometry.coordinates;
}
function M_distM(a, b) {
  return turf.distance(turf.point(a), turf.point(b)) * 1000;
}
function M_copy(txt, btn) {
  const done = () => btn && ((btn.textContent = "Kopiert ✓"), setTimeout(() => (btn.textContent = btn.dataset.lbl || "Kopier"), 2200));
  (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject())
    .then(done)
    .catch(() => {
      const ta = document.createElement("textarea");
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        done();
      } catch (e) {
        toast("Kunne ikke kopiere");
      }
      ta.remove();
    });
}

// Kommunenes innsyn (søk i saker) og postmottak
const M_INNSYN = {
  5503: { u: "https://innsynpluss.onacos.no/harstad/sok/", post: "postmottak@harstad.kommune.no", h: "Søk på «Nupsveien» eller gnr/bnr. Dokumenter kan kreve innsynsbegjæring." },
  3907: { u: "https://www.sandefjord.kommune.no/engasjer-deg/politikk-og-innsyn/sok-etter-saker-og-dokumenter/", post: "postmottak@sandefjord.kommune.no" },
  3905: { u: "https://www.tonsberg.kommune.no/innsyn/", post: "postmottak@tonsberg.kommune.no" },
  3903: { u: "https://www.horten.kommune.no/innsyn/", post: "postmottak@horten.kommune.no" },
  301: { u: "https://innsyn.pbe.oslo.kommune.no/saksinnsyn/", post: "postmottak@pbe.oslo.kommune.no" },
  4601: { u: "https://www.bergen.kommune.no/innbyggerhjelpen/planer-bygg-og-eiendom/bygging/byggesak/saksinnsyn", post: "postmottak@bergen.kommune.no" },
};
function M_innsyn() {
  const k = M_INNSYN[+D.p.knr];
  const kn = PM_TC(D.p.kommunenavn || "kommunen");
  return {
    u: k ? k.u : "https://www.google.com/search?q=" + encodeURIComponent(kn + " kommune innsyn postliste byggesak dispensasjon"),
    post: k ? k.post : "postmottak@" + norm(D.p.kommunenavn || "kommune").replace(/[æ]/g, "ae").replace(/[ø]/g, "o").replace(/[å]/g, "a").replace(/\s+/g, "-") + ".kommune.no",
    h: k && k.h ? k.h : "Søk på veinavn eller gnr/bnr i kommunens postliste.",
    kn,
    known: !!k,
  };
}

// ---------- hindringer på tomta (hva kan det søkes dispensasjon fra) ----------
const M_HK = {
  lnf: { n: "LNF-formål", law: "pbl § 19-2, dispensasjon fra arealformål", disp: !0 },
  strand: { n: "100-metersbeltet langs sjøen", law: "pbl § 1-8, byggeforbud i strandsonen", disp: !0 },
  veg: { n: "Byggegrense mot vei", law: "veglova § 29/30, søknad til vegeier", disp: !0 },
  plan: { n: "Byggegrense i plan", law: "pbl § 19-2, dispensasjon fra planens byggegrense", disp: !0 },
  vass: { n: "Byggeforbud langs vassdrag", law: "kommuneplanens bestemmelser / pbl § 1-8 femte ledd", disp: !0 },
  flom: { n: "Flomfare", law: "TEK17 § 7-2, krever flomfaglig vurdering", disp: !1 },
  skred: { n: "Skred og grunnforhold", law: "TEK17 § 7-3, krever fagkyndig vurdering", disp: !1 },
  hoyspent: { n: "Høyspent", law: "Hensynssone H370, avklares med netteier", disp: !1 },
};
function M_belt() {
  if (D._mBelt !== undefined) return D._mBelt;
  D._mBelt = null;
  try {
    const sea = D.F.kpformal.filter((z) => "sjo" === z.cat && z.geom);
    if (sea.length) {
      const bb = bboxPad(D.plot, 160),
        parts = sea.map((z) => safe(() => turf.bboxClip(z.geom, bb))).filter((g) => g && Geo.area(g) > 1);
      if (parts.length) {
        const s = Geo.union(parts),
          b = s && Geo.buffer(s, 100);
        D._mBelt = b ? Geo.diff(b, s) || b : null;
      }
    }
  } catch (e) {}
  return D._mBelt;
}
function M_hind() {
  if (D._mHind && D._mHindK === D._rpK + "|" + D.bygA) return D._mHind;
  const H = [],
    P = D.plot,
    add = (k, g, extra) => {
      const gi = g ? Geo.inter(P, g) : null,
        a = Geo.area(gi);
      (a > 1 || (extra && extra.force)) && H.push({ k, ...M_HK[k], g: gi, a, ...(extra || {}) });
    };
  const nonByg = (D.zones || []).filter((z) => !BYGCATS.includes(z.cat) && "sjo" !== z.cat);
  nonByg.length && add("lnf", Geo.union(nonByg.map((z) => z.g)));
  const belt = M_belt();
  belt ? add("strand", belt) : D.F.osm && D.F.osm.coast < 100 && H.push({ k: "strand", ...M_HK.strand, g: null, a: null, note: `ca. ${fmt(D.F.osm.coast)} m til sjø` });
  (D.cuts || []).forEach((c) => {
    /^Byggegrense mot/.test(c.what) ? add("veg", c.g, { what: c.what }) : /^Byggegrense i/.test(c.what) && add("plan", c.g, { what: c.what });
  });
  const fl = [...(D.warn || []).filter((w) => "320" === w.code).map((w) => w.g), ...D.F.nve.filter((e) => "flom" === e.kind && e.geom).map((e) => e.geom)];
  fl.length && add("flom", Geo.union(fl));
  const sk = D.F.nve.filter((e) => "flom" !== e.kind && e.geom).map((e) => e.geom);
  sk.length && add("skred", Geo.union(sk));
  const hs = (D.warn || []).filter((w) => "370" === w.code).map((w) => w.g);
  hs.length && add("hoyspent", Geo.union(hs));
  // samme hindring kan komme flere ganger (flere veier) – slå sammen
  const out = [];
  H.forEach((h) => {
    const o = out.find((x) => x.k === h.k);
    o ? ((o.g = Geo.union([o.g, h.g])), (o.a = Geo.area(o.g))) : out.push(h);
  });
  D._mHind = out;
  D._mHindK = D._rpK + "|" + D.bygA;
  return out;
}

// ---------- kommunesaker (register) ----------
const M_ST = {
  innvilget: ["ok", "Innvilget", 3],
  delvis: ["ok", "Delvis innvilget", 2],
  behandling: ["warn", "Under behandling", 1],
  forhand: ["info", "Forhåndsvurdering", 1],
  avsluttet: ["mute", "Avsluttet, utfall ukjent", 0.5],
  omgjort: ["warn", "Omgjort", 0.3],
  avslag: ["bad", "Avslag", -1],
};
const M_TYPE = { tilbygg: "Tilbygg", garasje: "Garasje / carport", fritid: "Fritidsbolig", bolig: "Bolig", naust: "Naust", annet: "Annet" };
function M_userKey() {
  return "ms_saker_" + M_knr();
}
async function M_loadSaker() {
  const knr = M_knr();
  if (!MOD.cache["saker" + knr]) {
    MOD.cache["saker" + knr] = (async () => {
      try {
        const t = await M_fetchText("saker/" + knr + ".json?v=" + Date.now().toString().slice(0, 7), 8000);
        const j = JSON.parse(t);
        return { meta: j, list: (j.saker || []).map((s) => ({ ...s, src: "reg" })) };
      } catch (e) {
        return { meta: null, list: [] };
      }
    })();
  }
  const reg = await MOD.cache["saker" + knr],
    mine = M_store.get(M_userKey(), []).map((s) => ({ ...s, src: "egen" })),
    hidden = new Set(M_store.get(M_userKey() + "_skjul", []));
  const all = [...reg.list.filter((s) => !mine.some((m) => m.id === s.id)), ...mine].filter((s) => !hidden.has(s.id));
  await M_locate(all);
  const c = M_center();
  all.forEach((s) => (s.dist = s.pt ? M_distM(c, s.pt) : null));
  all.sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9));
  D.mod.saker = all;
  D.mod.sakMeta = reg.meta;
  return all;
}
async function M_locate(list) {
  const tg = [...(D.F.teiger || []), ...((D.mod.nabo && D.mod.nabo.teiger) || [])];
  for (const s of list) {
    if (s.pt || !s.gnr) continue;
    const id = s.gnr + "/" + s.bnr;
    const t = tg.find((x) => x.id === id || x.id.startsWith(id + "/"));
    if (t) {
      s.pt = turf.pointOnFeature(t.g).geometry.coordinates;
      s.teig = t.g;
      continue;
    }
    const ck = "teig" + M_knr() + id;
    try {
      MOD.cache[ck] = MOD.cache[ck] || API.teig(D.p.knr, s.gnr, s.bnr);
      const r = await MOD.cache[ck],
        f = (r.features || []).find((x) => x.geometry && /Polygon/.test(x.geometry.type)) || (r.features || [])[0];
      if (f && f.geometry) {
        const g = { type: "Feature", properties: {}, geometry: { type: f.geometry.type, coordinates: fixOrder(f.geometry.coordinates) } };
        s.pt = /Polygon/.test(g.geometry.type) ? turf.pointOnFeature(g).geometry.coordinates : g.geometry.coordinates;
        /Polygon/.test(g.geometry.type) && (s.teig = g);
      }
    } catch (e) {}
  }
}
function M_prec(k) {
  const r = M_prec0(k),
    N = D.mod.nabo;
  if (N && ("none" === r.lvl || "mute" === r.lvl)) {
    const nb = "strand" === k ? N.list.filter((e) => e.inBelt && e.same) : "veg" === k ? N.list.filter((e) => e.closerRoad && e.same) : [];
    if (nb.length) return { ...r, lvl: "warn", txt: `Noe grunnlag: ${nb.length} nabo${nb.length > 1 ? "er" : ""} har bygg ${"strand" === k ? "i beltet" : "nærmere veien"}` };
  }
  return r;
}
function M_prec0(k) {
  const L2 = (D.mod.saker || []).filter((s) => (s.fra || []).includes(k));
  if (!L2.length) return { lvl: "none", txt: "Ingen kjente saker", n: 0, list: [] };
  const near = L2.filter((s) => s.dist != null && s.dist < 2500);
  const won = near.filter((s) => (M_ST[s.status] || [])[2] >= 2);
  const open = near.filter((s) => [1, 0.5].includes((M_ST[s.status] || [])[2]));
  const lost = near.filter((s) => "avslag" === s.status);
  if (won.length) return { lvl: "ok", txt: `Sterkt: ${won.length} innvilget i nærheten`, n: L2.length, list: L2 };
  if (open.length) return { lvl: "warn", txt: `Noe grunnlag: ${open.length} sak${open.length > 1 ? "er" : ""} på strekningen`, n: L2.length, list: L2 };
  if (lost.length) return { lvl: "bad", txt: `Svakt: ${lost.length} avslag i nærheten`, n: L2.length, list: L2 };
  return { lvl: "mute", txt: `${L2.length} sak${L2.length > 1 ? "er" : ""} lenger unna`, n: L2.length, list: L2 };
}
// byggbart areal hvis valgte hindringer får dispensasjon
function M_dispArea() {
  const H = M_hind(),
    on = D.mod.disp || {};
  let a = Geo.buffer(D.plot, -(D.params.nabo ?? 4));
  if (!a) return null;
  const lnfOn = on.lnf || !H.some((h) => "lnf" === h.k);
  !lnfOn && D.bygBase && (a = Geo.inter(a, D.bygBase));
  !lnfOn && !D.bygBase && (a = null);
  if (!a) return null;
  (D.cuts || []).forEach((c) => {
    const k = /^Byggegrense mot/.test(c.what) ? "veg" : /^Byggegrense i/.test(c.what) ? "plan" : "fare";
    if ("fare" === k || !on[k]) a = a && Geo.diff(a, c.g);
  });
  H.forEach((h) => {
    h.g && "strand" === h.k && !on.strand && (a = a && Geo.diff(a, h.g));
  });
  return a && Geo.area(a) > 2 ? a : null;
}
function M_dispDefaults() {
  if (D.mod.disp) return;
  const d = {};
  M_hind().forEach((h) => {
    if (!h.disp) return;
    const p = M_prec(h.k);
    d[h.k] = "ok" === p.lvl || "warn" === p.lvl;
  });
  D.mod.disp = d;
}

function M_sakerHTML() {
  const H = M_hind(),
    S = D.mod.saker || [],
    on = D.mod.disp || {},
    nowA = D.bygA,
    da = M_dispArea(),
    dA = Geo.area(da),
    ins = M_innsyn(),
    meta = D.mod.sakMeta;
  const hrows = H.map((h) => {
    const p = M_prec(h.k);
    return `<tr><td>${h.disp ? `<label class="mck"><input type="checkbox" data-disp="${h.k}" ${on[h.k] ? "checked" : ""}><span></span></label>` : ""}</td><td><b>${esc(h.n)}</b><div class="msub">${esc(h.law)}</div></td><td class="num">${h.a != null ? fmt(h.a) + " m²" : esc(h.note || "–")}</td><td>${h.disp ? M_chip("none" === p.lvl ? "mute" : p.lvl, esc(p.txt)) : M_chip("mute", "Dokumentasjon")}</td></tr>`;
  }).join("");
  const srows = S.length
    ? S.map((s, i) => {
        const st = M_ST[s.status] || ["mute", s.status || "Ukjent", 0];
        return `<div class="msak" data-sak="${i}"><div class="msh"><b>${esc((s.gnr ? s.gnr + "/" + s.bnr : "") + (s.adr ? " · " + s.adr : ""))}</b>${M_chip(st[0], esc(st[1]))}</div>
        <div>${esc(s.tiltak || "")}${(s.fra || []).length ? " · fra " + esc((s.fra || []).map((k) => (M_HK[k] ? M_HK[k].n : k)).join(", ")) : ""}</div>
        <div class="msub">${s.saksnr ? "Sak " + esc(s.saksnr) + " · " : ""}${s.dato ? esc(s.dato) + " · " : ""}${s.dist != null ? fmt(s.dist) + " m unna" : "ikke plassert i kart"}${s.src === "egen" ? " · lagt inn av deg" : ""}</div>
        ${s.notat ? `<div class="msub">${esc(s.notat)}</div>` : ""}
        <div class="mact"><button class="ib" data-sakvis="${i}">Vis i kart</button><button class="ib" data-sakcopy="${i}">Kopier saksnr</button><button class="ib" data-sakdel="${i}">${s.src === "egen" ? "Slett" : "Skjul"}</button></div></div>`;
      }).join("")
    : `<p class="msub">Ingen registrerte saker i ${esc(ins.kn)} ennå. Legg inn saker du finner i postlisten, så oppdateres kartet og vurderingen.</p>`;
  return `<p class="lead">Viser hva tomta hindres av, og hvilke saker kommunen har behandlet i nærheten. Huk av for hindringene du regner med å få dispensasjon fra, så viser kartet hvor det da kan bygges (oransje skravur).</p>
  <div class="mbig"><div><span>Byggbart nå</span><b>${fmt(nowA)} m²</b></div><div class="arr">→</div><div><span>Med valgte dispensasjoner</span><b class="${dA > nowA + 1 ? "up" : ""}">${fmt(dA)} m²</b></div></div>
  <h4 class="mh">Hindringer på tomta</h4>
  ${H.length ? `<table class="mt"><tr><th></th><th>Hva</th><th>På tomta</th><th>Grunnlag i saker</th></tr>${hrows}</table>` : `<p class="msub">Ingen plan- eller lovhindringer funnet på tomta.</p>`}
  <h4 class="mh">Saker i nærheten <span class="msub">(${S.length})</span></h4>
  ${meta ? `<p class="msub">${esc(meta.kilde || "")} Oppdatert ${esc(meta.oppdatert || "")}.</p>` : ""}
  <div class="msaker">${srows}</div>
  <div class="mbtns"><button class="btn" id="mAddSak">+ Legg inn sak</button><a class="btn" href="${esc(ins.u)}" target="_blank" rel="noopener">Søk i ${esc(ins.kn)}s innsyn ↗</a><button class="btn" id="mInnsynMail">Lag innsynsbegjæring</button></div>
  <div id="mSakForm" hidden></div>
  <p class="msub">${esc(ins.h)} Kommunene har ikke åpne data for dispensasjoner, så sakene her er hentet fra postlisten og lagt inn for hånd. <button class="ib" id="mSakExp">Eksporter saker</button> <label class="ib" style="cursor:pointer">Importer<input type="file" id="mSakImp" accept=".json" hidden></label></p>`;
}
function M_sakForm(prefill) {
  const f = $("#mSakForm"),
    p = prefill || {};
  f.hidden = !1;
  f.innerHTML = `<div class="mform"><div class="mg2"><label>Gnr<input id="sfG" type="number" value="${esc(p.gnr ?? D.p.gnr)}"></label><label>Bnr<input id="sfB" type="number" value="${esc(p.bnr ?? "")}"></label></div>
  <label>Adresse<input id="sfA" value="${esc(p.adr || "")}"></label>
  <label>Tiltak<input id="sfT" placeholder="f.eks. tilbygg på hytte, carport" value="${esc(p.tiltak || "")}"></label>
  <div class="mg2"><label>Type<select id="sfTy">${Object.entries(M_TYPE).map(([k, v]) => `<option value="${k}" ${p.type === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
  <label>Utfall<select id="sfS">${Object.entries(M_ST).map(([k, v]) => `<option value="${k}" ${(p.status || "innvilget") === k ? "selected" : ""}>${v[1]}</option>`).join("")}</select></label></div>
  <div class="msub" style="margin:6px 0 2px">Dispensasjon fra</div><div class="mcks">${Object.entries(M_HK).map(([k, v]) => `<label><input type="checkbox" value="${k}" ${(p.fra || []).includes(k) ? "checked" : ""}> ${v.n}</label>`).join("")}</div>
  <div class="mg2"><label>Saksnr<input id="sfN" placeholder="2025/1234" value="${esc(p.saksnr || "")}"></label><label>Dato<input id="sfD" placeholder="2025-05-14" value="${esc(p.dato || "")}"></label></div>
  <label>Notat<input id="sfO" value="${esc(p.notat || "")}"></label>
  <div class="mbtns"><button class="btn pri" id="sfOk">Lagre sak</button><button class="btn quiet" id="sfX">Avbryt</button></div></div>`;
  $("#sfX").onclick = () => (f.hidden = !0);
  $("#sfOk").onclick = async () => {
    const s = {
      id: p.id || "u" + Date.now(),
      gnr: num($("#sfG").value),
      bnr: num($("#sfB").value),
      adr: $("#sfA").value.trim(),
      tiltak: $("#sfT").value.trim(),
      type: $("#sfTy").value,
      status: $("#sfS").value,
      fra: [...f.querySelectorAll(".mcks input:checked")].map((x) => x.value),
      saksnr: $("#sfN").value.trim(),
      dato: $("#sfD").value.trim(),
      notat: $("#sfO").value.trim(),
    };
    if (!s.gnr || !s.bnr) return toast("Fyll inn gnr og bnr");
    const L3 = M_store.get(M_userKey(), []).filter((x) => x.id !== s.id);
    L3.push(s);
    M_store.set(M_userKey(), L3);
    D.mod.disp = null;
    await M_loadSaker();
    M_dispDefaults();
    M_render("saker");
    drawMap(!0);
    toast("Saken er lagret for " + M_innsyn().kn);
  };
}
function M_wireSaker() {
  const box = $("#mod_saker");
  box.querySelectorAll("[data-disp]").forEach(
    (c) =>
      (c.onchange = () => {
        D.mod.disp = { ...(D.mod.disp || {}), [c.dataset.disp]: c.checked };
        M_save();
        M_render("saker");
        drawMap(!0);
      }),
  );
  $("#mAddSak").onclick = () => M_sakForm();
  box.querySelectorAll("[data-sakvis]").forEach(
    (b) =>
      (b.onclick = () => {
        const s = D.mod.saker[+b.dataset.sakvis];
        if (!s || !s.pt) return toast("Saken har ingen plassering");
        D.mod.focus = s.pt;
        setView("kart");
        M_zoomTo(s.pt);
      }),
  );
  box.querySelectorAll("[data-sakcopy]").forEach((b) => {
    b.dataset.lbl = "Kopier saksnr";
    b.onclick = () => {
      const s = D.mod.saker[+b.dataset.sakcopy];
      M_copy(s.saksnr || s.gnr + "/" + s.bnr, b);
    };
  });
  box.querySelectorAll("[data-sakdel]").forEach(
    (b) =>
      (b.onclick = async () => {
        const s = D.mod.saker[+b.dataset.sakdel];
        if (s.src === "egen") M_store.set(M_userKey(), M_store.get(M_userKey(), []).filter((x) => x.id !== s.id));
        else M_store.set(M_userKey() + "_skjul", [...M_store.get(M_userKey() + "_skjul", []), s.id]);
        await M_loadSaker();
        M_render("saker");
        drawMap(!0);
      }),
  );
  $("#mInnsynMail").onclick = () => {
    const ins = M_innsyn(),
      S = (D.mod.saker || []).filter((s) => s.saksnr),
      body = `Hei,\n\nJeg ber om innsyn i vedtak og saksfremlegg i disse sakene:\n\n${S.map((s) => `- ${s.saksnr}: ${s.tiltak} (gnr/bnr ${s.gnr}/${s.bnr}${s.adr ? ", " + s.adr : ""})`).join("\n") || "- (legg inn saksnummer)"}\n\nVi vurderer et lignende tiltak på gnr/bnr ${D.p.gnr}/${D.p.bnr}${D.p.adresse ? ", " + D.p.adresse.split(",")[0] : ""}, og ønsker å se hvordan kommunen har vurdert dispensasjonene.\n\nMed vennlig hilsen\n`;
    location.href = `mailto:${ins.post}?subject=${encodeURIComponent("Innsynsbegjæring – vedtak i saker langs " + ((D.p.adresse || "").split(",")[0].replace(/\s*\d+\w*$/, "") || "veien"))}&body=${encodeURIComponent(body)}`;
  };
  $("#mSakExp").onclick = () => {
    const blob = new Blob([JSON.stringify({ kommune: M_innsyn().kn, knr: M_knr(), oppdatert: new Date().toISOString().slice(0, 10), saker: (D.mod.saker || []).map(({ pt, teig, dist, src, ...s }) => s) }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = M_knr() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  $("#mSakImp").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const j = JSON.parse(await f.text()),
        L3 = M_store.get(M_userKey(), []);
      (j.saker || []).forEach((s) => {
        s.id = s.id || "u" + Math.random().toString(36).slice(2);
        L3.some((x) => x.id === s.id) || L3.push(s);
      });
      M_store.set(M_userKey(), L3);
      await M_loadSaker();
      M_render("saker");
      drawMap(!0);
      toast("Importerte " + (j.saker || []).length + " saker");
    } catch (er) {
      toast("Kunne ikke lese filen");
    }
  };
}

// ---------- tilbygg ----------
const M_USE = {
  bod: { n: "Bod / vindfang", opph: !1 },
  opph: { n: "Kjøkken, stue, soverom", opph: !0 },
  bad: { n: "Bad / våtrom", opph: !0 },
  carport: { n: "Carport / garasje", opph: !1 },
  veranda: { n: "Veranda / utestue", opph: !1 },
};
const M_ROOMS = [
  ["vf", "Vindfang", 3],
  ["bod", "Bod", 3],
  ["kjokken", "Kjøkken", 8],
  ["spise", "Spisestue", 10],
  ["stue", "Stue", 15],
  ["bad", "Bad", 5],
  ["sov", "Soverom", 8],
];
function M_myBlds() {
  const P3 = Geo.buffer(D.plot, 1.5);
  return D.F.bygg.map((b, i) => ({ b, i })).filter(({ b }) => b.on || Geo.area(Geo.inter(b.g, P3)) > 0.4 * b.area);
}
function M_base() {
  const tb = D.mod.tb;
  const mine = M_myBlds();
  if (!mine.length) return null;
  let m = tb && null != tb.base ? mine.find((x) => x.i === tb.base) : null;
  m || (m = mine.filter((x) => x.b.area >= 20).sort((a, b) => b.b.area - a.b.area)[0] || mine.sort((a, b) => b.b.area - a.b.area)[0]);
  return m;
}
function M_frame(b) {
  const R = P2(b.g),
    a = mainAngle(R),
    u = [Math.cos(a), Math.sin(a)],
    v = [-Math.sin(a), Math.cos(a)],
    pts = R.flat(2);
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  pts.forEach((p) => {
    const pu = p[0] * u[0] + p[1] * u[1],
      pv = p[0] * v[0] + p[1] * v[1];
    u0 = Math.min(u0, pu); u1 = Math.max(u1, pu); v0 = Math.min(v0, pv); v1 = Math.max(v1, pv);
  });
  const P = (pu, pv) => [u[0] * pu + v[0] * pv, u[1] * pu + v[1] * pv];
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  const S = [
    { c: P(um, v1), t: u, n: v, len: u1 - u0 },
    { c: P(um, v0), t: [-u[0], -u[1]], n: [-v[0], -v[1]], len: u1 - u0 },
    { c: P(u1, vm), t: [-v[0], -v[1]], n: u, len: v1 - v0 },
    { c: P(u0, vm), t: v, n: [-u[0], -u[1]], len: v1 - v0 },
  ];
  S.forEach((s) => {
    const brg = ((90 - (Math.atan2(s.n[1], s.n[0]) * 180) / Math.PI) % 360 + 360) % 360;
    s.brg = brg;
    s.dir = ["nord", "nordøst", "øst", "sørøst", "sør", "sørvest", "vest", "nordvest"][Math.round(brg / 45) % 8];
  });
  return { S, w: u1 - u0, d: v1 - v0 };
}
function M_rect(F, part) {
  const s = F.S[part.side] || F.S[0],
    w = part.w,
    d = part.d,
    o = part.off || 0,
    m = [s.c[0] + s.t[0] * o - s.n[0] * 0.05, s.c[1] + s.t[1] * o - s.n[1] * 0.05],
    a = [m[0] - (s.t[0] * w) / 2, m[1] - (s.t[1] * w) / 2],
    b = [m[0] + (s.t[0] * w) / 2, m[1] + (s.t[1] * w) / 2],
    pts = [a, b, [b[0] + s.n[0] * d, b[1] + s.n[1] * d], [a[0] + s.n[0] * d, a[1] + s.n[1] * d]];
  return { pts, g: M_polyLocal(pts), area: w * d };
}
// minste avstand (m) fra polygon til tomtegrensen, i lokale koordinater
function M_edgeDist(g, plot) {
  const A = P2(g).flat(1), B = P2(plot).flat(1);
  const sd = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  let m = 1 / 0;
  A.forEach((ra) => B.forEach((rb) => {
    ra.forEach((p) => { for (let i = 1; i < rb.length; i++) m = Math.min(m, sd(p, rb[i - 1], rb[i])); });
    rb.forEach((p) => { for (let i = 1; i < ra.length; i++) m = Math.min(m, sd(p, ra[i - 1], ra[i])); });
  }));
  return m;
}
function M_others(baseI) {
  return D.F.bygg.filter((b, i) => i !== baseI);
}
function M_maxDepth(F, side, w, off, baseI) {
  const allowed = Geo.buffer(D.plot, -(D.params.nabo ?? 4)),
    oth = M_others(baseI).map((b) => b.g);
  let best = 0;
  for (let d = 0.5; d <= 10; d += 0.5) {
    const r = M_rect(F, { side, w, d, off });
    if (!allowed || Geo.area(Geo.diff(r.g, allowed)) > 0.05) break;
    if (oth.some((g) => Geo.area(Geo.inter(r.g, g)) > 0.2)) break;
    best = d;
  }
  return best;
}
function M_tbInit() {
  const B = M_base();
  if (!B) return null;
  if (D.mod.tb && D.mod.tb.parts && D.mod.tb.base === B.i) return D.mod.tb;
  const F = M_frame(B.b);
  // velg fasaden med mest plass, foretrekk siden mot vei/parkering
  const road = adkomst();
  let best = 0, bs = 0;
  F.S.forEach((s, i) => {
    const w = Math.min(s.len, 6),
      md = M_maxDepth(F, i, w, 0, B.i);
    let sc = md * w;
    if (road) {
      const rc = L(turf.pointOnFeature(road.geom).geometry.coordinates);
      const dot = (rc[0] - s.c[0]) * s.n[0] + (rc[1] - s.c[1]) * s.n[1];
      dot > 0 && (sc *= 1.15);
    }
    sc > bs && ((bs = sc), (best = i));
  });
  const s = F.S[best];
  D.mod.tb = {
    base: B.i,
    parts: [{ side: best, w: +Math.min(s.len, 5).toFixed(1), d: 4, off: 0, et: "1", use: "opph" }],
    cur: 0,
    rooms: {},
  };
  return D.mod.tb;
}
function M_tbEval() {
  const tb = M_tbInit();
  if (!tb) return null;
  const B = M_base(),
    F = M_frame(B.b),
    H = M_hind(),
    nabo = D.params.nabo ?? 4,
    exist = M_myBlds().reduce((s, x) => s + x.b.area, 0);
  const parts = tb.parts.map((p, i) => {
    const r = M_rect(F, p),
      dN = M_edgeDist(r.g, D.plot),
      out = Geo.area(Geo.diff(r.g, D.plot)),
      hit = H.map((h) => ({ h, a: h.g ? Geo.area(Geo.inter(r.g, h.g)) : "strand" === h.k ? r.area : 0 })).filter((x) => x.a > 0.2),
      clash = M_others(B.i).filter((b) => Geo.area(Geo.inter(r.g, b.g)) > 0.2).length,
      fac = "2" === p.et ? 2 : "h" === p.et ? 1.4 : 1;
    const roadD = D.F.roads.filter((rd) => rd.setback > 0).map((rd) => ({ rd, d: Geo.minDist(r.g, rd.geom) }));
    return { i, p, r, dN, out, hit, clash, bra: r.area * 0.88 * fac, roadD, side: F.S[p.side] };
  });
  const bya = parts.reduce((s, x) => s + x.r.area, 0),
    bra = parts.reduce((s, x) => s + x.bra, 0),
    opph = parts.some((x) => M_USE[x.p.use] && M_USE[x.p.use].opph),
    minN = Math.min(...parts.map((x) => x.dN)),
    disp = [...new Set(parts.flatMap((x) => x.hit.filter((y) => y.h.disp).map((y) => y.h.k)))],
    dok = [...new Set(parts.flatMap((x) => x.hit.filter((y) => !y.h.disp).map((y) => y.h.k)))],
    pipe = !!tb.pipe;
  let sok, sokLvl;
  if (bya <= 15 && bra <= 15 && !opph && minN >= 4 && !disp.length && parts.length === 1)
    (sok = "Kan være unntatt søknad (SAK10 § 4-1 b): inntil 15 m², ikke rom for varig opphold, minst 4 m fra nabogrensen."), (sokLvl = "ok");
  else if (bya <= 50 && bra <= 50 && parts.length === 1 && !pipe)
    (sok = "Søknad uten ansvarsrett (pbl § 20-4, SAK10 § 3-1 a): ett tilbygg inntil 50 m². Tiltakshaver kan søke selv, men vi lager tegninger og søknad."), (sokLvl = "ok");
  else (sok = "Søknad med ansvarlig søker (pbl § 20-3): over 50 m², flere deler eller pipe."), (sokLvl = "warn");
  disp.length && (sok += " Dispensasjon må søkes uansett (pbl § 19-1), også for tiltak som ellers er unntatt.");
  const total = exist + bya;
  return { tb, B, F, parts, bya, bra, opph, minN, disp, dok, sok, sokLvl, exist, total, nabo };
}
function M_tbResHTML(E) {
  const nb = (D.mod.nabo && D.mod.nabo.stats) || null,
    maxB = D.maxBYA,
    chk = [];
  const ok = (l, t) => chk.push(`<li class="${l}"><span></span>${t}</li>`);
  E.parts.forEach((x, i) => {
    const pre = E.parts.length > 1 ? `Del ${i + 1}: ` : "";
    x.out > 0.2 ? ok("bad", pre + `Går ${fmt(x.out)} m² utenfor tomtegrensen.`) : x.dN < 4 ? ok(x.dN < 1 ? "bad" : "warn", pre + `${M_fm(x.dN)} m fra nabogrensen. Under 4 m krever naboens skriftlige samtykke eller dispensasjon (pbl § 29-4).`) : ok("ok", pre + `${M_fm(x.dN)} m fra nærmeste nabogrense.`);
    x.clash && ok("bad", pre + "Kolliderer med et annet bygg.");
    x.roadD.forEach(({ rd, d }) => d < rd.setback && ok("warn", pre + `${M_fm(d)} m fra midten av ${esc(roadRef(rd))}, byggegrensen er ${rd.setback} m. Søk vegeier (veglova § 30).`));
    x.hit.filter(({ h }) => !("veg" === h.k && x.roadD.length)).forEach(({ h, a }) => ok(h.disp ? "warn" : "info", pre + `${esc(h.n)}${a && h.g ? ` (${fmt(a)} m²)` : ""}: ${esc(h.law)}.`));
  });
  null != maxB && maxB > 0 && !D.dispOnly
    ? ok(E.total > maxB ? "bad" : "ok", `Bebygd areal etter tilbygg ${fmt(E.total)} m², maks ${fmt(maxB)} m².`)
    : ok("info", `Bebygd areal etter tilbygg ${fmt(E.total)} m² (${M_fm((100 * E.total) / D.area)} % av tomta). I LNF styres størrelsen av kommuneplanens bestemmelser for eksisterende fritidsboliger.`);
  nb && nb.n >= 3 && ok(E.total <= nb.p75 ? "ok" : "warn", `Naboene har median ${fmt(nb.med)} m² bebygd (${nb.n} eiendommer). Dere får ${fmt(E.total)} m², ${E.total <= nb.med ? "under medianen" : E.total <= nb.p75 ? "innenfor det vanlige" : "over de fleste naboene"}.`);
  return {
    top: `<div><span>Tilbygg</span><b>${fmt(E.bya)} m² BYA</b></div><div><span>Ca. bruksareal</span><b>${fmt(E.bra)} m² BRA</b></div><div><span>Totalt bebygd</span><b>${fmt(E.total)} m²</b></div>`,
    res: `<div class="msok ${E.sokLvl}">${esc(E.sok)}</div>
  <ul class="mchk">${chk.join("")}</ul>
  ${E.disp.length ? `<p class="msub">Dispensasjoner som trengs: ${E.disp.map((k) => `<b>${esc(M_HK[k].n)}</b> (${esc(M_prec(k).txt.toLowerCase())})`).join(", ")}. Se «Kommunesaker» for presedens.</p>` : ""}`,
  };
}
function M_tbHTML() {
  const E = M_tbEval();
  if (!E) return `<p class="lead">Fant ikke noe bygg på tomta å bygge til. Klikk et bygg i kartet og velg «Bruk som hovedbygg for tilbygg».</p>`;
  const { tb, B, F, parts } = E,
    cur = parts[tb.cur] || parts[0],
    p = cur.p,
    s = F.S[p.side],
    md = M_maxDepth(F, p.side, p.w, p.off || 0, B.i),
    R2 = M_tbResHTML(E);
  const roomSum = M_ROOMS.reduce((sm, [k, , def]) => sm + (tb.rooms[k] ? (tb.rooms[k] === true ? def : +tb.rooms[k]) : 0), 0);
  const tabs = parts.map((x, i) => `<button data-tbpart="${i}" class="${i === tb.cur ? "on" : ""}">${esc({ bod: "Bod", opph: "Rom", bad: "Bad", carport: "Carport", veranda: "Veranda" }[x.p.use] || "Del")} ${i + 1}</button>`).join("");
  return `<p class="lead">Tegn et tilbygg på eksisterende bygg og se med en gang hva som må til: avstander, dispensasjoner, søknadstype og hvordan det står seg mot naboene.</p>
  <div class="mbig" id="tbTop">${R2.top}</div>
  <p class="msub">Bygger på bygget som er ca. ${fmt(B.b.area)} m² (${M_fm(F.w)} × ${M_fm(F.d)} m). Klikk et annet bygg i kartet for å bytte.</p>
  <div class="mtabs">${tabs}<button id="tbAdd" title="Legg til en del, f.eks. carport">+ Del</button>${parts.length > 1 ? `<button id="tbDel" class="quiet">Fjern del</button>` : ""}</div>
  <div class="mform">
    <div class="msub" style="margin-bottom:4px">Fasade</div>
    <div class="seg mseg" id="tbSide">${F.S.map((x, i) => `<button data-v="${i}" class="${i === p.side ? "on" : ""}">Mot ${x.dir}<small>${M_fm(x.len)} m vegg</small></button>`).join("")}</div>
    <label class="mrng">Bredde langs veggen <b id="tbWv">${M_fm(p.w)} m</b><input type="range" id="tbW" min="1.5" max="${Math.max(3, Math.ceil(s.len + 4))}" step="0.1" value="${p.w}"></label>
    <label class="mrng">Dybde ut fra veggen <b id="tbDv">${M_fm(p.d)} m</b><span class="msub" id="tbMd"> · plass til ca. ${M_fm(md)} m før 4-metersgrensen</span><input type="range" id="tbD" min="1" max="10" step="0.1" value="${p.d}"></label>
    <label class="mrng">Forskyv langs veggen <b id="tbOv">${M_fm(p.off || 0)} m</b><input type="range" id="tbO" min="${-Math.ceil(s.len / 2 + 2)}" max="${Math.ceil(s.len / 2 + 2)}" step="0.1" value="${p.off || 0}"></label>
    <div class="mg2"><label>Bruk<select id="tbU">${Object.entries(M_USE).map(([k, v]) => `<option value="${k}" ${p.use === k ? "selected" : ""}>${v.n}</option>`).join("")}</select></label>
    <label>Etasjer<select id="tbE"><option value="1" ${p.et === "1" ? "selected" : ""}>1 etasje</option><option value="h" ${p.et === "h" ? "selected" : ""}>1 etasje + hems</option><option value="2" ${p.et === "2" ? "selected" : ""}>2 etasjer</option></select></label></div>
    <div class="mbtns"><button class="btn" id="tbMax">Største som får plass</button><button class="btn" id="tbFit">Tilpass til romprogram</button></div>
  </div>
  <h4 class="mh">Romprogram <span class="msub">${roomSum ? `${fmt(roomSum)} m² BRA ønsket` : "huk av det kunden ønsker"}</span></h4>
  <div class="mrooms">${M_ROOMS.map(([k, n, def]) => `<label><input type="checkbox" data-room="${k}" ${tb.rooms[k] ? "checked" : ""}> ${n} <input type="number" data-roomm="${k}" value="${tb.rooms[k] && tb.rooms[k] !== true ? tb.rooms[k] : def}" min="1" step="0.5"> m²</label>`).join("")}</div>
  <h4 class="mh">Vurdering</h4>
  <div id="tbRes">${R2.res}</div>
  <div class="mbtns"><button class="btn dark" id="tbCopy" data-lbl="Kopier oppsummering">Kopier oppsummering</button><button class="btn quiet" id="tbReset">Start tilbygget på nytt</button></div>`;
}
function M_tbText() {
  const E = M_tbEval();
  if (!E) return "";
  const ad = (D.p.adresse || `${D.p.gnr}/${D.p.bnr}`).split(",")[0];
  const L4 = [
    `Tilbygg ${ad} (gnr/bnr ${D.p.gnr}/${D.p.bnr}), ${PM_TC(D.p.kommunenavn)} kommune`,
    "",
    ...E.parts.map((x, i) => `Del ${i + 1}: ${M_USE[x.p.use].n.toLowerCase()}, ${M_fm(x.p.w)} × ${M_fm(x.p.d)} m = ${fmt(x.r.area)} m² BYA, ${x.p.et === "2" ? "2 etasjer" : x.p.et === "h" ? "1 etasje med hems" : "1 etasje"}, mot ${x.side.dir}, ${M_fm(x.dN)} m fra nabogrensen.`),
    `Samlet tilbygg ca. ${fmt(E.bya)} m² BYA / ${fmt(E.bra)} m² BRA. Bebygd areal etter tilbygg ca. ${fmt(E.total)} m².`,
    "",
    "Søknad: " + E.sok,
    E.disp.length ? "Dispensasjon fra: " + E.disp.map((k) => M_HK[k].n + " (" + M_HK[k].law + ")").join("; ") + "." : "Ingen dispensasjoner funnet for selve tilbygget.",
    E.dok.length ? "Må dokumenteres: " + E.dok.map((k) => M_HK[k].n + " (" + M_HK[k].law + ")").join("; ") + "." : "",
    D.mod.nabo && D.mod.nabo.stats && D.mod.nabo.stats.n >= 3 ? `Naboene innen ${D.mod.naboR || 300} m har median ${fmt(D.mod.nabo.stats.med)} m² bebygd areal per eiendom.` : "",
    "",
    "Mulighetsstudie: " + location.href,
  ];
  return L4.filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n");
}
function M_wireTB() {
  const tb = D.mod.tb;
  if (!tb) return;
  const P = () => tb.parts[tb.cur] || tb.parts[0];
  const upd = debounce(() => {
    M_save();
    typeof H_tb3D === "function" && H_tb3D();
    drawMap(!0);
    M_render("tilbygg", !0);
  }, 90);
  const part = debounce(() => {
    M_save();
    const E = M_tbEval();
    if (!E) return;
    const R2 = M_tbResHTML(E),
      p = P();
    typeof H_tb3D === "function" && H_tb3D();
    $("#tbTop") && ($("#tbTop").innerHTML = R2.top);
    $("#tbRes") && ($("#tbRes").innerHTML = R2.res);
    $("#tbMd") && ($("#tbMd").textContent = ` · plass til ca. ${M_fm(M_maxDepth(E.F, p.side, p.w, p.off || 0, E.B.i))} m før 4-metersgrensen`);
  }, 120);
  const rng = (id, key, lab) => {
    const el = $("#" + id);
    el &&
      (el.oninput = () => {
        P()[key] = +el.value;
        $("#" + lab).textContent = M_fm(+el.value) + " m";
        drawMap(!0);
        part();
      });
  };
  rng("tbW", "w", "tbWv");
  rng("tbD", "d", "tbDv");
  rng("tbO", "off", "tbOv");
  document.querySelectorAll("#tbSide button").forEach(
    (b) =>
      (b.onclick = () => {
        const p = P();
        p.side = +b.dataset.v;
        p.off = 0;
        const F = M_frame(M_base().b);
        p.w = +Math.min(p.w, F.S[p.side].len + 2).toFixed(1);
        upd();
      }),
  );
  $("#tbU").onchange = (e) => ((P().use = e.target.value), upd());
  $("#tbE").onchange = (e) => ((P().et = e.target.value), upd());
  document.querySelectorAll("[data-tbpart]").forEach((b) => (b.onclick = () => ((tb.cur = +b.dataset.tbpart), upd())));
  $("#tbAdd").onclick = () => {
    const p0 = P();
    tb.parts.push({ side: p0.side, w: 3.6, d: 6, off: +(p0.off + p0.w / 2 + 1.9).toFixed(1), et: "1", use: "carport" });
    tb.cur = tb.parts.length - 1;
    upd();
  };
  $("#tbDel") && ($("#tbDel").onclick = () => (tb.parts.splice(tb.cur, 1), (tb.cur = 0), upd()));
  $("#tbMax").onclick = () => {
    const p = P(),
      B = M_base(),
      F = M_frame(B.b);
    p.d = M_maxDepth(F, p.side, p.w, p.off || 0, B.i) || p.d;
    upd();
  };
  $("#tbFit").onclick = () => {
    const sum = M_ROOMS.reduce((sm, [k, , def]) => sm + (tb.rooms[k] ? (tb.rooms[k] === true ? def : +tb.rooms[k]) : 0), 0);
    if (!sum) return toast("Huk av rommene kunden ønsker først");
    const p = P(),
      fac = "2" === p.et ? 2 : "h" === p.et ? 1.4 : 1,
      need = sum / (0.88 * fac);
    p.d = +Math.max(2, Math.min(10, need / p.w)).toFixed(1);
    upd();
  };
  document.querySelectorAll("[data-room]").forEach(
    (c) =>
      (c.onchange = () => {
        const k = c.dataset.room,
          v = num(document.querySelector(`[data-roomm="${k}"]`).value);
        c.checked ? (tb.rooms[k] = v || true) : delete tb.rooms[k];
        upd();
      }),
  );
  document.querySelectorAll("[data-roomm]").forEach(
    (c) =>
      (c.onchange = () => {
        const k = c.dataset.roomm;
        tb.rooms[k] && ((tb.rooms[k] = num(c.value) || true), upd());
      }),
  );
  $("#tbCopy").onclick = (e) => M_copy(M_tbText(), e.target);
  $("#tbReset").onclick = () => {
    D.mod.tb = null;
    M_tbInit();
    upd();
  };
}

// ---------- nabo ----------
const M_BT = {
  111: "Enebolig", 112: "Enebolig med hybel", 113: "Våningshus", 121: "Tomannsbolig", 131: "Rekkehus", 135: "Terrassehus", 136: "Annen småhusbebyggelse",
  161: "Hytte", 162: "Helårsbolig brukt som fritidsbolig", 163: "Våningshus brukt som fritidsbolig", 171: "Seterhus", 172: "Skogs- og utmarkskoie",
  181: "Garasje, uthus, anneks til bolig", 182: "Garasje, uthus, anneks til fritidsbolig", 183: "Naust, båthus, sjøbu", 193: "Boligbrakke", 199: "Annen boligbygning",
  241: "Hus for dyr, fôrlager, landbruk", 243: "Veksthus", 244: "Driftsbygning fiske og fangst", 245: "Naust for fiske", 248: "Annen fiskeri- og fangstbygning", 249: "Annen landbruksbygning",
};
const M_BS = {
  RA: ["warn", "Rammetillatelse", 3], IG: ["warn", "Igangsettingstillatelse", 3], MB: ["warn", "Midlertidig brukstillatelse", 3], FA: ["ok", "Ferdigattest", 2],
  MT: ["info", "Meldingssak registrert", 2], MF: ["info", "Meldingssak fullført", 1.5], TB: ["mute", "Tatt i bruk", 0], IP: ["mute", "Ikke pliktig registrert", 0],
  GR: ["mute", "Godkjent revet", 0], BR: ["mute", "Revet / brent", 0], BF: ["mute", "Flyttet", 0], BA: ["mute", "Avlyst", 0],
};
const M_cls = (t) => (t >= 161 && t <= 172 ? "fritid" : t >= 111 && t <= 159 ? "bolig" : t === 181 || t === 182 ? "garasje" : t === 183 || t === 245 ? "naust" : t >= 211 && t < 300 ? "landbruk" : "annet");
async function M_naboLoad(force) {
  const R = D.mod.naboR || 300;
  if (D.mod.nabo && D.mod.nabo.R === R && !force) return D.mod.nabo;
  const c = M_center(),
    dLat = R / 111320,
    dLon = R / (111320 * Math.cos((c[1] * Math.PI) / 180));
  const pts = [];
  for (let start = 0; start < 800; start += 100) {
    const u = `https://wfs.geonorge.no/skwms1/wfs.matrikkelen-bygningspunkt?service=WFS&version=2.0.0&request=GetFeature&typeNames=app:Bygning&count=100&startIndex=${start}&srsName=urn:ogc:def:crs:EPSG::4258&bbox=${c[1] - dLat},${c[0] - dLon},${c[1] + dLat},${c[0] + dLon},urn:ogc:def:crs:EPSG::4258`;
    const x = new DOMParser().parseFromString(await M_fetchText(u), "text/xml"),
      bs = [...x.getElementsByTagNameNS("*", "Bygning")];
    bs.forEach((b) => {
      const g = (n) => {
        const e = b.getElementsByTagNameNS("*", n)[0];
        return e ? e.textContent : null;
      };
      const pos = (g("pos") || "").split(/\s+/).map(Number);
      if (pos.length < 2) return;
      const p = [pos[1], pos[0]];
      M_distM(c, p) <= R * 1.05 && pts.push({ nr: g("bygningsnummer"), st: g("bygningsstatus"), ty: +g("bygningstype"), upd: (g("oppdateringsdato") || "").slice(0, 10), kult: g("harKulturminne") === "true", sefrak: g("harSefrakminne") === "true", p });
    });
    if (bs.length < 100) break;
  }
  // eiendomsteiger rundt (kartverket gir inntil ca. 50 per kall)
  let teiger = [...D.F.teiger];
  try {
    const r = await API.teigNear(c[1], c[0], Math.round(Math.min(400, R + 40)));
    (r.features || []).forEach((t) => {
      if (!t.geometry || !/Polygon/.test(t.geometry.type)) return;
      const n = t.properties || {},
        id = `${n.gardsnummer || "?"}/${n.bruksnummer || "?"}${n.festenummer ? "/" + n.festenummer : ""}`;
      teiger.some((x) => x.id === id && Math.abs(Geo.area(x.g) - Geo.area({ type: "Feature", geometry: { type: t.geometry.type, coordinates: fixOrder(t.geometry.coordinates) } })) < 2) ||
        teiger.push({ g: { type: "Feature", properties: n, geometry: { type: t.geometry.type, coordinates: fixOrder(t.geometry.coordinates) } }, id, own: +n.gardsnummer == +D.p.gnr && +n.bruksnummer == +D.p.bnr });
    });
  } catch (e) {}
  const inT = (p) => teiger.find((t) => safe(() => turf.booleanPointInPolygon(turf.point(p), t.g)));
  pts.forEach((pt) => {
    const t = inT(pt.p);
    pt.teig = t ? t.id : null;
    pt.own = t ? t.own : !1;
    pt.bi = D.F.bygg.findIndex((b) => safe(() => turf.booleanPointInPolygon(turf.point(pt.p), b.g)));
    pt.dist = M_distM(c, pt.p);
    pt.newer = +pt.nr >= 300000000;
  });
  // samle per eiendom
  const G = {};
  pts.forEach((pt) => {
    const k = pt.teig || "ukjent:" + pt.nr;
    (G[k] = G[k] || { id: pt.teig, own: pt.own, pts: [], fp: 0, bis: new Set() }).pts.push(pt);
  });
  const roadF = D.F.roads.filter((r) => r.setback > 0),
    belt = M_belt();
  const list = Object.values(G).map((e) => {
    const t = e.id && teiger.find((x) => x.id === e.id);
    D.F.bygg.forEach((b, i) => {
      t && safe(() => turf.booleanPointInPolygon(turf.centroid(b.g), t.g)) && (e.bis.add(i), (e.fp += b.area));
    });
    e.teigA = t ? Geo.area(t.g) : null;
    e.g = t ? t.g : null;
    e.dist = Math.min(...e.pts.map((x) => x.dist));
    e.cls = [...new Set(e.pts.map((x) => M_cls(x.ty)))];
    e.main = e.pts.map((x) => x.ty).sort((a, b) => (M_cls(a) === "fritid" || M_cls(a) === "bolig" ? -1 : 1) - (M_cls(b) === "fritid" || M_cls(b) === "bolig" ? -1 : 1))[0];
    const big = [...e.bis].map((i) => D.F.bygg[i]).sort((a, b) => b.area - a.area);
    e.roadD = big.length && roadF.length ? Math.min(...big.map((b) => Math.min(...roadF.map((r) => Geo.minDist(b.g, r.geom))))) : null;
    e.inBelt = belt && big.some((b) => Geo.area(Geo.inter(b.g, belt)) > 1);
    e.news = e.pts.filter((x) => (M_BS[x.st] || [])[2] >= 1.5 || x.newer);
    e.score = e.news.length * 2 + e.pts.filter((x) => (M_BS[x.st] || [])[2] >= 3).length * 2;
    return e;
  });
  const own = list.find((e) => e.own) || { fp: M_myBlds().reduce((s, x) => s + x.b.area, 0), cls: [], pts: [] };
  const ownCls = own.cls.includes("fritid") ? "fritid" : own.cls.includes("bolig") ? "bolig" : null;
  const ownBig = M_myBlds().map((x) => x.b).sort((a, b) => b.area - a.area);
  own.roadD = ownBig.length && roadF.length ? Math.min(...ownBig.map((b) => Math.min(...roadF.map((r) => Geo.minDist(b.g, r.geom))))) : null;
  list.forEach((e) => {
    e.same = !!ownCls && e.cls.includes(ownCls);
    e.closerRoad = null != e.roadD && null != own.roadD && e.roadD < own.roadD - 0.5;
    e.score += (e.same ? 2 : 0) + (e.closerRoad ? 1 : 0) + (e.inBelt ? 1 : 0) - e.dist / 300;
  });
  const comp = list.filter((e) => !e.own && e.id && e.same && e.fp > 5).map((e) => e.fp).sort((a, b) => a - b);
  const q = (f) => (comp.length ? comp[Math.min(comp.length - 1, Math.floor(f * (comp.length - 1) + 0.5))] : null);
  D.mod.nabo = { R, pts, teiger, list: list.filter((e) => !e.own).sort((a, b) => b.score - a.score), own, ownCls, stats: comp.length ? { n: comp.length, med: q(0.5), p75: q(0.75), max: comp[comp.length - 1] } : null };
  return D.mod.nabo;
}
function M_naboArgs() {
  const N = D.mod.nabo;
  if (!N) return [];
  const A = [],
    own = N.own,
    sk = D.mod.saker || [],
    roadName = (D.F.roads.find((r) => r.setback > 0) && roadRef(D.F.roads.find((r) => r.setback > 0))) || "veien",
    E = D.mod.tb ? M_tbEval() : null,
    tot = E ? E.total : own.fp;
  if (N.stats && N.stats.n >= 3)
    A.push(`${N.stats.n} sammenlignbare ${N.ownCls === "fritid" ? "fritidseiendommer" : "eiendommer"} innen ${N.R} m har median ${fmt(N.stats.med)} m² bebygd areal (største ${fmt(N.stats.max)} m²). ${E ? `Med tilbygget får dere ca. ${fmt(tot)} m²` : `Dere har i dag ca. ${fmt(tot)} m²`}, ${tot <= N.stats.med ? "som er under medianen" : tot <= N.stats.p75 ? "som er innenfor det som er vanlig her" : "som er over de fleste naboene, så begrunnelsen må være god"}.`);
  const cr = N.list.filter((e) => e.closerRoad && e.same);
  cr.length && A.push(`${cr.length} naboeiendom${cr.length > 1 ? "mer" : ""} (${cr.slice(0, 4).map((e) => e.id).join(", ")}) har bygg nærmere ${roadName} enn dere (ned til ${M_fm(Math.min(...cr.map((e) => e.roadD)))} m mot deres ${M_fm(own.roadD)} m). Byggegrensen er altså ikke praktisert strengt langs strekningen.`);
  const bl = N.list.filter((e) => e.inBelt && e.same);
  bl.length && A.push(`${bl.length} naboeiendom${bl.length > 1 ? "mer" : ""} har bygg i 100-metersbeltet (${bl.slice(0, 4).map((e) => e.id).join(", ")}). Området er allerede bebygd, så et tilbygg på et etablert tun gir lite ny privatisering av strandsonen.`);
  const nw = N.list.filter((e) => e.pts.some((x) => ["RA", "IG", "MB", "FA", "MT", "MF"].includes(x.st)));
  nw.length && A.push(`${nw.length} eiendom${nw.length > 1 ? "mer" : ""} har nyere byggesaker i matrikkelen (${nw.slice(0, 5).map((e) => e.id + " " + e.pts.filter((x) => ["RA", "IG", "MB", "FA", "MT", "MF"].includes(x.st)).map((x) => (M_BS[x.st] || [, x.st])[1].toLowerCase()).join("/")).join("; ")}). Be om vedtakene, de viser hvordan kommunen har vurdert lignende tiltak.`);
  const rs = sk.filter((s) => s.dist != null && s.dist < 2500);
  rs.length && A.push(`Kommunen har behandlet ${rs.length} sak${rs.length > 1 ? "er" : ""} i nærheten: ${rs.slice(0, 5).map((s) => `${s.gnr}/${s.bnr} ${s.tiltak.toLowerCase()} (${(M_ST[s.status] || [, s.status])[1].toLowerCase()})`).join("; ")}.`);
  return A;
}
function M_naboHTML() {
  const N = D.mod.nabo;
  if (!N) return `<p class="lead">Henter bygg og byggesaksstatus fra matrikkelen …</p>`;
  const A = M_naboArgs(),
    R = N.R,
    rows = N.list.slice(0, 30).map((e, i) => {
      const chips = [];
      e.same && chips.push(M_chip("info", "Samme type"));
      e.closerRoad && chips.push(M_chip("warn", `${M_fm(e.roadD)} m fra vei`));
      e.inBelt && chips.push(M_chip("warn", "100-m-beltet"));
      [...new Set(e.pts.map((x) => x.st))].forEach((st) => (M_BS[st] || [])[2] >= 1.5 && chips.push(M_chip(M_BS[st][0], M_BS[st][1])));
      e.pts.some((x) => x.newer) && chips.push(M_chip("mute", "Nyere registrert"));
      const sak = (D.mod.saker || []).filter((s) => e.id && s.gnr + "/" + s.bnr === e.id.split("/").slice(0, 2).join("/"));
      sak.length && chips.push(M_chip("ok", sak.length + " kommunesak" + (sak.length > 1 ? "er" : "")));
      const types = Object.entries(e.pts.reduce((m, x) => ((m[x.ty] = (m[x.ty] || 0) + 1), m), {})).map(([t, n]) => (n > 1 ? n + " × " : "") + (M_BT[t] || "Bygningstype " + t).toLowerCase());
      const gb = e.id ? e.id.split("/") : null;
      return `<div class="msak" data-nabo="${i}"><div class="msh"><b>${e.id ? esc(e.id) : "Ukjent eiendom"}</b><span class="msub">${fmt(e.dist)} m</span></div>
      <div>${esc(types.join(", "))}</div>
      <div class="msub">${e.fp ? `Bebygd ca. ${fmt(e.fp)} m²` : "Ingen omriss i kartet"}${e.teigA ? ` på ${fmt(e.teigA)} m² tomt` : ""}</div>
      ${chips.length ? `<div class="mchips">${chips.join("")}</div>` : ""}
      <div class="mact"><button class="ib" data-navis="${i}">Vis i kart</button>${gb ? `<a class="ib" href="https://seeiendom.kartverket.no/eiendom/${esc(D.p.knr)}/${esc(gb[0])}/${esc(gb[1])}/${esc(gb[2] || 0)}/0" target="_blank" rel="noopener">Se eiendom ↗</a><button class="ib" data-nasak="${i}">Legg inn sak</button>` : ""}</div></div>`;
    }).join("");
  const c = M_center(),
    u = utm(c);
  return `<p class="lead">Hva naboene har fått bygge. Bygningstype og byggesaksstatus kommer fra matrikkelen (Kartverket), bebygd areal fra kartets byggomriss. Bruk det som grunnlag i dispensasjonssøknaden.</p>
  <div class="mform"><div class="msub" style="margin-bottom:4px">Område</div><div class="seg mseg" id="naR">${[150, 300, 500, 800].map((r) => `<button data-v="${r}" class="${r === R ? "on" : ""}">${r} m</button>`).join("")}</div></div>
  <div class="mbig"><div><span>Naboeiendommer</span><b>${N.list.filter((e) => e.id).length}</b></div><div><span>Bygg i matrikkelen</span><b>${N.pts.filter((x) => !x.own).length}</b></div><div><span>Nyere byggesaker</span><b>${N.list.filter((e) => e.pts.some((x) => (M_BS[x.st] || [])[2] >= 1.5)).length}</b></div></div>
  <h4 class="mh">Slik kan naboene styrke saken</h4>
  ${A.length ? `<ul class="margs">${A.map((a) => `<li>${esc(a)}</li>`).join("")}</ul><div class="mbtns"><button class="btn dark" id="naCopy" data-lbl="Kopier argumentene">Kopier argumentene</button></div>` : `<p class="msub">Fant ingen tydelige paralleller innen ${R} m. Prøv et større område.</p>`}
  <h4 class="mh">Naboeiendommer, mest relevante først</h4>
  <div class="msaker">${rows}</div>
  <p class="msub">Status som rammetillatelse, igangsetting, midlertidig brukstillatelse og ferdigattest betyr at kommunen har behandlet en byggesak på bygget. «Nyere registrert» er bygg med bygningsnummer fra matrikkelens nye nummerserie (omtrent fra 2010). Se gjerne endringene over tid i <a href="https://norgeibilder.no/?x=${Math.round(u[0])}&y=${Math.round(u[1])}&level=17&utm=33" target="_blank" rel="noopener">Norge i bilder</a> (gamle flyfoto).</p>`;
}
function M_wireNabo() {
  document.querySelectorAll("#naR button").forEach(
    (b) =>
      (b.onclick = async () => {
        D.mod.naboR = +b.dataset.v;
        M_save();
        $("#mod_nabo").innerHTML = `<p class="lead">Henter bygg innen ${b.dataset.v} m …</p>`;
        try {
          await M_naboLoad(!0);
        } catch (e) {
          toast("Matrikkelen svarte ikke: " + e.message);
        }
        M_render("nabo");
        drawMap(!0);
      }),
  );
  $("#naCopy") && ($("#naCopy").onclick = (e) => M_copy(M_naboArgs().map((a) => "• " + a).join("\n"), e.target));
  document.querySelectorAll("[data-navis]").forEach(
    (b) =>
      (b.onclick = () => {
        const e = D.mod.nabo.list[+b.dataset.navis];
        D.mod.naboSel = e.id;
        setView("kart");
        M_zoomTo(e.g ? turf.pointOnFeature(e.g).geometry.coordinates : e.pts[0].p);
        drawMap(!0);
      }),
  );
  document.querySelectorAll("[data-nasak]").forEach(
    (b) =>
      (b.onclick = () => {
        const e = D.mod.nabo.list[+b.dataset.nasak],
          gb = e.id.split("/");
        openDet("saker");
        setTimeout(() => M_sakForm({ gnr: +gb[0], bnr: +gb[1], type: e.cls.includes("fritid") ? "fritid" : e.cls.includes("garasje") ? "garasje" : "annet" }), 50);
      }),
  );
}

// ---------- kart ----------
function M_zoomTo(ll) {
  const p = L(ll),
    w = Math.max(VB0[2], 160),
    h = Math.max(VB0[3], 160);
  VB = [p[0] - w / 2, -p[1] - h / 2, w, h];
  $("#map") && $("#map").setAttribute("viewBox", VB.join(" "));
  typeof rescaleHandles === "function" && rescaleHandles();
}
function M_svg() {
  if (!D || !D.mod || D.roadMode) return "";
  const o = M_scale(),
    A = MOD.active;
  let s = `<defs><pattern id="mdisp" width="${1.8 * o}" height="${1.8 * o}" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="${1.8 * o}" stroke="#b7791f" stroke-width="${0.35 * o}"/></pattern></defs>`;
  if ("saker" === A) {
    const da = M_dispArea();
    da &&
      (s += `<path d="${M_pathD(da)}" fill="url(#mdisp)" fill-opacity=".9" stroke="#b7791f" stroke-width="${0.25 * o}" stroke-dasharray="${0.8 * o} ${0.4 * o}" fill-rule="evenodd" data-i="Xd"/>`);
    const bl = M_belt();
    bl && (s += `<path d="${M_pathD(Geo.inter(bl, Geo.buffer(D.plot, 120)) || bl)}" fill="none" stroke="#2b6cb0" stroke-width="${0.25 * o}" stroke-dasharray="${1.2 * o} ${0.6 * o}" style="pointer-events:none"/>`);
    (D.mod.saker || []).forEach((k, i) => {
      if (!k.pt) return;
      const p = L(k.pt),
        st = M_ST[k.status] || ["mute"],
        col = { ok: "#2f7a4f", warn: "#b7791f", bad: "#b23a30", info: "#2b5f8f", mute: "#68706b" }[st[0]];
      k.teig && (s += `<path d="${M_pathD(k.teig)}" fill="${col}" fill-opacity=".10" stroke="${col}" stroke-width="${0.25 * o}" style="pointer-events:none"/>`);
      s += `<g data-i="S${i}" style="cursor:pointer"><circle cx="${p[0]}" cy="${-p[1]}" r="${1.6 * o}" fill="${col}" stroke="#fff" stroke-width="${0.35 * o}"/><text x="${p[0]}" y="${-p[1] + 0.55 * o}" font-size="${1.5 * o}" text-anchor="middle" fill="#fff" font-weight="700">${i + 1}</text></g>`;
    });
  }
  if ("nabo" === A && D.mod.nabo) {
    const N = D.mod.nabo;
    N.list.forEach((e, i) => {
      const col = e.pts.some((x) => (M_BS[x.st] || [])[2] >= 1.5) ? "#6d4aa8" : e.same ? "#2b5f8f" : null;
      if (!col) return;
      const sel = D.mod.naboSel && D.mod.naboSel === e.id;
      e.g && (s += `<path d="${M_pathD(e.g)}" fill="${col}" fill-opacity="${sel ? 0.18 : 0.07}" stroke="${col}" stroke-width="${(sel ? 0.5 : 0.25) * o}" data-i="N${i}"/>`);
      [...e.bis].forEach((bi) => {
        const b = D.F.bygg[bi];
        b && (s += `<path d="${M_pathD(b.g)}" fill="${col}" fill-opacity=".75" stroke="#fff" stroke-width="${0.12 * o}" data-i="N${i}"/>`);
      });
    });
    N.pts.forEach((x) => {
      if (x.bi >= 0 || x.own) return;
      const p = L(x.p);
      s += `<circle cx="${p[0]}" cy="${-p[1]}" r="${0.6 * o}" fill="${(M_BS[x.st] || [])[2] >= 1.5 ? "#6d4aa8" : "#9a968e"}" style="pointer-events:none"/>`;
    });
  }
  // tilbygg vises alltid når det er tegnet
  if (D.mod.tb && ("tilbygg" === A || D.mod.tbShow)) {
    const E = safe(() => M_tbEval());
    E &&
      E.parts.forEach((x, i) => {
        const cur = "tilbygg" === A && i === E.tb.cur,
          col = "carport" === x.p.use ? "#4a6b8a" : "veranda" === x.p.use ? "#7a8f4a" : "#6d4aa8",
          bad = x.out > 0.2 || x.clash;
        s += `<path d="M${x.r.pts.map((p) => p[0].toFixed(2) + " " + (-p[1]).toFixed(2)).join("L")}Z" fill="${col}" fill-opacity="${"carport" === x.p.use ? 0.35 : 0.7}" stroke="${bad ? "#b23a30" : cur ? "#1e2321" : col}" stroke-width="${(cur ? 0.35 : 0.2) * o}" ${"carport" === x.p.use ? `stroke-dasharray="${0.6 * o} ${0.4 * o}"` : ""} data-i="X${i}" style="cursor:pointer"/>`;
        const c = x.r.pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
        s += `<text x="${c[0]}" y="${-c[1]}" font-size="${1.25 * o}" text-anchor="middle" dominant-baseline="middle" fill="#fff" stroke="${col}" stroke-width="${0.35 * o}" paint-order="stroke" font-weight="600" style="pointer-events:none">${M_fm(x.p.w)}×${M_fm(x.p.d)}</text>`;
        if (cur && x.dN < 12) {
          // mål til nabogrensen
          const pl = turf.polygonToLine(D.plot),
            np = safe(() => turf.nearestPointOnLine(pl.type === "FeatureCollection" ? pl.features[0] : pl, turf.point(LL(c)))),
            q = np && L(np.geometry.coordinates);
          q && (s += `<line x1="${c[0]}" y1="${-c[1]}" x2="${q[0]}" y2="${-q[1]}" stroke="#16181a" stroke-width="${0.08 * o}" stroke-dasharray="${0.3 * o} ${0.3 * o}" style="pointer-events:none"/>`);
        }
      });
  }
  return s;
}

// ---------- panel ----------
const M_CSS = `.modgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0 4px}
.modgrid button{border:1px solid var(--line2);background:#fff;border-radius:12px;padding:11px 12px 10px;text-align:left;color:var(--ink);cursor:pointer;min-width:0}
.modgrid button:hover{border-color:var(--ink)}
.modgrid b{display:block;font-size:14px;font-weight:600}
.modgrid span{display:block;font-size:12px;color:var(--muted);margin-top:2px;line-height:1.3}
.modgrid i{display:block;width:18px;height:3px;border-radius:2px;margin-bottom:8px}
.mbig{display:flex;gap:10px;align-items:center;background:var(--bg);border-radius:12px;padding:12px 14px;margin:10px 0 6px;flex-wrap:wrap}
.mbig>div{flex:1;min-width:90px}.mbig .arr{flex:none;min-width:0;color:var(--muted)}
.mbig span{display:block;font-size:12px;color:var(--muted)}
.mbig b{font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}.mbig b.up{color:#b7791f}
.mh{font-size:14px;font-weight:600;margin:20px 0 6px}
.msub{font-size:12.5px;color:var(--muted)}
table.mt{width:100%;border-collapse:collapse;font-size:13.5px}
table.mt th{font-size:12px;font-weight:500;color:var(--muted);text-align:left;padding:4px 6px;border-bottom:1px solid var(--line)}
table.mt td{padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:top}
table.mt td.num{white-space:nowrap;font-variant-numeric:tabular-nums}
.mck{position:relative;display:inline-block;width:18px;height:18px}
.mck input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.mck span{position:absolute;inset:0;border:1.5px solid var(--line2);border-radius:5px;pointer-events:none}
.mck input:checked+span{background:#b7791f;border-color:#b7791f}
.mck input:checked+span:after{content:"";position:absolute;left:5px;top:1px;width:5px;height:10px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
.mck input:focus-visible+span{outline:2px solid var(--acc)}
.msaker{display:flex;flex-direction:column}
.msak{border-bottom:1px solid var(--line);padding:10px 0;font-size:13.5px}
.msh{display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap}
.mact{display:flex;gap:14px;margin-top:5px;flex-wrap:wrap}
.mchips{display:flex;gap:5px;flex-wrap:wrap;margin-top:5px}
.mbtns{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
.mbtns a.btn{text-decoration:none;color:var(--ink)}
.mform{background:var(--bg);border-radius:12px;padding:12px 14px;margin:10px 0;display:flex;flex-direction:column;gap:8px;font-size:13.5px}
.mform label{display:flex;flex-direction:column;gap:3px;font-size:12.5px;color:var(--muted)}
.mform input:not([type=checkbox]):not([type=range]),.mform select{font:inherit;font-size:14px;color:var(--ink);border:1px solid var(--line2);border-radius:8px;padding:7px 9px;background:#fff}
.mg2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.mcks{display:flex;flex-wrap:wrap;gap:4px 14px}.mcks label{flex-direction:row;align-items:center;gap:5px;color:var(--ink)}
.mseg{display:flex;flex-wrap:wrap;background:#fff}
.mseg button{flex:1;display:flex;flex-direction:column;align-items:center;font-size:13px}
.mseg button small{font-size:11px;opacity:.7;font-weight:400}
.mrng input{width:100%;accent-color:#6d4aa8}
.mrng b{color:var(--ink);font-weight:600}
.mtabs{display:flex;gap:4px;margin:12px 0 0;flex-wrap:wrap}
.mtabs button{border:1px solid var(--line2);background:#fff;border-radius:8px;padding:5px 11px;font-size:13px;color:var(--muted)}
.mtabs button.on{background:var(--ink);border-color:var(--ink);color:#fff;font-weight:600}
.mtabs button.quiet{border-color:transparent}
.mrooms{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;font-size:13.5px}
.mrooms label{display:flex;align-items:center;gap:6px}
.mrooms input[type=number]{width:52px;font:inherit;font-size:13px;border:1px solid var(--line2);border-radius:6px;padding:2px 4px;margin-left:auto}
.msok{border-radius:10px;padding:10px 12px;font-size:13.5px;background:var(--accs)}
.msok.warn{background:#fbf1de}
ul.mchk{list-style:none;padding:0;margin:8px 0;font-size:13.5px}
ul.mchk li{display:flex;gap:9px;padding:6px 0;border-bottom:1px solid var(--line)}
ul.mchk li>span{flex:none;width:9px;height:9px;border-radius:50%;margin-top:6px;background:var(--acc)}
ul.mchk li.warn>span{background:var(--amber)}ul.mchk li.bad>span{background:var(--red)}ul.mchk li.info>span{background:var(--blue)}
ul.margs{margin:6px 0;padding-left:18px;font-size:13.5px}ul.margs li{margin-bottom:7px}
@media (max-width:520px){.modgrid{grid-template-columns:1fr}.mrooms{grid-template-columns:1fr}}
@media print{.modgrid,.mbtns,.mact,.mform,.mtabs{display:none!important}}`;
function M_css() {
  if ($("#modCss")) return;
  const st = document.createElement("style");
  st.id = "modCss";
  st.textContent = M_CSS;
  document.head.appendChild(st);
}
function M_gridHTML() {
  const H = M_hind(),
    nd = H.filter((h) => h.disp).length,
    tb = D.mod.tb && M_tbEval(),
    N = D.mod.nabo;
  return `<div class="modgrid noprint" id="modGrid">
    <button data-mod="saker"><i style="background:#b7791f"></i><b>Kommunesaker</b><span>${nd ? nd + " hindring" + (nd > 1 ? "er" : "") + " · dispensasjoner" : "Dispensasjoner og saker"}</span></button>
    <button data-mod="tilbygg"><i style="background:#6d4aa8"></i><b>Tilbygg</b><span>${tb ? fmt(tb.bya) + " m² tegnet" : "Tegn tilbygg på bygget"}</span></button>
    <button data-mod="nabo"><i style="background:#2b5f8f"></i><b>Nabo</b><span>${N ? N.list.filter((e) => e.id).length + " naboeiendommer" : "Hva naboene har bygget"}</span></button></div>`;
}
async function M_render(k, keepScroll) {
  const box = $("#mod_" + k);
  if (!box) return;
  const sc = $("#pane") ? $("#pane").scrollTop : 0;
  try {
    if ("saker" === k) {
      D.mod.saker || (box.innerHTML = `<p class="lead">Henter saker …</p>`, await M_loadSaker());
      M_dispDefaults();
      box.innerHTML = M_sakerHTML();
      M_wireSaker();
    } else if ("tilbygg" === k) {
      box.innerHTML = M_tbHTML();
      M_wireTB();
    } else if ("nabo" === k) {
      if (!D.mod.nabo) {
        box.innerHTML = M_naboHTML();
        try {
          await M_naboLoad();
        } catch (e) {
          box.innerHTML = `<p class="lead">Matrikkelen svarte ikke (${esc(e.message)}). Prøv igjen om litt.</p>`;
          return;
        }
        D.mod.saker || (await M_loadSaker().catch(() => {}));
        drawMap(!0);
      }
      box.innerHTML = M_naboHTML();
      M_wireNabo();
    }
  } catch (e) {
    box.innerHTML = `<p class="lead">Noe gikk galt: ${esc(e.message)}</p>`;
    console.error(e);
  }
  keepScroll && $("#pane") && ($("#pane").scrollTop = sc);
  const g = $("#modGrid");
  g && (g.outerHTML = M_gridHTML(), M_wireGrid());
}
function M_wireGrid() {
  document.querySelectorAll("#modGrid [data-mod]").forEach((b) => (b.onclick = () => openDet(b.dataset.mod)));
}

// ---------- kobling mot app.js ----------
const M_orig = { drawMap, paneize, openDet, closeDet, info, run, legend };
drawMap = function (e) {
  M_orig.drawMap(e);
  try {
    const sel = $("#selL");
    sel && sel.insertAdjacentHTML("beforebegin", `<g id="modL">${M_svg()}</g>`);
  } catch (er) {
    console.error(er);
  }
};
legend = function () {
  M_orig.legend();
  const lg = $("#legend");
  if (!lg || !D.mod) return;
  const add = (st, t) => lg.insertAdjacentHTML("beforeend", `<div class="leg"><i style="${st}"></i>${t}</div>`);
  "saker" === MOD.active && (add("background:repeating-linear-gradient(-45deg,#b7791f 0 2px,#fff 2px 5px);border:1px dashed #b7791f", "Byggbart med dispensasjon"), add("background:#2f7a4f;border-radius:50%", "Kommunesak (nummer i listen)"), M_belt() && add("border-top:2px dashed #2b6cb0;height:0", "100-metersbeltet (ca.)"));
  "nabo" === MOD.active && (add("background:#6d4aa8", "Nabo med nyere byggesak"), add("background:#2b5f8f", "Nabo med samme type bygg"));
  D.mod.tb && ("tilbygg" === MOD.active || D.mod.tbShow) && add("background:#6d4aa8;opacity:.7", "Tilbygg");
};
paneize = function () {
  M_orig.paneize();
  if (!D || !D.plot) return;
  M_css();
  D.mod = D.mod || {};
  if (!D.mod._loaded) {
    const s = M_store.get(M_modKey(), null);
    s && 1 === s.v && ((D.mod.tb = s.tb || null), (D.mod.disp = s.disp || null), (D.mod.naboR = s.naboR || 300));
    D.mod.tbShow = !!(D.mod.tb && D.mod.tb.parts && D.mod.tb.parts.length);
    D.mod._loaded = 1;
  }
  const box = $("#pSecs");
  Object.entries(MOD.keys).forEach(([k, t]) => {
    let sec = document.querySelector(`section.s[data-k="${k}"]`);
    sec || ((sec = document.createElement("section")), (sec.className = "s"), (sec.dataset.k = k), (sec.innerHTML = `<h2>${t}</h2><div id="mod_${k}"></div>`), box.appendChild(sec));
    PANE.secs[k] = { sec, title: t };
  });
  const tt = $("#tfTeaser");
  tt && !$("#modGrid") && (tt.insertAdjacentHTML("afterend", M_gridHTML()), M_wireGrid());
  // last nabo og saker i bakgrunnen, så rutene får tall
  D.mod._bg ||
    ((D.mod._bg = 1),
    setTimeout(async () => {
      try {
        await M_loadSaker();
        await M_naboLoad().catch(() => {});
        M_dispDefaults();
        const g = $("#modGrid");
        g && ((g.outerHTML = M_gridHTML()), M_wireGrid());
      } catch (e) {}
    }, 800));
};
openDet = function (k) {
  M_orig.openDet(k);
  const was = MOD.active;
  MOD.active = MOD.keys[k] ? k : null;
  if (MOD.keys[k]) {
    "tilbygg" === k && (M_tbInit(), (D.mod.tbShow = !0));
    M_render(k);
    setView("kart");
  }
  (was || MOD.active) && drawMap(!0);
};
closeDet = function (quiet) {
  const was = MOD.active;
  MOD.active = null;
  M_orig.closeDet(quiet);
  was && !0 !== quiet && drawMap(!0);
};
info = function (e, t) {
  if (e && /^[SNX]/.test(e) && D.mod) {
    const n = $("#info"),
      i = e.slice(1);
    let a = "";
    if ("S" === e[0]) {
      const s = (D.mod.saker || [])[+i];
      if (s) {
        const st = M_ST[s.status] || ["mute", s.status];
        a = `<b>${esc(s.gnr + "/" + s.bnr)}${s.adr ? " · " + esc(s.adr) : ""}</b>${esc(s.tiltak || "")}<br>${esc(st[1])}${s.saksnr ? " · sak " + esc(s.saksnr) : ""}${s.dato ? " · " + esc(s.dato) : ""}${(s.fra || []).length ? "<br>Dispensasjon fra " + esc(s.fra.map((k) => (M_HK[k] ? M_HK[k].n : k)).join(", ")) : ""}${s.notat ? `<br><span style="color:var(--muted)">${esc(s.notat)}</span>` : ""}`;
      }
    } else if ("N" === e[0]) {
      const x = D.mod.nabo && D.mod.nabo.list[+i];
      x && (a = `<b>Naboeiendom ${esc(x.id || "")}</b>${esc([...new Set(x.pts.map((p) => M_BT[p.ty] || "Type " + p.ty))].join(", "))}<br>${x.fp ? "Bebygd ca. " + fmt(x.fp) + " m²" : ""}${x.pts.some((p) => (M_BS[p.st] || [])[2] >= 1.5) ? "<br>" + esc(x.pts.filter((p) => (M_BS[p.st] || [])[2] >= 1.5).map((p) => M_BS[p.st][1]).join(", ")) : ""}${null != x.roadD ? `<br>${M_fm(x.roadD)} m fra fylkesveien` : ""}`);
    } else if ("X" === e[0]) {
      if ("d" === i) a = `<b>Byggbart med dispensasjon</b>Ca. ${fmt(Geo.area(M_dispArea()))} m² hvis kommunen gir dispensasjon fra det som er huket av under Kommunesaker.`;
      else {
        const E = M_tbEval(),
          x = E && E.parts[+i];
        x && (a = `<b>Tilbygg, del ${+i + 1}</b>${esc(M_USE[x.p.use].n)}, ${M_fm(x.p.w)} × ${M_fm(x.p.d)} m = ${fmt(x.r.area)} m²<br>${M_fm(x.dN)} m fra nabogrensen<br><button class="ib" data-opentb="${i}">Rediger tilbygget</button>`);
      }
    }
    n.innerHTML = a;
    return;
  }
  M_orig.info(e, t);
  if (e && "b" === e[0] && D.mod) {
    const bi = +e.slice(1),
      mine = M_myBlds().some((x) => x.i === bi);
    mine && $("#info").insertAdjacentHTML("beforeend", `<br><button class="ib" data-tbbase="${bi}">Bruk som hovedbygg for tilbygg</button>`);
  }
};
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-tbbase]");
  if (b) {
    const B = M_myBlds().find((x) => x.i === +b.dataset.tbbase);
    if (B) {
      const F = M_frame(B.b);
      D.mod.tb = { base: B.i, parts: [{ side: 0, w: +Math.min(F.S[0].len, 5).toFixed(1), d: 4, off: 0, et: "1", use: "opph" }], cur: 0, rooms: (D.mod.tb && D.mod.tb.rooms) || {} };
    }
    M_save();
    openDet("tilbygg");
    return;
  }
  const o = ev.target.closest && ev.target.closest("[data-opentb]");
  o && D.mod.tb && ((D.mod.tb.cur = +o.dataset.opentb), openDet("tilbygg"));
});
// ny tomt: nullstill modulene
run = async function (e) {
  D && (D.mod = null);
  MOD.active = null;
  return M_orig.run(e);
};
