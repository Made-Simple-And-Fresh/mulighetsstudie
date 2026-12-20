"use strict";
const $ = (e) => document.querySelector(e),
  esc = (e) =>
    String(e ?? "").replace(
      /[&<>"']/g,
      (e) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[e],
    ),
  fmt = (e, t = 0) =>
    null != e && isFinite(e)
      ? Number(e).toLocaleString("nb-NO", {
          maximumFractionDigits: t,
          minimumFractionDigits: t,
        })
      : "–",
  num = (e) => {
    if (null == e || "" === e) return null;
    const t = parseFloat(String(e).replace(",", "."));
    return isFinite(t) ? t : null;
  },
  norm = (e) =>
    String(e || "")
      .toLowerCase()
      .normalize("NFC")
      .trim(),
  sleep = (e) => new Promise((t) => setTimeout(t, e)),
  debounce = (e, t) => {
    let n;
    return (...r) => {
      (clearTimeout(n), (n = setTimeout(() => e(...r), t)));
    };
  },
  fdate = (e) => {
    if (!e) return "";
    const t = new Date(String(e).replace("Z", ""));
    return isNaN(t) ? String(e) : t.toLocaleDateString("nb-NO");
  };
function toast(e, t = 4e3) {
  const n = $("#toast");
  ((n.textContent = e),
    (n.style.display = "block"),
    clearTimeout(toast._t),
    (toast._t = setTimeout(() => (n.style.display = "none"), t)));
}
proj4.defs(
  "EPSG:25833",
  "+proj=utm +zone=33 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs",
);
const NET = {
    desk: null,
    win: !1,
    tmp: null,
    mode: "fetch",
    ready: null,
    q: 0,
    max: 6,
    seq: 0,
    async init() {
      try {
        const e =
          window.claude && window.claude.use
            ? await Promise.race([
                window.claude.use("desktop"),
                sleep(6e3).then(() => null),
              ])
            : null;
        if (((this.dview = e), e && e.childProcess && e.fs)) {
          ((this.desk = e),
            (this.win = "win32" === (await e.os.platform())),
            (this.mode = "desktop"),
            document.body.classList.add("desk", this.win ? "win" : "mac"));
          try {
            e.app.dock.setIcon(appIcon()).catch(() => {});
          } catch (e) {}
          try {
            await e.window.setOptions({
              titleBarStyle: "hiddenInset",
              dragHeight: 56,
              width: 1280,
              height: 860,
              minWidth: 720,
              minHeight: 560,
            });
          } catch (e) {}
        }
      } catch (e) {}
      if ("desktop" !== this.mode) {
        // prøv opptil tre ganger, så et tregt svar ikke gir feil melding
        this.mode = "blocked";
        for (let i = 0; i < 3 && "fetch" !== this.mode; i++)
          try {
            (await fetch("https://ws.geonorge.no/kommuneinfo/v1/fylker", { signal: AbortSignal.timeout(i ? 9e3 : 6e3) })).ok && (this.mode = "fetch");
          } catch (e) {
            i < 2 && (await sleep(600));
          }
      }
      return this.mode;
    },
    async slot() {
      for (; this.q >= this.max;) await sleep(40);
      this.q++;
    },
    async get(e, t = {}) {
      try {
        return await this.get1(e, t);
      } catch (n) {
        if ("GET" !== (t.method || "GET") || /HTTP 4/.test(n.message)) throw n;
        return (await sleep(600), this.get1(e, t));
      }
    },
    async get1(
      e,
      {
        method: t = "GET",
        body: n = null,
        headers: r = {},
        type: a = "json",
        timeout: s = 40,
      } = {},
    ) {
      await this.slot();
      try {
        if ("desktop" === this.mode)
          return await this.curl(e, {
            method: t,
            body: n,
            headers: r,
            type: a,
            timeout: s,
          });
        const o = await fetch(e, {
          method: t,
          body: n,
          headers: r,
          signal: AbortSignal.timeout(1e3 * s),
        });
        if (!o.ok) throw new Error("HTTP " + o.status);
        return "json" === a
          ? o.json()
          : "bin" === a
            ? new Uint8Array(await o.arrayBuffer())
            : o.text();
      } finally {
        this.q--;
      }
    },
    async curl(e, { method: t, body: n, headers: r, type: a, timeout: s }) {
      const o = this.desk;
      if (!this.tmp)
        try {
          this.tmp = await o.os.tmpdir();
        } catch (e) {
          throw (
            /EPERM/.test(e.message) &&
              toast(
                "Appen trenger tilgang til å kjøre programmer for å hente kartdata. Gi tilgang i dialogen, eller under appens Tillatelser.",
                8e3,
              ),
            e
          );
        }
      const i = this.win ? "\\" : "/",
        l = "vams_" + Date.now().toString(36) + "_" + ++this.seq,
        d = this.tmp + i + l + ".out",
        m = [
          "-sSL",
          "--compressed",
          "--max-time",
          String(s),
          "-A",
          "VardalArkitekter-Mulighetsstudie/1.0",
          "-o",
          d,
          "-w",
          "%{http_code}",
        ];
      Object.entries(r || {}).forEach(([e, t]) => m.push("-H", e + ": " + t));
      let c = null;
      (null != n &&
        ((c = this.tmp + i + l + ".body"),
        await o.fs.writeFile(c, n, "utf8"),
        m.push("-X", t || "POST", "--data-binary", "@" + c)),
        m.push(e));
      const p = await new Promise((e, t) => {
        let n = "",
          r = "";
        const a = o.childProcess.spawn(this.win ? "curl.exe" : "curl", m);
        (a.stdout.on("data", (e) => (n += e)),
          a.stderr.on("data", (e) => (r += e)),
          a.on("error", t),
          a.on("close", (t) => e({ code: t, so: n, se: r })));
      });
      try {
        if (0 !== p.code)
          throw new Error("curl " + p.code + " " + p.se.trim().slice(0, 120));
        const e = parseInt(p.so, 10);
        if (e >= 400) throw new Error("HTTP " + e);
        if ("bin" === a) return await o.fs.readFile(d);
        const t = await o.fs.readFile(d, "utf8");
        return "json" === a ? JSON.parse(t) : t;
      } finally {
        (o.fs.rm(d, { force: !0 }).catch(() => {}),
          c && o.fs.rm(c, { force: !0 }).catch(() => {}));
      }
    },
  },
  getJSON = (e, t) => NET.get(e, t),
  NVDB_H = { "X-Client": "Vardal-Mulighetsstudie", Accept: "application/json" };
function appIcon() {
  const e = document.createElement("canvas");
  e.width = e.height = 256;
  const t = e.getContext("2d");
  return (
    (t.fillStyle = "#16181a"),
    t.beginPath(),
    t.roundRect ? t.roundRect(0, 0, 256, 256, 52) : t.rect(0, 0, 256, 256),
    t.fill(),
    (t.strokeStyle = "#f7f6f3"),
    (t.lineWidth = 11),
    (t.lineJoin = "round"),
    (t.lineCap = "round"),
    t.beginPath(),
    t.moveTo(58, 190),
    t.lineTo(58, 108),
    t.lineTo(128, 56),
    t.lineTo(198, 108),
    t.lineTo(198, 190),
    t.stroke(),
    t.beginPath(),
    t.moveTo(52, 192),
    t.lineTo(204, 192),
    t.stroke(),
    (t.lineWidth = 8),
    t.beginPath(),
    t.moveTo(104, 192),
    t.lineTo(104, 148),
    t.lineTo(152, 148),
    t.lineTo(152, 192),
    t.stroke(),
    e.toDataURL("image/png")
  );
}
const FORMAL = {
    1001: "Bebyggelse og anlegg",
    1110: "Boligbebyggelse",
    1111: "Boligbebyggelse – frittliggende småhus",
    1112: "Boligbebyggelse – konsentrert småhus",
    1113: "Boligbebyggelse – blokk",
    1120: "Fritidsbebyggelse",
    1121: "Fritidsbebyggelse – frittliggende",
    1122: "Fritidsbebyggelse – konsentrert",
    1130: "Sentrumsformål",
    1150: "Forretning",
    1160: "Offentlig eller privat tjenesteyting",
    1300: "Næringsbebyggelse",
    1400: "Idrettsanlegg",
    1500: "Andre typer bebyggelse",
    1600: "Uthus/naust/badehus",
    1700: "Grav- og urnelund",
    1800: "Kombinert bebyggelse og anlegg",
    1900: "Kombinert bebyggelse og anlegg",
    2001: "Samferdsel og teknisk infrastruktur",
    2010: "Veg",
    2011: "Kjøreveg",
    2012: "Fortau",
    2015: "Gang-/sykkelveg",
    2016: "Gangveg",
    2018: "Annen veggrunn – tekniske anlegg",
    2019: "Annen veggrunn – grøntareal",
    2080: "Parkering",
    3001: "Grønnstruktur",
    3020: "Naturområde",
    3030: "Turdrag",
    3031: "Turveg",
    3040: "Friområde",
    3050: "Park",
    5001: "LNFR",
    5100: "LNFR – landbruk, natur og friluft",
    5110: "Landbruksformål",
    5120: "Naturformål",
    5130: "Friluftsformål",
    5200: "LNFR – spredt bebyggelse",
    5210: "Spredt boligbebyggelse",
    5220: "Spredt fritidsbebyggelse",
    5230: "Spredt næringsbebyggelse",
    6001: "Bruk og vern av sjø og vassdrag",
    6100: "Ferdsel",
    6230: "Småbåthavn",
    6600: "Naturområde i sjø og vassdrag",
    6700: "Friluftsområde i sjø og vassdrag",
    6800: "Kombinerte formål i sjø og vassdrag",
  },
  FORMAL3 = {
    110: "Byggeområde",
    111: "Byggeområde for boliger",
    112: "Byggeområde for fritidsbebyggelse",
    113: "Byggeområde for forretning",
    114: "Byggeområde for offentlig bygning",
    115: "Byggeområde for industri",
    116: "Byggeområde for kontor",
    120: "Landbruksområde",
    130: "Byggeområde for allmennyttig formål",
    150: "Byggeområde for fritidsbebyggelse",
  };
function formalName(e) {
  return (
    (e = String(e || "")),
    FORMAL[e]
      ? FORMAL[e]
      : FORMAL3[e]
        ? FORMAL3[e] + " (eldre plan)"
        : 4 === e.length
          ? {
              1: "Bebyggelse og anlegg",
              2: "Samferdsel",
              3: "Grønnstruktur",
              4: "Forsvaret",
              5: "LNFR",
              6: "Sjø og vassdrag",
            }[e[0]] || "Formål " + e
          : 3 === e.length
            ? ({
                1: "Byggeområde",
                2: "Landbruksområde",
                3: "Offentlig trafikkområde",
                4: "Friområde",
                5: "Fareområde",
                6: "Spesialområde",
                7: "Fellesområde",
                8: "Kombinert formål",
              }[e[0]] || "Formål") + " (eldre plan)"
            : "Formål " + e
  );
}
function formalCat(e) {
  return 3 === (e = String(e || "")).length
    ? "112" === e || "150" === e
      ? "fritid"
      : "1" === e[0]
        ? "111" === e || "110" === e
          ? "bolig"
          : "bygg"
        : "2" === e[0]
          ? "lnf"
          : "3" === e[0]
            ? "vei"
            : "4" === e[0]
              ? "gronn"
              : "annet"
    : /^111|^1110/.test(e)
      ? "bolig"
      : /^112/.test(e)
        ? "fritid"
        : "5210" === e
          ? "spredtbolig"
          : "5220" === e
            ? "spredtfritid"
            : /^52/.test(e)
              ? "spredt"
              : /^5/.test(e)
                ? "lnf"
                : /^1(6|7)/.test(e)
                  ? "annet"
                  : /^1/.test(e)
                    ? "bygg"
                    : /^2/.test(e)
                      ? "vei"
                      : /^3/.test(e)
                        ? "gronn"
                        : /^6/.test(e)
                          ? "sjo"
                          : "annet";
}
const CATCOL = {
    bolig: "#f4dc9a",
    fritid: "#f1c7a2",
    bygg: "#e6cfe8",
    spredtbolig: "#e9e3b0",
    spredtfritid: "#ecd8b8",
    spredt: "#e9e3b0",
    lnf: "#e4ecc9",
    vei: "#dedcd7",
    gronn: "#cfe5bd",
    sjo: "#d3e5ee",
    annet: "#e8e6e1",
  },
  CATNAME = {
    bolig: "Bolig",
    fritid: "Fritid",
    bygg: "Annen bebyggelse",
    spredtbolig: "LNF – spredt bolig",
    spredtfritid: "LNF – spredt fritid",
    spredt: "LNF – spredt bebyggelse",
    lnf: "LNF",
    vei: "Samferdsel",
    gronn: "Grønnstruktur",
    sjo: "Sjø og vassdrag",
    annet: "Annet",
  },
  PLANTYPE = {
    20: "Kommuneplanens arealdel",
    21: "Kommunedelplan",
    22: "Mindre endring av kommuneplan",
    30: "Eldre reguleringsplan",
    31: "Mindre reguleringsendring",
    32: "Bebyggelsesplan",
    33: "Bebyggelsesplan",
    34: "Områderegulering",
    35: "Detaljregulering",
  },
  PLANSTATUS = {
    1: "Planlegging igangsatt",
    2: "Planforslag",
    3: "Endelig vedtatt",
    4: "Opphevet",
    5: "Utgått/erstattet",
    6: "Vedtatt med utsatt rettsvirkning",
    8: "Overstyrt",
  },
  SONECODE = {
    110: "Nedslagsfelt drikkevann",
    120: "Grunnvannsforsyning",
    130: "Byggeforbud rundt veg, bane og flyplass",
    140: "Frisikt",
    190: "Andre sikringsformål",
    210: "Rød støysone",
    220: "Gul støysone",
    290: "Annen støysone",
    310: "Ras- og skredfare",
    320: "Flomfare",
    330: "Radonfare",
    350: "Brann-/eksplosjonsfare",
    370: "Høyspenningsanlegg",
    380: "Fare for akutt forurensning",
    390: "Annen fare",
    410: "Krav om infrastruktur",
    430: "Krav om særskilt infrastruktur",
    510: "Hensyn landbruk",
    530: "Hensyn friluftsliv",
    540: "Hensyn grønnstruktur",
    550: "Hensyn landskap",
    560: "Bevaring naturmiljø",
    570: "Bevaring kulturmiljø",
    610: "Båndlegging naturvern",
    620: "Båndlegging etter annet lovverk",
    710: "Båndlegging for regulering",
    720: "Båndlegging etter lov om naturvern",
    730: "Båndlegging etter kulturminneloven",
    740: "Båndlegging etter andre lover",
    810: "Krav om felles planlegging",
    820: "Omforming",
    830: "Fornyelse",
    910: "Detaljering – gjeldende reguleringsplan",
  },
  SONEKEYS = [
    "fare",
    "støy",
    "sikring",
    "båndlegging",
    "gjennomføring",
    "angittHensyn",
    "hensyn",
    "infrastruktur",
    "detaljering",
    "bevaring",
  ],
  VEGKAT = {
    E: "Europavei",
    R: "Riksvei",
    F: "Fylkesvei",
    K: "Kommunal vei",
    P: "Privat vei",
    S: "Skogsbilvei",
  },
  VEGEIER = {
    E: "Statens vegvesen",
    R: "Statens vegvesen",
    F: "Fylkeskommunen",
    K: "Kommunen",
    P: "Private (grunneiere/veglag)",
    S: "Private",
  },
  VEGCOL = {
    E: "#c0392b",
    R: "#c0392b",
    F: "#d97706",
    K: "#2b6cb0",
    P: "#6d6f72",
    S: "#8b5e3c",
  },
  VEGLOVA = { E: 50, R: 50, F: 50, K: 15, P: 0, S: 0 },
  EIER = { 1: "offentlig", 2: "felles", 3: "privat / annen" },
  M = 20037508.342789244,
  to4326 = ([e, t]) => [
    (e / M) * 180,
    (180 * (2 * Math.atan(Math.exp((t / M) * Math.PI)) - Math.PI / 2)) /
      Math.PI,
  ],
  to3857 = ([e, t]) => [
    (e * M) / 180,
    (Math.log(Math.tan(((90 + t) * Math.PI) / 360)) * M) / Math.PI,
  ],
  mapCoords = (e, t) =>
    "number" == typeof e[0] ? t(e) : e.map((e) => mapCoords(e, t));
function fixOrder(e) {
  return "number" == typeof e[0]
    ? e[0] > 40 && e[1] < 40
      ? [e[1], e[0]]
      : e
    : e.map(fixOrder);
}
const utm = (e) => proj4("EPSG:4326", "EPSG:25833", e),
  wgs = (e) => proj4("EPSG:25833", "EPSG:4326", e);
let O = [0, 0];
const L = (e) => {
    const t = utm(e);
    return [t[0] - O[0], t[1] - O[1]];
  },
  LL = (e) => wgs([e[0] + O[0], e[1] + O[1]]);
function bboxPad(e, t) {
  const n = turf.bbox(e),
    r = (n[1] + n[3]) / 2,
    a = t / 111320,
    s = a / Math.cos((r * Math.PI) / 180);
  return [n[0] - s, n[1] - a, n[2] + s, n[3] + a];
}
function esriToGeo(e) {
  if (!e) return null;
  if (e.rings) {
    const t = [],
      n = [];
    if (
      (e.rings.forEach((e) => {
        let r = 0;
        for (let t = 1; t < e.length; t++)
          r += (e[t][0] - e[t - 1][0]) * (e[t][1] + e[t - 1][1]);
        (r > 0 ? t : n).push(e);
      }),
      !t.length)
    )
      return null;
    const r = t.map((e) => [e]);
    n.forEach((e) => {
      const t = r.find((t) => {
        try {
          return turf.booleanPointInPolygon(e[0], turf.polygon([t[0]]));
        } catch (e) {
          return !1;
        }
      });
      t && t.push(e);
    });
    try {
      return 1 === r.length ? turf.polygon(r[0]) : turf.multiPolygon(r);
    } catch (e) {
      return null;
    }
  }
  return e.paths
    ? turf.multiLineString(e.paths)
    : null != e.x
      ? turf.point([e.x, e.y])
      : null;
}
const safe = (e) => {
    try {
      return e();
    } catch (e) {
      return null;
    }
  },
  Geo = {
    area: (e) => (e && safe(() => turf.area(e))) || 0,
    inter: (e, t) => (e && t ? safe(() => turf.intersect(e, t)) : null),
    diff: (e, t) => (e && t ? safe(() => turf.difference(e, t)) : e),
    union(e) {
      if (!(e = e.filter(Boolean)).length) return null;
      let t = e[0];
      for (let n = 1; n < e.length; n++) {
        const r = safe(() => turf.union(t, e[n]));
        r && (t = r);
      }
      return t;
    },
    buffer: (e, t) =>
      safe(() => {
        const n = turf.buffer(e, t, { units: "meters", steps: 6 });
        return n && n.geometry ? n : null;
      }),
    intersects: (e, t) => !!safe(() => turf.booleanIntersects(e, t)),
    minDist(e, t) {
      if (!e || !t) return 1 / 0;
      if (this.intersects(e, t)) return 0;
      const n = lineParts(e).map((e) => e.map(L)),
        r = lineParts(t).map((e) => e.map(L));
      let a = 1 / 0;
      const s = (e, t, n) => {
        const r = n[0] - t[0],
          a = n[1] - t[1],
          s = r * r + a * a;
        let o = s ? ((e[0] - t[0]) * r + (e[1] - t[1]) * a) / s : 0;
        return (
          (o = Math.max(0, Math.min(1, o))),
          Math.hypot(e[0] - t[0] - o * r, e[1] - t[1] - o * a)
        );
      };
      for (const e of n)
        for (const t of r) {
          for (const n of e)
            for (let e = 1; e < t.length; e++)
              a = Math.min(a, s(n, t[e - 1], t[e]));
          for (const n of t)
            for (let t = 1; t < e.length; t++)
              a = Math.min(a, s(n, e[t - 1], e[t]));
          if (1 === t.length)
            for (const n of e)
              a = Math.min(a, Math.hypot(n[0] - t[0][0], n[1] - t[0][1]));
        }
      return a;
    },
  };
function rings(e) {
  const t = e && (e.geometry || e);
  return t
    ? "Polygon" === t.type
      ? [t.coordinates]
      : "MultiPolygon" === t.type
        ? t.coordinates
        : []
    : [];
}
function lineParts(e) {
  const t = e && (e.geometry || e);
  return t
    ? "Point" === t.type
      ? [[t.coordinates]]
      : "LineString" === t.type
        ? [t.coordinates]
        : "MultiLineString" === t.type
          ? t.coordinates
          : "MultiPoint" === t.type
            ? t.coordinates.map((e) => [e])
            : rings(e).flat()
    : [];
}
const API = {
  adr: (e) =>
    getJSON(
      `https://ws.geonorge.no/adresser/v1/sok?sok=${encodeURIComponent(e)}&treffPerSide=10&utkoordsys=4258`,
    ),
  adrFuzzy: (e) =>
    getJSON(
      `https://ws.geonorge.no/adresser/v1/sok?sok=${encodeURIComponent(e)}&treffPerSide=10&utkoordsys=4258&fuzzy=true`,
    ),
  sted: (e) =>
    getJSON(
      `https://ws.geonorge.no/stedsnavn/v1/navn?sok=${encodeURIComponent(e)}&treffPerSide=5&utkoordsys=4258`,
    ),
  punkt: (e, t, n) =>
    getJSON(
      `https://ws.geonorge.no/adresser/v1/punktsok?lat=${e}&lon=${t}&radius=${n}&treffPerSide=100&utkoordsys=4258`,
    ),
  adrMatr: (e, t, n) =>
    getJSON(
      `https://ws.geonorge.no/adresser/v1/sok?kommunenummer=${e}&gardsnummer=${t}&bruksnummer=${n}&treffPerSide=5&utkoordsys=4258`,
    ),
  kommuneSok: (e) =>
    getJSON(
      `https://ws.geonorge.no/kommuneinfo/v1/sok?knavn=${encodeURIComponent(e)}`,
    ),
  teig: (e, t, n, r) =>
    getJSON(
      `https://api.kartverket.no/eiendom/v1/geokoding?kommunenummer=${e}&gardsnummer=${t}&bruksnummer=${n}${r ? `&festenummer=${r}` : ""}&omrade=true&utkoordsys=4258`,
    ),
  teigNear: (e, t, n) =>
    getJSON(
      `https://api.kartverket.no/eiendom/v1/punkt/omrader?nord=${e}&ost=${t}&koordsys=4258&utkoordsys=4258&radius=${n}`,
    ),
};
function polysFromFC(e) {
  const t = ((e && e.features) || [])
    .filter((e) => e.geometry && /Polygon/.test(e.geometry.type))
    .map((e) => ({
      type: "Feature",
      properties: e.properties || {},
      geometry: {
        type: e.geometry.type,
        coordinates: fixOrder(e.geometry.coordinates),
      },
    }));
  return t.length ? (1 === t.length ? t[0] : Geo.union(t)) : null;
}
const DIBK_RP = "https://nap.ft.dibk.no/services/wms/reguleringsplaner/",
  DIBK_KP = "https://nap.ft.dibk.no/services/wms/kommuneplaner/",
  RP_Q =
    "rpomrade_vn2,arealformal_vn2,hensynssoner_vn2,bestemmelsesomrader_vn2,rpjuridisklinje_vn2,bebyggelseomrade_vn2,bebyggelse_arealformal_vn2,bebyggelse_hensynssoner_vn2,bebjuridisklinje_vn2",
  KP_Q =
    "kpomrade,arealformal_kp,hensynssone-bestemmelsesomrade_kp,juridisklinje_kp,kdpomrade,arealformal_kdp,hensynssone-bestemmelsesomrade_kdp,juridisklinje_kdp";
async function planGFI(e, t, n, r = 75) {
  const a = to3857([n[0], n[1]]),
    s = to3857([n[2], n[3]]),
    o =
      e +
      "?" +
      new URLSearchParams({
        SERVICE: "WMS",
        VERSION: "1.3.0",
        REQUEST: "GetFeatureInfo",
        LAYERS: t,
        QUERY_LAYERS: t,
        STYLES: "",
        CRS: "EPSG:3857",
        BBOX: [a[0], a[1], s[0], s[1]].join(","),
        WIDTH: 101,
        HEIGHT: 101,
        I: 50,
        J: 50,
        INFO_FORMAT: "application/json",
        FEATURE_COUNT: 400,
        BUFFER: r,
      });
  return ((await getJSON(o)).features || [])
    .filter((e) => e.geometry)
    .map((e) => ({
      type: "Feature",
      properties: e.properties || {},
      geometry: {
        type: e.geometry.type,
        coordinates: mapCoords(e.geometry.coordinates, to4326),
      },
    }));
}
const NVE = "https://kart.nve.no/enterprise/rest/services/",
  NVE_S = [
    {
      s: "SkredKvikkleire2",
      l: "0,1",
      name: "Kvikkleire – faresone",
      kind: "kvikk",
    },
    {
      s: "KvikkleireskredAktsomhet",
      l: "0",
      name: "Kvikkleire – aktsomhetsområde",
      kind: "kvikk",
    },
    {
      s: "Skredfaresoner3",
      l: "6,7,8",
      name: "Skredfaresone (kartlagt)",
      kind: "skred",
    },
    {
      s: "SkredSnoSteinAkt",
      l: "0",
      name: "Aktsomhet snøskred og steinsprang",
      kind: "skred",
    },
    {
      s: "SnoskredAktsomhet",
      l: "1,2,3",
      name: "Aktsomhet snøskred",
      kind: "skred",
    },
    {
      s: "JordFlomskredAktsomhet",
      l: "0",
      name: "Aktsomhet jord- og flomskred",
      raster: !0,
      kind: "skred",
    },
    {
      s: "Flomsoner2",
      l: "13,14,15,16,17,18,19,20,21,22",
      name: "Flomsone (kartlagt)",
      kind: "flom",
    },
    { s: "Flomaktsomhet", l: "1", name: "Aktsomhet flom", kind: "flom" },
  ];
async function esriIdentify(e, t, n) {
  const r = turf.bbox(n),
    a = "Polygon" === n.geometry.type ? n : turf.polygon(turf.getCoords(n)[0]),
    s = { rings: turf.getCoords(a), spatialReference: { wkid: 4326 } },
    o =
      e +
      "/identify?" +
      new URLSearchParams({
        geometry: JSON.stringify(s),
        geometryType: "esriGeometryPolygon",
        sr: "4326",
        layers: "all:" + t,
        tolerance: "0",
        mapExtent: r.join(","),
        imageDisplay: "800,800,96",
        returnGeometry: "true",
        maxAllowableOffset: "0.000005",
        f: "json",
      }),
    i = await getJSON(o);
  if (i.error) throw new Error(i.error.message);
  return i.results || [];
}
function nveLayer(e) {
  let t;
  return (t = (e = String(e || "")).match(/Skredfaresone_(\d+)/))
    ? "sannsynlighet 1/" + t[1] + " år"
    : (t = e.match(/Flomsone_(\d+)arsflom(_klima)?/))
      ? t[1] + "-årsflom" + (t[2] ? " (klimapåslag)" : "")
      : /KvikkleireFaregrad/.test(e)
        ? "faregrad"
        : /KvikkleireRisiko/.test(e)
          ? "risikoklasse"
          : "";
}
function parseMatr(e) {
  let t,
    n = e.match(
      /^\s*(\d{4})\s*[-–\s,:]\s*(\d+)\s*\/\s*(\d+)(?:\s*\/\s*(\d+))?\s*$/,
    );
  if (n) return { knr: n[1], gnr: +n[2], bnr: +n[3], fnr: n[4] ? +n[4] : 0 };
  if (
    ((n = e.match(
      /g\.?\s*nr\.?\s*(\d+)\D+?b\.?\s*nr\.?\s*(\d+)(?:\D+?f\.?\s*nr\.?\s*(\d+))?/i,
    )),
    n)
  )
    t = e.replace(n[0], "");
  else {
    if (((n = e.match(/(\d+)\s*\/\s*(\d+)(?:\s*\/\s*(\d+))?/)), !n))
      return null;
    t = e.replace(n[0], "");
  }
  t = t
    .replace(/kommune|gnr|bnr|[,.\-–]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  let r = null,
    a = t || null;
  return (
    /^\d{4}$/.test(t) && ((r = t), (a = null)),
    { knr: r, kname: a, gnr: +n[1], bnr: +n[2], fnr: n[3] ? +n[3] : 0 }
  );
}
const nice = (e) =>
  String(e || "")
    .toLowerCase()
    .replace(/(^|[\s\-\/])([a-zæøå])/g, (e, t, n) => t + n.toUpperCase());
function hitHTML(e) {
  return `${esc(e.adressetekst)}<small>${esc(e.postnummer || "")} ${esc(e.poststed || "")} · ${esc(e.kommunenavn)} · gnr/bnr ${e.gardsnummer}/${e.bruksnummer}</small>`;
}
function showHits(e, t, n) {
  ((e.innerHTML = n
    ? `<div style="cursor:default;color:var(--muted);font-size:13px">${esc(n)}</div>`
    : ""),
    t.forEach((t) => {
      const n = document.createElement("div");
      ((n.innerHTML = hitHTML(t)),
        (n.onclick = () => {
          ((e.style.display = "none"), chooseAdr(t));
        }),
        e.appendChild(n));
    }),
    (e.style.display = t.length || n ? "block" : "none"));
}
async function doSearch(e, t) {
  if ((e = e.trim()) && (await envOK())) {
    t.style.display = "none";
    try {
      const n = parseMatr(e);
      if (n) {
        let e = n.knr,
          t = n.kname;
        if (!e) {
          if (!t)
            throw new Error(
              "Skriv kommunen sammen med gnr/bnr, f.eks. «Tønsberg 105/12».",
            );
          const n = (await API.kommuneSok(t)).kommuner || [];
          if (!n.length) throw new Error("Fant ikke kommunen «" + t + "».");
          const r =
            n.find(
              (e) =>
                norm(e.kommunenavn) === norm(t) ||
                norm(e.kommunenavnNorsk) === norm(t),
            ) || n[0];
          ((e = r.kommunenummer),
            (t = nice(r.kommunenavnNorsk || r.kommunenavn)));
        }
        return run({
          knr: e,
          gnr: n.gnr,
          bnr: n.bnr,
          fnr: n.fnr || 0,
          kommunenavn: t,
        });
      }
      let r = (await API.adr(e)).adresser || [];
      if (1 === r.length) return chooseAdr(r[0]);
      if (r.length) return showHits(t, r, "Velg riktig adresse");
      const a = (e.match(/\b(\d+)\s*[a-zA-Z]?\b/) || [])[1],
        s = e
          .replace(/\d+\s*[a-zA-Z]?\b/g, "")
          .replace(/,.*$/, "")
          .trim();
      try {
        const e = ((await API.sted(s)).navn || [])[0];
        if (e) {
          const n = e.representasjonspunkt;
          let r = (await API.punkt(n.nord, n.øst, 1e3)).adresser || [];
          if (a) {
            const e = r.filter((e) => String(e.nummer) === a);
            e.length && (r = e);
          }
          if (
            ((r = r
              .sort((e, t) => e.meterDistanseTilPunkt - t.meterDistanseTilPunkt)
              .slice(0, 8)),
            r.length)
          )
            return showHits(
              t,
              r,
              `«${e.skrivemåte}» er et stedsnavn, ikke en adresse. Velg adresse:`,
            );
        }
      } catch (e) {}
      if (((r = (await API.adrFuzzy(e)).adresser || []), !r.length))
        throw new Error(
          "Ingen treff. Prøv kommune og gnr/bnr, f.eks. «Tønsberg 105/12».",
        );
      showHits(t, r, "Ingen eksakt adresse. Nærmeste treff (sjekk kommunen):");
    } catch (e) {
      toast(e.message || String(e), 6e3);
    }
  }
}
function chooseAdr(e) {
  const t = e.representasjonspunkt || {};
  run({
    knr: e.kommunenummer,
    gnr: e.gardsnummer,
    bnr: e.bruksnummer,
    fnr: e.festenummer || 0,
    kommunenavn: nice(e.kommunenavn),
    adresse:
      `${e.adressetekst}, ${e.postnummer || ""} ${nice(e.poststed)}`.trim(),
    lat: t.lat,
    lon: t.lon,
  });
}
function wireSearch(e, t, n) {
  ((t.onclick = () => doSearch(e.value, n)),
    e.addEventListener("keydown", (t) => {
      "Enter" === t.key && doSearch(e.value, n);
    }),
    e.addEventListener(
      "input",
      debounce(async () => {
        const t = e.value.trim();
        if (t.length < 4 || parseMatr(t) || "blocked" === NET.mode)
          return (n.style.display = "none");
        try {
          const e = await API.adr(t + "*");
          showHits(n, (e.adresser || []).slice(0, 7));
        } catch (e) {}
      }, 300),
    ));
}
async function envOK() {
  if ((await NET.ready, "blocked" !== NET.mode)) return !0;
  const e = NET.dview,
    t =
      e && e.install
        ? await e.install.state().catch(() => "unavailable")
        : "unavailable";
  return (
    toast(
      "available" === t
        ? "Installer appen først (knappen under søkefeltet)."
        : "installed" === t
          ? "Åpne Mulighetsstudie-appen fra Claude desktop for å kjøre analysen."
          : "Analysen kjører i desktop-appen. Åpne denne siden i Claude desktop-appen og installer den.",
    ),
    !1
  );
}
async function showEnv() {
  const e = await NET.ready,
    t = $("#envNote");
  if ("desktop" === e) return void (t.style.display = "none");
  if ("fetch" === e) return void (t.style.display = "none");
  const n = NET.dview,
    r =
      n && n.install
        ? await n.install.state().catch(() => "unavailable")
        : "unavailable";
  ((t.style.display = "block"),
    "available" === r
      ? ((t.innerHTML =
          '<b>Installer som app for å kjøre analyser.</b> En Claude-nettside får ikke hente kartdata direkte. Som desktop-app henter verktøyet data fra Kartverket, DiBK, NVE og NVDB selv. Appen ber om tilgang til å kjøre programmer (den bruker curl til å hente data).<div style="margin-top:10px"><button class="btn dark" id="inst">Installer appen</button></div>'),
        ($("#inst").onclick = async () => {
          const e = await n.install.request().catch(() => "failed");
          "installed" === e
            ? toast("Appen installeres. Åpne den fra Claude desktop.")
            : "failed" === e && toast("Installasjonen feilet.");
        }))
      : (t.innerHTML =
          "installed" === r
            ? "<b>Appen er installert.</b> Åpne «Vårdal Arkitekter – Mulighetsstudie» for å kjøre analyser. Her i nettleseren kan siden ikke hente kartdata."
            : "<b>Åpne siden i Claude desktop-appen.</b> En Claude-nettside får ikke hente kartdata direkte. I Claude desktop-appen kan du installere verktøyet som app, og da henter det data fra Kartverket, DiBK, NVE og NVDB selv."));
}
document.addEventListener("click", (e) => {
  e.target.closest(".search") ||
    document
      .querySelectorAll(".hits")
      .forEach((e) => (e.style.display = "none"));
});
const STEPS = [
  ["eiendom", "Eiendom og grenser"],
  ["plan", "Reguleringsplan og kommuneplan"],
  ["fare", "Flom, skred og kvikkleire"],
  ["vei", "Vei og adkomst (NVDB)"],
  ["terreng", "Terreng og høyder (hoydedata.no)"],
  ["bygg", "Bygninger og omgivelser"],
  ["kultur", "Kulturminner, naturvern og radon"],
  ["analyse", "Byggbart areal og forslag"],
];
function stepUI() {
  $("#steps").innerHTML = STEPS.map(
    ([e, t]) =>
      `<div class="step" id="st_${e}"><i></i><span>${t}</span><em></em></div>`,
  ).join("");
}
function st(e, t, n) {
  const r = $("#st_" + e);
  r &&
    ((r.className = "step " + t),
    null != n && (r.querySelector("em").textContent = n));
}
function view(e) {
  (($("#landing").style.display = "landing" === e ? "flex" : "none"),
    ($("#progress").style.display = "progress" === e ? "block" : "none"),
    ($("#report").style.display = "report" === e ? "block" : "none"),
    ($("#topSearch").style.display = "landing" === e ? "none" : "block"),
    document.body.classList.toggle("inreport", "report" === e),
    "landing" === e && recentRender(),
    window.scrollTo(0, 0));
}
let D = null,
  JOB = 0;
async function adrTeigCheck(e) {
  // Adresseregisteret kan peke på en annen matrikkelenhet enn den adressepunktet faktisk står på
  // (f.eks. etter fradeling). Da bruker vi teigen under adressepunktet.
  if (!(e.lat && e.lon) || e.noFix) return e;
  try {
    const r = await getJSON(`https://api.kartverket.no/eiendom/v1/punkt?nord=${e.lat}&ost=${e.lon}&koordsys=4258&radius=1`);
    const h = ((r && (r.eiendom || r.features || r)) || []), f = Array.isArray(h) ? h[0] : null, q = f && (f.properties || f);
    if (q && q.gardsnummer && (+q.gardsnummer !== +e.gnr || +q.bruksnummer !== +e.bnr) && (q.meterFraPunkt || 0) < 1) {
      const was = `${e.gnr}/${e.bnr}`;
      e = Object.assign({}, e, { gnr: +q.gardsnummer, bnr: +q.bruksnummer, fnr: +q.festenummer || 0, adrFix: was });
    }
  } catch (x) {}
  return e;
}
async function run(e) {
  const t = ++JOB;
  e = await adrTeigCheck(e);
  if (t !== JOB) return;
  e.adrFix && setTimeout(() => toast(`Adressen er koblet til ${e.adrFix} i matrikkelen, men huset står på ${e.gnr}/${e.bnr}. Viser ${e.gnr}/${e.bnr}.`, 9e3), 400);
  (view("progress"), stepUI());
  try {
    history.replaceState(
      null,
      "",
      "#t" + e.knr + "-" + e.gnr + "-" + e.bnr + (e.fnr ? "-" + e.fnr : ""),
    );
  } catch (t) {
    try {
      location.hash =
        "t" + e.knr + "-" + e.gnr + "-" + e.bnr + (e.fnr ? "-" + e.fnr : "");
    } catch (e) {}
  }
  (($("#pAddr").textContent =
    (e.adresse || "") +
    (e.adresse ? " · " : "") +
    `${e.kommunenavn || e.knr} ${e.gnr}/${e.bnr}${e.fnr ? "/" + e.fnr : ""}`),
    (D = {
      p: e,
      F: {
        plans: [],
        formal: [],
        kpformal: [],
        soner: [],
        lines: [],
        nve: [],
        kultur: [],
        vern: [],
        roads: [],
        bygg: [],
        teiger: [],
      },
      err: {},
      layers: { byg: !0, bg: "terreng", bg3: "foto" },
      showHouse: !1,
    }),
    st("eiendom", "load"));
  let n = null;
  try {
    n = polysFromFC(await API.teig(e.knr, e.gnr, e.bnr, e.fnr));
  } catch (e) {}
  if (!n && e.fnr)
    try {
      n = polysFromFC(await API.teig(e.knr, e.gnr, e.bnr, 0));
    } catch (e) {}
  if (!e.adresse || !e.kommunenavn)
    try {
      const t = ((await API.adrMatr(e.knr, e.gnr, e.bnr)).adresser || [])[0];
      t &&
        ((e.adresse =
          e.adresse ||
          `${t.adressetekst}, ${t.postnummer || ""} ${t.poststed || ""}`.trim()),
        (e.kommunenavn = e.kommunenavn || t.kommunenavn));
    } catch (e) {}
  if (t !== JOB) return;
  if (!n)
    return (
      st("eiendom", "err", "fant ikke teig"),
      toast(
        "Fant ikke eiendomsgrensene for " +
          e.gnr +
          "/" +
          e.bnr +
          ". Sjekk kommune og gnr/bnr.",
        7e3,
      ),
      void setTimeout(() => view("landing"), 1500)
    );
  ((D.plot = n), (D.area = Geo.area(n)));
  const r = turf.centroid(n).geometry.coordinates;
  ((D.c = r), (O = utm(r)), st("eiendom", "ok", fmt(D.area) + " m²"));
  const a = bboxPad(n, 30),
    s = Geo.buffer(n, 50) || n,
    o = Geo.buffer(n, 100) || n,
    i = Math.hypot(
      ...(() => {
        const e = turf.bbox(n);
        return [
          111320 * (e[2] - e[0]) * Math.cos((r[1] * Math.PI) / 180),
          110574 * (e[3] - e[1]),
        ];
      })(),
    );
  D.R = Math.max(70, i / 2 + 60);
  D.RT = Math.min(380, Math.max(220, i / 2 + 160));
  const l = [];
  if (
    (l.push(
      (async () => {
        try {
          (
            (await API.teigNear(r[1], r[0], Math.round(Math.min(250, D.R))))
              .features || []
          ).forEach((t) => {
            if (!t.geometry || !/Polygon/.test(t.geometry.type)) return;
            const n = t.properties || {};
            D.F.teiger.push({
              g: {
                type: "Feature",
                properties: n,
                geometry: {
                  type: t.geometry.type,
                  coordinates: fixOrder(t.geometry.coordinates),
                },
              },
              id: `${n.gardsnummer || "?"}/${n.bruksnummer || "?"}${n.festenummer ? "/" + n.festenummer : ""}`,
              own: +n.gardsnummer == +e.gnr && +n.bruksnummer == +e.bnr,
            });
          });
        } catch (e) {}
      })(),
    ),
    st("plan", "load"),
    l.push(
      (async () => {
        try {
          const [e, t] = await Promise.all([
            planGFI(DIBK_RP, RP_Q, a),
            planGFI(DIBK_KP, KP_Q, a).catch(() => []),
          ]);
          (processPlans(e, "rp", n), processPlans(t, "kp", n));
          st(
            "plan",
            "ok",
            D.F.plans.length
              ? D.F.plans.some((e) => "rp" === e.kind)
                ? "regulert"
                : "kommuneplan"
              : "ingen plan funnet",
          );
        } catch (e) {
          ((D.err.plan = e.message), st("plan", "err", "svarte ikke"));
        }
      })(),
    ),
    st("fare", "load"),
    l.push(
      (async () => {
        try {
          let e = 0;
          if (
            ((
              await Promise.all(
                NVE_S.map((t) =>
                  esriIdentify(NVE + t.s + "/MapServer", t.l, s)
                    .then((e) => ({ n: t, r: e }))
                    .catch(() => (e++, { n: t, r: [] })),
                ),
              )
            ).forEach(({ n: e, r: t }) =>
              t.forEach((t) => {
                if (e.raster) {
                  const n = Object.values(t.attributes || {}).join(" ");
                  if (/nodata/i.test(n) || !n.trim()) return;
                  return void D.F.nve.push({
                    name: e.name,
                    kind: e.kind,
                    layer: "",
                    areaIn: null,
                    dist: 0,
                    raster: !0,
                  });
                }
                const r = esriToGeo(t.geometry);
                if (!r) return;
                const a = Geo.area(Geo.inter(n, r)),
                  s = a > 0.5 ? 0 : Geo.minDist(r, n);
                D.F.nve.push({
                  name: e.name,
                  kind: e.kind,
                  layer: nveLayer(t.layerName),
                  areaIn: a,
                  dist: s,
                  geom: Geo.inter(o, r) || r,
                });
              }),
            ),
            e === NVE_S.length)
          )
            throw new Error("NVE svarte ikke");
          const t = D.F.nve.filter((e) => 0 === e.dist).length;
          st("fare", "ok", t ? t + " treff på tomten" : "ingen på tomten");
        } catch (e) {
          ((D.err.fare = e.message), st("fare", "err", "svarte ikke"));
        }
      })(),
    ),
    st("vei", "load"),
    l.push(
      (async () => {
        try {
          await loadRoads(n);
          const e = adkomst();
          st(
            "vei",
            "ok",
            e
              ? (e.name || VEGKAT[e.cat] || "vei") +
                  " · " +
                  (VEGKAT[e.cat] || "")
              : "ingen vei nær",
          );
        } catch (e) {
          ((D.err.vei = e.message), st("vei", "err", "svarte ikke"));
        }
      })(),
    ),
    st("terreng", "load"),
    l.push(
      (async () => {
        try {
          (await loadTerrain(),
            st(
              "terreng",
              "ok",
              D.T ? `kote ${fmt(D.T.zmin, 1)}–${fmt(D.T.zmax, 1)}` : "",
            ));
        } catch (e) {
          ((D.err.terreng = e.message),
            st("terreng", "err", "ikke tilgjengelig"));
        }
      })(),
    ),
    st("bygg", "load"),
    l.push(
      (async () => {
        try {
          D._fkb = await loadFKB();
        } catch (e) {
          D._fkb = null;
        }
      })(),
    ),
    l.push(
      (async () => {
        try {
          (await loadOSM(n),
            st("bygg", "ok", D.F.bygg.length + " bygg i nærheten"));
        } catch (e) {
          ((D.err.bygg = e.message),
            st("bygg", "load", "OpenStreetMap svarte ikke – bruker laserdata"));
        }
      })(),
    ),
    st("kultur", "load"),
    l.push(
      (async () => {
        st(
          "kultur",
          (
            await Promise.allSettled([
              loadKultur(n, s),
              loadVern(n, s),
              loadRadon(n),
              loadEnv(n, o),
              loadLos(n),
            ])
          ).every((e) => "rejected" === e.status)
            ? "err"
            : "ok",
          `${D.F.kultur.length} kulturminner · ${D.F.vern.length} verneområder`,
        );
      })(),
    ),
    await Promise.all(l),
    t === JOB)
  ) {
    try {
      D._fkb && D._fkb.length
        ? (useFKB(D._fkb),
          D.T && D.Tdom && D.F.bygg.forEach((e) => (e.h = bHeight(e))),
          st("bygg", "ok", `${D.F.bygg.length} bygg fra FKB (kommunens kartgrunnlag)`))
        : D.T &&
        D.Tdom &&
        (D.F.bygg.length
          ? (alignBuildings(),
            D.F.bygg.forEach((e) => (e.h = "laser" === e.type && e.h ? e.h : bHeight(e))),
            D.F.byggFix &&
              st("bygg", "ok", `${D.F.bygg.length} bygg${D.F.byggFix.moved ? ` · ${D.F.byggFix.moved} justert mot laserdata` : ""}${D.F.byggFix.added ? ` · ${D.F.byggFix.added} lagt til` : ""}`))
          : (detectBuildings(),
            D.F.bygg.length &&
              ((D.F.byggSrc = "laser"),
              st("bygg", "ok", D.F.bygg.length + " bygg fra laserdata"))));
    } catch (e) {
      console.warn(e);
    }
    (st("analyse", "load"), await sleep(30));
    try {
      (analyse(), restoreStudy(), st("analyse", "ok", D._restored ? "fortsetter der du slapp" : ""));
    } catch (e) {
      (console.error(e),
        (D.err.analyse = e.message),
        st("analyse", "err", e.message));
    }
    (await sleep(250), t === JOB && (render(), view("report")));
  }
}
function processPlans(e, t, n) {
  const r = D.area;
  e.forEach((e) => {
    const a = e.properties || {},
      s = a.objekttypenavn || "",
      o = /Linje/.test(s),
      i = o ? null : Geo.area(Geo.inter(n, e));
    if (/^(Rp|Kp|Rb|Kdp)?Område$/.test(s))
      i > 0.5 &&
        D.F.plans.push({
          kind: t,
          name: a.plannavn || "(uten navn)",
          id: a["arealplanId.planidentifikasjon"] || a.planidentifikasjon || "",
          type: PLANTYPE[a.plantype] || "Plantype " + (a.plantype || "?"),
          typeCode: +a.plantype,
          status: PLANSTATUS[a.planstatus] || "",
          date: fdate(a.ikrafttredelsesdato),
          knr: a["arealplanId.kommunenummer"] || D.p.knr,
          share: i / r,
        });
    else if (/formålOmråde/i.test(s)) {
      const n = String(a.arealformål || a.reguleringsformål || ""),
        s = {
          kind: t,
          code: n,
          name: formalName(n),
          cat: formalCat(n),
          felt:
            [a.feltbetegnelse, a.områdenavn].find(
              (e) => e && !/^områdenavn$/i.test(e),
            ) || "",
          eier: EIER[a.eierform] || "",
          beskr: a.beskrivelse || a.reguleringsformålsutdyping || "",
          areaIn: i,
          share: i / r,
          geom: e,
          utn: a["utnytting.utnyttingstall"],
          utnType: a["utnytting.utnyttingstype"],
        };
      ("kp" === t ? D.F.kpformal : D.F.formal).push(s);
    } else if (/Sone$|BestemmelseOmråde|Bestemmelsesområde/i.test(s)) {
      const n = SONEKEYS.find((e) => null != a[e]),
        o = n ? a[n] : "";
      D.F.soner.push({
        kind: t,
        code: String(o),
        name:
          SONECODE[o] ||
          s
            .replace(/^(Rp|Kp|Rb)/, "")
            .replace(/([a-zæøå])([A-ZÆØÅ])/g, "$1 $2"),
        sonenavn: a.hensynSonenavn || a.bestemmelseOmrådeNavn || "",
        beskr: a.beskrivelse || "",
        areaIn: i,
        share: i / r,
        geom: e,
      });
    } else if (o) {
      const r = Geo.minDist(e, n);
      r < 40 &&
        D.F.lines.push({
          kind: t,
          code: String(a.juridisklinje || a.juridiskLinje || ""),
          dist: r,
          geom: e,
        });
    }
  });
}
async function loadRoads(e) {
  const [t, n, r, a] = bboxPad(e, 80),
    s = [];
  let o = `https://nvdbapiles.atlas.vegvesen.no/vegnett/api/v4/veglenkesekvenser/segmentert?kartutsnitt=${t},${n},${r},${a}&srid=4326&antall=1000`;
  for (let e = 0; e < 3 && o; e++) {
    const e = await getJSON(o, { headers: NVDB_H });
    ((e.objekter || []).forEach((e) => s.push(e)),
      (o =
        e.metadata && e.metadata.neste && (e.objekter || []).length >= 1e3
          ? e.metadata.neste.href
          : null));
  }
  const i = {};
  s.forEach((t) => {
    const n = (t.vegsystemreferanse || {}).vegsystem || {};
    if (n.fase && "V" !== n.fase) return;
    if (/gang|sykkel|fortau|trapp|gangfelt|ferje/i.test(t.typeVeg || ""))
      return;
    const r = ((t.geometri || {}).wkt || "").match(/\(([^()]+)\)/);
    if (!r) return;
    const a = r[1]
      .split(",")
      .map((e) => e.trim().split(/\s+/).map(Number))
      .map((e) => [e[1], e[0]]);
    if (a.length < 2) return;
    const s = n.vegkategori || "?",
      o = n.nummer || "",
      l = s + o,
      d =
        i[l] ||
        (i[l] = { cat: s, nr: o, lines: [], dist: 1 / 0, typeVeg: t.typeVeg });
    d.lines.push(a);
    const m = Geo.minDist(turf.lineString(a), e);
    m < d.dist && (d.dist = m);
  });
  try {
    (
      (
        await getJSON(
          `https://nvdbapiles.atlas.vegvesen.no/vegobjekter/api/v4/vegobjekter/538?kartutsnitt=${t},${n},${r},${a}&srid=4326&inkluder=egenskaper,lokasjon&antall=200`,
          { headers: NVDB_H },
        )
      ).objekter || []
    ).forEach((e) => {
      const t = (e.egenskaper || []).find((e) => /navn/i.test(e.navn));
      t &&
        ((e.lokasjon && e.lokasjon.vegsystemreferanser) || []).forEach((e) => {
          const n = e.vegsystem || {},
            r = (n.vegkategori || "") + (n.nummer || "");
          i[r] && !i[r].name && (i[r].name = t.verdi);
        });
    });
  } catch (e) {}
  D.F.roads = Object.values(i)
    .filter((e) => e.dist <= 70)
    .map((e) => ({
      ...e,
      geom: turf.multiLineString(e.lines),
      name: e.name || "",
    }))
    .sort((e, t) => e.dist - t.dist);
}
function adkomst() {
  const e = D.F.roads,
    t = norm(((D.p && D.p.adresse) || "").replace(/\s+\d.*$/, ""));
  return (t && e.find((e) => e.dist < 35 && norm(e.name) === t)) || e[0];
}
function roadRef(e) {
  return "E" === e.cat
    ? "E" + e.nr
    : "R" === e.cat
      ? "Rv. " + e.nr
      : "F" === e.cat
        ? "Fv. " + e.nr
        : "K" === e.cat
          ? "KV " + e.nr
          : "P" === e.cat
            ? "PV " + e.nr
            : e.cat + e.nr;
}
async function loadOSM(e) {
  const [t, n, r, a] = bboxPad(e, Math.min(250, D.RT || D.R)),
    s = `(${n},${t},${a},${r})`,
    o = `[out:json][timeout:25];(way["building"]${s};way["highway"]["name"]${s};way["natural"="coastline"]${s};way["natural"="water"]${s};way["waterway"~"^(river|stream)$"]${s};way["power"="line"]${s};);out geom;`;
  let i = null;
  // spør alle speilene samtidig og bruk første gyldige svar (hovedserveren er ofte nede eller treg)
  try {
    i = await Promise.any(
      [
        "https://overpass-api.de/api/interpreter",
        "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
      ].map((u) =>
        NET.get(u, {
          method: "POST",
          body: "data=" + encodeURIComponent(o),
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          timeout: 50,
        }).then((j) => {
          if (!j || !Array.isArray(j.elements)) throw new Error("ugyldig svar");
          return j;
        }),
      ),
    );
  } catch (r) {}
  if (!i) throw new Error("OpenStreetMap svarte ikke");
  let l = 1 / 0,
    d = 1 / 0,
    m = 1 / 0;
  ((D.F.named = []),
    (D.F.water = []),
    (i.elements || []).forEach((t) => {
      if (!t.geometry || t.geometry.length < 2) return;
      const n = t.geometry.map((e) => [e.lon, e.lat]),
        r = t.tags || {},
        a =
          n.length > 3 &&
          n[0][0] === n[n.length - 1][0] &&
          n[0][1] === n[n.length - 1][1];
      if (r.building && a) {
        const t = turf.polygon([n]),
          a = Geo.area(Geo.inter(t, e));
        return void D.F.bygg.push({
          g: t,
          on: a > Math.max(4, 0.3 * Geo.area(t)),
          area: Geo.area(t),
          type: r.building,
          lev: num(r["building:levels"]),
        });
      }
      const s = turf.lineString(n);
      if (r.highway) return void D.F.named.push({ name: r.name, line: s });
      const o = Geo.minDist(s, e);
      "coastline" === r.natural
        ? ((l = Math.min(l, o)), D.F.water.push(n))
        : "water" === r.natural || r.waterway
          ? ((d = Math.min(d, o)), D.F.water.push(n))
          : "line" === r.power && (m = Math.min(m, o));
    }),
    (D.F.osm = { coast: l, water: d, power: m }),
    D.F.roads.forEach((e) => {
      if (e.name) return;
      let t = null,
        n = 12;
      const r = e.geom.geometry.coordinates.flat(),
        a = r
          .filter((e, t) => t % Math.max(1, Math.floor(r.length / 6)) == 0)
          .slice(0, 8);
      (D.F.named.forEach((e) => {
        const r = Math.min(
          ...a.map((t) =>
            turf.pointToLineDistance(turf.point(t), e.line, {
              units: "meters",
            }),
          ),
        );
        r < n && ((n = r), (t = e.name));
      }),
        t && (e.name = t));
    }));
}
async function loadKultur(e, t) {
  const n = bboxPad(e, 100).join(","),
    r = await Promise.all(
      [
        [
          "LokaliteterEnkeltminnerOgSikringssoner/collections/sikringssoner",
          "Automatisk fredet kulturminne (sikringssone)",
        ],
        [
          "KulturminnerFredaBygninger/collections/fredabygninger",
          "Fredet/vernet bygning",
        ],
        [
          "KulturminnerSEFRAKbygninger/collections/sefrakbygninger",
          "SEFRAK-bygning (eldre enn 1900)",
        ],
      ].map(([e, t]) =>
        getJSON(`https://api.ra.no/${e}/items?bbox=${n}&limit=200&f=json`)
          .then((e) => ({ lbl: t, fs: e.features || [] }))
          .catch(() => ({ lbl: t, fs: [], fail: !0 })),
      ),
    );
  if (r.every((e) => e.fail)) throw new Error("Riksantikvaren svarte ikke");
  r.forEach(({ lbl: t, fs: n }) =>
    n.forEach((n) => {
      if (!n.geometry) return;
      n = {
        type: "Feature",
        properties: n.properties || {},
        geometry: {
          type: n.geometry.type,
          coordinates: fixOrder(n.geometry.coordinates),
        },
      };
      const r = /Polygon/.test(n.geometry.type),
        a = r ? Geo.area(Geo.inter(e, n)) : 0,
        s = r
          ? a > 0.5
          : "Point" === n.geometry.type && turf.booleanPointInPolygon(n, e),
        o = s ? 0 : Geo.minDist(n, e);
      if (o > 60) return;
      const i = n.properties || {};
      D.F.kultur.push({
        type: t,
        name:
          i.navn ||
          i.kulturminneOpprinneligFunksjon ||
          i.bygningstypeTekst ||
          "",
        vern:
          i.vernetype ||
          i.vernelov ||
          i.kulturminneVernetype ||
          i.vernestatus ||
          "",
        inside: s,
        dist: o,
        geom: n,
        link: i.linkKulturminnesok || i.lenke || "",
      });
    }),
  );
}
async function loadVern(e, t) {
  (
    await esriIdentify(
      "https://kart.miljodirektoratet.no/arcgis/rest/services/vern/MapServer",
      "0,4",
      t,
    )
  ).forEach((t) => {
    const n = esriToGeo(t.geometry);
    if (!n) return;
    const r = Geo.area(Geo.inter(e, n)),
      a = t.attributes || {};
    D.F.vern.push({
      name:
        (a.offisieltNavn || a.navn || "Verneområde") +
        (4 === t.layerId ? " (foreslått)" : ""),
      txt: a.verneform || "",
      areaIn: r,
      dist: r > 0.5 ? 0 : Geo.minDist(n, e),
      geom: n,
    });
  });
}
async function loadRadon(e) {
  const t = turf.pointOnFeature(e).geometry.coordinates,
    n = to3857(t),
    r =
      "https://geo.ngu.no/mapserver/RadonWMS2?" +
      new URLSearchParams({
        SERVICE: "WMS",
        VERSION: "1.3.0",
        REQUEST: "GetFeatureInfo",
        LAYERS: "Radon_aktsomhet",
        QUERY_LAYERS: "Radon_aktsomhet",
        STYLES: "",
        CRS: "EPSG:3857",
        BBOX: [n[0] - 5, n[1] - 5, n[0] + 5, n[1] + 5].join(","),
        WIDTH: 11,
        HEIGHT: 11,
        I: 5,
        J: 5,
        INFO_FORMAT: "application/vnd.ogc.gml",
      }),
    a = (await NET.get(r, { type: "text" })).match(
      /<aktsomhetgrad_besk>([^<]+)</i,
    );
  D.F.radon = a ? a[1].trim() : "Ikke kartlagt";
}
async function loadLos(e) {
  const t = turf.pointOnFeature(e).geometry.coordinates,
    n = to3857(t),
    r =
      "https://geo.ngu.no/mapserver/LosmasserWMS2?" +
      new URLSearchParams({
        SERVICE: "WMS",
        VERSION: "1.3.0",
        REQUEST: "GetFeatureInfo",
        LAYERS: "Losmasse_flate",
        QUERY_LAYERS: "Losmasse_flate",
        STYLES: "",
        CRS: "EPSG:3857",
        BBOX: [n[0] - 5, n[1] - 5, n[0] + 5, n[1] + 5].join(","),
        WIDTH: 11,
        HEIGHT: 11,
        I: 5,
        J: 5,
        INFO_FORMAT: "application/vnd.ogc.gml",
      }),
    a = await NET.get(r, { type: "text" }),
    s = a.match(/<losmassetype_tekst>([^<]+)</i),
    o = a.match(/<losmassetype_definisjon>([^<]+)</i);
  D.F.los = s ? { type: s[1].trim(), def: o ? o[1].trim() : "" } : null;
}
async function loadEnv(e, t) {
  const [n, r] = await Promise.all([
      esriIdentify(NVE + "Nettanlegg4/MapServer", "0,1,2", t).catch(() => null),
      esriIdentify(NVE + "Elvenett1/MapServer", "1,2", t).catch(() => null),
    ]),
    a = (t) =>
      t
        ? t.reduce((t, n) => {
            const r = esriToGeo(n.geometry);
            return r ? Math.min(t, Geo.minDist(r, e)) : t;
          }, 1 / 0)
        : null;
  D.F.env = {
    power: a(n),
    water: a(r),
    powerGeoms: (n || []).map((e) => esriToGeo(e.geometry)).filter(Boolean),
  };
}
async function loadTerrain() {
  const e = D.RT || D.R,
    t = O[0] - e,
    n = O[0] + e,
    r = O[1] - e,
    a = O[1] + e,
    s = Math.max(1, Math.ceil((2 * e) / 800)),
    o = Math.round((n - t) / s),
    i = Math.round((a - r) / s),
    l = (e) =>
      `https://hoydedata.no/arcgis/rest/services/${e}/ImageServer/exportImage?` +
      new URLSearchParams({
        bbox: [t, r, n, a].join(","),
        bboxSR: 25833,
        imageSR: 25833,
        size: o + "," + i,
        format: "bsq",
        pixelType: "F32",
        noData: "-9999",
        interpolation: "RSP_BilinearInterpolation",
        f: "image",
      }),
    [d, m] = await Promise.all([
      NET.get(l("DTM"), { type: "bin", timeout: 60 }),
      NET.get(l("DOM"), { type: "bin", timeout: 60 }).catch(() => null),
    ]),
    c = (e) => {
      const t = e.buffer.slice(e.byteOffset, e.byteOffset + o * i * 4),
        n = new Float32Array(t);
      let r = 1 / 0,
        a = -1 / 0,
        s = 0;
      for (let e = 0; e < n.length; e++) {
        let t = n[e];
        ((t > -500 && t < 3e3) || (t = NaN),
          (n[e] = t),
          t == t && (s++, t < r && (r = t), t > a && (a = t)));
      }
      for (let e = 0; e < n.length; e++) n[e] != n[e] && (n[e] = 0);
      return { f: n, mn: r, mx: a, ok: s };
    };
  if (!d || d.length < o * i * 4) throw new Error("ingen høydedata");
  const p = c(d);
  if (p.ok < o * i * 0.2) throw new Error("ingen høydedata");
  ((D.T = {
    W: o,
    H: i,
    res: s,
    x0: t - O[0],
    y1: a - O[1],
    z: p.f,
    zmin: Math.max(0, p.mn),
    zmax: p.mx,
  }),
    m && m.length >= o * i * 4 && (D.Tdom = c(m).f));
}
function zAt(e, t, n) {
  const r = D.T;
  if (!r) return 0;
  n = n || r.z;
  const a = (e - r.x0) / r.res - 0.5,
    s = (r.y1 - t) / r.res - 0.5,
    o = Math.max(0, Math.min(r.W - 2, Math.floor(a))),
    i = Math.max(0, Math.min(r.H - 2, Math.floor(s))),
    l = Math.max(0, Math.min(1, a - o)),
    d = Math.max(0, Math.min(1, s - i)),
    m = r.W;
  return (
    n[i * m + o] * (1 - l) * (1 - d) +
    n[i * m + o + 1] * l * (1 - d) +
    n[(i + 1) * m + o] * (1 - l) * d +
    n[(i + 1) * m + o + 1] * l * d
  );
}
function bHeight(e) {
  const t = rings(e.g)[0][0].map(L),
    n = t.reduce((e, t) => e + t[0], 0) / t.length,
    r = t.reduce((e, t) => e + t[1], 0) / t.length,
    a = [];
  for (let e = 0; e < 12; e++) {
    const s = t[Math.floor((e * t.length) / 12)],
      o = [n + 0.5 * (s[0] - n), r + 0.5 * (s[1] - r)];
    a.push(zAt(o[0], o[1], D.Tdom) - zAt(o[0], o[1]));
  }
  (a.push(zAt(n, r, D.Tdom) - zAt(n, r)), a.sort((e, t) => e - t));
  const s = a[Math.floor(0.7 * a.length)];
  return isFinite(s) && s > 2.2 && s < 40 ? s : e.lev ? 3 * e.lev : 6;
}
function detectBuildings() {
  const e = D.T,
    t = e.W,
    n = e.H,
    r = e.z,
    a = D.Tdom,
    s = e.res,
    o = t * n,
    i = new Float32Array(o);
  for (let e = 0; e < o; e++) i[e] = a[e] - r[e];
  let l = new Uint8Array(o);
  for (let e = 1; e < n - 1; e++)
    for (let n = 1; n < t - 1; n++) {
      const r = e * t + n;
      i[r] < 2.2 ||
        (Math.abs(a[r - 1] + a[r + 1] - 2 * a[r]) +
          Math.abs(a[r - t] + a[r + t] - 2 * a[r]) <
          2.5 * s &&
          (l[r] = 1));
    }
  l = ((e) => {
    const r = new Uint8Array(o);
    for (let a = 1; a < n - 1; a++)
      for (let n = 1; n < t - 1; n++) {
        const s = a * t + n;
        r[s] = e[s] | e[s - 1] | e[s + 1] | e[s - t] | e[s + t];
      }
    return r;
  })(
    ((e) => {
      const r = new Uint8Array(o);
      for (let a = 1; a < n - 1; a++)
        for (let n = 1; n < t - 1; n++) {
          const s = a * t + n;
          r[s] = e[s] & e[s - 1] & e[s + 1] & e[s - t] & e[s + t];
        }
      return r;
    })(l),
  );
  const d = new Int32Array(o);
  let m = 0;
  const c = P2(D.plot);
  for (let n = 0; n < o; n++) {
    if (!l[n] || d[n]) continue;
    m++;
    const r = [n];
    d[n] = m;
    const p = [];
    for (; r.length;) {
      const e = r.pop();
      p.push(e);
      const n = e % t;
      for (const a of [e - 1, e + 1, e - t, e + t])
        a >= 0 &&
          a < o &&
          l[a] &&
          !d[a] &&
          Math.abs((a % t) - n) <= 1 &&
          ((d[a] = m), r.push(a));
    }
    const g = p.length * s * s;
    if (g < 25 || g > 3e3) continue;
    let f = 0,
      u = 0;
    if (
      (p.forEach((e) => {
        ((f += Math.abs(a[e - 1] + a[e + 1] - 2 * a[e])), (u += i[e]));
      }),
      (f /= p.length),
      (u /= p.length),
      f > 0.85 * s || u > 14)
    )
      continue;
    const h = p.map((n) => [
        e.x0 + ((n % t) + 0.5) * s,
        e.y1 - (0.5 + ((n / t) | 0)) * s,
      ]),
      k = h.reduce((e, t) => e + t[0], 0) / h.length,
      b = h.reduce((e, t) => e + t[1], 0) / h.length;
    let y = 0,
      v = 0,
      $ = 0;
    h.forEach((e) => {
      const t = e[0] - k,
        n = e[1] - b;
      ((y += t * t), (v += n * n), ($ += t * n));
    });
    const w = 0.5 * Math.atan2(2 * $, y - v),
      M = Math.cos(w),
      E = Math.sin(w),
      T = [],
      x = [];
    (h.forEach((e) => {
      const t = e[0] - k,
        n = e[1] - b;
      (T.push(t * M + n * E), x.push(-t * E + n * M));
    }),
      T.sort((e, t) => e - t),
      x.sort((e, t) => e - t));
    const S = (e, t) =>
      e[Math.min(e.length - 1, Math.max(0, Math.round(t * (e.length - 1))))];
    let F = S(T, 0.03),
      B = S(T, 0.97),
      A = S(x, 0.03),
      P = S(x, 0.97);
    if (
      ((F -= s / 2),
      (B += s / 2),
      (A -= s / 2),
      (P += s / 2),
      g / ((B - F) * (P - A)) < 0.4)
    )
      continue;
    const R = [
        [F, A],
        [B, A],
        [B, P],
        [F, P],
      ].map(([e, t]) => [k + e * M - t * E, b + e * E + t * M]),
      j = p.map((e) => i[e]).sort((e, t) => e - t),
      L = turf.polygon([R.concat([R[0]]).map(LL)]),
      I = inPolys([k, b], c);
    D.F.bygg.push({
      g: L,
      on: I,
      area: (B - F) * (P - A),
      type: "laser",
      h: j[Math.floor(0.85 * j.length)],
    });
  }
}
// ===== FKB (Kartverket, åpen WMS): eksakte bygningsomriss og basiskart =====
// FKB-vektordata er ikke åpne, men WMS-en er det. Vi henter bygningslaget som bilde i høy
// oppløsning og gjør det om til omriss (vektorisering). Gir samme bygningsgrunnlag som kommunens kart.
const FKB_WMS = "https://wms.geonorge.no/skwms1/wms.fkb";
function fkbURL(layers, bb, w, h, crs) {
  return (
    FKB_WMS +
    "?" +
    new URLSearchParams({ service: "WMS", version: "1.3.0", request: "GetMap", layers, styles: "", crs: crs || "EPSG:25833", bbox: bb.join(","), width: w, height: h, format: "image/png", transparent: "true" })
  );
}
async function urlBitmap(url, timeout) {
  const bin = await NET.get(url, { type: "bin", timeout: timeout || 40 });
  return createImageBitmap(new Blob([bin], { type: "image/png" }));
}
// rastermaske av et FKB-lag (absolutte UTM33-koordinater), flislagt i biter på inntil 1200 px
async function fkbMask(layer, bb, res) {
  const W = Math.round((bb[2] - bb[0]) / res),
    H = Math.round((bb[3] - bb[1]) / res),
    M = new Uint8Array(W * H),
    T = 1200,
    jobs = [];
  for (let ty = 0; ty < H; ty += T)
    for (let tx = 0; tx < W; tx += T) {
      const w = Math.min(T, W - tx),
        h = Math.min(T, H - ty),
        sub = [bb[0] + tx * res, bb[3] - (ty + h) * res, bb[0] + (tx + w) * res, bb[3] - ty * res];
      jobs.push(
        urlBitmap(fkbURL(layer, sub, w, h)).then((img) => {
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const x = c.getContext("2d");
          x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, w, h).data;
          for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[4 * (j * w + i) + 3] > 100 && (M[(ty + j) * W + tx + i] = 1);
        }),
      );
    }
  await Promise.all(jobs);
  return { W, H, res, x0: bb[0], y1: bb[3], M };
}
// sammenhengende flater -> omriss (Moore-nabosporing) -> forenklet polygon
function maskPolys(mk, minA, tol) {
  const { W, H, M, res } = mk,
    lab = new Int32Array(W * H),
    out = [],
    dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  let id = 0;
  for (let s = 0; s < W * H; s++) {
    if (!M[s] || lab[s]) continue;
    id++;
    const st = [s];
    lab[s] = id;
    let n = 0;
    while (st.length) {
      const p = st.pop(),
        x = p % W,
        y = (p - x) / W;
      n++;
      x > 0 && M[p - 1] && !lab[p - 1] && ((lab[p - 1] = id), st.push(p - 1));
      x < W - 1 && M[p + 1] && !lab[p + 1] && ((lab[p + 1] = id), st.push(p + 1));
      y > 0 && M[p - W] && !lab[p - W] && ((lab[p - W] = id), st.push(p - W));
      y < H - 1 && M[p + W] && !lab[p + W] && ((lab[p + W] = id), st.push(p + W));
    }
    if (n * res * res < minA) continue;
    // sporing av ytterkant, startpunkt er øverste venstre piksel (naboen til venstre er tom)
    const inC = (x, y) => x >= 0 && y >= 0 && x < W && y < H && lab[y * W + x] === id,
      sx = s % W,
      sy = (s - sx) / W,
      pts = [[sx, sy]];
    let cx = sx,
      cy = sy,
      b = 4,
      guard = 0;
    for (;;) {
      let found = -1;
      for (let k = 0; k < 8; k++) {
        const d = (b + 1 + k) % 8;
        if (inC(cx + dirs[d][0], cy + dirs[d][1])) {
          found = d;
          break;
        }
      }
      if (found < 0) break;
      const nx = cx + dirs[found][0],
        ny = cy + dirs[found][1],
        bx = cx + dirs[(found + 7) % 8][0] - nx,
        by = cy + dirs[(found + 7) % 8][1] - ny;
      b = dirs.findIndex((q) => q[0] === bx && q[1] === by);
      b < 0 && (b = (found + 4) % 8);
      if (nx === sx && ny === sy) break;
      pts.push([nx, ny]);
      cx = nx;
      cy = ny;
      if (++guard > 8 * n + 16) break;
    }
    if (pts.length < 4) continue;
    const loc = pts.map((q) => [mk.x0 + (q[0] + 0.5) * res - O[0], mk.y1 - (q[1] + 0.5) * res - O[1]]);
    // lukket ring: del i to ved punktet lengst unna start før forenkling
    let far = 0, fd = -1;
    loc.forEach((q, i) => {
      const dd = Math.hypot(q[0] - loc[0][0], q[1] - loc[0][1]);
      dd > fd && ((fd = dd), (far = i));
    });
    let r = [...rdp(loc.slice(0, far + 1), tol || 0.32).slice(0, -1), ...rdp(loc.slice(far).concat([loc[0]]), tol || 0.32)];
    if (r.length < 4) continue;
    // halv piksel ut igjen (sporingen går gjennom pikselsentrene)
    let g = turf.polygon([r.map(LL)]);
    try {
      g = Geo.buffer(g, res / 2) || g;
    } catch (e) {}
    out.push({ g, area: Geo.area(g) });
  }
  return out;
}
async function loadFKB() {
  const R = D.RT || D.R,
    bb = [O[0] - R, O[1] - R, O[0] + R, O[1] + R],
    mk = await fkbMask("bygning", bb, 0.25),
    polys = maskPolys(mk, 6);
  if (!polys.length) throw new Error("ingen FKB-bygg");
  D.fkbMask = mk;
  return polys;
}
// erstatt bygningene med FKB-omrissene (typer hentes fra OSM der de overlapper)
function useFKB(polys) {
  const old = D.F.bygg,
    out = polys.map((p) => {
      const bb = bboxL(p.g),
        o = old.find((b) => bbNear(b._bb || (b._bb = bboxL(b.g)), bb, 0) && Geo.area(Geo.inter(b.g, p.g)) > 0.3 * Math.min(p.area, b.area));
      return { g: p.g, area: p.area, type: o ? o.type : p.area < 40 ? "garage" : "house", lev: o && o.lev, src: "fkb", on: Geo.area(Geo.inter(p.g, D.plot)) > Math.max(4, 0.3 * p.area) };
    });
  old.forEach((b) => delete b._bb);
  D.F.bygg = out;
  D.F.byggSrc = "fkb";
}

// ===== Bygningsvolum med tak fra laserdata (brukes i 3D og nedlasting) =====
// Vegger fra terrenget til takfoten, tak triangulert fra overflatemodellen (DOM) inne i omrisset.
// ===== Tak og husformer (LoD2): enkle, rene takformer tilpasset laserdata =====
// Fremgangsmåte (som i bygningsrekonstruksjon fra laser, «modelldrevet»):
// 1) hovedretning fra omrisset, 2) del omrisset i rektangulære deler (L-, T-hus),
// 3) prøv takmodeller per del (flatt, pult, saltak begge veier, valm) mot laserpunktene,
// 4) taket er laveste av takflatene (plan-skjæring) → skarpe møner, grater og gavler.
function rfAxis(ring) {
  // hovedretning: lengdevektet histogram av kantvinkler modulo 90°
  const h = new Float64Array(90);
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let a = ((Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI) % 90;
    a < 0 && (a += 90);
    for (let d = -3; d <= 3; d++) h[(Math.round(a) + d + 90) % 90] += l * (1 - Math.abs(d) / 4);
  }
  let bi = 0;
  for (let i = 1; i < 90; i++) h[i] > h[bi] && (bi = i);
  // finjuster: snitt av kantvinkler nær toppen
  let s = 0, w = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let a = ((Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI) % 90;
    a < 0 && (a += 90);
    let d = a - bi;
    d > 45 && (d -= 90);
    d < -45 && (d += 90);
    Math.abs(d) < 4 && ((s += d * l), (w += l));
  }
  return ((bi + (w ? s / w : 0)) * Math.PI) / 180;
}
// klipp polygon (ring uten gjentatt endepunkt) mot halvplanet f(p) <= 0, f lineær
function rfClip(P, f) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], fa = f(a), fb = f(b);
    fa <= 0 && out.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
      const t = fa / (fa - fb);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  // fjern doble punkter
  return out.filter((p, i) => Math.hypot(p[0] - out[(i + 1) % out.length][0], p[1] - out[(i + 1) % out.length][1]) > 1e-4);
}
const rfArea = (P) => {
  let a = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};
// del omrisset (rotert så hovedretningen er x) i rektangler
function rfParts(R) {
  const xs = R.map((p) => p[0]), ys = R.map((p) => p[1]),
    x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys),
    A = Math.abs(rfArea(R)), Ab = (x1 - x0) * (y1 - y0);
  if (A / Ab > 0.84 || A < 60) return [[x0, y0, x1, y1]];
  // rutenett fra hjørnenes koordinater (slått sammen innen 0,8 m)
  const uniq = (v) => {
      const s = v.slice().sort((a, b) => a - b), o = [s[0]];
      s.forEach((x) => x - o[o.length - 1] > 0.8 && o.push(x));
      o[o.length - 1] = s[s.length - 1];
      return o;
    },
    gx = uniq(xs), gy = uniq(ys), nx = gx.length - 1, ny = gy.length - 1;
  if (nx > 14 || ny > 14) return [[x0, y0, x1, y1]];
  const cell = [];
  for (let i = 0; i < nx; i++) {
    cell.push([]);
    for (let j = 0; j < ny; j++) cell[i].push(pip([(gx[i] + gx[i + 1]) / 2, (gy[j] + gy[j + 1]) / 2], R.concat([R[0]])) ? 1 : 0);
  }
  const parts = [], used = cell.map((c) => c.map(() => 0));
  for (let it = 0; it < 4; it++) {
    let best = null;
    for (let i0 = 0; i0 < nx; i0++)
      for (let j0 = 0; j0 < ny; j0++)
        for (let i1 = i0; i1 < nx; i1++)
          for (let j1 = j0; j1 < ny; j1++) {
            let ok = !0, fresh = 0;
            for (let i = i0; i <= i1 && ok; i++)
              for (let j = j0; j <= j1; j++) {
                if (!cell[i][j]) { ok = !1; break; }
                used[i][j] || (fresh += (gx[i + 1] - gx[i]) * (gy[j + 1] - gy[j]));
              }
            if (!ok) continue;
            const w = gx[i1 + 1] - gx[i0], h = gy[j1 + 1] - gy[j0];
            // smale biter (under 2,5 m) er ikke egne takdeler
            if (Math.min(w, h) < 2.5) continue;
            // like mye nytt areal: ta det største rektangelet (fløyene får full lengde og krysser hverandre)
            const sc = fresh + 0.02 * w * h;
            (!best || sc > best.sc) && (best = { sc, fresh, i0, j0, i1, j1 });
          }
    if (!best || best.fresh < Math.max(10, 0.08 * A)) break;
    for (let i = best.i0; i <= best.i1; i++) for (let j = best.j0; j <= best.j1; j++) used[i][j] = 1;
    parts.push([gx[best.i0], gy[best.j0], gx[best.i1 + 1], gy[best.j1 + 1]]);
  }
  return parts.length ? parts : [[x0, y0, x1, y1]];
}
// takmodeller i rektangelets koordinater (a langs x 0..L, b langs y 0..W): z = e + s·D(a,b)
const RF_MODELS = {
  flat: { pl: () => [], D: () => 0 },
  saltak: { pl: (L, W) => [[0, 1, 0], [0, -1, W]], D: (a, b, L, W) => Math.min(b, W - b) },
  saltak2: { pl: (L, W) => [[1, 0, 0], [-1, 0, L]], D: (a, b, L, W) => Math.min(a, L - a) },
  valm: { pl: (L, W) => [[1, 0, 0], [-1, 0, L], [0, 1, 0], [0, -1, W]], D: (a, b, L, W) => Math.min(a, L - a, b, W - b) },
  pultN: { pl: () => [[0, 1, 0]], D: (a, b) => b },
  pultS: { pl: (L, W) => [[0, -1, W]], D: (a, b, L, W) => W - b },
  pultØ: { pl: () => [[1, 0, 0]], D: (a) => a },
  pultV: { pl: (L) => [[-1, 0, L]], D: (a, b, L) => L - a },
};
// minste kvadraters tilpasning av z = e + s·D, med to runder der de verste 15 % (trær, piper) kastes
function rfFit(pts, D) {
  let use = pts;
  let e = 0, s = 0, rms = 1 / 0;
  for (let it = 0; it < 2; it++) {
    const n = use.length;
    if (n < 4) return null;
    let sd = 0, sz = 0, sdd = 0, sdz = 0;
    use.forEach((p) => ((sd += p.d), (sz += p.z), (sdd += p.d * p.d), (sdz += p.d * p.z)));
    const den = n * sdd - sd * sd;
    s = Math.abs(den) < 1e-9 ? 0 : (n * sdz - sd * sz) / den;
    e = (sz - s * sd) / n;
    const r = use.map((p) => Math.abs(p.z - e - s * p.d)).sort((a, b) => a - b);
    rms = Math.sqrt(r.reduce((t, v) => t + v * v, 0) / r.length);
    if (it === 0) {
      const cut = r[Math.floor(0.85 * (r.length - 1))];
      use = use.filter((p) => Math.abs(p.z - e - s * p.d) <= cut + 1e-6);
    }
  }
  return { e, s, rms };
}
// bygg ett lukket volum for en del: polygon P (lokale koordinater), rammen, takmodellen
function rfSolid(P, fr, mod, e, s, gz, V, Fw, Fr) {
  const { o, u, v, L, W } = fr,
    ab = (p) => [(p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1], (p[0] - o[0]) * v[0] + (p[1] - o[1]) * v[1]],
    planes = RF_MODELS[mod].pl(L, W),
    // plan k: D_k(a,b) = c0·a + c1·b + c2 → z = e + s·D_k
    Dk = (k, p) => {
      const [a, b] = ab(p), c = planes[k];
      return c[0] * a + c[1] * b + c[2];
    },
    zAt = (p) => (planes.length ? e + s * Math.min(...planes.map((c, k) => Dk(k, p))) : e);
  // ring med ekstra punkter der takflatene møtes (gavltopper, gratlinjer)
  let ring = P.slice();
  for (let k = 0; k < planes.length; k++)
    for (let m = k + 1; m < planes.length; m++) {
      const out = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], fa = Dk(k, a) - Dk(m, a), fb = Dk(k, b) - Dk(m, b);
        out.push(a);
        if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
          const t = fa / (fa - fb), q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
          // bare der denne skjæringen faktisk er taket (ikke under et tredje plan)
          Math.abs(Dk(k, q) - Math.min(...planes.map((c, kk) => Dk(kk, q)))) < 1e-6 && out.push(q);
        }
      }
      ring = out;
    }
  const g = ring.map((p) => gz(p[0], p[1])), gmin = Math.min(...g) - 0.3, n = ring.length, b0 = V.length;
  ring.forEach((p) => V.push([p[0], p[1], gmin]));
  ring.forEach((p) => V.push([p[0], p[1], zAt(p)]));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    Fw.push([b0 + i, b0 + j, b0 + n + j], [b0 + i, b0 + n + j, b0 + n + i]);
  }
  // bunn
  THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []).forEach((t) => Fw.push([b0 + t[0], b0 + t[2], b0 + t[1]]));
  // takflater: hver flate er delen av P der dette planet er lavest
  const regions = planes.length ? planes.map((c, k) => {
    let R = P.slice();
    planes.forEach((c2, m) => m !== k && R.length > 2 && (R = rfClip(R, (p) => Dk(k, p) - Dk(m, p))));
    return R;
  }) : [P];
  regions.forEach((R) => {
    if (R.length < 3 || Math.abs(rfArea(R)) < 0.05) return;
    const rb = V.length;
    R.forEach((p) => V.push([p[0], p[1], zAt(p)]));
    const tri = THREE.ShapeUtils.triangulateShape(R.map((p) => new THREE.Vector2(p[0], p[1])), []);
    tri.forEach((t) => Fr.push([rb + t[0], rb + t[1], rb + t[2]]));
  });
}
const RF_NAME = { flat: "flatt tak", saltak: "saltak", saltak2: "saltak", valm: "valmtak", pultN: "pulttak", pultS: "pulttak", pultØ: "pulttak", pultV: "pulttak" };
const RF_PEN = { flat: 0, saltak: 0.04, saltak2: 0.04, valm: 0.06, pultN: 0.06, pultS: 0.06, pultØ: 0.06, pultV: 0.06 };
// flere varianter: valmtak der endene er brattere/slakere enn langsidene, og saltak med forskjøvet møne
[0.4, 0.6, 1.6, 2.5, 4].forEach((k) => {
  RF_MODELS["valm_" + k] = { pl: (L, W) => [[k, 0, 0], [-k, 0, k * L], [0, 1, 0], [0, -1, W]], D: (a, b, L, W) => Math.min(k * a, k * (L - a), b, W - b) };
  RF_NAME["valm_" + k] = "valmtak";
  RF_PEN["valm_" + k] = 0.07;
});
[0.6, 1.6].forEach((k) => {
  RF_MODELS["saltakA_" + k] = { pl: (L, W) => [[0, 1, 0], [0, -k, k * W]], D: (a, b, L, W) => Math.min(b, k * (W - b)) };
  RF_MODELS["saltak2A_" + k] = { pl: (L, W) => [[1, 0, 0], [-k, 0, k * L]], D: (a, b, L, W) => Math.min(a, k * (L - a)) };
  RF_NAME["saltakA_" + k] = RF_NAME["saltak2A_" + k] = "saltak (forskjøvet møne)";
  RF_PEN["saltakA_" + k] = RF_PEN["saltak2A_" + k] = 0.08;
});
function rfMaxD(m, L, W) {
  let mx = 0;
  const D = RF_MODELS[m].D;
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) mx = Math.max(mx, D((i * L) / 12, (j * W) / 12, L, W));
  return mx;
}
// hovedfunksjon: ring (lokale koordinater, mot klokka), zG bakke, zS overflate (kan mangle), hDef standardhøyde
function roofModel(ring, zG, zS, hDef) {
  const th = rfAxis(ring), c = Math.cos(th), sn = Math.sin(th),
    cx = ring.reduce((t, p) => t + p[0], 0) / ring.length, cy = ring.reduce((t, p) => t + p[1], 0) / ring.length,
    rot = (p) => [(p[0] - cx) * c + (p[1] - cy) * sn, -(p[0] - cx) * sn + (p[1] - cy) * c],
    unrot = (q) => [cx + q[0] * c - q[1] * sn, cy + q[0] * sn + q[1] * c],
    R = ring.map(rot),
    parts = rfParts(R),
    gmin = Math.min(...ring.map((p) => zG(p[0], p[1]))),
    V = [], Fw = [], Fr = [], info = [];
  // laserpunkter for hele bygget (0,5 m, minst 0,5 m fra veggen)
  const all = [];
  if (zS) {
    const xs = R.map((p) => p[0]), ys = R.map((p) => p[1]), RR = R.concat([R[0]]);
    for (let x = Math.min(...xs) + 0.25; x < Math.max(...xs); x += 0.5)
      for (let y = Math.min(...ys) + 0.25; y < Math.max(...ys); y += 0.5) {
        if (!pip([x, y], RR)) continue;
        let dm = 1 / 0;
        for (let i = 0; i < R.length; i++) dm = Math.min(dm, segDist([x, y], R[i], R[(i + 1) % R.length]));
        if (dm < 0.5) continue;
        const w = unrot([x, y]), z = zS(w[0], w[1]), g = zG(w[0], w[1]);
        // bare punkter som er tak (over 2 m over bakken)
        z - g > 2 && all.push({ x, y, z });
      }
  }
  // laser dekker for lite av omrisset (revet, nytt, under trær): standardvolum med saltak
  const Afp = Math.abs(rfArea(R)), cover = (all.length * 0.25) / Math.max(1, Afp);
  parts.forEach((part) => {
    const [x0, y0, x1, y1] = part;
    let L = x1 - x0, W = y1 - y0, o = [x0, y0], swap = !1;
    // delens polygon: omrisset klippet mot rektangelet (bare for flere deler)
    let Pp = parts.length > 1 ? rfClip(rfClip(rfClip(rfClip(R, (p) => x0 - p[0]), (p) => p[0] - x1), (p) => y0 - p[1]), (p) => p[1] - y1) : R;
    if (Pp.length < 3) return;
    // tilpass på punkter som bare ligger i denne delen (krysset mellom fløyer hører til begge)
    const inP = (p, q) => p.x >= q[0] && p.x <= q[2] && p.y >= q[1] && p.y <= q[3],
      own = all.filter((p) => inP(p, [x0, y0, x1, y1])),
      excl = own.filter((p) => !parts.some((q) => q !== part && inP(p, q))),
      pts = (excl.length >= 12 ? excl : own).map((p) => ({ a: p.x - x0, b: p.y - y0, z: p.z })),
      zLo = gmin + 2.2;
    let best = null;
    if (cover > 0.25 && pts.length >= 8) {
      Object.keys(RF_MODELS).forEach((m) => {
        const Dm = RF_MODELS[m].D, f = rfFit(pts.map((p) => ({ d: Dm(p.a, p.b, L, W), z: p.z })), Dm);
        if (!f) return;
        let { e, s, rms } = f;
        if ("flat" !== m) {
          // takvinkel mellom ca. 8° og 50°
          if (s < 0.14 || s > 1.2) return;
        } else s = 0;
        // færre flater foretrekkes når forskjellen er liten (saltak er vanligst i Norge)
        // slakeste flate (for valmvarianter kan endene være brattere enn s)
        const pen = RF_PEN[m] ?? 0.08,
          score = rms + pen;
        (!best || score < best.score) && (best = { m, e, s, rms, score });
      });
    }
    if (!best) {
      // ingen gode laserdata: saltak langs lengste side, standardhøyde
      const eh = gmin + Math.max(2.6, hDef - 1.8);
      best = { m: L >= W ? "saltak" : "saltak2", e: eh, s: 0.7, rms: 0, guess: !0 };
    }
    // realistiske høyder
    best.e = Math.max(zLo, Math.min(best.e, gmin + 18));
    const fr = { o: unrot([0, 0]), u: [c, sn], v: [-sn, c], L, W };
    // ramme i verdenskoordinater: origo i delens hjørne
    const oW = unrot(o);
    fr.o = oW;
    rfSolid(Pp.map(unrot), fr, best.m, best.e, best.s, zG, V, Fw, Fr);
    info.push({ type: RF_NAME[best.m], m: best.m, eave: best.e - gmin, ridge: best.e + best.s * ("flat" === best.m ? 0 : rfMaxD(best.m, L, W)) - gmin, rms: best.rms, guess: !!best.guess, deg: (Math.atan(best.s) * 180) / Math.PI });
  });
  if (!Fr.length) return null;
  const F = Fw.concat(Fr), top = Math.max(...V.map((q) => q[2]));
  return { V, F, wallF: Fw.length, roofEnd: F.length, top, gmin, parts: info };
}

function bldMesh(b, zG, zS) {
  let ring = P2(b.g)[0][0].slice(0, -1);
  if (ring.length < 3) return null;
  let A2 = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    A2 += p[0] * q[1] - q[0] * p[1];
  }
  A2 < 0 && (ring = ring.reverse());
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length,
    cy = ring.reduce((s, p) => s + p[1], 0) / ring.length,
    gr = ring.map((p) => zG(p[0], p[1])),
    gmin = Math.min(...gr),
    hDef = b.h || (b.lev ? 3 * b.lev : 6);
  // rene takformer (saltak, valm, pult, flatt) tilpasset laserdata – den gamle punktsky-metoden er reserve
  try {
    const m = roofModel(ring, zG, zS, hDef);
    if (m) return m;
  } catch (e) {}
  let eave, inner = [], top;
  if (zS) {
    // laserdata er støyete (piper, greiner, kanter): median av 3×3 punkter på 0,5 m
    const zR = zS;
    zS = (x, y) => {
      const a = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) a.push(zR(x + 0.5 * i, y + 0.5 * j));
      a.sort((p, q) => p - q);
      return a[4];
    };
    // takfot: overflaten litt innenfor hjørnene
    eave = ring.map((p) => {
      const v = [cx - p[0], cy - p[1]], n = Math.hypot(...v) || 1, k = Math.min(0.8, 0.3 * n);
      return zS(p[0] + (v[0] / n) * k, p[1] + (v[1] / n) * k);
    });
    const P = [ring.concat([ring[0]])],
      xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]),
      x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys),
      step = Math.max(1.2, Math.sqrt((x1 - x0) * (y1 - y0)) / 14);
    for (let x = x0 + step / 2; x < x1; x += step)
      for (let y = y0 + step / 2; y < y1; y += step) {
        if (!pip([x, y], P[0])) continue;
        // ikke helt inntil veggen
        let dmin = 1 / 0;
        for (let i = 0; i < ring.length; i++) dmin = Math.min(dmin, segDist([x, y], ring[i], ring[(i + 1) % ring.length]));
        dmin > 0.6 && inner.push([x, y, zS(x, y)]);
      }
    const hs = inner.map((q) => q[2]).concat(eave).sort((a, c) => a - c),
      p95 = hs[Math.floor(0.95 * (hs.length - 1))];
    const ih = inner.map((q) => q[2]).sort((a, c) => a - c),
      med = ih.length ? ih[ih.length >> 1] : hs[hs.length >> 1];
    // trær over takfoten skal ikke løfte taket: maks 4,5 m over medianen
    top = Math.min(p95 + 0.2, med + 4.5, gmin + 40);
    const lo = gmin + 2.2;
    // høyde over bakken for hvert innerpunkt (bakken heller ofte under huset)
    const nd = inner.map((q) => q[2] - zG(q[0], q[1])).sort((a, c) => a - c),
      ndm = nd.length ? nd[nd.length >> 1] : med - gmin,
      ip90 = ih.length ? ih[Math.floor(0.9 * (ih.length - 1))] : top;
    // deler av omrisset uten tak i laserdata (terrasse, tilbygg etter skanning): fyll med takets median
    const hiZ = inner.filter((q) => q[2] - zG(q[0], q[1]) >= 2.2).map((q) => q[2]).sort((a, c) => a - c),
      fill = hiZ.length >= 0.3 * inner.length && hiZ.length >= 3 ? hiZ[hiZ.length >> 1] : null;
    if (fill !== null) {
      inner.forEach((q) => q[2] - zG(q[0], q[1]) < 2.2 && (q[2] = fill));
      eave = eave.map((z, i) => (z - gr[i] < 2.2 ? fill - 0.4 : z));
    }
    // laser viser bakke inne i omrisset → bygget er revet/nytt etter skanningen: standardvolum
    if (!(top > lo + 0.3) || (ndm < 2.2 && fill === null)) {
      // ingen laser-tak (riving/nytt bygg): flatt tak i standard høyde
      eave = ring.map(() => gmin + hDef);
      inner = [];
      top = gmin + hDef;
    } else {
      // takfoten kan ikke ligge over taket (greiner over takkanten)
      eave = eave.map((z) => Math.max(lo, Math.min(top, ip90 + 0.2, z)));
      inner.forEach((q) => (q[2] = Math.max(lo, Math.min(top, q[2]))));
    }
  } else {
    top = gmin + hDef;
    eave = ring.map(() => top);
  }
  const V = [], F = [];
  // vegger
  const n = ring.length;
  ring.forEach((p, i) => V.push([p[0], p[1], gr[i] - 0.3]));
  ring.forEach((p, i) => V.push([p[0], p[1], eave[i]]));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    F.push([i, j, n + j], [i, n + j, n + i]);
  }
  const wallF = F.length;
  // tak
  if (inner.length >= 3) {
    const pts = turf.featureCollection([...ring.map((p, i) => turf.point(p, { z: eave[i], k: n + i })), ...inner.map((q) => turf.point([q[0], q[1]], { z: q[2], k: -1 }))]);
    const base = V.length;
    inner.forEach((q, i) => ((pts.features[n + i].properties.k = base + i), V.push(q)));
    let tin;
    try {
      tin = turf.tin(pts, "k");
    } catch (e) {
      tin = null;
    }
    const idx = (c) => {
      for (const f of pts.features) if (f.geometry.coordinates[0] === c[0] && f.geometry.coordinates[1] === c[1]) return f.properties.k;
      return -1;
    };
    tin &&
      tin.features.forEach((t) => {
        const c = t.geometry.coordinates[0],
          m = [(c[0][0] + c[1][0] + c[2][0]) / 3, (c[0][1] + c[1][1] + c[2][1]) / 3];
        if (!pip(m, ring.concat([ring[0]]))) return;
        const a = idx(c[0]), bq = idx(c[1]), d = idx(c[2]);
        if (a < 0 || bq < 0 || d < 0) return;
        // oppover-normal
        const u = [V[bq][0] - V[a][0], V[bq][1] - V[a][1]], v = [V[d][0] - V[a][0], V[d][1] - V[a][1]];
        u[0] * v[1] - u[1] * v[0] > 0 ? F.push([a, bq, d]) : F.push([a, d, bq]);
      });
  }
  if (F.length === wallF) {
    // enkelt tak: triangulert omriss i takfothøyde
    const tri = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
    tri.forEach((t) => F.push([n + t[0], n + t[1], n + t[2]]));
  }
  // bunn (lukket volum)
  const triB = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
  const roofEnd = F.length;
  triB.forEach((t) => F.push([t[0], t[2], t[1]]));
  return { V, F, wallF, roofEnd, top, gmin };
}
// trær fra laserdata: lokale toppunkter i overflatemodellen utenfor bygg
function detectTrees(ext) {
  const T = D.T;
  if (!T || !D.Tdom) return [];
  const W = T.W, H = T.H, res = T.res, S = D.Tdom, Z = T.z, out = [];
  const inB = (x, y) => {
    const mk = D.fkbMask;
    if (!mk) return !1;
    const i = Math.floor((x + O[0] - mk.x0) / mk.res), j = Math.floor((mk.y1 - (y + O[1])) / mk.res);
    if (i < 0 || j < 0 || i >= mk.W || j >= mk.H) return !1;
    for (let dj = -6; dj <= 6; dj += 3) for (let di = -6; di <= 6; di += 3) { const k = (j + dj) * mk.W + i + di; if (mk.M[k]) return !0; }
    return !1;
  };
  const r = Math.max(2, Math.round(2.5 / res));
  for (let y = r; y < H - r; y += 1)
    for (let x = r; x < W - r; x += 1) {
      const i = y * W + x, h = S[i] - Z[i];
      if (h < 3 || h > 45) continue;
      let top = !0;
      for (let dy = -r; dy <= r && top; dy++) for (let dx = -r; dx <= r; dx++) if ((dx || dy) && S[i + dy * W + dx] > S[i]) { top = !1; break; }
      if (!top) continue;
      const px = T.x0 + (x + 0.5) * res, py = T.y1 - (y + 0.5) * res;
      if (ext && (px < ext[0] || px > ext[2] || py < ext[1] || py > ext[3])) continue;
      // bygningstak er flatere enn trekroner
      const c = Math.abs(S[i - 1] + S[i + 1] - 2 * S[i]) + Math.abs(S[i - W] + S[i + W] - 2 * S[i]);
      if (c < 0.25 * res) continue;
      if (inB(px, py)) continue;
      out.push({ x: px, y: py, z: Z[i], h, r: Math.max(1.4, Math.min(5.5, 0.22 * h)) });
    }
  return out;
}

// ===== Eksisterende bygg: juster kartdata (OpenStreetMap) mot laserdata =====
// OSM-omrisset er ofte tegnet etter eldre flyfoto og kan ligge flere meter feil.
// Laserdata (overflate minus terreng) viser hvor takene faktisk står.
function bMask() {
  const T = D.T, W = T.W, H = T.H, z = T.z, s = D.Tdom, res = T.res, M = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, h = s[i] - z[i];
      if (h < 2 || h > 40) continue;
      Math.abs(s[i - 1] + s[i + 1] - 2 * s[i]) + Math.abs(s[i - W] + s[i + W] - 2 * s[i]) < 3 * res && (M[i] = 1);
    }
  // kantpikslene faller ut av kurvatur-testen: vokse én piksel tilbake der overflaten er høy
  const G = M.slice();
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      !M[i] && s[i] - z[i] >= 2 && (M[i - 1] | M[i + 1] | M[i - W] | M[i + W]) && (G[i] = 1);
    }
  return G;
}
const median = (a) => {
  const b = a.slice().sort((x, y) => x - y), m = b.length >> 1;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
};
function shiftGeom(g, dx, dy) {
  return turf.polygon(rings(g)[0].map((ring) => ring.map((c) => {
    const q = L(c);
    return LL([q[0] + dx, q[1] + dy]);
  })));
}
function alignBuildings() {
  const T = D.T;
  if (!T || !D.Tdom || !D.F.bygg.length) return;
  const M = bMask(), W = T.W, H = T.H, res = T.res,
    X1 = T.x0 + W * res, Y0 = T.y1 - H * res,
    at = (x, y) => {
      const i = Math.floor((x - T.x0) / res), j = Math.floor((T.y1 - y) / res);
      return i < 0 || j < 0 || i >= W || j >= H ? -1 : M[j * W + i];
    },
    R = [], skip = [];
  D.F.bygg.forEach((b) => {
    if ("laser" === b.type) return;
    let poly;
    try {
      poly = P2(b.g)[0][0];
    } catch (e) {
      return;
    }
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]),
      x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x0 < T.x0 + 12 || x1 > X1 - 12 || y0 < Y0 + 12 || y1 > T.y1 - 12) return void skip.push(b);
    let outer = null;
    try {
      outer = P2(Geo.buffer(b.g, 2.2))[0][0];
    } catch (e) {}
    const step = Math.max(0.7, Math.sqrt((x1 - x0) * (y1 - y0)) / 14), inn = [], out = [];
    for (let x = x0 - 2.2; x <= x1 + 2.2; x += step)
      for (let y = y0 - 2.2; y <= y1 + 2.2; y += step) pip([x, y], poly) ? inn.push([x, y]) : outer && pip([x, y], outer) && out.push([x, y]);
    if (inn.length < 4) return void skip.push(b);
    const score = (dx, dy) => {
      let a = 0, na = 0, o = 0, no = 0;
      for (const p of inn) {
        const v = at(p[0] + dx, p[1] + dy);
        v >= 0 && (na++, (a += v));
      }
      for (const p of out) {
        const v = at(p[0] + dx, p[1] + dy);
        v >= 0 && (no++, (o += v));
      }
      return na ? a / na - 0.6 * (no ? o / no : 0) : -1;
    };
    const s0 = score(0, 0),
      plateau = (cands) => {
        // midten av alle like gode forskyvninger (unngår skjevhet ved likt resultat)
        const top = Math.max(...cands.map((c) => c[2])),
          q = cands.filter((c) => c[2] >= top - 0.015);
        return [q.reduce((a, c) => a + c[0], 0) / q.length, q.reduce((a, c) => a + c[1], 0) / q.length, top];
      },
      C1 = [];
    for (let dx = -9; dx <= 9; dx++) for (let dy = -9; dy <= 9; dy++) C1.push([dx, dy, score(dx, dy)]);
    let best = plateau(C1);
    const C2 = [],
      bx = Math.round(best[0] * 4) / 4,
      by = Math.round(best[1] * 4) / 4;
    for (let dx = bx - 1; dx <= bx + 1.01; dx += 0.25) for (let dy = by - 1; dy <= by + 1.01; dy += 0.25) C2.push([dx, dy, score(dx, dy)]);
    best = plateau(C2);
    best[2] = score(best[0], best[1]);
    R.push({ b, s0, best, score });
  });
  // felles forskyvning når mange bygg er forskjøvet likt (typisk for et helt område)
  const conf = R.filter((r) => r.best[2] >= 0.45 && r.b.area >= 30);
  let med = null;
  if (conf.length >= 3) {
    const mx = median(conf.map((r) => r.best[0])), my = median(conf.map((r) => r.best[1])),
      agree = conf.filter((r) => Math.hypot(r.best[0] - mx, r.best[1] - my) <= 2.5).length / conf.length;
    agree >= 0.5 && (med = [mx, my]);
  }
  let moved = 0, sum = 0, unconf = 0;
  const apply = (b, sh) => {
    const m = Math.hypot(sh[0], sh[1]);
    if (m < 0.5) return;
    b.g = shiftGeom(b.g, sh[0], sh[1]);
    b.fix = m;
    moved++;
    sum += m;
  };
  R.forEach((r) => {
    const own = r.best, good = own[2] >= 0.45 && own[2] - r.s0 >= 0.1;
    let sh = null;
    if (good && (!med || Math.hypot(own[0] - med[0], own[1] - med[1]) <= 3)) sh = own;
    else if (med && r.score(med[0], med[1]) >= r.s0 - 0.02) sh = med;
    else if (good && own[2] >= 0.6) sh = own;
    const fin = sh ? r.score(sh[0], sh[1]) : r.s0;
    sh && apply(r.b, sh);
    fin < 0.15 && r.b.area >= 25 && ((r.b.unconf = !0), unconf++);
  });
  med && Math.hypot(med[0], med[1]) >= 0.5 && skip.forEach((b) => apply(b, med));
  // bygg som står i laserdata men mangler i kartet
  const keep = D.F.bygg;
  D.F.bygg = [];
  try {
    detectBuildings();
  } catch (e) {}
  const las = D.F.bygg;
  D.F.bygg = keep;
  keep.forEach((b) => (b._bb = bboxL(b.g)));
  let added = 0;
  las.forEach((nb) => {
    if (nb.area < 30) return;
    const bb = bboxL(nb.g),
      hit = keep.some((b) => bbNear(b._bb, bb, 0) && Geo.area(Geo.inter(b.g, nb.g)) > 0.2 * nb.area);
    hit || ((nb.added = !0), keep.push(nb), added++);
  });
  keep.forEach((b) => {
    delete b._bb;
    const a = Geo.area(Geo.inter(b.g, D.plot));
    b.on = a > Math.max(4, 0.3 * b.area);
  });
  D.F.byggFix = { moved, avg: moved ? sum / moved : 0, added, unconf, med };
}
const P2 = (e) => rings(e).map((e) => e.map((e) => e.map(L)));
function pip(e, t) {
  let n = !1;
  for (let r = 0, a = t.length - 1; r < t.length; a = r++) {
    const s = t[r],
      o = t[a];
    s[1] > e[1] != o[1] > e[1] &&
      e[0] < ((o[0] - s[0]) * (e[1] - s[1])) / (o[1] - s[1]) + s[0] &&
      (n = !n);
  }
  return n;
}
function inPolys(e, t) {
  return t.some((t) => pip(e, t[0]) && !t.slice(1).some((t) => pip(e, t)));
}
function segX(e, t, n, r) {
  const a = (t[0] - e[0]) * (r[1] - n[1]) - (t[1] - e[1]) * (r[0] - n[0]);
  if (Math.abs(a) < 1e-12) return !1;
  const s = ((n[0] - e[0]) * (r[1] - n[1]) - (n[1] - e[1]) * (r[0] - n[0])) / a,
    o = ((n[0] - e[0]) * (t[1] - e[1]) - (n[1] - e[1]) * (t[0] - e[0])) / a;
  return s > 0 && s < 1 && o > 0 && o < 1;
}
function rectIn(e, t) {
  if (!e.every((e) => inPolys(e, t))) return !1;
  for (const n of t)
    for (const t of n)
      for (let n = 1; n < t.length; n++)
        for (let r = 0; r < 4; r++)
          if (segX(e[r], e[(r + 1) % 4], t[n - 1], t[n])) return !1;
  return !0;
}
const rect = (e, t, n, r, a) => {
  const s = Math.cos(a),
    o = Math.sin(a);
  return [
    [-n / 2, -r / 2],
    [n / 2, -r / 2],
    [n / 2, r / 2],
    [-n / 2, r / 2],
  ].map(([n, r]) => [e + n * s - r * o, t + n * o + r * s]);
};
function mainAngle(e) {
  let t = 0,
    n = 0;
  return (
    e.forEach((e) => {
      const r = e[0];
      for (let e = 1; e < r.length; e++) {
        const a = Math.hypot(r[e][0] - r[e - 1][0], r[e][1] - r[e - 1][1]);
        a > n &&
          ((n = a),
          (t = Math.atan2(r[e][1] - r[e - 1][1], r[e][0] - r[e - 1][0])));
      }
    }),
    t
  );
}
function rayHit(e, t, n) {
  let r = 1 / 0;
  return (
    n.forEach((n) =>
      n.forEach((n) => {
        for (let a = 1; a < n.length; a++) {
          const s = n[a - 1],
            o = n[a],
            i = o[0] - s[0],
            l = o[1] - s[1],
            d = t[0] * l - t[1] * i;
          if (Math.abs(d) < 1e-9) continue;
          const m = ((s[0] - e[0]) * l - (s[1] - e[1]) * i) / d,
            c = ((s[0] - e[0]) * t[1] - (s[1] - e[1]) * t[0]) / d;
          m > 0.01 && c >= 0 && c <= 1 && m < r && (r = m);
        }
      }),
    ),
    r
  );
}
// ===== Kommunale bestemmelser (kommuneplanens arealdel) =====
// Verdiene gjelder uregulerte områder / der reguleringsplanen ikke sier noe annet.
// Nyere reguleringsplan med utnyttelse i plandata går alltid foran.
const KPA = {
  4223: {
    navn: "Vennesla",
    plan: "Kommuneplan for Vennesla 2018–2030, vedtatt 25.04.2019",
    url: "https://vennesla.kommune.no/_f/p1/i047ade7a-f63d-412b-ad59-3a9785e86748/planbestemmelser-kommuneplanens-arealdel.pdf",
    bolig: {
      bya: 30, byaMax: 250, gesims: 7, mone: 9, minTomt: 501, nyeTomter: 1,
      ref: "§ 3.1.1 og § 2.1.1 d",
      note: "Uregulert boligområde: maks 30 % BYA og maks 250 m² BYA. Gesims 7 m og møne 9 m over gjennomsnittlig planert terreng. Uten reguleringsplan kan det fradeles én boligtomt med én enebolig, og minste tomt må være over 500 m².",
    },
    spredtbolig: {
      bya: 30, byaMax: 300, gesims: 7, mone: 9, minTomt: 501, nyeTomter: 1,
      ref: "§ 3.4.1.1",
      note: "LNF spredt bolig: én bolig-/fritidstomt per eiendom, maks 30 % BYA og 300 m² BYA. Fradeling behandles også etter jordloven. Min. 15 m til dyrket mark.",
    },
    h310: "§ 4.1.5: Ved tiltak i hensynssone ras og skred (H310) må det dokumenteres at sikkerheten er ivaretatt etter TEK17 kap. 7.",
    extra: ["Parkering: 3 plasser per enebolig (§ 2.5.3).", "Garasje/uthus maks 50 m² grunnflate i én etasje (§ 3.1.1)."],
    pPlass: 3,
    kunEnebolig: !0,
    // § 2.5.2: gjelder nye reguleringsplaner med boliger
    lek: {
      ref: "§ 2.5.2",
      trinn: [
        { navn: "Sandlekeplass", fra: 3, til: 25, min: 75, max: 250, dist: 50 },
        { navn: "Kvartalslekeplass", fra: 26, til: 200, areal: 1500, dist: 150 },
        { navn: "Aktivitets-/ballfelt", fra: 201, til: 600, areal: 2500, dist: 400 },
      ],
    },
    mua: { ene: 200, kons: 50, ref: "§ 2.5.2" },
  },
  3905: {
    navn: "Tønsberg",
    plan: "Kommuneplanens arealdel 2023–2035, vedtatt 03.04.2024",
    url: "https://www.tonsberg.kommune.no/_f/id041f51f-9aa6-43a5-a69e-82e934ca4e84/utfyllende_bestemmelser_og_retningslinjer1.pdf",
    bolig: {
      bya: 25, nyeTomter: 0,
      ref: "§ 44.1 og § 3 (2a)",
      note: "Frittliggende småhus maks 25 % BYA (konsentrert småhus 30 %). Parkering regnes med i BYA med 18 m² per plass. Opprettelse av ny grunneiendom er ikke unntatt plankravet. KPA har ingen generell gesims-/mønehøyde for småhus; standardverdier er brukt.",
    },
    spredtbolig: {
      bya: 25, maxTomt: 1500, nyeTomter: 1,
      ref: "§ 56.1",
      note: "LNFR spredt bolig: fradeling av tomt inntil 1,5 daa. Reguleringsplan kreves i H310/H320 og for mer enn to boenheter.",
    },
  },
  3901: {
    navn: "Horten",
    plan: "Kommuneplanens arealdel 2022–2033 (bestemmelser datert 30.11.2023)",
    url: "https://horten.kommune.no/_f/p24/i4a40eb16-bb3e-4e1f-9270-cf46fbf7e638/utfyllende-bestemmelser-og-retningslinjer-20231130.pdf",
    bolig: {
      bya: 30, minTomt: 600, nyeTomter: 3,
      ref: "pkt. 2.2.4 og 1.1.3",
      note: "Maks 30 % BYA inkl. garasje, boder og 18 m² per parkeringsplass. Fradelte tomter bør ikke bli under 600 m² (500 m² ved spesielt gunstige forhold). Fortetting med til sammen inntil 4 boenheter kan skje uten reguleringsplan.",
    },
    spredtbolig: { nyeTomter: 0, ref: "pkt. 2.7.2", note: "LNF spredt bolig: ingen fradeling av ny tomt." },
  },
  3907: {
    navn: "Sandefjord",
    plan: "Kommuneplanens arealdel (verdier fra KPA 2019–2031)",
    usikker: true,
    bolig: {
      bya: 35, minTomt: 500,
      ref: "pkt. 2.2.2 og 2.2.3",
      note: "35 % BYA og veiledende minste tomt 500 m² etter KPA 2019–2031. KPA 2023–2035 kan ha endret dette, så kontroller bestemmelsene.",
    },
  },
};
KPA[3803] = KPA[3905];
// Vanlige krav når kommunen ikke er i regelbanken – må kontrolleres mot KPA
const DEFLEK = {
  ref: "vanlig krav – kontroller kommuneplanen",
  std: !0,
  trinn: [
    { navn: "Sandlekeplass", fra: 5, til: 24, areal: 150, dist: 50 },
    { navn: "Nærlekeplass", fra: 25, til: 200, areal: 1500, dist: 150 },
  ],
};
// lekeplasskrav for et antall boenheter
function lekRule(U) {
  const R = (D.kommune && D.kommune.lek) || DEFLEK,
    t = R.trinn.filter((x) => U >= x.fra).pop();
  if (!t) return null;
  const need = t.areal || Math.round(t.min + ((t.max - t.min) * Math.min(1, Math.max(0, U - t.fra))) / Math.max(1, t.til - t.fra));
  return { navn: t.navn, need, dist: t.dist, ref: R.ref, std: !!R.std, fra: t.fra };
}
const DEFREG = {
  bolig: { bya: 30, gesims: 8, mone: 9, minTomt: 600 },
  fritid: { bya: 20, gesims: 4.5, mone: 6.5, minTomt: 1000 },
  spredtbolig: { bya: 25, gesims: 8, mone: 9, minTomt: 800 },
};
const lcName = (s) => (/^[A-ZÆØÅ]{2,}/.test(s) ? s : s.toLowerCase()),
  fm1 = (x) => fmt(x, x % 1 ? 1 : 0);
const BYGCATS = ["bolig", "fritid", "bygg", "spredtbolig", "spredtfritid", "spredt"];
const ruleCat = (c) =>
  ["fritid", "spredtfritid"].includes(c) ? "fritid" : ["spredtbolig", "spredt"].includes(c) ? "spredtbolig" : "bolig";
const pDate = (s) => {
  const m = String(s || "").match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return m ? new Date(+m[3], m[2] - 1, +m[1]) : null;
};

function analyse() {
  const F = D.F,
    rpPlans = F.plans.filter((e) => "rp" === e.kind).sort((e, t) => t.share - e.share),
    kpPlans = F.plans.filter((e) => "kp" === e.kind).sort((e, t) => t.typeCode - e.typeCode);
  // Gjeldende formål per del av tomten: reguleringsplan der den finnes, ellers kommuneplan
  const rpF = F.formal.filter((e) => e.areaIn > 1),
    kpF = F.kpformal.filter((e) => e.areaIn > 1),
    zones = [];
  rpF.forEach((f) => {
    const g = Geo.inter(D.plot, f.geom), a = Geo.area(g);
    a > 1 && zones.push({ ...f, src: "rp", g, a, areaIn: a, share: a / D.area });
  });
  const rpCover = zones.length ? Geo.union(zones.map((z) => z.g)) : null,
    kpPart = rpCover ? Geo.diff(D.plot, rpCover) : D.plot;
  if (Geo.area(kpPart) > 2)
    kpF.forEach((f) => {
      const g = Geo.inter(kpPart, f.geom), a = Geo.area(g);
      a > 1 && zones.push({ ...f, src: "kp", g, a, areaIn: a, share: a / D.area });
    });
  zones.sort((e, t) => t.a - e.a);
  D.zones = zones;
  D.fl = zones;
  const bz = zones.filter((z) => BYGCATS.includes(z.cat));
  D.noFormal = !zones.length;
  D.bygBase = bz.length ? (1 === bz.length ? bz[0].g : Geo.union(bz.map((z) => z.g))) : null;
  D.bygBaseA = Geo.area(D.bygBase);
  D.dispOnly = !D.noFormal && D.bygBaseA < 40;
  D.lnfA = zones.filter((z) => !BYGCATS.includes(z.cat)).reduce((s, z) => s + z.a, 0);
  D.main = (D.bygBaseA >= 40 ? bz[0] : zones[0]) || null;
  D.cat = D.main ? D.main.cat : "ukjent";
  D.regulert = rpPlans.length > 0 && !!D.main && "rp" === D.main.src;
  D.mainPlan = (D.main && "kp" === D.main.src ? kpPlans[0] : rpPlans[0]) || kpPlans[0] || null;
  // Regler fra kommuneplanen
  const kr = KPA[+D.p.knr],
    rc = ruleCat(D.cat),
    rule = kr && kr[rc] ? kr[rc] : null,
    def = DEFREG[rc] || DEFREG.bolig;
  D.kommune = kr || null;
  D.rule = rule;
  D.ruleCat = rc;
  // Hvilken plan er nyest? (nyere reguleringsplan går foran)
  const kpD = kpPlans[0] && pDate(kpPlans[0].date),
    rpD = rpPlans[0] && pDate(rpPlans[0].date);
  D.rpNewer = !!(rpD && (!kpD || rpD >= kpD));
  const s = (D.main ? [D.main, ...bz] : bz).find((e) => null != num(e.utn));
  D.bya = { pct: null, m2: null, src: "antatt" };
  if (s) {
    const e = String(s.utnType || ""), t = num(s.utn);
    /%-?BYA|BYA.*%|prosent.*bebygd/i.test(e) || (/BYA/i.test(e) && t <= 100 && !/m2|m²/i.test(e))
      ? (D.bya = { pct: t, m2: null, src: "plan" })
      : /BYA/i.test(e)
        ? (D.bya = { pct: null, m2: t, src: "plan" })
        : /BRA|%BRA/i.test(e) && (D.bya = { pct: null, m2: null, bra: t, src: "plan", type: e });
  }
  if (null == D.bya.pct && null == D.bya.m2) {
    if (rule && (null != rule.bya || null != rule.byaM2))
      D.bya = { ...D.bya, pct: rule.bya ?? null, m2: rule.byaM2 ?? null, src: "kpa" };
    else
      D.bya = {
        ...D.bya,
        pct: { bolig: 30, fritid: 20, spredtbolig: 25, spredtfritid: 20, spredt: 25, bygg: 35 }[D.cat] || def.bya,
        src: "antatt",
      };
  }
  const pick = (k) => (rule && null != rule[k] ? [rule[k], "kpa"] : [def[k] ?? null, "std"]);
  const [ges, gS] = pick("gesims"), [mon, mS] = pick("mone"), [mt, tS] = pick("minTomt");
  D.psrc = { gesims: gS, mone: mS, minTomt: tS, byaMax: rule && rule.byaMax ? "kpa" : "" };
  D.params = D.params || {
    bya: D.bya.pct,
    byaM2: D.bya.m2,
    byaMax: "plan" !== D.bya.src && rule ? rule.byaMax ?? null : null,
    nabo: 4,
    gesims: ges,
    mone: mon,
    minTomt: mt,
    nyeTomter: rule ? rule.nyeTomter ?? null : null,
  };
  D.lotN = D.lotN || 0;
  compute();
}
function byggegrenseCut(e, t) {
  const n = lineParts(e.geom).flat().map(L);
  if (n.length < 2) return null;
  const r = n[0], a = n[n.length - 1], o = a[0] - r[0], i = a[1] - r[1], l = Math.hypot(o, i);
  if (l < 3) return null;
  const d = [o / l, i / l], m = [-d[1], d[0]], c = adkomst();
  let p = null;
  if (c) {
    const e = lineParts(c.geom).flat().map(L);
    let n = 1e9, s = e[0];
    e.forEach((e) => {
      const t = Math.hypot(e[0] - r[0], e[1] - r[1]);
      t < n && ((n = t), (s = e));
    });
    p = Math.sign((s[0] - r[0]) * m[0] + (s[1] - r[1]) * m[1]);
  }
  const g = (e) => {
    const t = 400, n = [r[0] - d[0] * t, r[1] - d[1] * t], s = [a[0] + d[0] * t, a[1] + d[1] * t];
    return turf.polygon([[n, s, [s[0] + m[0] * e * t, s[1] + m[1] * e * t], [n[0] + m[0] * e * t, n[1] + m[1] * e * t], n].map(LL)]);
  };
  p || (p = Geo.area(Geo.inter(t, g(1))) < Geo.area(Geo.inter(t, g(-1))) ? 1 : -1);
  return g(p);
}
function compute() {
  const e = D.F, t = D.plot, n = D.area, r = D.params;
  // avstandsregler som ikke står i plandataene
  null == r.husAvst && (r.husAvst = 8);
  null == r.husVei && (r.husVei = 0);
  null == r.garNabo && (r.garNabo = 1);
  void 0 === r.mua && (r.mua = D.kommune && D.kommune.mua ? D.kommune.mua.ene : null);
  e.roads.forEach((e) => {
    e.setback = D.regulert ? 0 : VEGLOVA[e.cat] || 0;
  });
  let a = Geo.buffer(t, -r.nabo);
  // Byggbart areal ligger bare i byggeformål (gult/bolig osv.) – ikke i LNF, vei eller grønt
  D.noFormal || D.dispOnly || (a = a && D.bygBase ? Geo.inter(a, D.bygBase) : null);
  const s = [];
  D.warn = [];
  e.roads.forEach((e) => {
    if (e.setback > 0) {
      const t = Geo.buffer(e.geom, e.setback);
      t && s.push({ what: `Byggegrense mot ${roadRef(e)} (${e.setback} m fra senterlinje, veglova)`, g: t });
    }
  });
  e.nve.forEach((e) => {
    e.geom && e.areaIn > 0.5 && ("flom" === e.kind || /faresone|kartlagt/i.test(e.name)) && s.push({ what: e.name, g: e.geom });
  });
  e.soner.forEach((e) => {
    if (!(e.areaIn > 0.5)) return;
    if (["130", "140", "190"].includes(e.code) || ("rp" === e.kind && ["310", "320", "350", "370"].includes(e.code)))
      s.push({ what: e.name + ("rp" === e.kind ? " (reguleringsplan)" : ""), g: e.geom });
    else if (["310", "320", "350", "370", "390"].includes(e.code))
      D.warn.push({ what: e.name + " (kommuneplan, hensynssone)", code: e.code, g: e.geom, a: e.areaIn });
  });
  e.lines
    .filter((e) => "1211" === e.code && e.dist < 15)
    .forEach((e) => {
      const n = byggegrenseCut(e, t);
      n && s.push({ what: "Byggegrense i " + ("rp" === e.kind ? "reguleringsplanen" : "kommuneplanen"), g: n });
    });
  s.forEach((e) => {
    a && (a = Geo.diff(a, e.g));
  });
  D.cuts = s;
  D.byg = a && Geo.area(a) > 2 ? a : null;
  D.bygA = Geo.area(D.byg);
  const base = D.bygBase && !D.dispOnly ? D.bygBaseA : n;
  D.byaBase = base;
  D.maxBYA = null != r.byaM2 && r.byaM2 > 0 ? r.byaM2 : ((r.bya || 0) / 100) * base;
  r.byaMax > 0 && (D.maxBYA = Math.min(D.maxBYA, r.byaMax));
  const o = "fritid" === D.cat || "spredtfritid" === D.cat, i = o ? 18 : 36;
  let l = Math.max(40, Math.min(o ? 130 : 170, D.maxBYA - i));
  D.houseFp = l;
  D.prop = null;
  const d = e.bygg.filter((e) => e.on);
  let m = D.byg;
  D.byg &&
    d.length &&
    d.forEach((e) => {
      const t = Geo.buffer(e.g, 4);
      t && m && (m = Geo.diff(m, t));
    });
  // minst husAvst til naboens boliger (TEK17 § 11-6)
  const gz = D.byg ? gapZone(e.bygg.filter((b) => !b.on && b.area >= 50).map((b) => b.g), t) : null;
  gz && m && (m = Geo.diff(m, gz));
  const c = [], bz = gz && D.byg ? Geo.diff(D.byg, gz) : D.byg;
  m && m !== D.byg && Geo.area(m) > 40 && c.push([m, !1]);
  bz && c.push([bz, d.length > 0]);
  let p = null;
  for (const [e, t] of c)
    if (((D.prop = null), placeIn(e, t, l), D.prop && (!p || D.prop.area > 1.15 * p.area) && (p = D.prop), p && p.area >= 0.7 * l)) break;
  D.prop = p;
  finishProp();
  D.lotN || applyHouseEdits();
  D.lotN && makeLots(!D.lotCuts);
  typologies();
}

function placeIn(e, t, n, ang, minA, tgt) {
  const r = D.plot;
  if (e && D.maxBYA > 40) {
    const a = P2(e),
      s = null != ang ? ang : mainAngle(P2(r)),
      o = a
        .flat(2)
        .reduce(
          (e, t) => [
            Math.min(e[0], t[0]),
            Math.min(e[1], t[1]),
            Math.max(e[2], t[0]),
            Math.max(e[3], t[1]),
          ],
          [1e9, 1e9, -1e9, -1e9],
        ),
      i = (o[0] + o[2]) / 2,
      l = (o[1] + o[3]) / 2,
      d = Math.max(0.75, Math.sqrt((o[2] - o[0]) * (o[3] - o[1])) / 45),
      m = [];
    for (let e = o[0]; e <= o[2]; e += d)
      for (let t = o[1]; t <= o[3]; t += d)
        inPolys([e, t], a) && m.push([e, t]);
    const ti = tgt ? tgt[0] : i,
      tl = tgt ? tgt[1] : l;
    m.sort(
      (e, t) => Math.hypot(e[0] - ti, e[1] - tl) - Math.hypot(t[0] - ti, t[1] - tl),
    );
    e: for (const e of [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.42]) {
      const r = n * e;
      if (r < (minA || 35)) break;
      for (const e of [1.5, 1.3, 1.8, 1.15, 2.2]) {
        const n = Math.sqrt(r * e),
          o = r / n;
        for (const e of [s, s + Math.PI / 2])
          for (const [r, s] of m) {
            const i = rect(r, s, n, o, e);
            if (rectIn(i, a)) {
              D.prop = {
                rc: i,
                w: n,
                d: o,
                a: e,
                area: n * o,
                c: [r, s],
                over: t,
              };
              break e;
            }
          }
      }
    }
  }
}
function finishProp() {
  const e = D.plot;
  if (D.prop) {
    const t = D.prop.rc,
      n = P2(e);
    D.prop.dims = [];
    for (let e = 0; e < 4; e++) {
      const r = t[e],
        a = t[(e + 1) % 4],
        s = [(r[0] + a[0]) / 2, (r[1] + a[1]) / 2],
        o = a[0] - r[0],
        i = a[1] - r[1],
        l = Math.hypot(o, i),
        d = [i / l, -o / l],
        m = [D.prop.c[0] - s[0], D.prop.c[1] - s[1]],
        c = d[0] * m[0] + d[1] * m[1] > 0 ? [-d[0], -d[1]] : d,
        p = rayHit(s, c, n);
      isFinite(p) &&
        p < 80 &&
        D.prop.dims.push({ a: s, b: [s[0] + c[0] * p, s[1] + c[1] * p], d: p });
    }
    if (D.T) {
      const e = t.map((e) => zAt(e[0], e[1]));
      ((D.prop.zmin = Math.min(...e)), (D.prop.zmax = Math.max(...e)));
    }
  }
}
function typologies() {
  const e = D.dispOnly || !D.bygBaseA ? D.area : D.bygBaseA,
    t = D.params,
    n = D.cat,
    r = D.maxBYA,
    a = [],
    s = D.prop,
    o = s ? s.area : 0,
    i = D.F.bygg.filter((e) => e.on).reduce((e, t) => e + t.area, 0);
  if (i > 15 && !["lnf", "vei", "gronn", "sjo", "annet"].includes(n)) {
    const e = r - i - (["fritid", "spredtfritid"].includes(n) ? 0 : 18);
    a.push({
      t: e > 15 ? "Tilbygg til eksisterende" : "Påbygg i høyden",
      v: e > 15 ? `ca. ${fmt(e)} m² BYA igjen` : "lite BYA igjen",
      d: `Eksisterende bygg på tomten har ca. ${fmt(i)} m² BYA (målt fra laserdata/kart). ${e > 15 ? "Det gir rom for tilbygg eller garasje innenfor maks BYA." : "Tomten er nesten fullt utnyttet. Påbygg i høyden eller riving og nybygg er alternativene."}`,
      ok: e > 15,
    });
  }
  if (
    ["bolig", "spredtbolig", "bygg", "spredt"].includes(n) ||
    "ukjent" === n
  ) {
    if (
      (o &&
        a.push({
          t: s.over ? "Riving og ny enebolig" : "Enebolig",
          v: `ca. ${fmt(o * (t.gesims >= 7 ? 1.75 : 1))} m² BRA`,
          d: `Fotavtrykk ca. ${fmt(s.w, 1)} × ${fmt(s.d, 1)} m${t.gesims >= 7 ? ", to etasjer" : ""}. Plass til 2 biler på egen tomt.${s.over ? " Forutsetter riving av eksisterende bygg." : ""}`,
          ok: !0,
        }),
      o &&
        e >= 650 &&
        a.push({
          t: "Enebolig med utleiedel",
          v: `ca. ${fmt(1.75 * o)} m² BRA`,
          d: "Sekundærleilighet i underetasje eller del av plan. Krever egen parkeringsplass og eget uteoppholdsareal.",
          ok: e >= 750,
        }),
      r >= 200 &&
        e >= 900 &&
        a.push({
          t: "Tomannsbolig",
          v: "2 boenheter",
          d: `Krever BYA ca. 200–240 m² inkl. parkering. Maks BYA her: ${fmt(r)} m².`,
          ok: "spredtbolig" !== n,
        }),
      e >= 1400 && r >= 330 && "spredtbolig" !== n)
    ) {
      const e = Math.min(8, Math.floor(r / 98));
      e >= 3 &&
        a.push({
          t: "Rekkehus / kjedede boliger",
          v: `${e} enheter`,
          d: "Avhenger av at planen tillater konsentrert småhusbebyggelse. Ofte krav om ny reguleringsplan.",
          ok: D.main && "1112" === D.main.code,
        });
    }
    const i = Math.floor(e / Math.max(100, t.minTomt || 600)),
      ny = t.nyeTomter;
    i >= 2 &&
      a.push({
        t: "Fradeling",
        v: null != ny && ny < i - 1 ? `${ny ? ny + " ny tomt" + (ny > 1 ? "er" : "") : "ingen nye tomter"} uten plan` : `opptil ${i} tomter`,
        d: `Byggeformålet på tomten er ${fmt(e)} m². Med minste tomt ${fmt(t.minTomt)} m² er det plass til ${i} tomter.${null != ny ? (ny ? ` Kommuneplanen tillater ${ny} ny${ny > 1 ? "e" : ""} tomt${ny > 1 ? "er" : ""} uten reguleringsplan.` : " Ny grunneiendom krever reguleringsplan etter kommuneplanen.") : ""} Bruk fradelingsverktøyet i situasjonskartet for å teste delingen.`,
        ok: !["lnf"].includes(n) && 0 !== ny,
      });
  } else
    ["fritid", "spredtfritid"].includes(n)
      ? (o &&
          a.push({
            t: "Fritidsbolig",
            v: `ca. ${fmt(o)} m² BYA`,
            d: `Fotavtrykk ca. ${fmt(s.w, 1)} × ${fmt(s.d, 1)} m i én etasje. Sjekk planens maks BYA/BRA per tomt og høydebegrensninger.`,
            ok: !0,
          }),
        o &&
          r - o >= 25 &&
          a.push({
            t: "Fritidsbolig med anneks",
            v: `anneks ca. ${fmt(Math.min(30, r - o - 18))} m²`,
            d: "Mange planer tillater anneks på 15–30 m². Sjekk bestemmelsene.",
            ok: !0,
          }),
        a.push({
          t: "Riving og nybygg",
          v: "erstatte eksisterende",
          d: "Dersom det står en eldre hytte på tomten, kan den rives og erstattes innenfor samme utnyttelse.",
          ok: !0,
        }))
      : "lnf" === n
        ? a.push({
            t: "Krever dispensasjon",
            v: "LNF-område",
            d: "Ny bebyggelse i LNF krever dispensasjon fra kommuneplanen. Tilbygg og ombygging av eksisterende bolig kan ofte tillates etter egne bestemmelser.",
            ok: !1,
          })
        : a.push({
            t: "Avklar med kommunen",
            v: CATNAME[n] || "Annet formål",
            d: "Formålet på tomten åpner ikke for vanlig bolig- eller fritidsbebyggelse. Avklar mulighetene med kommunen.",
            ok: !1,
          });
  D.typ = a;
  const l = D.F.nve
    .filter((e) => 0 === e.dist)
    .filter((e) => "kvikk" === e.kind || /faresone|kartlagt/i.test(e.name));
  const w310 = (D.warn || []).filter((e) => /310|320/.test(e.code)),
    lnfTxt = D.lnfA > 20 && !D.dispOnly ? ` Resten av tomten (${fmt(D.lnfA)} m²) er ${[...new Set(D.zones.filter((e) => !BYGCATS.includes(e.cat)).map((e) => lcName(CATNAME[e.cat] || e.cat)))].join(" / ")} og er ikke byggbart uten dispensasjon.` : "",
    bTxt = `Byggbart areal ca. ${fmt(D.bygA)} m² i ${D.main ? D.main.name.toLowerCase() : "byggeformål"}${D.bygBaseA && !D.dispOnly && D.lnfA > 20 ? ` (formålet dekker ${fmt(D.bygBaseA)} m² av tomten)` : ""}. Maks BYA ca. ${fmt(D.maxBYA)} m²${"antatt" === D.bya.src ? " (antatt – sjekk planen)" : "kpa" === D.bya.src && D.kommune ? ` etter kommuneplanen for ${D.kommune.navn}` : ""}.`;
  let d, m, c = "ok";
  D.byg
    ? D.dispOnly || "lnf" === n
      ? ((c = "warn"), (d = "LNF-område – krever dispensasjon"), (m = "Tomten ligger i et område avsatt til landbruk, natur og friluft. Nye bygg krever dispensasjon."))
      : ["vei", "gronn", "sjo", "annet"].includes(n)
        ? ((c = "bad"), (d = "Formålet åpner ikke for bebyggelse"), (m = "Hovedformålet på tomten er " + (D.main ? D.main.name.toLowerCase() : "ukjent") + "."))
        : l.length
          ? ((c = "warn"), (d = "Byggbart, men med faresoner"), (m = bTxt + " Tomten berøres av " + l.map((e) => e.name.toLowerCase()).join(", ") + ". Det må dokumenteres tilstrekkelig sikkerhet (TEK17 kap. 7)." + lnfTxt))
          : w310.length
            ? ((c = "warn"), (d = "Byggbart i " + (D.main ? D.main.name.toLowerCase() : "byggeformålet") + " – krever skredvurdering"), (m = bTxt + " Tomten ligger i hensynssone for " + [...new Set(w310.map((e) => e.what.replace(/ \(.*$/, "").toLowerCase()))].join(" og ") + ": det må dokumenteres tilstrekkelig sikkerhet (TEK17 kap. 7)." + lnfTxt))
            : ((d = "Tomten kan bebygges" + (lnfTxt ? " i " + (D.main ? D.main.name.toLowerCase() : "byggeformålet") : "")), (m = bTxt + lnfTxt))
    : ((c = "bad"), (d = "Lite eller ingen byggbart areal"), (m = "Etter formål, avstand til nabogrense, vei og faresoner blir det lite igjen å bygge på. Se kartet og avklar med kommunen."));
  D.verdict = { lvl: c, title: d, txt: m };
}
function render(e) {
  TFW.open && closeTF();
  D.roadMode && ((D.roadMode = !1), (D.layers.bg = D._bgPrev || "terreng"));
  document.body.classList.remove("roadmode");
  R3 && (R3.stop(), (R3 = null));
  const t = D.F,
    n = D.p,
    r = adkomst(),
    a = $("#report"),
    s = new Date().toLocaleDateString("nb-NO", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    o = (D.mainPlan && D.mainPlan.name, t.nve.filter((e) => 0 === e.dist));
  ((a.innerHTML = `\n<div class="app" id="app">
  <div class="stage" id="stage">
    <div class="mapbox" id="mapBox"><svg id="map" aria-label="Situasjonskart"></svg>${toolsHTML()}<div class="infocard" id="infoCard" hidden><button class="x" id="infoX" aria-label="Lukk">×</button><div id="info"></div></div><div class="maphint noprint" id="mapHint" style="display:none"></div><div class="mapbtns noprint"><button id="zIn" title="Zoom inn">+</button><button id="zOut" title="Zoom ut">−</button><button id="zRes" title="Vis hele tomten">⤢</button></div><details class="legbox noprint"><summary>Tegnforklaring</summary><div id="legend"></div></details><div id="lotSide" hidden></div></div>
    <div class="p3wrap" id="p3wrap" hidden><div class="panel" id="p3d"><div class="tools3 noprint"><div class="seg" id="t3bg"><button data-v="foto">Flyfoto</button><button data-v="kart">Kart</button><button data-v="plan">Plankart</button><button data-v="terreng">Terreng</button></div><label class="ck"><input type="checkbox" id="t3vol"> Tillatt byggehøyde</label><label class="ck"><input type="checkbox" id="t3house" ${D.showHouse ? "checked" : ""}> Husforslag</label><span class="sp"></span><div class="seg" id="t3cam"><button data-v="persp">Perspektiv</button><button data-v="top">Ovenfra</button><button data-v="s">Fra sør</button><button data-v="spin">Rotér</button></div><button class="btn sm" id="t3png" title="Last ned bilde">Bilde</button><button class="btn sm dark" data-xp title="Last ned terreng, bygg og kart som 3D-modell">Last ned 3D</button><button class="btn sm" id="t3fs" title="Fullskjerm">⤢</button></div><canvas id="three"></canvas>\n      <div class="sunbar noprint"><span>Sol og skygge</span><select id="sDate"><option value="80">21. mars</option><option value="172" selected>21. juni</option><option value="264">21. september</option><option value="355">21. desember</option></select>\n      <input type="range" id="sHour" min="5" max="22" step="0.25" value="15"><b id="sLbl"></b></div>\n      <div class="cap" id="cap3d">Laster 3D …</div></div></div>
    <div class="viewsw noprint" id="viewSw"><button data-v="kart" class="on">Kart</button><button data-v="3d">3D</button></div>
  </div>
  <aside class="pane" id="pane">
    <div id="paneList">${paneHTML(r, o, s)}</div>
    <div id="paneDet" hidden><button class="back" id="detBack">‹ Tilbake</button><h2 id="detTitle"></h2><div id="detBody"></div></div>
    <div id="pSecs">
  <section class="s" data-k="regler"><h2>Bestemmelser lagt til grunn</h2>${regelHTML()}</section>\n\n  <section class="s"><h2><span class="n">04</span>Mulighet</h2><p class="lead">Forslag til hva som kan bygges, beregnet fra tomteareal, utnyttelse og avstandskrav. Juster forutsetningene hvis planbestemmelsene sier noe annet.</p>\n    <div class="params noprint">\n      <label>BYA %<input type="number" id="pBya" value="${D.params.bya ?? ""}" step="1" min="0" max="100"></label>\n      <label>eller maks BYA m²<input type="number" id="pByaM2" value="${D.params.byaM2 ?? ""}" step="5" min="0"></label>\n      <label>Tak BYA m²<input type="number" id="pByaMax" value="${D.params.byaMax ?? ""}" step="5" min="0" placeholder="ingen"></label>\n      <label>Avstand nabogrense (m)<input type="number" id="pNabo" value="${D.params.nabo}" step="0.5" min="0"></label>\n      <label>Maks gesims (m)<input type="number" id="pGes" value="${D.params.gesims}" step="0.5"></label>\n      <label>Maks møne (m)<input type="number" id="pMone" value="${D.params.mone}" step="0.5"></label>\n      <label>Min. tomt ved deling (m²)<input type="number" id="pMin" value="${D.params.minTomt ?? ""}" step="50"></label>\n      <label>Nye tomter uten plan<input type="number" id="pNy" value="${D.params.nyeTomter ?? ""}" step="1" min="0" placeholder="ukjent"></label>\n      <label>Mellom boliger (m)<input type="number" id="pHus" value="${D.params.husAvst ?? 8}" step="0.5" min="0"></label>\n      <label>Bolig til felles vei (m)<input type="number" id="pVei" value="${D.params.husVei ?? 0}" step="0.5" min="0"></label>\n      <label>Uteareal per boenhet (m²)<input type="number" id="pMua" value="${D.params.mua ?? ""}" step="10" min="0" placeholder="ikke sjekket"></label>\n      <label>&nbsp;<button class="btn dark" id="pApply">Beregn på nytt</button></label></div>\n    <div class="bestem noprint"><div><b>Planbestemmelser</b><span>Last opp bestemmelsene som PDF, eller lim inn teksten. Verktøyet finner utnyttelse, høyder, takvinkel og avstander og fyller inn feltene over.</span></div>\n      <div class="bbtn"><label class="btn">Velg PDF<input type="file" id="bFile" accept=".pdf,.txt" hidden></label><button class="btn" id="bPaste">Lim inn tekst</button></div>\n      <textarea id="bText" placeholder="Lim inn planbestemmelsene her …" style="display:none"></textarea><div id="bRes"></div></div>\n    <div class="cards" id="typ"></div></section>\n\n  <section class="s"><h2><span class="n">05</span>Plangrunnlag</h2><p class="lead">Fra nasjonal arealplanbase (DiBK). Planbestemmelsene må leses i kommunens planinnsyn: der står krav til høyder, takform, utnyttelse og avstander.</p>\n    <div class="panel"><table class="t"><tr><th>Plan</th><th>Type</th><th>Ikrafttredelse</th><th>Andel av tomt</th></tr>${
    t.plans.length
      ? t.plans
          .sort((e, t) => (e.kind > t.kind ? -1 : 1) || t.share - e.share)
          .map(
            (e) =>
              `<tr><td><b>${esc(e.name)}</b><div style="font-size:12.5px;color:var(--muted)">planID ${esc(e.id)} · <a href="https://www.google.com/search?q=${encodeURIComponent(e.name + " " + (D.p.kommunenavn || "") + " planbestemmelser " + e.id)}">finn bestemmelser</a></div></td><td>${esc(e.type)}<div style="font-size:12.5px;color:var(--muted)">${esc(e.status)}</div></td><td>${esc(e.date || "–")}</td><td>${fmt(100 * e.share)} %</td></tr>`,
          )
          .join("")
      : '<tr><td colspan="4">Ingen plan registrert i den nasjonale planbasen. Sjekk kommunens planinnsyn.</td></tr>'
  }</table></div>\n    <div class="panel" style="margin-top:14px"><table class="t"><tr><th>Arealformål på tomten</th><th>Felt</th><th>Utnyttelse</th><th>Andel</th></tr>${D.fl.length ? D.fl.map((e) => `<tr><td><span class="chip mute" style="background:${CATCOL[e.cat]};color:#333">${esc(CATNAME[e.cat] || "")}</span> ${esc(e.name)}${e.beskr ? `<div style="font-size:12.5px;color:var(--muted)">${esc(e.beskr)}</div>` : ""}</td><td>${esc(e.felt || "–")}${e.eier ? `<div style="font-size:12.5px;color:var(--muted)">${esc(e.eier)}</div>` : ""}</td><td>${null != e.utn ? esc(e.utn) + " " + esc(e.utnType || "") : "–"}</td><td>${fmt(100 * e.share)} %</td></tr>`).join("") : '<tr><td colspan="4">Ingen formål funnet.</td></tr>'}</table></div>\n    ${
    t.soner.filter((e) => e.areaIn > 0.5).length
      ? `<div class="panel" style="margin-top:14px"><table class="t"><tr><th>Hensynssoner og bestemmelsesområder</th><th>Navn</th><th>Andel</th></tr>${t.soner
          .filter((e) => e.areaIn > 0.5)
          .map(
            (e) =>
              `<tr><td>${esc(e.name)}</td><td>${esc(e.sonenavn || e.beskr || "–")}</td><td>${fmt(100 * e.share)} %</td></tr>`,
          )
          .join("")}</table></div>`
      : ""
  }\n  </section>\n\n  <section class="s"><h2><span class="n">06</span>Føringer og faresoner</h2><p class="lead">Det tomten er berørt av, med avstand. «På tomten» betyr at sonen overlapper eiendommen.</p>\n    <div class="panel"><table class="t">${foringer()}</table></div></section>\n\n  <section class="s"><h2><span class="n">07</span>Vei og adkomst</h2><p class="lead">Fra Nasjonal vegdatabank (NVDB). Vegkategori sier hvem som eier og vedlikeholder veien, og hvem som må gi avkjøringstillatelse.</p>\n    <div class="panel"><table class="t"><tr><th>Vei</th><th>Kategori / eier</th><th>Avstand</th><th>Byggegrense</th></tr>${
    t.roads.length
      ? t.roads
          .slice(0, 6)
          .map(
            (e) =>
              `<tr><td><b>${esc(e.name || roadRef(e))}</b><div style="font-size:12.5px;color:var(--muted)">${esc(roadRef(e))}${e === r ? " · sannsynlig adkomst" : ""}</div></td><td><span class="chip ${"K" === e.cat ? "info" : "P" === e.cat ? "mute" : "warn"}">${esc(VEGKAT[e.cat] || e.cat)}</span><div style="font-size:12.5px;color:var(--muted);margin-top:3px">${esc(VEGEIER[e.cat] || "")}</div></td><td>${fmt(e.dist, 1)} m</td><td>${D.regulert ? "Etter reguleringsplanen" : e.setback ? e.setback + " m fra senterlinje (veglova § 29)" : "Ingen etter veglova"}</td></tr>`,
          )
          .join("")
      : '<tr><td colspan="4">Ingen vei registrert innen 70 m. Adkomst må avklares (privat vei eller vegrett).</td></tr>'
  }</table></div>\n    <p style="font-size:13px;color:var(--muted);margin-top:10px">${r ? ("K" === r.cat ? "Kommunal vei: avkjøringstillatelse fra kommunen." : "P" === r.cat ? "Privat vei: avklar vegrett og eventuelt veglag. Tinglyst rett til bruk bør foreligge." : "F" === r.cat ? "Fylkesvei: avkjøringstillatelse fra fylkeskommunen. Strengere krav til avkjørsel og byggegrense." : "Riks-/europavei: avkjøringstillatelse fra Statens vegvesen.") : ""}</p></section>\n\n  <section class="s"><h2><span class="n">08</span>Neste steg</h2><ol class="next">${nesteSteg()
    .map((e) => `<li>${e}</li>`)
    .join(
      "",
    )}</ol></section>\n\n  <section class="s"><h2><span class="n">09</span>Om analysen</h2><div class="panel"><table class="t">\n    <tr><td class="k">Sikre registerdata</td><td>Eiendomsgrenser og areal (matrikkelen), arealformål og planer (DiBK), faresoner (NVE), veikategori (NVDB), kulturminner og verneområder.</td></tr>\n    <tr><td class="k">Beregnet</td><td>Byggbart areal (4 m til nabogrense, byggegrenser i plan, faresoner), terrengfall og koter (laserdata, ±0,2 m), eksisterende bygg og høyder (OpenStreetMap justert mot laserdata, og bygg som bare finnes i laserdata), forslag til plassering med 8 m mellom boliger (TEK17 § 11-6), avstand til vei og felles vei du tegner.</td></tr>\n    <tr><td class="k">Antatt til du legger inn bestemmelsene</td><td>${D.bestem && D.bestem.length ? "Hentet fra bestemmelsene du la inn: " + esc(D.bestem.map((e) => e.label).join(", ")) + "." : "Utnyttelse og høyder når plandataene ikke har dem. Last opp planbestemmelsene under «Mulighet» for å få riktige tall."}</td></tr>\n    <tr><td class="k">Ikke med</td><td>Vann og avløp, private rettigheter og servitutter, støy utenfor plan, grunnundersøkelser. Avklares med kommunen og ved innmåling.</td></tr></table></div></section>\n\n  <section class="s"><h2><span class="n">10</span>Kilder</h2><div class="src">\n    <div>Eiendom: Kartverket, matrikkelen (eiendom-API)</div><div>Adresser og stedsnavn: Kartverket / Geonorge</div><div>Plan: DiBK, nasjonal arealplanbase (WMS)</div><div>Flom, skred, kvikkleire, kraftnett: NVE</div><div>Vei: Statens vegvesen, NVDB</div><div>Terreng: Kartverket, hoydedata.no (DTM/DOM)</div><div>Bygninger: OpenStreetMap-bidragsytere, justert og supplert med laserdata (hoydedata.no)</div><div>Kulturminner: Riksantikvaren</div><div>Naturvern: Miljødirektoratet</div><div>Radon og løsmasser: NGU</div>\n    ${
    Object.keys(D.err).length
      ? `<div class="err">Ikke hentet: ${esc(
          Object.entries(D.err)
            .map(([e, t]) => e + " (" + t + ")")
            .join(", "),
        )}</div>`
      : ""
  }</div></section>\n  </div></aside></div>`),
    ($("#bNew").onclick = () => {
      (view("landing"), ($("#q").value = ""), $("#q").focus());
    }),
    ($("#bPrint").onclick = async () => {
      PANE.cur && closeDet();
      if (NET.desk)
        try {
          await NET.desk.window.print();
        } catch (e) {
          toast("Kunne ikke åpne utskrift: " + e.message);
        }
      else
        try {
          window.print();
        } catch (e) {
          toast("Utskrift er ikke tilgjengelig her.");
        }
    }),
    ($("#pApply").onclick = () => {
      const e = (e) => num($(e).value);
      ((D.params = {
        bya: e("#pBya"),
        byaM2: e("#pByaM2"),
        byaMax: e("#pByaMax"),
        nabo: e("#pNabo") ?? 4,
        gesims: e("#pGes") ?? 8,
        mone: e("#pMone") ?? 9,
        minTomt: e("#pMin") ?? 600,
        nyeTomter: e("#pNy"),
        husAvst: e("#pHus") ?? 8,
        husVei: e("#pVei") ?? 0,
        garNabo: D.params.garNabo ?? 1,
        mua: e("#pMua"),
      }),
        saveStudy(),
        (D.bya.src = D.bestem && D.bestem.length ? "best" : "manuell"),
        D.params.byaM2
          ? ((D.bya.m2 = D.params.byaM2), (D.bya.pct = null))
          : ((D.bya.pct = D.params.bya), (D.bya.m2 = null)),
        compute());
      const t = window.scrollY,
        n = $("#bRes").innerHTML,
        r = $("#bText").value,
        a = $("#bText").style.display;
      (render(!0),
        window.scrollTo(0, t),
        ($("#bRes").innerHTML = n),
        ($("#bText").value = r),
        ($("#bText").style.display = a),
        toast("Beregnet på nytt"));
    }),
    ($("#bPaste").onclick = () => {
      const e = $("#bText");
      ((e.style.display = "none" === e.style.display ? "block" : "none"),
        e.focus());
    }),
    $("#bText").addEventListener(
      "input",
      debounce(() => {
        const e = $("#bText").value;
        e.length > 80 && applyBest(parseBest(e));
      }, 600),
    ),
    ($("#bFile").onchange = async (e) => {
      const t = e.target.files[0];
      if (t) {
        $("#bRes").innerHTML = "<p>Leser " + esc(t.name) + " …</p>";
        try {
          const e = /\.txt$/i.test(t.name) ? await t.text() : await pdfText(t);
          if (e.replace(/\s/g, "").length < 200)
            return void ($("#bRes").innerHTML =
              '<p class="err">PDF-en ser ut til å være skannet uten tekst. Lim inn teksten i stedet.</p>');
          applyBest(parseBest(e));
        } catch (e) {
          $("#bRes").innerHTML = '<p class="err">' + esc(e.message) + "</p>";
        }
      }
    }),
    ($("#bLink").onclick = async () => {
      try {
        (await navigator.clipboard.writeText(location.href),
          toast("Lenke kopiert"));
      } catch (e) {
        toast(location.href, 8e3);
      }
    }),
    renderTyp(),
    drawMap(e),
    wireTools(),
    renderLotSide(),
    renderTFTeaser(),
    paneize(),
    recentAdd(),
    mapHint());
}
function plotSlope() {
  if (D._ps) return D._ps;
  const e = P2(D.plot),
    t = e
      .flat(2)
      .reduce(
        (e, t) => [
          Math.min(e[0], t[0]),
          Math.min(e[1], t[1]),
          Math.max(e[2], t[0]),
          Math.max(e[3], t[1]),
        ],
        [1e9, 1e9, -1e9, -1e9],
      ),
    n = Math.max(1, (t[2] - t[0]) / 30);
  let r = 0,
    a = 0,
    s = 0,
    o = 0,
    i = 0,
    l = 0,
    d = 0,
    m = 0,
    c = 0;
  for (let p = t[0]; p <= t[2]; p += n)
    for (let g = t[1]; g <= t[3]; g += n)
      if (inPolys([p, g], e)) {
        const e = zAt(p, g);
        (r++,
          (a += p),
          (s += g),
          (o += e),
          (i += p * p),
          (l += g * g),
          (d += p * g),
          (m += p * e),
          (c += g * e));
      }
  if (r < 4) return (D._ps = { pct: 0, dir: "" });
  const p = a / r,
    g = s / r,
    f = o / r,
    u = i / r - p * p,
    h = l / r - g * g,
    k = d / r - p * g,
    b = m / r - p * f,
    y = c / r - g * f,
    v = u * h - k * k || 1e-9,
    $ = (b * h - y * k) / v,
    w = (u * y - k * b) / v,
    M = 100 * Math.hypot($, w),
    E = ((180 * Math.atan2(-$, -w)) / Math.PI + 360) % 360;
  return (D._ps = {
    pct: M,
    dir:
      M < 2
        ? "flatt"
        : [
            "nord",
            "nordøst",
            "øst",
            "sørøst",
            "sør",
            "sørvest",
            "vest",
            "nordvest",
          ][Math.round(E / 45) % 8],
    ang: E,
  });
}
function plotZ() {
  if (D._pz) return D._pz;
  let e = 1 / 0,
    t = -1 / 0;
  const n = P2(D.plot),
    r = n
      .flat(2)
      .reduce(
        (e, t) => [
          Math.min(e[0], t[0]),
          Math.min(e[1], t[1]),
          Math.max(e[2], t[0]),
          Math.max(e[3], t[1]),
        ],
        [1e9, 1e9, -1e9, -1e9],
      ),
    a = Math.max(1, (r[2] - r[0]) / 40);
  for (let s = r[0]; s <= r[2]; s += a)
    for (let o = r[1]; o <= r[3]; o += a)
      if (inPolys([s, o], n)) {
        const n = zAt(s, o);
        (n < e && (e = n), n > t && (t = n));
      }
  return (D._pz = { min: e, max: t });
}
function renderTyp() {
  $("#typ").innerHTML =
    D.typ
      .map(
        (e, t) =>
          `<div class="card ${0 === t && e.ok ? "pick" : ""}"><h3>${esc(e.t)}</h3><div class="big">${esc(e.v)}</div><p>${esc(e.d)}</p><p style="margin-top:8px">${e.ok ? '<span class="chip ok">Aktuelt</span>' : '<span class="chip warn">Må avklares</span>'}</p></div>`,
      )
      .join("") +
    `<div class="card"><h3>Forutsetninger</h3><p>Maks BYA: <b>${fmt(D.maxBYA)} m²</b> (${D.params.byaM2 ? fmt(D.params.byaM2) + " m²" : fmt(D.params.bya) + " % av " + fmt(D.area) + " m²"}${"antatt" === D.bya.src ? ", antatt" : ""})</p><p>Byggbart areal: <b>${fmt(D.bygA)} m²</b> etter ${fmt(D.params.nabo, 1)} m til nabogrense${D.cuts.length ? " og " + D.cuts.length + " andre begrensninger" : ""}</p><p>Høyder: gesims ${fmt(D.params.gesims, 1)} m, møne ${fmt(D.params.mone, 1)} m over gjennomsnittlig terreng</p>${D.prop && D.T ? `<p>Terreng under forslaget: kote ${fmt(D.prop.zmin, 1)}–${fmt(D.prop.zmax, 1)} (fall ${fmt(D.prop.zmax - D.prop.zmin, 1)} m)</p>` : ""}</div>`;
}
function row(e, t, n) {
  return `<tr><td class="k">${e}</td><td>${t}</td><td style="width:130px;text-align:right">${n}</td></tr>`;
}
const dchip = (e) =>
  0 === e
    ? '<span class="chip bad">På tomten</span>'
    : e < 20
      ? `<span class="chip warn">${fmt(e)} m unna</span>`
      : `<span class="chip mute">${fmt(e)} m unna</span>`;
function foringer() {
  const e = D.F;
  let t = "";
  Object.entries({ flom: "Flom", skred: "Skred", kvikk: "Kvikkleire" }).forEach(
    ([n, r]) => {
      const a = e.nve
        .filter((e) => e.kind === n)
        .sort((e, t) => e.dist - t.dist);
      t += row(
        r,
        a.length
          ? a
              .slice(0, 3)
              .map(
                (e) =>
                  esc(e.name) +
                  (e.layer ? " – " + esc(e.layer) : "") +
                  (e.areaIn > 0.5 ? ` (${fmt(e.areaIn)} m² av tomten)` : ""),
              )
              .join("<br>")
          : "Ingen registrert ved tomten",
        a.length
          ? dchip(a[0].dist)
          : '<span class="chip ok">Ikke berørt</span>',
      );
    },
  );
  const n = e.kultur.sort((e, t) => e.dist - t.dist);
  t += row(
    "Kulturminner",
    n.length
      ? n
          .slice(0, 4)
          .map((e) => esc(e.type) + (e.name ? ": " + esc(e.name) : ""))
          .join("<br>")
      : "Ingen registrert innen 60 m",
    n.length ? dchip(n[0].dist) : '<span class="chip ok">Ikke berørt</span>',
  );
  const r = e.vern.sort((e, t) => e.dist - t.dist);
  t += row(
    "Naturvern",
    r.length
      ? r
          .slice(0, 2)
          .map((e) => esc(e.name) + (e.txt ? " (" + esc(e.txt) + ")" : ""))
          .join("<br>")
      : "Ingen verneområder i nærheten",
    r.length ? dchip(r[0].dist) : '<span class="chip ok">Ikke berørt</span>',
  );
  {
    const n = e.los,
      r =
        n &&
        /hav|fjord|strand|marin|leir|torv|myr|fyllmasse|elve|bresjø/i.test(
          n.type,
        );
    t += row(
      "Grunnforhold (løsmasser)",
      n
        ? esc(n.type) +
            (n.def
              ? '<div style="font-size:12.5px;color:var(--muted)">' +
                esc(n.def) +
                "</div>"
              : "") +
            (r
              ? '<div style="font-size:12.5px;color:#8a5a12;margin-top:3px">Mulig leire eller bløte masser: regn med geoteknisk vurdering og påregnelig fundamenteringskostnad.</div>'
              : "")
        : "Ikke hentet",
      n
        ? r
          ? '<span class="chip warn">Geoteknikk</span>'
          : /fjell/i.test(n.type)
            ? '<span class="chip info">Fjell</span>'
            : '<span class="chip mute">Info</span>'
        : '<span class="chip mute">–</span>',
    );
  }
  t += row(
    "Radon",
    esc(e.radon || "Ikke hentet"),
    /høy/i.test(e.radon || "")
      ? '<span class="chip warn">Tiltak</span>'
      : '<span class="chip mute">Info</span>',
  );
  const a = e.env || {},
    s = e.osm || {},
    o = Math.min(a.power ?? 1 / 0, s.power ?? 1 / 0);
  t += row(
    "Kraftledning",
    isFinite(o) && o < 100
      ? `Nærmeste ca. ${fmt(o)} m fra tomten. Sjekk byggeforbudsbelte.`
      : "Ingen innen 100 m",
    isFinite(o) && o < 30
      ? '<span class="chip warn">Sjekk</span>'
      : '<span class="chip ok">OK</span>',
  );
  const i = s.coast;
  isFinite(i) &&
    i < 200 &&
    (t += row(
      "Strandsonen",
      `Ca. ${fmt(i)} m til sjø. Innenfor 100 m gjelder byggeforbud (pbl § 1-8) med mindre planen fastsetter byggegrense.`,
      i < 100
        ? '<span class="chip warn">100-metersbeltet</span>'
        : '<span class="chip mute">Info</span>',
    ));
  const l = Math.min(a.water ?? 1 / 0, s.water ?? 1 / 0);
  isFinite(l) &&
    l < 100 &&
    (t += row(
      "Vassdrag",
      `Ca. ${fmt(l)} m til elv/bekk/vann. Kommuneplanen har ofte byggeforbud langs vassdrag.`,
      l < 20
        ? '<span class="chip warn">Sjekk</span>'
        : '<span class="chip mute">Info</span>',
    ));
  const d = e.bygg.filter((e) => e.on);
  return (
    (t += row(
      "Eksisterende bygg på tomten",
      d.length
        ? d.length +
            " bygg, til sammen ca. " +
            fmt(d.reduce((e, t) => e + t.area, 0)) +
            " m² BYA (" +
            ("laser" === e.byggSrc ? "laserdata" : "OpenStreetMap") +
            ")"
        : "Ingen registrert",
      d.length
        ? '<span class="chip info">Med i BYA</span>'
        : '<span class="chip mute">–</span>',
    )),
    t
  );
}
function nesteSteg() {
  const e = [];
  (e.push(
    "Les planbestemmelsene for " +
      esc(D.mainPlan ? D.mainPlan.name : "området") +
      " i kommunens planinnsyn, og kontroller utnyttelse, høyder, takform og byggegrenser.",
  ),
    D.F.nve.some((e) => 0 === e.dist) &&
      e.push(
        "Bestill vurdering av naturfare (flom/skred) fra fagkyndig, jf. TEK17 kap. 7.",
      ),
    "lnf" === D.cat &&
      e.push(
        "Avklar mulighet for dispensasjon med kommunen før videre prosjektering.",
      ));
  const t = adkomst();
  return (
    t &&
      "K" !== t.cat &&
      e.push(
        "P" === t.cat
          ? "Dokumenter vegrett over privat vei."
          : "Søk avkjøringstillatelse fra vegeier.",
      ),
    e.push(
      "Bestill situasjonskart og naboliste fra kommunen, og mål inn terreng.",
    ),
    e.push("Book forhåndskonferanse med kommunen med skisse og denne studien."),
    e
  );
}
async function pdfText(e) {
  window.pdfjsLib ||
    (await new Promise((e, t) => {
      const n = document.createElement("script");
      ((n.src =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"),
        (n.onload = e),
        (n.onerror = () => t(new Error("Kunne ikke laste PDF-leser"))),
        document.head.appendChild(n));
    }),
    (pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"));
  const t = await pdfjsLib.getDocument({
    data: new Uint8Array(await e.arrayBuffer()),
  }).promise;
  let n = "";
  for (let e = 1; e <= Math.min(t.numPages, 40); e++) {
    const r = await t.getPage(e);
    n +=
      (await r.getTextContent()).items
        .map((e) => e.str + (e.hasEOL ? "\n" : " "))
        .join("") + "\n";
  }
  return n;
}
function parseBest(e) {
  const t = e.replace(/\u00ad/g, "").replace(/[ \t]+/g, " "),
    n = [],
    r = (e) => parseFloat(String(e).replace(",", ".")),
    a = (e) =>
      t
        .slice(
          Math.max(0, e.index - 60),
          Math.min(t.length, e.index + e[0].length + 60),
        )
        .replace(/\s+/g, " ")
        .trim(),
    s = (e, r, s, o) => {
      for (const i of s) {
        const s = i.exec(t);
        if (s) {
          const t = o(s);
          if (null != t && isFinite(t))
            return void n.push({ key: e, label: r, v: t, q: a(s) });
        }
      }
    };
  return (
    s(
      "bya",
      "BYA %",
      [
        /%\s*-?\s*BYA\s*(?:=|:|på|er|inntil|maks\.?|maksimalt|skal\s+ikke\s+overstige)?\s*(\d{1,2}(?:[.,]\d)?)\s*%/i,
        /BYA\s*(?:=|:|på|er|inntil|maks\.?|maksimalt|skal\s+ikke\s+overstige|ikke\s+overstige)?\s*(\d{1,2}(?:[.,]\d)?)\s*%/i,
        /(\d{1,2}(?:[.,]\d)?)\s*%\s*-?\s*BYA/i,
        /bebygd\s+areal[^.%]{0,60}?(\d{1,2}(?:[.,]\d)?)\s*%/i,
        /grad\s+av\s+utnytting[^.%]{0,50}?(\d{1,2}(?:[.,]\d)?)\s*%/i,
      ],
      (e) => r(e[1]),
    ),
    s(
      "byaM2",
      "Maks BYA m²",
      [
        /BYA\s*(?:=|:|på|er|inntil|maks\.?|maksimalt)?\s*(\d{2,4})\s*m(?:2|²)/i,
        /bebygd\s+areal[^.]{0,60}?(\d{2,4})\s*m(?:2|²)/i,
      ],
      (e) => r(e[1]),
    ),
    s(
      "gesims",
      "Maks gesims (m)",
      [/gesimsh\w*[^.\d]{0,70}?(\d{1,2}(?:[.,]\d{1,2})?)\s*m(?![²2])/i],
      (e) => r(e[1]),
    ),
    s(
      "mone",
      "Maks møne (m)",
      [
        /møneh\w*[^.\d]{0,70}?(\d{1,2}(?:[.,]\d{1,2})?)\s*m(?![²2])/i,
        /(?:maks(?:imal)?|total)\s*høyde[^.\d]{0,40}?(\d{1,2}(?:[.,]\d{1,2})?)\s*m(?![²2])/i,
      ],
      (e) => r(e[1]),
    ),
    s(
      "tak",
      "Takvinkel",
      [
        /takvinkel\w*[^.\d]{0,40}?(\d{1,2})\s*°?\s*(?:og|-|–|til)\s*(\d{1,2})\s*(?:°|grader)/i,
        /takvinkel\w*[^.\d]{0,40}?(\d{1,2})\s*(?:°|grader)/i,
      ],
      (e) => (e[2] ? 100 * r(e[1]) + r(e[2]) : r(e[1])),
    ),
    s(
      "nabo",
      "Avstand nabogrense (m)",
      [
        /(\d(?:[.,]\d)?)\s*m(?:eter)?\s+(?:fra|til|mot)\s+(?:tilgrensende\s+)?(?:nabo|eiendoms|tomte)grense/i,
        /(?:nabo|eiendoms|tomte)grense[^.\d]{0,40}?(\d(?:[.,]\d)?)\s*m(?:eter)?/i,
      ],
      (e) => r(e[1]),
    ),
    s(
      "minTomt",
      "Min. tomt (m²)",
      [
        /(?:minste|min\.?)\s*tomte?(?:størrelse|areal)?[^.\d]{0,40}?(\d{3,4})\s*m(?:2|²)/i,
        /tomtestørrelse[^.\d]{0,40}?(\d{3,4})\s*m(?:2|²)/i,
      ],
      (e) => r(e[1]),
    ),
    s(
      "mua",
      "Uteoppholdsareal (m² per boenhet)",
      [
        /(?:MUA|uteopph\w*\s*areal|uteareal)[^.\d]{0,80}?(\d{2,4})\s*m(?:2|²)/i,
        /(\d{2,4})\s*m(?:2|²)\s*(?:MUA|uteopph\w*)/i,
      ],
      (e) => r(e[1]),
    ),
    s(
      "husVei",
      "Avstand til vei (m)",
      [
        /(\d{1,2}(?:[.,]\d)?)\s*m(?:eter)?\s+(?:fra|til|mot)\s+(?:formålsgrense\s+(?:for|til)\s+)?(?:privat\s+|felles\s+|regulert\s+)?(?:vei|veg|kjøreveg|kjørevei|adkomstvei|adkomstveg)/i,
      ],
      (e) => r(e[1]),
    ),
    s(
      "etg",
      "Etasjer",
      [/(?:maks(?:imalt)?|inntil|høyst)\s*(\d)\s*(?:etasjer|etg)/i],
      (e) => r(e[1]),
    ),
    n
  );
}
function applyBest(e) {
  const e2 = e,
    t = {
      bya: "#pBya",
      byaM2: "#pByaM2",
      gesims: "#pGes",
      mone: "#pMone",
      nabo: "#pNabo",
      minTomt: "#pMin",
      mua: "#pMua",
      husVei: "#pVei",
    },
    n = $("#bRes");
  e.length
    ? (e.forEach((e) => {
        t[e.key] &&
          (($(t[e.key]).value = e.v),
          "bya" === e.key && ($("#pByaM2").value = ""),
          "byaM2" === e.key &&
            (e2.some((x) => "bya" === x.key)
              ? (($("#pByaMax").value = e.v), ($("#pByaM2").value = ""))
              : ($("#pBya").value = "")));
      }),
      (n.innerHTML =
        '<table class="t">' +
        e
          .map(
            (e) =>
              `<tr><td class="k">${esc(e.label)}</td><td><b>${"tak" === e.key && e.v > 100 ? Math.floor(e.v / 100) + "–" + (e.v % 100) + "°" : "tak" === e.key ? e.v + "°" : fmt(e.v, e.v % 1 ? 1 : 0)}</b><div style="font-size:12px;color:var(--muted)">«…${esc(e.q)}…»</div></td></tr>`,
          )
          .join("") +
        '</table><p style="font-size:12.5px;color:var(--muted)">Kontroller verdiene mot teksten. Feltene over er fylt inn og beregningen er oppdatert.</p>'),
      (D.bestem = e),
      $("#pApply").click())
    : (n.innerHTML =
        '<p class="err">Fant ingen tall verktøyet kjenner igjen. Sjekk at PDF-en har tekst (ikke skannet), eller lim inn teksten.</p>');
}
let VB = null,
  VB0 = null;
function drawMap(e) {
  const t = $("#map"),
    n = D.T,
    r = (Math.min(D.R, 140), P2(D.plot).flat(2)),
    a = [
      Math.min(...r.map((e) => e[0])),
      Math.min(...r.map((e) => e[1])),
      Math.max(...r.map((e) => e[0])),
      Math.max(...r.map((e) => e[1])),
    ],
    s = Math.max(25, 0.35 * Math.max(a[2] - a[0], a[3] - a[1]));
  ((VB0 = [a[0] - s, -(a[3] + s), a[2] - a[0] + 2 * s, a[3] - a[1] + 2 * s]),
    (e && VB) || (VB = VB0.slice()));
  const o = Math.max(VB0[2], VB0[3]) / 100,
    i = (e) =>
      P2(e)
        .map((e) =>
          e
            .map(
              (e) =>
                "M" +
                e
                  .map((e) => e[0].toFixed(2) + " " + (-e[1]).toFixed(2))
                  .join("L") +
                "Z",
            )
            .join(""),
        )
        .join(""),
    l = (e) =>
      lineParts(e)
        .map(
          (e) =>
            "M" +
            e
              .map(L)
              .map((e) => e[0].toFixed(2) + " " + (-e[1]).toFixed(2))
              .join("L"),
        )
        .join("");
  let d = `<defs><pattern id="hz" width="${2.2 * o}" height="${2.2 * o}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${2.2 * o}" stroke="#b5362c" stroke-width="${0.35 * o}" opacity=".7"/></pattern>\n    <pattern id="fl" width="${2 * o}" height="${2 * o}" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="${2 * o}" stroke="#2b6cb0" stroke-width="${0.35 * o}" opacity=".7"/></pattern>\n    <pattern id="by" width="${1.6 * o}" height="${1.6 * o}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${1.6 * o}" stroke="#2f7a4f" stroke-width="${0.22 * o}" opacity=".6"/></pattern>\n    <pattern id="lekPat" width="${2.4 * o}" height="${2.4 * o}" patternUnits="userSpaceOnUse"><circle cx="${1.2 * o}" cy="${1.2 * o}" r="${0.35 * o}" fill="#2f7a4f" opacity=".55"/></pattern></defs>`;
  const rm = !!D.roadMode;
  n &&
    ((d += `<image id="bgimg" href="${D._hs || (D._hs = hillshade())}" x="${n.x0}" y="${-n.y1}" width="${n.W * n.res}" height="${n.H * n.res}" opacity=".55" preserveAspectRatio="none"/>`),
    rm || (d += `<g id="cont">${contours(o)}</g>`));
  // i veimodus vises bare plankartet (bakgrunn), tomtegrensen og veiene
  const m = rm ? [] : [...D.F.kpformal.map((e) => ({ ...e, kp: 1 })), ...D.F.formal];
  if (
    (m.forEach((e, t) => {
      d += `<path d="${i(e.geom)}" fill="${CATCOL[e.cat]}" fill-opacity="${e.kp && D.F.formal.length ? 0.25 : 0.55}" stroke="#8d877b" stroke-width="${0.12 * o}" data-i="f${t}"/>`;
    }),
    (D._fls = m),
    D.F.teiger.forEach((e, t) => {
      e.own ||
        rm ||
        (d += `<path d="${i(e.g)}" fill="none" stroke="#3a3a3a" stroke-width="${0.13 * o}" stroke-opacity=".7" data-i="t${t}" style="pointer-events:stroke"/>`);
    }),
    D.F.nve.forEach((e, t) => {
      e.geom &&
        !rm &&
        (d += `<path d="${i(e.geom)}" fill="url(#${"flom" === e.kind ? "fl" : "hz"})" fill-opacity="${/aktsomhet/i.test(e.name) ? 0.18 : 0.8}" stroke="${"flom" === e.kind ? "#2b6cb0" : "#b5362c"}" stroke-opacity="${/aktsomhet/i.test(e.name) ? 0.35 : 0.9}" stroke-width="${0.15 * o}" stroke-dasharray="${o} ${0.6 * o}" data-i="h${t}"/>`);
    }),
    D.F.soner.forEach((e, t) => {
      e.areaIn > 0.5 &&
        !rm &&
        (d += `<path d="${i(e.geom)}" fill="none" stroke="#7a4fa0" stroke-width="${0.18 * o}" stroke-dasharray="${0.8 * o} ${0.5 * o}" data-i="z${t}"/>`);
    }),
    D.F.kultur.forEach((e, t) => {
      if (rm) return;
      if (/Polygon/.test(e.geom.geometry.type))
        d += `<path d="${i(e.geom)}" fill="#7a4fa0" fill-opacity=".18" stroke="#7a4fa0" stroke-width="${0.15 * o}" data-i="k${t}"/>`;
      else {
        const n = L(e.geom.geometry.coordinates);
        d += `<circle cx="${n[0]}" cy="${-n[1]}" r="${0.9 * o}" fill="#c2a5cf" stroke="#7a4fa0" stroke-width="${0.2 * o}" data-i="k${t}"/>`;
      }
    }),
    D.F.lines.forEach((e, t) => {
      if (rm) return;
      const n = /^(1211|1212)$/.test(e.code);
      d += `<path d="${l(e.geom)}" fill="none" stroke="${n ? "#b5362c" : "#555"}" stroke-width="${(n ? 0.3 : 0.15) * o}" stroke-dasharray="${n ? `${1.4 * o} ${0.5 * o} ${0.3 * o} ${0.5 * o}` : `${0.6 * o} ${0.6 * o}`}" data-i="l${t}" style="pointer-events:stroke"/>`;
    }),
    D.F.roads.forEach((e, t) => {
      const n = VEGCOL[e.cat] || "#555";
      if (
        ((d += `<path d="${l(e.geom)}" fill="none" stroke="#fff" stroke-width="${1.6 * o}" stroke-linecap="round" stroke-linejoin="round"/><path d="${l(e.geom)}" fill="none" stroke="${n}" stroke-width="${0.6 * o}" stroke-linecap="round" stroke-linejoin="round" data-i="r${t}" style="pointer-events:stroke"/>`),
        e.setback > 0 && !rm)
      ) {
        const t = Geo.buffer(e.geom, e.setback);
        t &&
          (d += `<path d="${i(Geo.inter(t, Geo.buffer(D.plot, 30)) || t)}" fill="none" stroke="${n}" stroke-width="${0.15 * o}" stroke-dasharray="${0.5 * o} ${0.5 * o}"/>`);
      }
    }),
    D.F.bygg.forEach((e, t) => {
      rm ||
        (d += `<path d="${i(e.g)}" fill="${e.on ? "#6b6b6b" : "#9a968e"}" ${e.unconf ? `fill-opacity=".35" stroke-dasharray="${0.5 * o} ${0.4 * o}"` : ""} stroke="#333" stroke-width="${0.12 * o}" data-i="b${t}"/>`);
    }),
    D.byg &&
      D.layers.byg &&
      !rm &&
      (d += `<path d="${i(D.byg)}" fill="#2f7a4f" fill-opacity=".28" stroke="none" fill-rule="evenodd"/><path d="${i(D.byg)}" fill="url(#by)" stroke="#1f6b3f" stroke-width="${0.3 * o}" stroke-dasharray="${0.9 * o} ${0.45 * o}" fill-rule="evenodd" data-i="byg"/>`),
    (d += `<path d="${i(D.plot)}" fill="none" stroke="#b5362c" stroke-width="${0.45 * o}" data-i="plot" style="pointer-events:stroke"/>`),

    D.byg && D.layers.byg && !D.lots && !rm && (() => {
      try {
        const pt = L(labelPt(D.byg));
        d += `<text x="${pt[0]}" y="${-pt[1] + (D.prop && D.showHouse ? 4 * o : 0)}" font-size="${1.7 * o}" text-anchor="middle" font-weight="700" fill="#1f6b3f" stroke="#fff" stroke-width="${0.5 * o}" paint-order="stroke" style="pointer-events:none">Byggbart ${fmt(D.bygA)} m²</text>`;
      } catch (e) {}
    })(),
    D.prop && D.showHouse && !D.lots && !rm)
  ) {
    const e = D.prop.rc;
    ((d += `<g id="propL"><path d="M${e.map((e) => e[0] + " " + -e[1]).join("L")}Z" fill="#e8964a" fill-opacity=".92" stroke="#8a4a10" stroke-width="${0.2 * o}" data-h="-1" style="cursor:move"/></g>`),
      D.prop.dims.forEach((e) => {
        const t = (e.a[0] + e.b[0]) / 2,
          n = -(e.a[1] + e.b[1]) / 2;
        d += `<line x1="${e.a[0]}" y1="${-e.a[1]}" x2="${e.b[0]}" y2="${-e.b[1]}" stroke="#16181a" stroke-width="${0.1 * o}"/><circle cx="${e.b[0]}" cy="${-e.b[1]}" r="${0.25 * o}" fill="#16181a"/>\n      <text x="${t}" y="${n}" font-size="${1.5 * o}" text-anchor="middle" dominant-baseline="middle" fill="#16181a" stroke="#fff" stroke-width="${0.35 * o}" paint-order="stroke" style="pointer-events:none">${fmt(e.d, 1)} m</text>`;
      }));
    const t = D.prop.c;
    d += `<text x="${t[0]}" y="${-t[1]}" font-size="${1.5 * o}" text-anchor="middle" dominant-baseline="middle" fill="#4a2508" style="pointer-events:none">${fmt(D.prop.w, 1)}×${fmt(D.prop.d, 1)}</text>`;
  }
  (D.F.roads.forEach((e) => {
    const t = [];
    e.geom.geometry.coordinates.forEach((e) => {
      const n = e.map(L);
      for (let e = 1; e < n.length; e++) {
        const r = n[e - 1],
          a = n[e],
          s = Math.max(1, Math.ceil(Math.hypot(a[0] - r[0], a[1] - r[1]) / 3));
        for (let e = 0; e < s; e++)
          t.push([
            r[0] + ((a[0] - r[0]) * e) / s,
            r[1] + ((a[1] - r[1]) * e) / s,
          ]);
      }
    });
    const n = t.filter(
      (e) =>
        e[0] > VB0[0] &&
        e[0] < VB0[0] + VB0[2] &&
        -e[1] > VB0[1] &&
        -e[1] < VB0[1] + VB0[3],
    );
    if (!n.length) return;
    const r = n[Math.floor(n.length / 2)];
    d += `<text x="${r[0]}" y="${-r[1] - 1.4 * o}" font-size="${1.45 * o}" text-anchor="middle" fill="${VEGCOL[e.cat] || "#555"}" stroke="#fff" stroke-width="${0.4 * o}" paint-order="stroke" font-weight="600" style="pointer-events:none">${esc((e.name ? e.name + " · " : "") + ("K" === e.cat ? "kommunal" : "P" === e.cat ? "privat" : roadRef(e)))}</text>`;
  }),
    D.F.teiger.forEach((e) => {
      if (!e.own && !rm)
        try {
          const t = L(turf.pointOnFeature(e.g).geometry.coordinates);
          d += `<text x="${t[0]}" y="${-t[1]}" font-size="${1.15 * o}" text-anchor="middle" fill="#555" style="pointer-events:none">${esc(e.id)}</text>`;
        } catch (e) {}
    }),
    (() => {
      let pm = "";
      d = d.replace(/<g id="propL">[\s\S]*?<\/g>/, (x) => ((pm = x), ""));
      d += `<g id="veiL">${roadsSVG()}</g><g id="lotsL">${rm ? "" : lotsSVG(o)}</g>${pm}`;
    })(),
    (d += `<g id="selL">${rm ? "" : selSVG(hScale())}</g><g id="drawL"></g><g id="ovl"></g>`),
    (t.innerHTML = d),
    applyBg(),
    mapHint(),
    t.setAttribute("viewBox", VB.join(" ")),
    t.setAttribute("preserveAspectRatio", "xMidYMid meet"),
    overlay(),
    legend(),
    t._wired || wireMap(t),
    renderRoadBar());
}
function overlay() {
  const e = $("#ovl");
  if (!e) return;
  const t = VB[2] / 100,
    n = VB[0] + VB[2] - 6 * t,
    r = VB[1] + 7 * t,
    a = [5, 10, 20, 25, 50, 100, 200].find((e) => e > 0.15 * VB[2]) || 10,
    s = VB[0] + 3 * t,
    o = VB[1] + VB[3] - 4 * t,
    i = L(D.c),
    l = L([D.c[0], D.c[1] + 0.001]),
    d = (180 * Math.atan2(l[0] - i[0], l[1] - i[1])) / Math.PI;
  e.innerHTML = `<g transform="translate(${n},${r}) rotate(${d.toFixed(2)})"><path d="M0 ${-3.2 * t} L${1.2 * t} ${1.2 * t} L0 ${0.4 * t} L${-1.2 * t} ${1.2 * t}Z" fill="#16181a"/><text y="${-3.8 * t}" font-size="${1.6 * t}" text-anchor="middle" font-weight="700">N</text></g>\n  <g transform="translate(${s},${o})"><rect width="${a}" height="${0.5 * t}" fill="#16181a"/><rect width="${a / 2}" height="${0.5 * t}" fill="#fff" stroke="#16181a" stroke-width="${0.08 * t}"/><text y="${-0.6 * t}" font-size="${1.3 * t}">0</text><text x="${a}" y="${-0.6 * t}" font-size="${1.3 * t}" text-anchor="end">${a} m</text></g>`;
}
function wireMap(e) {
  e._wired = 1;
  let t = null,
    pinch = null;
  const ptrs = new Map(),
    n = () => {
      (e.setAttribute("viewBox", VB.join(" ")), overlay());
    },
    // skjermpunkt -> kartkoordinat (svg, y ned) for en gitt viewBox
    toW = (cx, cy, vb) => {
      const b = e.getBoundingClientRect(),
        s = Math.max(vb[2] / b.width, vb[3] / b.height);
      return [vb[0] - (b.width * s - vb[2]) / 2 + (cx - b.left) * s, vb[1] - (b.height * s - vb[3]) / 2 + (cy - b.top) * s];
    },
    clampW = (w) => Math.max(15, Math.min(4 * VB0[2], w)),
    r = (f, x, y) => {
      const a = clampW(VB[2] * f),
        s = a / VB[2];
      ((VB = [x - (x - VB[0]) * s, y - (y - VB[1]) * s, a, VB[3] * s]), n(), rescaleHandles());
    },
    two = () => {
      const [a, b] = [...ptrs.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    },
    endEdit = () => {
      if (!t) return;
      t.draw && drawStroke(null);
      t.ed && t.ed.moved && editUp(t.ed);
      t = null;
    };
  e.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const [x, y] = toW(ev.clientX, ev.clientY, VB);
      r(ev.deltaY > 0 ? 1.15 : 1 / 1.15, x, y);
    },
    { passive: !1 },
  );
  e.addEventListener("contextmenu", (ev) => D.roadMode && ev.preventDefault());
  e.addEventListener("pointerdown", (ev) => {
    ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    try {
      e.setPointerCapture(ev.pointerId);
    } catch (err) {}
    if (ptrs.size >= 2) {
      // to fingre: zoom og flytt, avbryt tegning/redigering
      endEdit();
      const q = two();
      pinch = { d0: q.d, m0: toW(q.mx, q.my, VB), vb0: VB.slice() };
      return;
    }
    const tg = ev.target.closest ? ev.target : null;
    if (D.roadMode && 0 === ev.button && !ev.shiftKey) {
      ev.preventDefault();
      const rv = tg && tg.closest("[data-rv]");
      if (rv) {
        const [ri, vi] = rv.getAttribute("data-rv").split(",").map(Number);
        D.roadU = D.roadU || [];
        D.roadU.push(JSON.stringify(myRoads()));
        t = { rv: [ri, vi], moved: !1 };
        return;
      }
      const hit = tg && tg.closest("[data-road]");
      t = { draw: [svgPt(ev)], x: ev.clientX, y: ev.clientY, hit: hit ? +hit.getAttribute("data-road") : null, moved: !1 };
      return;
    }
    if (!D.roadMode && TFW.open && 0 === ev.button) {
      const rpk = tg && tg.closest("[data-rpick]");
      if (rpk && !(tg && tg.closest("[data-rv]"))) {
        const i = +rpk.getAttribute("data-rpick");
        D.roadPick !== i && ((D.roadPick = i), (D.cutSel = null), drawRoads(), drawLots());
        t = { pick: !0, moved: !1, x: ev.clientX, y: ev.clientY, vb: VB.slice() };
        return;
      }
      const rv = tg && tg.closest("[data-rv]");
      if (rv) {
        ev.preventDefault();
        const [ri, vi] = rv.getAttribute("data-rv").split(",").map(Number),
          p0 = myRoads()[ri].pts[vi],
          // alle veipunkter i samme kryss flyttes sammen
          grp = [];
        myRoads().forEach((r, a) => r.pts.forEach((q, b) => Math.hypot(q[0] - p0[0], q[1] - p0[1]) < 0.3 && grp.push([a, b])));
        // punkt midt på en annen vei (T-kryss): det glir langs den veien
        let host = null;
        myRoads().forEach((r, a) => {
          if (host || grp.some((g) => g[0] === a)) return;
          for (let k = 1; k < r.pts.length; k++) {
            const A = r.pts[k - 1], B = r.pts[k], dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1,
              u = ((p0[0] - A[0]) * dx + (p0[1] - A[1]) * dy) / l2;
            if (u > 0 && u < 1 && Math.hypot(A[0] + u * dx - p0[0], A[1] + u * dy - p0[1]) < 0.5) return void (host = [A, B]);
          }
        });
        D.roadU = D.roadU || [];
        D.roadU.push(JSON.stringify(myRoads()));
        t = { rv: [ri, vi], grp, host, moved: !1, tf: !0 };
        return;
      }
    }
    const ed = D.roadMode ? null : editDown(ev);
    t = ed ? { ed, moved: !0 } : { x: ev.clientX, y: ev.clientY, vb: VB.slice(), moved: !1 };
    ed && ev.preventDefault();
  });
  e.addEventListener("pointermove", (ev) => {
    if (ptrs.has(ev.pointerId)) ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && ptrs.size >= 2) {
      const q = two(),
        w = clampW((pinch.vb0[2] * pinch.d0) / q.d),
        s = w / pinch.vb0[2],
        vb = [0, 0, w, pinch.vb0[3] * s],
        p0 = toW(q.mx, q.my, vb);
      VB = [pinch.m0[0] - p0[0], pinch.m0[1] - p0[1], vb[2], vb[3]];
      n();
      rescaleHandles();
      return;
    }
    if (!t) return;
    if (t.ed) return void editMove(ev, t.ed);
    if (t.rv) {
      let p = svgPt(ev);
      const rs = myRoads().map((r) => ({ ...r, pts: r.pts.map((q) => q.slice()) }));
      if (t.host) {
        const [A, B] = t.host, dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1,
          u = Math.max(0.02, Math.min(0.98, ((p[0] - A[0]) * dx + (p[1] - A[1]) * dy) / l2));
        p = [A[0] + u * dx, A[1] + u * dy];
      }
      (t.grp || [t.rv]).forEach(([a, b]) => (rs[a].pts[b] = p.slice()));
      D.roads = rs;
      t.moved = !0;
      drawRoads();
      return;
    }
    if (t.draw) {
      const p = svgPt(ev),
        last = t.draw[t.draw.length - 1],
        mv = Math.abs(ev.clientX - t.x) + Math.abs(ev.clientY - t.y);
      if (mv > 6) t.moved = !0;
      t.moved && Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.12 * hScale() && (t.draw.push(p), drawStroke(t.draw));
      return;
    }
    const a = e.getBoundingClientRect(),
      s = Math.max(VB[2] / a.width, VB[3] / a.height),
      o = (ev.clientX - t.x) * s,
      i = (ev.clientY - t.y) * s;
    (Math.abs(o) + Math.abs(i) > 3 * s && (t.moved = !0), (VB = [t.vb[0] - o, t.vb[1] - i, VB[2], VB[3]]), n());
  });
  const up = (ev, cancel) => {
    ptrs.delete(ev.pointerId);
    if (pinch) {
      ptrs.size < 2 && (pinch = null);
      t = null;
      return;
    }
    const st = t;
    t = null;
    if (!st) return;
    if (st.rv && st.tf) {
      if (!st.moved) return void (D.roadU && D.roadU.pop());
      const ri = st.rv[0], r = myRoads()[ri];
      0 === st.rv[1] && (r.pts[0] = roadSnap(r.pts[0], ri));
      // redigerte veier er brukerens egne – de byttes ikke ut av nye forslag
      D.roads = myRoads().map((q) => ({ ...q, auto: !1 }));
      D.tfSel = -1;
      makeLots(!0);
      tfRefresh();
      return;
    }
    if (st.rv) {
      if (st.moved) {
        const ri = st.rv[0],
          r = myRoads()[ri],
          last = r.pts.length - 1;
        (0 === st.rv[1] || st.rv[1] === last) && (r.pts[st.rv[1]] = roadSnap(r.pts[st.rv[1]], ri));
        drawRoads();
        renderRoadBar();
      } else D.roadU && D.roadU.pop();
      return;
    }
    if (st.draw) {
      drawStroke(null);
      if (cancel) return;
      if (st.moved && st.draw.length > 1) finishStroke(st.draw);
      else ((D.roadSel = null != st.hit ? st.hit : null), drawRoads(), renderRoadBar());
      return;
    }
    if (st.ed) return void (st.ed.moved ? editUp(st.ed) : 0);
    if (st.pick) return;
    if (!st.moved && !cancel) {
      const el = document.elementFromPoint(ev.clientX, ev.clientY),
        hit = el && el.closest("[data-i]");
      // klikk et annet sted: skjul symbolene igjen
      (null != D.cutSel || null != D.roadPick) && ((D.cutSel = null), (D.roadPick = null), drawLots(), drawRoads());
      D.sel && ((D.sel = null), drawSel());
      info(hit ? hit.getAttribute("data-i") : null, ev);
    }
  };
  e.addEventListener("pointerup", (ev) => up(ev, !1));
  e.addEventListener("pointercancel", (ev) => up(ev, !0));
  ($("#zIn").onclick = () => r(1 / 1.4, VB[0] + VB[2] / 2, VB[1] + VB[3] / 2)),
    ($("#zOut").onclick = () => r(1.4, VB[0] + VB[2] / 2, VB[1] + VB[3] / 2)),
    ($("#zRes").onclick = () => {
      ((VB = VB0.slice()), n(), rescaleHandles());
    });
}
function info(e, t) {
  const n = $("#info"),
    r = D.F;
  let a = "";
  if (!e)
    return void (n.innerHTML =
      '<span style="color:var(--muted)">Ingenting her. Klikk på tomt, formål, vei, bygg eller faresone.</span>');
  const s = e[0],
    o = +e.slice(1);
  if ("L" === s && D.lots) {
    const l = D.lots[o];
    if (!l) return;
    return void ((n.innerHTML = `<b style="color:${l.col}">${l.name}${l.main ? " – hovedteig" : ""}</b>${fmt(l.area)} m² · ${fmt(l.fA)} m² i byggeformål<br>Maks BYA ${fmt(l.maxBYA)} m² · byggbart ${fmt(l.bygA)} m²<br>${l.checks.map((c) => `<span class="chip ${c[0]}" style="margin:4px 4px 0 0">${esc(c[1])}</span>`).join("")}${l.main ? "" : `<div style="margin-top:8px"><button class="btn" id="setMain">Gjør til hovedteig</button></div>`}`),
      $("#setMain") &&
        ($("#setMain").onclick = () => {
          ((D.lotMain = o), makeLots(!1), lotsChanged(!0), info("L" + o));
        }));
  }
  if ("plot" === e)
    a = `<b>Tomten ${D.p.gnr}/${D.p.bnr}</b>${fmt(D.area)} m²<br>${esc(D.p.adresse || "")}`;
  else if ("byg" === e)
    a = `<b>Byggbart areal</b>${fmt(D.bygA)} m² i ${esc(D.main ? D.main.name.toLowerCase() : "byggeformål")}, minst ${fmt(D.params.nabo, 1)} m fra nabogrense${D.cuts.length ? ", minus:<br>" + D.cuts.map((e) => "· " + esc(e.what)).join("<br>") : ""}${D.lnfA > 20 ? `<br><span style="color:var(--muted)">LNF/annet formål (${fmt(D.lnfA)} m²) er holdt utenfor.</span>` : ""}${(D.warn || []).length ? "<br>Krever dokumentasjon: " + esc([...new Set(D.warn.map((e) => e.what))].join(", ")) : ""}`;
  else if ("prop" === e)
    a = `<b>Forslag til nybygg</b>${fmt(D.prop.w, 1)} × ${fmt(D.prop.d, 1)} m = ${fmt(D.prop.area)} m² fotavtrykk<br>Avstand til grenser: ${D.prop.dims.map((e) => fmt(e.d, 1) + " m").join(", ")}${D.prop.over ? "<br>Forutsetter riving av eksisterende bygg." : D.F.bygg.some((e) => e.on) ? "<br>Plassert med min. 4 m til eksisterende bygg." : ""}`;
  else if ("f" === s) {
    const e = D._fls[o];
    a = `<b>${esc(e.name)}</b>${e.kp ? "Kommuneplan" : "Reguleringsplan"}${e.felt ? " · felt " + esc(e.felt) : ""}${e.eier ? "<br>Eierform: " + esc(e.eier) : ""}${null != e.utn ? "<br>Utnyttelse: " + esc(e.utn) + " " + esc(e.utnType || "") : ""}${e.beskr ? '<br><span style="color:var(--muted)">' + esc(e.beskr) + "</span>" : ""}`;
  } else if ("t" === s) {
    const e = r.teiger[o];
    a = `<b>Naboeiendom ${esc(e.id)}</b>${fmt(Geo.area(e.g))} m²`;
  } else if ("h" === s) {
    const e = r.nve[o];
    a = `<b>${esc(e.name)}</b>${esc(e.layer || "")}<br>${0 === e.dist ? "Berører " + fmt(e.areaIn) + " m² av tomten" : fmt(e.dist) + " m fra tomten"}`;
  } else if ("z" === s) {
    const e = r.soner[o];
    a = `<b>${esc(e.name)}</b>${esc(e.sonenavn || e.beskr || "")}<br>${fmt(100 * e.share)} % av tomten`;
  } else if ("k" === s) {
    const e = r.kultur[o];
    a = `<b>${esc(e.type)}</b>${esc(e.name)}<br>${esc(e.vern)}${e.link && /^https:/.test(e.link) ? `<br><a href="${esc(e.link)}">Kulturminnesøk</a>` : ""}`;
  } else if ("l" === s) {
    const e = r.lines[o];
    a = `<b>${"1211" === e.code ? "Byggegrense" : "Juridisk linje"} (${esc(e.code)})</b>Fra ${"rp" === e.kind ? "reguleringsplanen" : "kommuneplanen"}`;
  } else if ("r" === s) {
    const e = r.roads[o];
    a = `<b>${esc(e.name || roadRef(e))}</b>${esc(VEGKAT[e.cat] || "")} · ${esc(roadRef(e))}<br>Vegeier: ${esc(VEGEIER[e.cat] || "")}<br>Avstand til tomt: ${fmt(e.dist, 1)} m${e.setback ? "<br>Byggegrense: " + e.setback + " m fra senterlinje" : ""}`;
  } else if ("b" === s) {
    const e = r.bygg[o];
    a = `<b>${e.on ? "Bygg på tomten" : "Nabobygg"}</b>${fmt(e.area)} m² fotavtrykk${e.h ? " · ca. " + fmt(e.h, 1) + " m høyt" : ""}${e.added ? '<br><span style="color:var(--muted)">Funnet i laserdata – mangler i OpenStreetMap.</span>' : e.fix ? `<br><span style="color:var(--muted)">Flyttet ${fmt(e.fix, 1)} m så omrisset stemmer med laserdata.</span>` : ""}${e.unconf ? '<br><span style="color:var(--muted)">Ikke bekreftet i laserdata – kan være revet eller nyere enn skanningen.</span>' : ""}`;
  }
  n.innerHTML = a;
}
function legend() {
  const e = D.F,
    t = [],
    n = (e, n) => t.push(`<div class="leg"><i style="${e}"></i>${n}</div>`);
  (n("border:2px solid #b5362c", "Tomtegrense"),
    n("border:1px solid #3a3a3a", "Naboeiendom"),
    D.byg &&
      n(
        "border:1.5px dashed #1f6b3f;background:repeating-linear-gradient(45deg,#9cc5aa 0 2px,#cfe3d5 2px 5px)",
        "Byggbart areal",
      ),
    D.prop &&
      D.showHouse &&
      n("background:#e8964a;border:1px solid #8a4a10", "Forslag nybygg"),
    D.lots &&
      n(`background:linear-gradient(90deg,${LOTCOL[0]}55 0 33%,${LOTCOL[1]}55 33% 66%,${LOTCOL[2]}55 66%);border:1.5px solid #555`, "Forslag til fradeling"),
    D.lots && n("border-top:2px dashed #16181a;height:0", "Delelinje (kan dras)"),
    n("background:#6b6b6b", "Eksisterende bygg"));
  ([...new Set([...e.formal, ...e.kpformal].map((e) => e.cat))].forEach((e) =>
    n(`background:${CATCOL[e]};border:1px solid #8d877b`, CATNAME[e]),
  ),
    [...new Set(e.roads.map((e) => e.cat))].forEach((e) =>
      n(`background:${VEGCOL[e]};height:4px`, VEGKAT[e] || e),
    ),
    e.nve.some((e) => "flom" === e.kind && e.geom) &&
      n(
        "background:repeating-linear-gradient(-45deg,#2b6cb0 0 1px,#fff 1px 4px);border:1px dashed #2b6cb0",
        "Flomsone",
      ),
    e.nve.some((e) => "flom" !== e.kind && e.geom) &&
      n(
        "background:repeating-linear-gradient(45deg,#b5362c 0 1px,#fff 1px 4px);border:1px dashed #b5362c",
        "Skred / kvikkleire",
      ),
    e.lines.some((e) => "1211" === e.code) &&
      n("border-top:2px dashed #b5362c;height:0", "Byggegrense (plan)"),
    e.soner.some((e) => e.areaIn > 0.5) &&
      n("border:1.5px dashed #7a4fa0", "Hensynssone"),
    D.T && n("border-top:1px solid #b9a98e;height:0", "Høydekurver 1 m"),
    ($("#legend").innerHTML = t.join("")));
}
function hillshade() {
  const e = D.T,
    t = document.createElement("canvas");
  ((t.width = e.W), (t.height = e.H));
  const n = t.getContext("2d"),
    r = n.createImageData(e.W, e.H),
    a = e.z,
    s = e.W,
    o = e.H,
    i = e.res,
    l = (315 * Math.PI) / 180,
    d = (45 * Math.PI) / 180;
  for (let e = 0; e < o; e++)
    for (let t = 0; t < s; t++) {
      const n = e * s + t,
        m = a[e * s + Math.max(0, t - 1)],
        c = a[e * s + Math.min(s - 1, t + 1)],
        p = a[Math.max(0, e - 1) * s + t],
        g = (c - m) / (2 * i),
        f = (a[Math.min(o - 1, e + 1) * s + t] - p) / (2 * i),
        u = Math.atan(Math.hypot(g, f)),
        h = Math.atan2(f, -g);
      let k,
        b,
        y,
        v =
          Math.cos(d) * Math.cos(u) +
          Math.sin(d) * Math.sin(u) * Math.cos(l - h);
      if (((v = Math.max(0, Math.min(1, v))), a[n] <= 0.15))
        ((k = 214), (b = 229), (y = 238), (v = 0.85));
      else {
        const e = 200 + 55 * v;
        ((k = e), (b = e - 3), (y = e - 12));
      }
      const $ = 4 * n;
      ((r.data[$] = k),
        (r.data[$ + 1] = b),
        (r.data[$ + 2] = y),
        (r.data[$ + 3] = 255));
    }
  return (n.putImageData(r, 0, 0), t.toDataURL("image/png"));
}
function contours(e) {
  const t = D.T,
    n = Math.max(1, Math.round(t.res)),
    r = Math.ceil(t.W / n),
    a = Math.ceil(t.H / n),
    s = (e, r) =>
      t.z[Math.min(t.H - 1, r * n) * t.W + Math.min(t.W - 1, e * n)],
    o = t.zmax - t.zmin,
    i = o > 120 ? 5 : o > 50 ? 2 : 1,
    l = {};
  for (let e = 0; e < a - 1; e++)
    for (let t = 0; t < r - 1; t++) {
      const n = s(t, e),
        r = s(t + 1, e),
        a = s(t + 1, e + 1),
        o = s(t, e + 1),
        d = Math.min(n, r, a, o),
        m = Math.max(n, r, a, o);
      if (!(m <= 0.2))
        for (let s = Math.ceil(Math.max(d, 0.5) / i) * i; s <= m; s += i) {
          const i = [],
            d = (e, t, n, r, a, o) => {
              if (e < s != t < s) {
                const l = (s - e) / (t - e);
                i.push([n + (a - n) * l, r + (o - r) * l]);
              }
            };
          (d(n, r, t, e, t + 1, e),
            d(r, a, t + 1, e, t + 1, e + 1),
            d(a, o, t + 1, e + 1, t, e + 1),
            d(o, n, t, e + 1, t, e),
            i.length >= 2 &&
              ((l[s] = l[s] || []).push(i[0], i[1]),
              4 === i.length && l[s].push(i[2], i[3])));
        }
    }
  let d = "";
  const m = (e) => t.x0 + (e * n + 0.5) * t.res,
    c = (e) => -(t.y1 - (e * n + 0.5) * t.res);
  return (
    Object.entries(l).forEach(([t, n]) => {
      const r = +t % (5 * i) == 0;
      let a = "";
      for (let e = 0; e < n.length; e += 2)
        a += `M${m(n[e][0]).toFixed(1)} ${c(n[e][1]).toFixed(1)}L${m(n[e + 1][0]).toFixed(1)} ${c(n[e + 1][1]).toFixed(1)}`;
      d += `<path d="${a}" fill="none" stroke="${r ? "#a8977a" : "#c9bda8"}" stroke-width="${(r ? 0.14 : 0.07) * e}" style="pointer-events:none"/>`;
    }),
    d
  );
}
function inExt(p, mg) {
  const x = texExt();
  return p[0] > x.x0 + mg && p[0] < x.x0 + x.w - mg && p[1] < x.y1 - mg && p[1] > x.y1 - x.h + mg;
}
function extPoly(mg) {
  const x = texExt(),
    a = x.x0 + mg, b = x.x0 + x.w - mg, c = x.y1 - x.h + mg, d = x.y1 - mg;
  return turf.polygon([[[a, c], [b, c], [b, d], [a, d], [a, c]].map(LL)]);
}
function add3DBuildings(s, m) {
  // samme volum som i nedlastingen: vegger fra terrenget, tak fra laserdata
  const d = m(0, 0) - zAt(0, 0),
    zS = D.Tdom ? (x, y) => zAt(x, y, D.Tdom) + d : null,
    wallM = new THREE.MeshLambertMaterial({ color: 0xf1ede6, side: THREE.DoubleSide }),
    roofM = new THREE.MeshLambertMaterial({ color: 0x6f6b66, side: THREE.DoubleSide }),
    onW = new THREE.MeshLambertMaterial({ color: 0xe6d8bf, side: THREE.DoubleSide }),
    onR = new THREE.MeshLambertMaterial({ color: 0x7d6f5e, side: THREE.DoubleSide }),
    // tynne konturlinjer gjør formene tydelige (som en arkitektmodell)
    edgeM = new THREE.LineBasicMaterial({ color: 0x3d3a36, transparent: !0, opacity: 0.55 });
  D._bm = [];
  D.F.bygg.forEach((b) => {
    const t = rings(b.g)[0][0].map(L);
    if (t.length < 4 || !t.every((p) => inExt(p, 3))) return;
    let me;
    try {
      me = bldMesh(b, m, zS);
    } catch (e) {
      me = null;
    }
    if (!me) return;
    const pos = [];
    me.V.forEach((v) => pos.push(v[0], v[2], -v[1]));
    const mk = (F, mat) => {
      if (!F.length) return;
      let g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(F.flat());
      // flate skyggeleggingsflater: hver takflate og vegg får én jevn tone
      g = g.toNonIndexed();
      g.computeVertexNormals();
      const o = new THREE.Mesh(g, mat);
      o.castShadow = o.receiveShadow = !0;
      s.add(o);
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeM);
      s.add(ed);
    };
    // vegger og tak hver for seg (gir skarpe kanter og egne farger)
    mk(me.F.slice(0, me.wallF), b.on ? onW : wallM);
    mk(me.F.slice(me.wallF, me.roofEnd), b.on ? onR : roofM);
  });
}

// ===== Fradeling: forslag til 2–3 tomter med delelinjer som kan dras =====
const LOTCOL = ["#4f86c6", "#d9822b", "#8e5bb5", "#2a9d8f", "#c2577a", "#7a8c2e", "#5a6fd6", "#b0762f"],
  LOTNAME = Array.from({ length: 130 }, (_, i) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) + 1 : ""));
function labelPt(g) {
  // punkt godt inne i største del av en (multi)polygon
  const ps = rings(g).filter((p) => p[0] && p[0].length >= 4).map((p) => turf.polygon([p[0]]));
  if (!ps.length) return turf.centroid(g).geometry.coordinates;
  ps.sort((a, b) => Geo.area(b) - Geo.area(a));
  const big = ps[0],
    c = turf.centroid(big);
  if (turf.booleanPointInPolygon(c, big)) return c.geometry.coordinates;
  return turf.pointOnFeature(big).geometry.coordinates;
}
function lotRegion() {
  return D.bygBase && !D.dispOnly ? D.bygBase : D.plot;
}
function halfPlane(c, u) {
  // alle punkter med p·u < c (lokale koordinater)
  const v = [-u[1], u[0]],
    B = 3000,
    P = (s, t) => [u[0] * s + v[0] * t, u[1] * s + v[1] * t];
  return turf.polygon([[P(c, -B), P(c, B), P(c - 2 * B, B), P(c - 2 * B, -B), P(c, -B)].map(LL)]);
}
function lotAxis(g) {
  // hovedretning: kantretningene vektet med lengde (følger tomtens sider)
  let cx = 0, cy = 0;
  P2(g).forEach((poly) =>
    poly.forEach((r) => {
      for (let i = 1; i < r.length; i++) {
        const dx = r[i][0] - r[i - 1][0], dy = r[i][1] - r[i - 1][1], l = Math.hypot(dx, dy), t = Math.atan2(dy, dx);
        ((cx += l * Math.cos(2 * t)), (cy += l * Math.sin(2 * t)));
      }
    }),
  );
  let a = 0.5 * Math.atan2(cy, cx);
  // velg den av de to rettvinklede retningene som er lengst
  const rg = lotRange(g, [Math.cos(a), Math.sin(a)]);
  rg.s1 - rg.s0 < rg.t1 - rg.t0 && (a += Math.PI / 2);
  return a;
}
function lotRange(g, u) {
  const s = P2(g).flat(2).map((p) => p[0] * u[0] + p[1] * u[1]),
    v = [-u[1], u[0]],
    t = P2(g).flat(2).map((p) => p[0] * v[0] + p[1] * v[1]);
  return { s0: Math.min(...s), s1: Math.max(...s), t0: Math.min(...t), t1: Math.max(...t) };
}
function cutBelow(c) {
  // halvplan på «baksiden» av en delelinje (normal n = vinkel a)
  const n = [Math.cos(c.a), Math.sin(c.a)],
    v = [-n[1], n[0]],
    B = 3000,
    P = (s, t) => [c.p[0] + n[0] * s + v[0] * t, c.p[1] + n[1] * s + v[1] * t];
  return turf.polygon([[P(0, -B), P(0, B), P(-2 * B, B), P(-2 * B, -B), P(0, -B)].map(LL)]);
}
function seqSplit(G, cs) {
  const out = [];
  let rem = G;
  cs.forEach((c) => {
    const h = cutBelow(c),
      piece = rem ? Geo.inter(rem, h) : null;
    out.push(piece && Geo.area(piece) > 0.5 ? piece : null);
    rem = rem ? Geo.diff(rem, h) : null;
  });
  out.push(rem && Geo.area(rem) > 0.5 ? rem : null);
  return out;
}
// ===== Tomtedeling: delområder (etter egne veier), rader og striper =====
function minLotA() {
  return Math.max(250, (D.params && D.params.minTomt) || 600);
}
// området som kan deles: byggeformålet minus vei vi har tegnet
function netRegion() {
  const R = lotRegion(),
    rp = roadPoly();
  return R && rp ? Geo.diff(R, rp) : R;
}
function lotParts(R) {
  R = R || netRegion();
  if (!R) return [];
  const key = roadKey() + "|" + Geo.area(R).toFixed(1) + "|" + minLotA();
  if (D._lpK === key) return D._lp;
  const m = Math.max(120, 0.5 * minLotA()),
    out = rings(R)
      .filter((p) => p[0] && p[0].length >= 4)
      .map((p) => {
        const g = turf.polygon(p);
        return { g, A: Geo.area(g) };
      })
      .filter((o) => o.A >= m)
      .sort((x, y) => y.A - x.A);
  D._lpK = key;
  D._lp = out;
  D._rowM = {};
  return out;
}
function rowRegions(pi) {
  const P = lotParts()[pi];
  if (!P) return [];
  const rows = (D.lotCuts || []).filter((c) => (c.part || 0) === pi && "row" === c.grp);
  if (!rows.length) return [P.g];
  const k = pi + ":" + rows.map((c) => c.p[0].toFixed(2) + "," + c.p[1].toFixed(2) + "," + c.a.toFixed(4)).join(";");
  D._rowM = D._rowM || {};
  return D._rowM[k] || (D._rowM[k] = seqSplit(P.g, rows));
}
function cutRegion(c) {
  const pi = c.part || 0,
    P = lotParts()[pi];
  if (!P) return lotRegion();
  if ("row" === c.grp) return P.g;
  return rowRegions(pi)[c.grp] || P.g;
}
function partition() {
  if ("front" === D.lotLayout || "felt" === D.lotLayout) return (D.lotGeoms || []).slice();
  const cs = D.lotCuts || [],
    parts = lotParts(),
    pn = D.lotPartN || [D.lotN || 1],
    out = [];
  parts.forEach((P, pi) => {
    if (!pn[pi]) return;
    const cp = cs.filter((c) => (c.part || 0) === pi);
    rowRegions(pi).forEach((G, j) => out.push(...(G ? seqSplit(G, cp.filter((c) => c.grp === j)) : [null])));
  });
  return out;
}
// retning på nærmeste egne vei langs et delområde (tomtene skal vende mot veien)
function roadDirNear(g) {
  let best = null;
  myRoads().forEach((r) => {
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1],
        b = r.pts[i],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 2) continue;
      const d = Geo.minDist(turf.lineString([a, b].map(LL)), g);
      if (d > r.w / 2 + 1.5) continue;
      (!best || len > best.len) && (best = { len, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), r });
    }
  });
  return best;
}
// ===== Tomter langs vei: hver tomt får fasade mot veien på sin side =====
// Veier tomtene kan vende mot: egne tegnede veier og eksisterende veier langs tomten
function frontRoads() {
  const out = myRoads().map((r) => ({ pts: r.pts, w: r.w, mine: !0 })),
    bb = bboxL(D.plot),
    inb = (p) => p[0] > bb[0] - 20 && p[0] < bb[2] + 20 && p[1] > bb[1] - 20 && p[1] < bb[3] + 20;
  D.F.roads.forEach((r) => {
    if (!r.geom || !(r.dist <= 12)) return;
    lineParts(r.geom).forEach((part) => {
      const pts = part.map(L),
        dense = [];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
        for (let j = 0; j < n; j++) dense.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
      }
      pts.length && dense.push(pts[pts.length - 1]);
      let run = [];
      const flush = () => (run.length > 1 && out.push({ pts: rdp(run, 0.4), w: 6, mine: !1 }), (run = []));
      dense.forEach((p) => (inb(p) ? run.push(p) : flush()));
      flush();
    });
  });
  return out;
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const polyDistPt = (p, pts) => {
  let m = 1 / 0;
  for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(p, pts[i - 1], pts[i]));
  return m;
};
// prøv punkter langs veien (1 m) med normal og hvor dypt tomtene kan gå
function ribbons(R) {
  const P = P2(R),
    roads = frontRoads(),
    rib = [];
  roads.forEach((r, ri) => {
    const pts = r.pts,
      segs = [];
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      l > 0.01 && segs.push({ a, b, l, s0: acc, t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }), (acc += l);
    }
    if (!segs.length) return;
    const total = acc;
    [1, -1].forEach((side) => {
      const st = [];
      for (let s = 0.5; s < total; s += 1) {
        const g = segs.find((q) => s >= q.s0 && s <= q.s0 + q.l) || segs[segs.length - 1],
          u = (s - g.s0) / g.l,
          C = [g.a[0] + (g.b[0] - g.a[0]) * u, g.a[1] + (g.b[1] - g.a[1]) * u],
          n = [-g.t[1] * side, g.t[0] * side];
        // gå utover langs normalen: finn inngang til området og hvor langt det går
        let E = null, F = null;
        for (let d = r.w / 2 + 0.3; d < 160; d += 0.6) {
          const q = [C[0] + n[0] * d, C[1] + n[1] * d],
            inside = inPolys(q, P);
          if (!E) {
            if (inside) E = q;
            else if (d > r.w / 2 + 18) break;
            continue;
          }
          // Voronoi: stopp når en annen vei er nærmere
          const own = polyDistPt(q, pts) - r.w / 2,
            other = Math.min(...roads.map((o, oi) => (oi === ri ? 1 / 0 : polyDistPt(q, o.pts) - o.w / 2)));
          if (!inside || other < own - 0.01) break;
          F = q;
        }
        st.push(E && F ? { s, C, n, E, F, d: Math.hypot(F[0] - E[0], F[1] - E[1]) } : { s, C, n, d: 0 });
      }
      // sammenhengende løp med dybde
      let run = [];
      const flush = () => {
        const A = run.reduce((x, q) => x + q.d, 0);
        run.length >= 6 && A > 0.5 * minLotA() && rib.push({ road: r, ri, side, st: run, A });
        run = [];
      };
      st.forEach((q) => (q.d > 3 ? run.push(q) : flush()));
      flush();
    });
  });
  return rib;
}
function genFront(N) {
  const R = netRegion();
  if (!R) return null;
  const rib = ribbons(R);
  if (!rib.length) return null;
  const mL = minLotA(),
    tot = rib.reduce((x, r) => x + r.A, 0),
    // ingen øvre grense: brukeren bestemmer antallet, reglene sjekkes etterpå
    cap = rib.map(() => 1 / 0),
    want = rib.map((r) => (N * r.A) / tot),
    a = want.map((x, i) => Math.min(cap[i], Math.max(0, Math.floor(x))));
  let left = N - a.reduce((x, y) => x + y, 0);
  for (; left > 0; left--) {
    let bi = -1, bv = -1e9;
    want.forEach((x, i) => a[i] < cap[i] && x - a[i] > bv && ((bv = x - a[i]), (bi = i)));
    if (bi < 0) break;
    a[bi]++;
  }
  const lots = [];
  let used = null;
  const mkPoly = (ring) => {
    try {
      const rr = ring.concat([ring[0]]).map(LL),
        p = turf.polygon([rr]);
      if (turf.kinks(p).features.length) {
        const parts = turf.unkinkPolygon(p).features;
        return Geo.union(parts);
      }
      return p;
    } catch (e) {
      return null;
    }
  };
  rib.forEach((rb, i) => {
    const n = a[i];
    if (!n) return;
    const st = rb.st,
      cum = [0];
    st.forEach((q, j) => cum.push(cum[j] + q.d));
    const T = cum[cum.length - 1],
      idx = [0];
    for (let k = 1; k < n; k++) {
      const tgt = (T * k) / n;
      let j = idx[idx.length - 1];
      for (; j < st.length && cum[j + 1] < tgt; j++);
      idx.push(Math.min(st.length - 1, j + 1));
    }
    idx.push(st.length - 1);
    for (let k = 0; k < n; k++) {
      const j0 = idx[k], j1 = Math.max(j0 + 1, idx[k + 1]),
        seg = st.slice(j0, j1 + 1);
      if (seg.length < 2) continue;
      // forlenget litt inn i veien og utover, så snittet med området blir rent
      const near = rdp(seg.map((q) => [q.C[0] + q.n[0] * (rb.road.w / 2 - 0.2), q.C[1] + q.n[1] * (rb.road.w / 2 - 0.2)]), 0.3),
        far = rdp(seg.map((q) => [q.F[0] + q.n[0] * 0.75, q.F[1] + q.n[1] * 0.75]), 0.6).reverse();
      let g = mkPoly([...near, ...far]);
      g && (g = Geo.inter(g, R));
      g && used && (g = Geo.diff(g, used));
      if (!g || Geo.area(g) < 30) continue;
      lots.push(g);
      used = used ? Geo.union([used, g]) : g;
    }
  });
  if (!lots.length) return null;
  // gjennomsnittlig bredde (2·areal/omkrets): smale biter er ikke brukbare tomter
  const wid = (g) => {
    let per = 0;
    P2(g).forEach((poly) => poly.forEach((r) => { for (let i = 1; i < r.length; i++) per += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); }));
    return per ? (2 * Geo.area(g)) / per : 0;
  };
  // små og smale tomter (typisk ved kryss og veiende) slås sammen med naboen
  const small = [];
  for (let k = lots.length - 1; k >= 0; k--) (Geo.area(lots[k]) < 0.95 * mL || wid(lots[k]) < 9) && lots.length > 1 && small.push(...lots.splice(k, 1));
  // restareal: store biter blir egne tomter (bakland), små biter slås sammen med nabotomten
  const rest = used ? Geo.diff(R, used) : R,
    pieces = [];
  rings(rest).forEach((pr) => pr[0] && pr[0].length >= 4 && pieces.push(turf.polygon(pr)));
  small.forEach((g) => rings(g).forEach((pr) => pr[0] && pr[0].length >= 4 && pieces.push(turf.polygon(pr))));
  pieces.sort((x, y) => Geo.area(y) - Geo.area(x));
  pieces.forEach((piece) => {
    const A = Geo.area(piece);
    if (A < 1) return;
    if (A >= 0.95 * mL && wid(piece) >= 9) return void lots.push(piece);
    const bp = Geo.buffer(piece, 0.8);
    let bi = -1, bv = 0;
    lots.forEach((l, k) => {
      const v = Geo.area(Geo.inter(bp, l));
      v > bv && ((bv = v), (bi = k));
    });
    bi >= 0 && (lots[bi] = Geo.union([lots[bi], piece]) || lots[bi]);
  });
  return exactLots(lots, N);
}
// sørg for nøyaktig N tomter: del de største (helst så begge halvdeler når veien), slå sammen de minste
function touchesRoad(g) {
  return accessRoads().some((r) => Geo.minDist(r.geom, g) - (r.mine ? r.w / 2 : 0) <= (r.mine ? 1.2 : 8));
}
function exactLots(lots, N) {
  lots = lots.filter(Boolean);
  for (let guard = 0; lots.length < N && guard < 300; guard++) {
    let bi = 0;
    lots.forEach((g, k) => Geo.area(g) > Geo.area(lots[bi]) && (bi = k));
    const g = lots[bi],
      a = lotAxis(g),
      tries = [a + Math.PI / 2, a].map((t) => splitEq(g, [Math.cos(t), Math.sin(t)], 2).geoms.filter(Boolean)).filter((x) => 2 === x.length);
    if (!tries.length) break;
    const pick = tries.find((x) => x.every(touchesRoad)) || tries[tries.length - 1];
    lots.splice(bi, 1, ...pick);
  }
  for (; lots.length > N && lots.length > 1; ) {
    let si = 0;
    lots.forEach((g, k) => Geo.area(g) < Geo.area(lots[si]) && (si = k));
    const sm = lots.splice(si, 1)[0],
      bp = Geo.buffer(sm, 0.8);
    let bi = 0, bv = -1;
    lots.forEach((l, k) => {
      const v = Geo.area(Geo.inter(bp, l));
      v > bv && ((bv = v), (bi = k));
    });
    lots[bi] = Geo.union([lots[bi], sm]) || lots[bi];
  }
  return lots;
}

// lag delelinjer for N tomter: fordel på delområder, del i rader og striper
function genCuts(N, ang, method) {
  const parts = lotParts(),
    mL = minLotA(),
    cuts = [];
  if (!parts.length) return { cuts, partN: [] };
  const tot = parts.reduce((s, o) => s + o.A, 0),
    cap = parts.map(() => 1 / 0),
    want = parts.map((o) => (N * o.A) / tot),
    a = want.map((x, i) => Math.min(cap[i], Math.floor(x)));
  let left = N - a.reduce((s, x) => s + x, 0);
  for (; left > 0; left--) {
    let bi = -1, bv = -1e9;
    want.forEach((x, i) => a[i] < cap[i] && x - a[i] > bv && ((bv = x - a[i]), (bi = i)));
    if (bi < 0) break;
    a[bi]++;
  }
  for (; left > 0; left--) a[0]++;
  parts.forEach((P, pi) => {
    const k = a[pi];
    if (k < 2) return;
    // rutenett følger tegnet vei; striper bruker vinkelen i forslaget (gir ulike varianter)
    const rd = "grid" === method ? roadDirNear(P.g) : null,
      A = rd ? rd.ang : ang,
      u = [Math.cos(A), Math.sin(A)],
      v = [-u[1], u[0]],
      rgv = lotRange(P.g, v),
      depth = rgv.s1 - rgv.s0,
      d0 = Math.sqrt((P.A / k) * 1.35);
    const mk = (G, dir, c) => {
      const rg = lotRange(G, dir),
        w = [-dir[1], dir[0]],
        t = (rg.t0 + rg.t1) / 2;
      return { p: [dir[0] * c + w[0] * t, dir[1] * c + w[1] * t], a: Math.atan2(dir[1], dir[0]) };
    };
    // rader: med vei gjennom området blir veien skillet mellom radene, og tomtene vender mot veien
    let rowVals = [];
    if (rd) {
      const cr = rd.r.pts.reduce((s2, q) => s2 + q[0] * v[0] + q[1] * v[1], 0) / rd.r.pts.length,
        dA = cr - rgv.s0,
        dB = rgv.s1 - cr,
        side = (lo, hi, d) => {
          const n2 = "grid" === method ? Math.max(1, Math.round(d / (1.15 * d0))) : 1;
          if (n2 < 2) return [];
          const G = Geo.diff(Geo.inter(P.g, halfPlane(hi, v)), halfPlane(lo, v));
          return G ? splitEq(G, v, n2).cuts : [];
        };
      if (dA >= 8 && dB >= 8) rowVals = [...side(rgv.s0 - 1, cr, dA), cr, ...side(cr, rgv.s1 + 1, dB)];
      else rowVals = dA >= dB ? side(rgv.s0 - 1, rgv.s1 + 1, depth) : side(rgv.s0 - 1, rgv.s1 + 1, depth);
      rowVals = rowVals.slice(0, Math.max(0, k - 1));
    } else {
      let rows = "grid" === method ? Math.max(k >= 4 ? 2 : 1, Math.round(depth / d0)) : 1;
      rows = Math.max(1, Math.min(rows, Math.floor(k / 2) || 1, 8));
      rows > 1 && (rowVals = splitEq(P.g, v, rows).cuts);
    }
    rowVals.sort((x, y) => x - y);
    const rowCuts = rowVals.map((c) => ({ ...mk(P.g, v, c), grp: "row", part: pi }));
    rowCuts.forEach((c) => cuts.push(c));
    const rowG = rowCuts.length ? seqSplit(P.g, rowCuts) : [P.g];
    const rA = rowG.map((g) => Geo.area(g)),
      rT = rA.reduce((s, x) => s + x, 0) || 1,
      rk = rA.map((x) => Math.max(1, Math.floor((k * x) / rT)));
    let sum = rk.reduce((s, x) => s + x, 0);
    for (; sum < k; sum++) {
      let bi = 0, bv = -1e9;
      rA.forEach((x, i) => (k * x) / rT - rk[i] > bv && ((bv = (k * x) / rT - rk[i]), (bi = i)));
      rk[bi]++;
    }
    for (; sum > k; sum--) {
      let bi = -1;
      rk.forEach((x, i) => x > 1 && (bi < 0 || x > rk[bi]) && (bi = i));
      if (bi < 0) break;
      rk[bi]--;
    }
    rowG.forEach((G, j) => {
      G && rk[j] >= 2 && splitEq(G, u, rk[j]).cuts.forEach((c) => cuts.push({ ...mk(G, u, c), grp: j, part: pi }));
    });
  });
  return { cuts, partN: a };
}
function splitEq(R, u, k) {
  // del R i k like store striper på tvers av retning u
  const rg = lotRange(R, u),
    AR = Geo.area(R),
    cuts = [],
    geoms = [];
  for (let q = 1; q < k; q++) {
    let lo = rg.s0, hi = rg.s1;
    for (let it = 0; it < 26; it++) {
      const mid = (lo + hi) / 2;
      Geo.area(Geo.inter(R, halfPlane(mid, u))) < (AR * q) / k ? (lo = mid) : (hi = mid);
    }
    cuts.push((lo + hi) / 2);
  }
  for (let q = 0; q < k; q++) {
    let g = R;
    q < k - 1 && (g = Geo.inter(g, halfPlane(cuts[q], u)));
    q > 0 && g && (g = Geo.diff(g, halfPlane(cuts[q - 1], u)));
    geoms.push(g && Geo.area(g) > 0.5 ? g : null);
  }
  return { cuts, geoms };
}
function tfDefaults() {
  D.tf = D.tf || {
    method: "strips",
    etg: ["fritid", "spredtfritid"].includes(D.cat) ? 1 : D.params.gesims >= 6 ? 2 : 1,
    fp: 0,
    garasje: !0,
    park: !1,
    lek: !0,
    keep: !0,
    type: "ene",
    plan: "gjeldende",
    pPlass: (D.kommune && D.kommune.pPlass) || 2,
  };
  return D.tf;
}
// ===== Tomteplan: avkjørsel fra vei, parkering, garasje og bolig =====
const BOLIGTYPE = {
  ene: { navn: "Enebolig", u: 1, max1: 200, max2: 150 },
  utleie: { navn: "Enebolig med utleiedel", u: 2, max1: 220, max2: 170 },
  tomanns: { navn: "Tomannsbolig", u: 2, max1: 280, max2: 220 },
};
const fpoly = (rc) => turf.polygon([rc.concat([rc[0]]).map(LL)]);
function parkReq(tf) {
  const b = tf.pPlass || 2,
    t = tf.type || "ene";
  return "ene" === t ? b : "utleie" === t ? b + 1 : 2 * b;
}
// ===== La areal utenfor byggeformål (LNF o.l.) følge tomtene bak =====
// Formålsgrensen er ikke nabogrense når arealet bak følger med tomten – da gjelder ikke 4 m.
function extendLots(strips) {
  const tf = tfDefaults();
  if (!1 === tf.lnfFollow) return strips;
  if (!D.bygBase || D.dispOnly) return strips;
  const rp = roadPoly(),
    base = rp ? Geo.diff(D.plot, rp) : D.plot,
    live = strips.filter(Boolean);
  if (!base || !live.length) return strips;
  const used = Geo.union(live),
    rem = used ? Geo.diff(base, used) : null;
  if (!rem) return strips;
  const out = strips.slice(),
    pieces = rings(rem)
      .filter((p) => p[0] && p[0].length >= 4)
      .map((p) => turf.polygon(p))
      .filter((g) => Geo.area(g) >= 2);
  // små sømmer mellom tomt og bit lukkes ved å vokse biten litt innenfor ledig areal
  const seal = (k, g) => {
    const grown = Geo.inter(Geo.buffer(g, 0.15), base),
      others = out.filter((o, j) => o && j !== k),
      free = grown && others.length ? Geo.diff(grown, Geo.union(others)) : grown;
    out[k] = Geo.union([out[k], free || g]) || out[k];
  };
  pieces.forEach((piece) => {
    const pb = Geo.buffer(piece, 0.6),
      touch = [];
    out.forEach((g, k) => g && Geo.area(Geo.inter(pb, g)) > 0.3 && touch.push(k));
    if (!touch.length) return;
    if (1 === touch.length) return void seal(touch[0], piece);
    // flere tomter grenser mot biten: fordel etter nærmeste tomt (Voronoi av punkter langs kantene)
    const pts = [],
      zone = Geo.buffer(piece, 2);
    touch.forEach((k) =>
      P2(out[k]).forEach((poly) =>
        poly.forEach((ring) => {
          for (let i = 1; i < ring.length; i++) {
            const a = ring[i - 1], b = ring[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
            for (let j = 0; j < n; j++) {
              const q = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n],
                pt = turf.point(LL(q), { k });
              zone && turf.booleanPointInPolygon(pt, zone) && pts.push(pt);
            }
          }
        }),
      ),
    );
    if (pts.length < 3) return void seal(touch[0], piece);
    // små sømmer, og feltplan: hele biten til tomten med lengst felles grense (Voronoi kan henge på smale biter)
    if ("felt" === D.lotLayout || Geo.area(piece) < 40) {
      const cnt = touch.map((k) => pts.filter((q) => q.properties.k === k).length);
      return void seal(touch[cnt.indexOf(Math.max(...cnt))], piece);
    }
    // fordel biten etter nærmeste tomt på et rutenett (Voronoi-flater kunne henge polygon-klippingen)
    const PP = P2(piece), xs = PP.flat(2).map((q) => q[0]), ys = PP.flat(2).map((q) => q[1]),
      Ap = Geo.area(piece), res = Math.max(0.4, Math.min(2, Math.sqrt(Ap / 15000))),
      x0 = Math.min(...xs) - res, y1 = Math.max(...ys) + res,
      W = Math.ceil((Math.max(...xs) - x0) / res) + 2, H = Math.ceil((y1 - Math.min(...ys)) / res) + 2,
      Mk = rasterFill(PP, x0, y1, res, W, H),
      lp = pts.map((q) => ({ p: L(q.geometry.coordinates), k: q.properties.k })),
      lab = new Int16Array(W * H).fill(-1);
    for (let k = 0; k < W * H; k++) {
      if (!Mk[k]) continue;
      const x = x0 + ((k % W) + 0.5) * res, y = y1 - (Math.floor(k / W) + 0.5) * res;
      let bd = 1 / 0, bk = -1;
      lp.forEach((q) => { const dd = (q.p[0] - x) ** 2 + (q.p[1] - y) ** 2; dd < bd && ((bd = dd), (bk = q.k)); });
      lab[k] = bk;
    }
    let left = piece;
    touch.forEach((k, idx) => {
      if (!left) return;
      let own = null;
      if (idx === touch.length - 1) own = left;
      else {
        const mk = { W, H, res, x0: x0 + O[0], y1: y1 + O[1], M: new Uint8Array(W * H) };
        let n = 0;
        for (let q = 0; q < W * H; q++) lab[q] === k && ((mk.M[q] = 1), n++);
        if (!n) return;
        try {
          const ps = maskPolys(mk, 0.3, 0.7 * res);
          own = ps.length ? Geo.inter(1 === ps.length ? ps[0].g : Geo.union(ps.map((q) => q.g)), left) : null;
        } catch (e) {
          own = null;
        }
      }
      if (!own || Geo.area(own) < 0.5) return;
      seal(k, own);
      left = Geo.diff(left, own);
    });
    left && Geo.area(left) > 0.5 && seal(touch[0], left);
  });
  return out;
}

// ===== Lekeplass: sett av areal når antall boenheter utløser krav =====
function lekUnits() {
  return (D.lots || []).reduce((s, l) => s + (l && !l.lek ? (l.prop ? l.prop.u || 1 : l.keepExist ? 1 : 0) : 0), 0);
}
// regn areal, byggbart og maks BYA på nytt for en tomt med endret form
function refreshLot(l) {
  const p = D.params;
  l.area = Geo.area(l.g);
  l.fA = D.bygBase ? Geo.area(Geo.inter(l.g, D.bygBase)) : l.area;
  l.byg = lotByg(l.g);
  l.bygA = Geo.area(l.byg);
  let m = null != p.byaM2 && p.byaM2 > 0 ? p.byaM2 : ((p.bya || 0) / 100) * l.fA;
  p.byaMax > 0 && (m = Math.min(m, p.byaMax));
  l.maxBYA = m;
}
const lotC = (l) => L(labelPt(l.g));
function pickLek(tf, U) {
  D.lots.forEach((l) => l && ((l.lek = !1), (l.lekHost = null)));
  D.lekInfo = null;
  D.lekAreas = [];
  if (!tf.lek || "plan" !== tf.plan || !D.showHouse) return null;
  const r = lekRule(U);
  if (!r) return null;
  const mL = minLotA(),
    all = D.lots.filter(Boolean),
    cands = all.filter((l) => !l.main && !l.keepExist);
  if (cands.length < 2) return null;
  const far = (c) => all.filter((o) => Math.hypot(lotC(o)[0] - c[0], lotC(o)[1] - c[1]) > r.dist + 10).length;
  // stort krav (kvartalslekeplass o.l.): en hel tomt, eventuelt to sammenslåtte
  if (r.need >= 0.6 * mL) {
    const forced = null != D.lekK && D.lots[D.lekK] && !D.lots[D.lekK].main ? D.lots[D.lekK] : null;
    let pick = forced,
      mate = null;
    if (!pick) {
      const ok = cands.filter((l) => l.area >= r.need);
      if (ok.length) pick = ok.sort((a, b) => far(lotC(a)) - far(lotC(b)) || a.area - b.area)[0];
      else {
        let best = null;
        cands.forEach((a) =>
          cands.forEach((b) => {
            if (a.k >= b.k || a.area + b.area < r.need) return;
            if (Geo.minDist(a.g, b.g) > 0.6) return;
            const g = Geo.union([a.g, b.g]),
              v = far(L(labelPt(g))) * 1e4 + (a.area + b.area);
            (!best || v < best.v) && (best = { a, b, v });
          }),
        );
        best ? ((pick = best.a), (mate = best.b)) : (pick = cands.sort((a, b) => b.area - a.area)[0]);
      }
    }
    if (mate) {
      pick.g = Geo.union([pick.g, mate.g]) || pick.g;
      D.lots[mate.k] = null;
      refreshLot(pick);
    }
    pick.lek = !0;
    pick.prop = pick.gar = pick.pad = null;
    pick.col = "#3f8f4f";
    return { mode: "lot", lot: pick, r };
  }
  // lite krav (sandlekeplass): skjær ut et felt fra tomter med overskudd, nær veien
  const per = Math.max(r.need, 50),
    w = Math.max(10, Math.sqrt(per)),
    hosts = [];
  let left = all.slice();
  for (let i = 0; i < 4 && left.length; i++) {
    const hc = cands
      .filter((l) => !hosts.includes(l) && l.area - per >= Math.max(mL, 0.98 * (D.params.minTomt || 0)) + 20)
      .map((l) => {
        const c = lotC(l);
        return { l, cov: left.filter((o) => Math.hypot(lotC(o)[0] - c[0], lotC(o)[1] - c[1]) <= r.dist).length };
      })
      .sort((a, b) => b.cov - a.cov || b.l.area - a.l.area);
    if (!hc.length || hc[0].cov < (i ? 2 : 1)) break;
    const h = hc[0].l,
      c = lotC(h);
    hosts.push(h);
    left = left.filter((o) => Math.hypot(lotC(o)[0] - c[0], lotC(o)[1] - c[1]) > r.dist);
  }
  if (!hosts.length) {
    // ingen tomt har overskudd: bruk en hel tomt
    const pick = cands.sort((a, b) => far(lotC(a)) - far(lotC(b)) || a.area - b.area)[0];
    pick.lek = !0;
    pick.prop = pick.gar = pick.pad = null;
    pick.col = "#3f8f4f";
    return { mode: "lot", lot: pick, r };
  }
  hosts.forEach((h) => {
    const acc = lotAccess(h),
      reg = Geo.buffer(h.g, -0.3),
      keep = D.prop;
    D.prop = null;
    reg && placeIn(reg, !1, per, lotAxis(h.g), 30, acc ? acc.E : lotC(h));
    const rc = D.prop && D.prop.rc;
    D.prop = keep;
    if (!rc) return;
    const g = fpoly(rc);
    h.g = Geo.diff(h.g, g) || h.g;
    refreshLot(h);
    h.lekHost = { area: Geo.area(g) };
    D.lekAreas.push({ g, host: h.k, area: Geo.area(g) });
  });
  return D.lekAreas.length ? { mode: "carve", r } : null;
}
function lekSVG(l, o) {
  const pth = (g) =>
    P2(g)
      .map((e) => e.map((e) => "M" + e.map((e) => e[0].toFixed(2) + " " + (-e[1]).toFixed(2)).join("L") + "Z").join(""))
      .join("");
  return `<path d="${pth(l.g)}" fill="url(#lekPat)" stroke="none" style="pointer-events:none"/>`;
}
function lekAreasSVG(o) {
  return (D.lekAreas || [])
    .map((a) => {
      const pth = P2(a.g).map((e) => e.map((e) => "M" + e.map((e) => e[0].toFixed(2) + " " + (-e[1]).toFixed(2)).join("L") + "Z").join("")).join(""),
        c = L(labelPt(a.g));
      return `<path d="${pth}" fill="#cfe8d2" stroke="#2f7a4f" stroke-width="${0.22 * o}"/><path d="${pth}" fill="url(#lekPat)" style="pointer-events:none"/><text x="${c[0]}" y="${-c[1]}" font-size="${1.3 * o}" text-anchor="middle" dominant-baseline="middle" font-weight="700" fill="#1f5a33" stroke="#fff" stroke-width="${0.35 * o}" paint-order="stroke" style="pointer-events:none">Lek</text>`;
    })
    .join("");
}

// alle veier en tomt kan ha adkomst fra: egne tegnede veier først, så offentlige/private veier
function accessRoads() {
  return [
    ...myRoads().map((r, i) => ({ geom: roadLine(r), cat: "FV", name: "Felles vei", mine: !0, w: r.w, i })),
    ...D.F.roads.filter((r) => r.geom),
  ];
}
// finn punktet der tomten møter veien (E), veisenter (R) og veikant (Re)
function lotAccess(l) {
  const roads = accessRoads();
  if (!roads.length) return null;
  let ring;
  try {
    const rs = rings(l.g).filter((p) => p[0] && p[0].length >= 4).sort((a, b) => Geo.area(turf.polygon([b[0]])) - Geo.area(turf.polygon([a[0]])));
    ring = turf.lineString(rs[0][0]);
  } catch (e) {
    return null;
  }
  const cen = turf.centroid(l.g);
  let best = null;
  roads.forEach((r) => {
    try {
      const R0 = turf.nearestPointOnLine(r.geom, cen, { units: "meters" }),
        E = turf.nearestPointOnLine(ring, R0, { units: "meters" }),
        R = turf.nearestPointOnLine(r.geom, E, { units: "meters" }),
        d = R.properties.dist - (r.mine ? r.w / 2 : 0);
      (!best || d < best.d - 2 || (Math.abs(d - best.d) < 2 && r.mine && !best.road.mine)) &&
        (best = { E: L(E.geometry.coordinates), R: L(R.geometry.coordinates), d, road: r });
    } catch (e) {}
  });
  if (!best) return null;
  const v = [best.E[0] - best.R[0], best.E[1] - best.R[1]],
    n = Math.hypot(...v),
    half = best.road.mine ? best.road.w / 2 : 2.5;
  best.Re = n > 0.1 ? [best.R[0] + (v[0] / n) * Math.min(half, n), best.R[1] + (v[1] / n) * Math.min(half, n)] : best.R;
  best.ang = n > 0.1 ? Math.atan2(v[1], v[0]) : D.lotAng || 0;
  return best;
}
// byggbart på en tomt: 4 m fra nabogrensene, men veien vi har tegnet er ikke nabogrense
function lotByg(g) {
  const p = D.params,
    rp = roadPoly();
  if (!D.byg) return null;
  let inner;
  if (rp && Geo.minDist(rp, g) < 0.5) {
    const u = Geo.union([g, rp]),
      ib = u && Geo.buffer(u, -p.nabo);
    inner = ib ? Geo.inter(ib, g) : null;
    inner && (inner = Geo.diff(inner, rp));
    const hv = p.husVei ?? 0;
    hv > 0 && inner && (inner = Geo.diff(inner, roadSetPoly(hv)));
  } else inner = Geo.buffer(g, -p.nabo);
  return inner ? Geo.inter(D.byg, inner) : null;
}
// lokal boks rundt en geometri (for raske nabo-søk)
function bboxL(g) {
  const pts = P2(g).flat(2);
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}
const bbNear = (a, b, d) => a[0] - d <= b[2] && b[0] - d <= a[2] && a[1] - d <= b[3] && b[1] - d <= a[3];
// område en bolig ikke kan ligge i fordi andre boliger er for nær (TEK17: 8 m mellom bygninger)
function gapZone(polys, near) {
  const gap = D.params.husAvst ?? 8;
  if (!(gap > 0)) return null;
  const nb = bboxL(near),
    zs = [];
  polys.forEach((g) => {
    if (!g) return;
    const bb = g._bb || (g._bb = bboxL(g));
    if (!bbNear(bb, nb, gap + 1)) return;
    const z = Geo.buffer(g, gap);
    z && zs.push(z);
  });
  return zs.length ? (1 === zs.length ? zs[0] : Geo.union(zs)) : null;
}
// eksisterende boliger som blir stående (bygg under 50 m² teller ikke, jf. TEK17 § 11-6)
function keptBuildings(tf) {
  const out = [];
  D.F.bygg.forEach((b) => {
    if (b.area < 50) return;
    if (b.on && D.lots) {
      const lot = D.lots.find((l) => l && Geo.area(Geo.inter(l.g, b.g)) > 0.4 * b.area);
      if (lot && !lot.keepExist) return;
    }
    out.push(b.g);
  });
  return out;
}
function sitePlan(l, tf, avoid) {
  const T = BOLIGTYPE[tf.type || "ene"],
    p = D.params,
    req = parkReq(tf),
    acc = lotAccess(l);
  l.acc = acc;
  l.req = req;
  l.gar = l.pad = l.prop = null;
  l.noRoom = null;
  l.parkClash = !1;
  const inward = (pt, d) => {
    const c = L(labelPt(l.g)),
      v = [c[0] - pt[0], c[1] - pt[1]],
      n = Math.hypot(...v) || 1;
    return [pt[0] + (v[0] / n) * d, pt[1] + (v[1] / n) * d];
  };
  const tgt = acc ? inward(acc.E, 4) : null,
    ang = acc ? acc.ang : D.lotAng,
    // langs felles vei: huset parallelt med veien (som i et regulert felt), ellers etter tomtens form
    hAng = acc && acc.road && acc.road.mine && "felt" === D.lotLayout ? acc.ang + Math.PI / 2 : lotAxis(l.g),
    base = D.bygBase && !D.dispOnly ? D.bygBase : D.plot;
  // garasje: inntil 1 m fra nabogrense (pbl § 29-4), utenfor byggegrenser og faresoner, 2 m fra felles vei
  let Gg = Geo.inter(Geo.buffer(l.g, -(p.garNabo ?? 1)), base);
  (D.cuts || []).forEach((c) => !c.mine && Gg && (Gg = Geo.diff(Gg, c.g)));
  const rs2 = roadSetPoly(2);
  rs2 && Gg && (Gg = Geo.diff(Gg, rs2));
  l.gReg = Gg;
  // åpne p-plasser kan ligge hvor som helst på tomten utenom veien
  const Gp = Geo.inter(Geo.buffer(l.g, -0.5), base);
  let used = null;
  D.prop = null;
  // parkering tegnes bare når tillegget er slått på – arealet regnes uansett med i BYA
  if (!tf.park) {
    l.parkBYA = 18 * req;
    l.parkRes = !0;
  } else l.parkRes = !1;
  if (tf.park && tf.garasje && Gg) {
    placeIn(Gg, !1, 36, ang, 30, acc ? acc.E : tgt);
    D.prop && ((l.gar = D.prop), (used = fpoly(l.gar.rc)));
  }
  const unc = Math.max(0, req - (l.gar ? 2 : 0));
  if (tf.park && unc > 0 && Gp) {
    const reg = used ? Geo.diff(Gp, Geo.buffer(used, 0.3)) : Gp;
    D.prop = null;
    reg && placeIn(reg, !1, 12.5 * unc, ang, 11, acc ? inward(acc.E, 2) : tgt);
    D.prop && ((l.pad = D.prop), (l.pad.n = unc), (used = used ? Geo.union([used, fpoly(l.pad.rc)]) : fpoly(l.pad.rc)));
  }
  tf.park && (l.parkBYA = (l.gar ? l.gar.area : 0) + 18 * (l.pad ? l.pad.n : unc));
  const cap = l.maxBYA - l.parkBYA,
    want = tf.fp > 0 ? Math.min(tf.fp, cap) : Math.min(cap, 2 === tf.etg ? T.max2 : T.max1);
  if (want < 40) return void (l.noRoom = "Maks BYA går med til parkering");
  let H0 = l.byg;
  avoid && H0 && (H0 = Geo.diff(H0, avoid));
  // med tegnet vei: hold boligen 6,5 m fra veikanten så innkjøring og p-plasser får plass foran
  const drive = !tf.park && acc && acc.road && acc.road.mine;
  if (drive && H0) {
    const z = roadSetPoly(6.5),
      H1 = z ? Geo.diff(H0, z) : H0;
    H1 && Geo.area(H1) > 60 && (H0 = H1);
  }
  let H = H0;
  used && H && (H = Geo.diff(H, Geo.buffer(used, 1.5)));
  D.prop = null;
  H && placeIn(H, !1, want, hAng, 35, l.pad ? l.pad.c : l.gar ? l.gar.c : tgt);
  if (!D.prop && H0) {
    // prøv uten hensyn til parkeringen
    D.prop = null;
    placeIn(H0, !1, want, hAng, 35, tgt);
    D.prop && (l.parkClash = !0);
  }
  if (!D.prop) return void (l.noRoom = avoid && l.byg && Geo.area(l.byg) > 60 ? `Ikke plass med ${fm1(p.husAvst ?? 8)} m til nabobolig` : null);
  finishProp();
  l.prop = D.prop;
  l.prop.etg = tf.etg;
  l.prop.type = tf.type || "ene";
  l.prop.u = T.u;
  drive && drivePlan(l);
}
// ===== Innkjøring med 2 p-plasser fra tegnet vei til boligen =====
// Stilren løsning: oppstillingsplass (5 × 5,5 m) foran husets side mot veien, og en rett innkjøring til veikanten.
function drivePlan(l) {
  l.drv = null;
  const acc = l.acc,
    h = l.prop;
  if (!acc || !acc.road || !acc.road.mine || !h) return;
  const Pg = P2(l.g),
    houseP = fpoly(h.rc),
    W = 5,
    Dp = 5.5,
    gap = 0.5,
    tgt = acc.Re || acc.E;
  // husets sider, sortert etter hvor godt de vender mot veien
  const sides = [0, 1, 2, 3]
    .map((i) => {
      const p = h.rc[i],
        q = h.rc[(i + 1) % 4],
        m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
        t = [q[0] - p[0], q[1] - p[1]],
        len = Math.hypot(...t),
        u = [t[0] / len, t[1] / len];
      let n = [u[1], -u[0]];
      (n[0] * (m[0] - h.c[0]) + n[1] * (m[1] - h.c[1]) < 0) && (n = [-n[0], -n[1]]);
      const v = [tgt[0] - m[0], tgt[1] - m[1]],
        dv = Math.hypot(...v) || 1;
      return { p, q, m, u, n, len, face: (n[0] * v[0] + n[1] * v[1]) / dv };
    })
    .sort((a, b) => b.face - a.face);
  const inLot = (rc) => rectIn(rc, Pg);
  for (const s of sides.slice(0, 2)) {
    if (s.len < W - 0.01 && s.face < 0.3) continue;
    // plasser p-plassen så nær veipunktet som mulig langs siden
    const tp = (tgt[0] - s.p[0]) * s.u[0] + (tgt[1] - s.p[1]) * s.u[1],
      lo = Math.min(W / 2, s.len / 2),
      hi = Math.max(s.len - W / 2, s.len / 2),
      offs = [Math.max(lo, Math.min(hi, tp)), lo, hi, s.len / 2];
    for (const o of offs) {
      const base = [s.p[0] + s.u[0] * o, s.p[1] + s.u[1] * o],
        c = [base[0] + s.n[0] * (gap + Dp / 2), base[1] + s.n[1] * (gap + Dp / 2)],
        a = Math.atan2(s.u[1], s.u[0]),
        rc = rect(c[0], c[1], W, Dp, a);
      if (!inLot(rc)) continue;
      // innkjøring: fra p-plassens ytterkant rett mot nærmeste punkt på veikanten
      const f = [c[0] + s.n[0] * (Dp / 2), c[1] + s.n[1] * (Dp / 2)];
      let drv = null,
        len = 0;
      try {
        const R = L(turf.nearestPointOnLine(acc.road.geom, turf.point(LL(f)), { units: "meters" }).geometry.coordinates),
          v = [R[0] - f[0], R[1] - f[1]],
          d = Math.hypot(...v),
          e = Math.max(0, d - acc.road.w / 2 + 0.3);
        len = e;
        if (e > 0.4) {
          const u = [v[0] / d, v[1] / d],
            g = [f[0] + u[0] * e, f[1] + u[1] * e],
            k = [-u[1] * 1.75, u[0] * 1.75],
            ring = [
              [f[0] + k[0] - u[0] * 0.3, f[1] + k[1] - u[1] * 0.3],
              [g[0] + k[0], g[1] + k[1]],
              [g[0] - k[0], g[1] - k[1]],
              [f[0] - k[0] - u[0] * 0.3, f[1] - k[1] - u[1] * 0.3],
            ];
          drv = Geo.diff(turf.polygon([ring.concat([ring[0]]).map(LL)]), houseP);
          // innkjøringen må ligge på egen tomt (eller i veien)
          const out = drv ? Geo.area(Geo.diff(drv, Geo.union([Geo.buffer(l.g, 0.3), roadPoly()].filter(Boolean)))) : 0;
          if (out > 1.5) continue;
        }
      } catch (err) {
        continue;
      }
      if (len > 25) continue;
      l.pad = { rc, c, w: W, d: Dp, a, area: W * Dp, n: 2, drive: !0 };
      l.drv = drv;
      l.drvLen = len;
      return;
    }
  }
}

function siteSVG(l, o) {
  let d = "";
  const rc = (r) => "M" + r.map(sv).join("L") + "Z",
    pth = (g) => P2(g).map((e) => e.map((e) => "M" + e.map(sv).join("L") + "Z").join("")).join("");
  if (l.drv) d += `<path d="${pth(l.drv)}" fill="#d6d2ca" stroke="none" style="pointer-events:none"/>`;
  if (l.pad) {
    d += `<path d="${rc(l.pad.rc)}" fill="${l.pad.drive ? "#d6d2ca" : "#cfccc4"}" stroke="${l.pad.drive ? "#a29d93" : "#6b6862"}" stroke-width="${(l.pad.drive ? 0.1 : 0.15) * o}" data-pad="${l.k}" style="pointer-events:none"/>`;
    // p-plass-striper langs lengste side
    const ex = [Math.cos(l.pad.a), Math.sin(l.pad.a)], ey = [-ex[1], ex[0]], w = l.pad.w, dd = l.pad.d,
      long = w >= dd, n = l.pad.n || 1;
    for (let i = 1; i < n; i++) {
      const t = -0.5 + i / n,
        a = long ? [l.pad.c[0] + ex[0] * w * t - ey[0] * dd / 2, l.pad.c[1] + ex[1] * w * t - ey[1] * dd / 2] : [l.pad.c[0] - ex[0] * w / 2 + ey[0] * dd * t, l.pad.c[1] - ex[1] * w / 2 + ey[1] * dd * t],
        b = long ? [a[0] + ey[0] * dd, a[1] + ey[1] * dd] : [a[0] + ex[0] * w, a[1] + ex[1] * w];
      d += `<path d="M${sv(a)}L${sv(b)}" stroke="#fff" stroke-width="${0.15 * o}" style="pointer-events:none"/>`;
    }
    (D.lots || []).filter(Boolean).length <= 10 && (d += `<text x="${l.pad.c[0]}" y="${-l.pad.c[1]}" font-size="${1.3 * o}" text-anchor="middle" dominant-baseline="middle" font-weight="700" fill="#4a4844" style="pointer-events:none">P</text>`);
  }
  return d;
}

// ===== Feltplan: veier og tomter henger sammen (som TestFit / Site Planner) =====
// Tomtene legges langs veiene. Hver tomt får sin del av arealet nærmest én vei og én side av den,
// sidegrensene står vinkelrett på veien, og tomtene blir like store innenfor hver side.
const FELT_W = 5;
// avstand fra punkt til polylinje: {d, s (stasjon), side (+1 venstre / -1 høyre), t (tangent)}
function plNear(p, pts, cum) {
  let best = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9,
      u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)),
      qx = a[0] + u * dx, qy = a[1] + u * dy,
      d = Math.hypot(p[0] - qx, p[1] - qy);
    if (!best || d < best.d - 1e-9) {
      const l = Math.sqrt(l2), cr = dx * (p[1] - a[1]) - dy * (p[0] - a[0]);
      best = { d, s: cum[i - 1] + u * l, side: cr >= 0 ? 1 : -1, t: [dx / l, dy / l], i };
    }
  }
  return best;
}
const plCum = (pts) => pts.reduce((c, p, i) => (c.push(i ? c[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), c), []);
function plAt(pts, cum, s) {
  for (let i = 1; i < pts.length; i++)
    if (s <= cum[i] || i === pts.length - 1) {
      const l = cum[i] - cum[i - 1] || 1e-9, u = Math.max(0, Math.min(1, (s - cum[i - 1]) / l)), a = pts[i - 1], b = pts[i];
      return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
    }
  return { p: pts[0], t: [1, 0] };
}
// fyll polygoner (lokale ringer) i et rutenett – partallsregelen, så hull blir hull
function rasterFill(P, x0, y1, res, W, H) {
  const M = new Uint8Array(W * H), edges = [];
  P.forEach((poly) => poly.forEach((r) => { for (let i = 1; i < r.length; i++) edges.push([r[i - 1], r[i]]); }));
  for (let j = 0; j < H; j++) {
    const y = y1 - (j + 0.5) * res, xs = [];
    edges.forEach(([a, b]) => {
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    });
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / res - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / res - 0.5));
      for (let i = i0; i <= i1; i++) M[j * W + i] = 1;
    }
  }
  return M;
}
// veiene tomtene kan vende mot: egne veier og kommunale/private veier langs tomten (ikke riks- og fylkesvei)
function feltRoads() {
  // egne veier: tomtene skal ha adkomst fra dem (snuhammere regnes med veien de avslutter)
  const own = myRoads().filter((r) => roadLen(r) >= 16);
  if (own.length) return own.map((r) => ({ pts: r.pts, w: r.w, mine: !0, spine: r.spine, cum: plCum(r.pts) }));
  const pub = new Set();
  D.F.roads.forEach((r) => /^[ERF]/.test(r.cat || "") && pub.add(r));
  return frontRoads()
    .filter((r) => r.mine || !D.F.roads.some((q) => pub.has(q) && q.geom && polyDistPt(r.pts[0], lineParts(q.geom)[0].map(L)) < 3))
    .map((r) => ({ ...r, cum: plCum(r.pts) }));
}
// del området i tomter langs veiene. N = antall tomter
function feltLots(N) {
  const R = netRegion();
  if (!R || !N) return null;
  const roads = feltRoads();
  if (!roads.length) return null;
  const P = P2(R), A = Geo.area(R), mL = minLotA(),
    xs = P.flat(2).map((p) => p[0]), ys = P.flat(2).map((p) => p[1]),
    res = Math.max(0.4, Math.min(1.2, Math.sqrt(A / 90000))),
    x0 = Math.min(...xs) - res, y1 = Math.max(...ys) + res,
    W = Math.ceil((Math.max(...xs) - x0) / res) + 2, H = Math.ceil((y1 - Math.min(...ys)) / res) + 2,
    M = rasterFill(P, x0, y1, res, W, H),
    G = new Int16Array(W * H).fill(-1), G2 = new Int16Array(W * H).fill(-1), S = new Float32Array(W * H), S2 = new Float32Array(W * H);
  // nærmeste vei og side for hver rute (og nest nærmeste, for å kunne flytte små rester)
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (!M[k]) continue;
      const p = [x0 + (i + 0.5) * res, y1 - (j + 0.5) * res];
      let b1 = 1 / 0, b2 = 1 / 0;
      roads.forEach((r, ri) => {
        const q = plNear(p, r.pts, r.cum), dd = q.d - r.w / 2 + (r.spine ? 16 : 0), g = 2 * ri + (q.side > 0 ? 1 : 0);
        if (dd < b1) ((b2 = b1), (G2[k] = G[k]), (S2[k] = S[k]), (b1 = dd), (G[k] = g), (S[k] = q.s));
        else if (dd < b2 && g !== G[k]) ((b2 = dd), (G2[k] = g), (S2[k] = q.s));
      });
    }
  const cell = res * res, gA = () => {
    const a = {};
    for (let k = 0; k < G.length; k++) G[k] >= 0 && (a[G[k]] = (a[G[k]] || 0) + cell);
    return a;
  };
  // for små sider (hjørner, veiender) går til nabosiden
  for (let it = 0; it < 3; it++) {
    const a = gA(), small = new Set(Object.keys(a).filter((g) => a[g] < 0.55 * mL).map(Number));
    if (!small.size || small.size === Object.keys(a).length) break;
    for (let k = 0; k < G.length; k++) small.has(G[k]) && G2[k] >= 0 && !small.has(G2[k]) && ((G[k] = G2[k]), (S[k] = S2[k]));
  }
  // fordel tomtene på sidene etter areal (største rest)
  // like store tomter på tvers av sidene: neste tomt går dit arealet per tomt er størst (d'Hondt)
  const a = gA(), keys = Object.keys(a).map(Number).sort((p, q) => a[q] - a[p]), n = keys.map(() => 0);
  for (let k = 0; k < N; k++) {
    let bi = 0, bv = -1;
    keys.forEach((g, i) => a[g] / (n[i] + 1) > bv && ((bv = a[g] / (n[i] + 1)), (bi = i)));
    n[bi]++;
  }
  // sider uten tomt: arealet går til nabosiden
  const zero = new Set(keys.filter((g, i) => !n[i]));
  if (zero.size && zero.size < keys.length) for (let k = 0; k < G.length; k++) zero.has(G[k]) && G2[k] >= 0 && !zero.has(G2[k]) && ((G[k] = G2[k]), (S[k] = S2[k]));
  const lots = [];
  keys.forEach((g, gi) => {
    const ng = n[gi];
    if (!ng) return;
    const ri = g >> 1, r = roads[ri], idx = [];
    for (let k = 0; k < G.length; k++) G[k] === g && idx.push(k);
    if (!idx.length) return;
    // gruppens flate
    const mk = { W, H, res, x0: x0 + O[0], y1: y1 + O[1], M: new Uint8Array(W * H) };
    idx.forEach((k) => (mk.M[k] = 1));
    let poly = null;
    try {
      const ps = maskPolys(mk, 4, 0.7 * res);
      poly = ps.length ? (1 === ps.length ? ps[0].g : Geo.union(ps.map((q) => q.g))) : null;
      poly && (poly = Geo.inter(poly, R));
    } catch (e) {}
    if (!poly) return;
    if (1 === ng) return void lots.push(poly);
    // like store tomter: snitt der kumulativt areal når k/n
    const ss = idx.map((k) => S[k]).sort((p, q) => p - q), cuts = [];
    for (let k = 1; k < ng; k++) cuts.push(ss[Math.min(ss.length - 1, Math.round((k * ss.length) / ng))]);
    const parts = [];
    let rest = poly, ok = !0;
    cuts.forEach((s) => {
      const at = plAt(r.pts, r.cum, s), c = at.p[0] * at.t[0] + at.p[1] * at.t[1],
        before = rest && Geo.inter(rest, halfPlane(c, at.t));
      parts.push(before);
      rest = rest && Geo.diff(rest, halfPlane(c, at.t));
    });
    parts.push(rest);
    // kontroll mot rutenettet: ved skarpe svinger blir rette snitt feil – da brukes rutene direkte
    const want1 = (cell * idx.length) / ng;
    parts.some((q) => !q || Math.abs(Geo.area(q) - want1) > 0.3 * want1) && (ok = !1);
    if (ok) return void lots.push(...parts);
    for (let k = 0; k < ng; k++) {
      const lo = k ? cuts[k - 1] : -1 / 0, hi = k < ng - 1 ? cuts[k] : 1 / 0, m2 = { ...mk, M: new Uint8Array(W * H) };
      idx.forEach((q) => S[q] >= lo && S[q] < hi && (m2.M[q] = 1));
      try {
        const ps = maskPolys(m2, 4, 0.7 * res);
        let g2 = ps.length ? (1 === ps.length ? ps[0].g : Geo.union(ps.map((q) => q.g))) : null;
        g2 && (g2 = Geo.inter(g2, poly));
        g2 && lots.push(g2);
      } catch (e) {}
    }
  });
  // ingen overlapp mellom naboflater (rutekantene er bufret en halv rute)
  const out = [];
  let used = null;
  lots.forEach((g) => {
    let h = used ? Geo.diff(g, used) : g;
    if (!h || Geo.area(h) < 25) return;
    out.push(h);
    used = used ? Geo.union([used, h]) : h;
  });
  return out.length ? exactLots(out, N) : null;
}
// ---- automatiske veier: stikkvei/stamvei fra eksisterende vei, med sideveier på store felt
function chordAt(P, p, dir) {
  // skjæringer mellom linjen p + t·dir og området: sorterte t-verdier
  const ts = [];
  P.forEach((poly) => poly.forEach((r) => {
    for (let i = 1; i < r.length; i++) {
      const a = r[i - 1], b = r[i], ex = b[0] - a[0], ey = b[1] - a[1], den = dir[0] * ey - dir[1] * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den, u = ((a[0] - p[0]) * dir[1] - (a[1] - p[1]) * dir[0]) / den;
      u >= 0 && u < 1 && ts.push(t);
    }
  }));
  ts.sort((x, y) => x - y);
  const iv = [];
  for (let k = 0; k + 1 < ts.length; k += 2) iv.push([ts[k], ts[k + 1]]);
  return iv;
}
function feltAccess(P) {
  // punkter på områdets kant nærmest kommunal/privat vei (innen 70 m)
  const lines = D.F.roads.filter((r) => r.geom && r.dist <= 70 && !/^[ERF]/.test(r.cat || "")).flatMap((r) => lineParts(r.geom).map((pp) => ({ pts: pp.map(L), r })));
  if (!lines.length) return [];
  const cand = [];
  P.forEach((poly) => {
    const r = poly[0];
    for (let i = 1; i < r.length; i++) {
      const a = r[i - 1], b = r[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
      for (let j = 0; j < n; j++) {
        const p = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n];
        let best = null;
        lines.forEach((ln) => {
          const q = plNear(p, ln.pts, plCum(ln.pts));
          if (!best || q.d < best.d) {
            const at = plAt(ln.pts, plCum(ln.pts), q.s);
            best = { d: q.d, R: at.p, road: ln.r };
          }
        });
        best && cand.push({ A: p, ...best });
      }
    }
  });
  if (!cand.length) return [];
  cand.sort((x, y) => x.d - y.d);
  // strekningen som ligger nær veien: nærmeste punkt, midten og kvartpunktene
  const near = cand.filter((c) => c.d <= cand[0].d + 14),
    ax0 = near[0].A,
    far = near.reduce((b, c) => (Math.hypot(c.A[0] - ax0[0], c.A[1] - ax0[1]) > Math.hypot(b.A[0] - ax0[0], b.A[1] - ax0[1]) ? c : b), near[0]),
    dv = [far.A[0] - ax0[0], far.A[1] - ax0[1]],
    dl = Math.hypot(...dv) || 1,
    pr = (c) => ((c.A[0] - ax0[0]) * dv[0] + (c.A[1] - ax0[1]) * dv[1]) / dl,
    srt = near.slice().sort((x, y) => pr(x) - pr(y)),
    pick = (f) => srt[Math.min(srt.length - 1, Math.round(f * (srt.length - 1)))],
    out = [];
  [pick(0.5), cand[0], pick(0.25), pick(0.75)].forEach((c) => out.length < 3 && out.every((o) => Math.hypot(o.A[0] - c.A[0], o.A[1] - c.A[1]) > 25) && out.push(c));
  // inn i området: fra veipunktet mot kanten, ellers kantens innoverretning
  out.forEach((c) => {
    let v = [c.A[0] - c.R[0], c.A[1] - c.R[1]], l = Math.hypot(...v);
    if (l < 1) {
      const ce = L(turf.centroid(lotRegion()).geometry.coordinates);
      v = [ce[0] - c.A[0], ce[1] - c.A[1]];
      l = Math.hypot(...v);
    }
    c.nIn = [v[0] / l, v[1] / l];
  });
  return out;
}
function feltNet(P, acc, phi, d0, w, mid) {
  const inside = (q) => inPolys(q, P),
    u = [Math.cos(phi), Math.sin(phi)],
    v0 = [-u[1], u[0]],
    // stamveien går innover langs v, sideveiene på tvers langs u
    v = v0[0] * acc.nIn[0] + v0[1] * acc.nIn[1] >= 0 ? v0 : [-v0[0], -v0[1]],
    A1 = [acc.A[0] + acc.nIn[0] * 1.2, acc.A[1] + acc.nIn[1] * 1.2],
    e = Math.min(0.55 * d0, 16),
    roads = [],
    along = (p, dir) => chordAt(P, p, dir).find((q) => q[0] <= 0.3 && q[1] >= -0.3) || null,
    add = (pts) => {
      const q = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.5);
      q.length > 1 && roads.push({ pts: q, w, auto: !0 });
    },
    at = (t) => [A1[0] + v[0] * t, A1[1] + v[1] * t],
    arms = (J) => {
      const iv = along(J, u);
      iv && [[iv[1] - e, u], [-iv[0] - e, [-u[0], -u[1]]]].forEach(([len, dir]) => len > 0.8 * d0 && add([J, [J[0] + dir[0] * len, J[1] + dir[1] * len]]));
    };
  if (v[0] * acc.nIn[0] + v[1] * acc.nIn[1] < 0.5) return null;
  const iv = along(A1, v);
  if (!iv || iv[1] < d0) return null;
  let label = "";
  const band = 2 * d0 + w, tPm = Math.min(iv[1] / 2, d0), Pm = at(tPm), cw = along(Pm, u), crossW = cw ? cw[1] - cw[0] : 0;
  // feltets største dybde (mange linjer på tvers), og dybden langs stamveien
  let depth = iv[1];
  cw && [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9].forEach((f) => {
    const o = cw[0] + f * (cw[1] - cw[0]), q = [Pm[0] + u[0] * o, Pm[1] + u[1] * o], a = along(q, v);
    a && (depth = Math.max(depth, tPm + a[1]));
  });
  if (crossW <= band + 0.6 * d0) {
    // smalt felt: én vei midt i feltet, tomter på begge sider
    const M = [Pm[0] + u[0] * ((cw[0] + cw[1]) / 2), Pm[1] + u[1] * ((cw[0] + cw[1]) / 2)], iv2 = along(M, v);
    if (!iv2 || iv2[1] - e < 0.8 * d0) return null;
    add([acc.R, acc.A, M, [M[0] + v[0] * (iv2[1] - e), M[1] + v[1] * (iv2[1] - e)]]);
    label = "Stikkvei midt i feltet";
  } else if (depth <= band + 0.6 * d0) {
    // grunt og bredt: kort stikk inn, vei på tvers midt i dybden
    const J = at(depth / 2);
    add([acc.R, acc.A, J]);
    roads[0].spine = !0;
    arms(J);
    if (roads.length < 2) return null;
    label = "Vei inn og på tvers";
  } else {
    // stort felt: stamvei innover og sideveier på tvers med to tomterekker mellom hver
    const m = Math.max(1, Math.round(depth / band));
    // stamveien midt i feltet (eller rett inn fra tilkomsten)
    const off = mid && cw ? (cw[0] + cw[1]) / 2 : 0, sh = (p) => [p[0] + u[0] * off, p[1] + u[1] * off],
      sp = along(sh(Pm), v), spD = sp ? tPm + sp[1] : iv[1],
      st = [];
    for (let k = 0; k < m; k++) {
      const t = ((k + 0.5) * depth) / m;
      t <= spD - 0.35 * d0 && st.push(t);
    }
    if (!st.length) return null;
    add(mid ? [acc.R, acc.A, sh(Pm), sh(at(st[st.length - 1]))] : [acc.R, acc.A, at(st[st.length - 1])]);
    roads[0].spine = !0;
    st.forEach((t) => arms(sh(at(t))));
    label = st.length > 1 ? `Stamvei med ${st.length} tverrveier` : "Vei inn og på tvers";
  }
  // snuplass (hammer) på blindveier over 40 m
  const ends = roads.slice(), cnt = (p) => roads.filter((r) => r.pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.6)).length;
  ends.forEach((r) => {
    const E = r.pts[r.pts.length - 1], pr = r.pts[r.pts.length - 2];
    if (cnt(E) > 1 || roadLen(r) < 40) return;
    const t = [E[0] - pr[0], E[1] - pr[1]], l = Math.hypot(...t), n = [-t[1] / l, t[0] / l],
      a = [E[0] + n[0] * 7, E[1] + n[1] * 7], b = [E[0] - n[0] * 7, E[1] - n[1] * 7];
    inside(a) && inside(b) && add([a, b]);
  });
  // stamveien må ligge inne i området
  if (!roads.every((r) => r.pts.slice(r === roads[0] ? 2 : 0).every(inside))) return null;
  return { roads, label };
}
// utvid veinettet inn i deler av feltet som ligger for langt fra vei (L-form, vinger, utstikkere)
function feltGrow(P, roads, d0, w) {
  const xs = P.flat(2).map((p) => p[0]), ys = P.flat(2).map((p) => p[1]),
    res = Math.max(1, Math.sqrt(((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))) / 25000)),
    x0 = Math.min(...xs), y1 = Math.max(...ys),
    W = Math.ceil((Math.max(...xs) - x0) / res) + 1, H = Math.ceil((y1 - Math.min(...ys)) / res) + 1,
    M = rasterFill(P, x0, y1, res, W, H),
    e = Math.min(0.55 * d0, 16);
  for (let it = 0; it < 3; it++) {
    const rr = roads.filter((r) => roadLen(r) >= 16).map((r) => ({ ...r, cum: plCum(r.pts) })),
      far = new Uint8Array(W * H);
    let nFar = 0;
    for (let k = 0; k < W * H; k++) {
      if (!M[k]) continue;
      const p = [x0 + ((k % W) + 0.5) * res, y1 - (Math.floor(k / W) + 0.5) * res];
      const dmin = Math.min(...rr.map((r) => plNear(p, r.pts, r.cum).d - r.w / 2));
      dmin > 1.35 * d0 && ((far[k] = 1), nFar++);
    }
    if (nFar * res * res < 0.6 * d0 * d0) break;
    // største sammenhengende del som ligger for langt unna
    const lab = new Int32Array(W * H);
    let best = null;
    for (let s0 = 0; s0 < W * H; s0++) {
      if (!far[s0] || lab[s0]) continue;
      const st = [s0], cells = [];
      lab[s0] = 1;
      while (st.length) {
        const q = st.pop(), x = q % W, y = (q - x) / W;
        cells.push(q);
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
          const nx = x + dx, ny = y + dy, nk = ny * W + nx;
          nx >= 0 && ny >= 0 && nx < W && ny < H && far[nk] && !lab[nk] && ((lab[nk] = 1), st.push(nk));
        });
      }
      (!best || cells.length > best.length) && (best = cells);
    }
    if (!best || best.length * res * res < 0.6 * d0 * d0) break;
    const C = best.reduce((a, q) => [a[0] + x0 + ((q % W) + 0.5) * res, a[1] + y1 - (Math.floor(q / W) + 0.5) * res], [0, 0]).map((v) => v / best.length);
    // nærmeste punkt på veinettet, og vei derfra gjennom delens midte til kanten
    let S = null, sd = 1 / 0;
    rr.forEach((r) => {
      const q = plNear(C, r.pts, r.cum);
      q.d < sd && ((sd = q.d), (S = plAt(r.pts, r.cum, q.s).p));
    });
    if (!S) break;
    const dir = [C[0] - S[0], C[1] - S[1]], dl = Math.hypot(...dir);
    if (dl < 5) break;
    const u = [dir[0] / dl, dir[1] / dl], iv = chordAt(P, [S[0] + u[0] * 0.5, S[1] + u[1] * 0.5], u).find((q) => q[0] <= 0.3 && q[1] >= -0.3);
    if (!iv || iv[1] - e < d0) break;
    const E = [S[0] + u[0] * (iv[1] - e + 0.5), S[1] + u[1] * (iv[1] - e + 0.5)];
    roads.push({ pts: [S, E], w, auto: !0 });
    // snuhammer på enden
    const n = [-u[1], u[0]], a = [E[0] + n[0] * 7, E[1] + n[1] * 7], b = [E[0] - n[0] * 7, E[1] - n[1] * 7];
    iv[1] > 40 && inPolys(a, P) && inPolys(b, P) && roads.push({ pts: [a, b], w, auto: !0 });
  }
  return roads;
}
function feltNets(n) {
  const R = lotRegion();
  if (!R) return [];
  const P = P2(R), A = Geo.area(R), mL = minLotA(),
    tgt = Math.max(mL * 1.02, (0.84 * A) / Math.max(1, n)),
    d0 = Math.max(22, Math.min(44, 1.1 * Math.sqrt(tgt))),
    w = D.roadW && D.roadW >= 4 ? D.roadW : FELT_W,
    accs = feltAccess(P);
  if (!accs.length) return [];
  const ax = lotAxis(R), out = [], seen = new Set(),
    compass = (c) => {
      const ce = L(turf.centroid(R).geometry.coordinates), a = (Math.atan2(c.A[1] - ce[1], c.A[0] - ce[0]) * 180) / Math.PI;
      return a > 45 && a <= 135 ? "nord" : a > -45 && a <= 45 ? "øst" : a > -135 && a <= -45 ? "sør" : "vest";
    };
  accs.forEach((acc, ai) => {
    const ein = Math.atan2(acc.nIn[1], acc.nIn[0]);
    [ax, ax + Math.PI / 2, ein + Math.PI / 2].forEach((phi) => [!0, !1].forEach((mid) => {
      const net = feltNet(P, acc, phi, d0, w, mid);
      if (!net) return;
      const n0 = net.roads.length;
      feltGrow(P, net.roads, d0, w);
      net.roads.length > n0 && (net.label += ` + ${net.roads.filter((r, i) => i >= n0 && roadLen(r) > 16).length} grein`);
      const key = net.roads.map((r) => r.pts.map((p) => Math.round(p[0] / 3) + "," + Math.round(p[1] / 3)).join(";")).join("|");
      if (seen.has(key)) return;
      seen.add(key);
      const len = net.roads.reduce((s, r) => s + roadLen(r), 0);
      out.push({ roads: net.roads, len, ai, label: net.label + ", fra " + compass(acc) });
    }));
  });
  // korteste vei per tomt først, men behold variasjon i tilkomst
  out.sort((a, b) => a.len - b.len);
  return out.slice(0, 6);
}

function makeLots(reset) {
  const N = D.lotN;
  if (!N) return void (D.lots = null);
  const R = lotRegion();
  if (!R) return void (D.lots = null);
  const tf = tfDefaults(),
    p = D.params;
  null == D.lotAng && (D.lotAng = lotAxis(R));
  const u = [Math.cos(D.lotAng), Math.sin(D.lotAng)],
    rg = lotRange(R, u),
    grid = "grid" === tf.method && N >= 4,
    layout = "felt" === tf.method ? "felt" : "front" === tf.method ? "front" : grid ? "grid" : "strips",
    key = `${N}|${layout}|${roadKey()}|${minLotA()}`;
  if ("felt" === layout && !myRoads().length) {
    // ingen vei ennå: lag en automatisk (kan dras og endres etterpå)
    const nets = feltNets(N);
    nets.length && (D.roads = nets[0].roads.map((r) => ({ ...r, pts: r.pts.map((p) => p.slice()) })));
  }
  const key2 = `${N}|${layout}|${roadKey()}|${minLotA()}`;
  if (reset || ("front" === layout || "felt" === layout ? !D.lotGeoms : !D.lotCuts) || D.lotGenKey !== key2) {
    D.lotGeoms = null;
    if ("felt" === layout) {
      D.lotGeoms = feltLots(N);
      D.lotCuts = [];
      D.lotPartN = null;
    } else if ("front" === layout) {
      const g = genFront(N);
      D.lotGeoms = g;
      D.lotCuts = [];
      D.lotPartN = null;
    } else {
      const g = genCuts(N, D.lotAng, layout);
      D.lotCuts = g.cuts;
      D.lotPartN = g.partN;
    }
    D.lotLayout = layout;
    D.lotGenKey = key2;
  }
  let strips = partition();
  if (!strips.some(Boolean)) return void (D.lots = null);
  strips = extendLots(strips);
  // Hovedteig: den som har eksisterende bygg, ellers den største
  const on = D.F.bygg.filter((e) => e.on);
  if (null == D.lotMain || D.lotMain >= strips.length || reset) {
    let best = 0, bv = -1, big = 0, ba = -1;
    strips.forEach((g, k) => {
      if (!g) return;
      const v = on.reduce((s, b) => s + Geo.area(Geo.inter(g, b.g)), 0),
        A = Geo.area(g);
      v > bv && ((bv = v), (best = k));
      A > ba && ((ba = A), (big = k));
    });
    D.lotMain = bv > 0 ? best : D.lotMain != null && D.lotMain < strips.length && !reset ? D.lotMain : big;
  }
  const others = strips.filter((g, k) => g && k !== D.lotMain),
    rp = roadPoly();
  let mainG = others.length ? Geo.diff(D.plot, Geo.union(others)) : D.plot;
  rp && mainG && (mainG = Geo.diff(mainG, rp));
  const ar = accessRoads();
  D.lots = strips.map((g, k) => {
    const geom = k === D.lotMain ? mainG : g;
    if (!geom) return null;
    const area = Geo.area(geom),
      fA = D.bygBase ? Geo.area(Geo.inter(geom, D.bygBase)) : area,
      byg = lotByg(geom),
      bygA = Geo.area(byg);
    let maxBYA = null != p.byaM2 && p.byaM2 > 0 ? p.byaM2 : ((p.bya || 0) / 100) * fA;
    p.byaMax > 0 && (maxBYA = Math.min(maxBYA, p.byaMax));
    // avstand til vei: til veikant for egne veier, til senterlinje for andre
    let rd = 1 / 0, rn = null;
    ar.forEach((r) => {
      const d = Math.max(0, Geo.minDist(r.geom, geom) - (r.mine ? r.w / 2 : 0));
      d < rd && ((rd = d), (rn = r));
    });
    const rdOk = rn && (rn.mine ? rd <= 1.2 : rd <= 8);
    const exist = on.filter((b) => Geo.area(Geo.inter(geom, b.g)) > 0.4 * b.area),
      existA = exist.reduce((s, b) => s + b.area, 0);
    return { k, name: "Tomt " + LOTNAME[k], col: LOTCOL[k % LOTCOL.length], g: geom, area, fA, byg, bygA, maxBYA, rd, rn, rdOk, exist: exist.length, existA, main: k === D.lotMain };
  });
  // boliger og parkering per tomt, med minste avstand mellom boligene
  if (D.showHouse) {
    const keepP = D.prop;
    D.lots.forEach((l) => l && ((l.keepExist = !!(l.exist && tf.keep)), (l.riv = !!(l.exist && !l.keepExist))));
    // lekeplass velges før boligene plasseres (ut fra forventet antall boenheter)
    const uT = (BOLIGTYPE[tf.type || "ene"] || BOLIGTYPE.ene).u,
      lekL = pickLek(tf, D.lots.filter((l) => l && !l.keepExist && !l.main).length * uT + D.lots.filter((l) => l && (l.main || l.keepExist)).length);
    const placed = keptBuildings(tf),
      order = D.lots.filter((l) => l && l.byg && !l.keepExist && !l.lek).sort((a, b) => a.bygA - b.bygA);
    order.forEach((l) => {
      sitePlan(l, tf, gapZone(placed, l.g));
      l.prop && placed.push(fpoly(l.prop.rc));
    });
    // stemmer kravet med boligene som faktisk fikk plass?
    if (lekL) {
      const U = lekUnits(),
        r = lekRule(U);
      if (r) D.lekInfo = { ...r, mode: lekL.mode, k: lekL.lot ? lekL.lot.k : null, U, area: lekL.lot ? lekL.lot.area : D.lekAreas.reduce((s2, a) => s2 + a.area, 0) };
      else if (lekL.lot) {
        // færre boenheter enn antatt: ikke krav likevel, bruk tomten til bolig
        const l = lekL.lot;
        l.lek = !1;
        l.col = LOTCOL[l.k % LOTCOL.length];
        l.byg && (sitePlan(l, tf, gapZone(placed, l.g)), l.prop && placed.push(fpoly(l.prop.rc)));
      }
    }
    D.prop = keepP;
    applyHouseEdits();
  }
  D.lotU = u;
  D.lotRg = rg;
  D.lotGrid = grid;
  lotChecks();
}
const minTxt = (m) => (m % 100 === 1 ? "over " + fmt(m - 1) : "min. " + fmt(m)) + " m²";
// bredde mot vei (fasade) og hjørnetomt – målt langs tomtegrensen der den ligger inntil vei
function lotFront(g, RR) {
  let len = 0;
  const ang = [];
  P2(g).forEach((poly) => {
    const r = poly[0];
    for (let i = 1; i < r.length; i++) {
      const a = r[i - 1], b = r[i], el = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (el < 0.05) continue;
      const n = Math.max(1, Math.round(el)), step = el / n, an = ((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 180) % 180;
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        if (RR.some((rd) => polyDistPt(q, rd.pts) - rd.w / 2 <= (rd.mine ? 1.2 : 5))) (len += step), ang.push([an, step]);
      }
    }
  });
  let corner = !1;
  if (ang.length) {
    const a0 = ang.reduce((m, x) => (x[1] > m[1] ? x : m), ang[0])[0], d = (x) => Math.min(Math.abs(x - a0), 180 - Math.abs(x - a0));
    const A = ang.filter((x) => d(x[0]) < 25).reduce((s, x) => s + x[1], 0), B = ang.filter((x) => d(x[0]) > 55).reduce((s, x) => s + x[1], 0);
    corner = A >= 5 && B >= 5;
  }
  return { len, corner };
}
function lotChecks() {
  const p = D.params,
    L = (D.lots || []).filter(Boolean),
    ny = L.length - 1,
    out = [],
    gap = p.husAvst ?? 8,
    RR = frontRoads();
  const li = D.lekInfo;
  L.forEach((l) => {
    const c = [];
    if (l.lekHost && li) c.push(["ok", `${fmt(l.lekHost.area)} m² ${li.navn.toLowerCase()} er skilt ut fra tomten`]);
    if (l.lek && li) {
      c.push(l.area >= li.need ? ["ok", `Felles ${li.navn.toLowerCase()} ${fmt(l.area)} m² (krav ${fmt(li.need)} m²)`] : ["bad", `${li.navn} ${fmt(l.area)} m² – krav ${fmt(li.need)} m²`]);
      const far = L.filter((o) => o.prop && polyDist(fpoly(o.prop.rc), l.g) > li.dist).length;
      c.push(far ? ["warn", `${far} bolig${far > 1 ? "er" : ""} ligger over ${li.dist} m fra lekeplassen`] : ["ok", `Alle boliger innen ${li.dist} m`]);
      l.rdOk || c.push(["warn", "Lekeplassen bør nås fra felles vei eller gangvei"]);
      l.checks = c;
      l.ok = !c.some((e) => "bad" === e[0]);
      return;
    }
    p.minTomt && c.push(l.area >= p.minTomt ? ["ok", `Størrelse ${minTxt(p.minTomt)}`] : ["bad", `Under minste tomt (${minTxt(p.minTomt)})`]);
    D.rule && D.rule.maxTomt && !l.main && c.push(l.area <= D.rule.maxTomt ? ["ok", `Maks ${fmt(D.rule.maxTomt)} m²`] : ["warn", `Over maks tomt ${fmt(D.rule.maxTomt)} m²`]);
    !l.main && D.bygBase && c.push(l.fA >= l.area - 2 ? ["ok", "Hele tomten i byggeformål"] : ["warn", `${fmt(l.area - l.fA)} m² LNF/annet formål følger med tomten – bygges ikke, deling kan kreve samtykke etter jordloven`]);
    c.push(
      l.rdOk
        ? ["ok", l.rn && l.rn.mine ? "Grenser til felles vei" : "Grenser til vei"]
        : l.keepExist
          ? ["ok", "Bruker eksisterende adkomst"]
          : D.tf && "plan" === D.tf.plan
            ? ["bad", `Mangler adkomst (${fmt(l.rd)} m til vei) – i et regulert felt må hver tomt ligge mot vei`]
            : l.rd < 60
            ? ["warn", `${fmt(l.rd)} m til vei – tegn felles vei fram til tomten, eller sikre vegrett over nabotomten`]
            : ["bad", "Ingen vei i nærheten – tegn felles vei"],
    );
    c.push(l.bygA >= 60 ? ["ok", `Byggbart ${fmt(l.bygA)} m²`] : l.exist ? ["ok", "Har eksisterende bygg"] : ["bad", `Lite byggbart areal (${fmt(l.bygA)} m²)`]);
    const fr = lotFront(l.g, RR), mf = p.minFront || 0;
    l.front = fr.len;
    l.corner = fr.corner;
    if (l.rdOk && !l.keepExist)
      c.push(mf && fr.len < mf - 0.05 ? ["bad", `Bare ${fmt(fr.len, 1)} m mot vei – du har satt minst ${fm1(mf)} m`] : ["ok", `${fmt(fr.len)} m mot vei${fr.corner ? " · hjørnetomt" : ""}`]);
    const tf = D.tf || {};
    if (D.showHouse && !l.keepExist) {
      const tn = (BOLIGTYPE[tf.type || "ene"] || BOLIGTYPE.ene).navn;
      c.push(l.prop ? ["ok", `${tn} ${fmt(l.prop.w, 1)}×${fmt(l.prop.d, 1)} m`] : ["bad", l.noRoom || `${tn} får ikke plass`]);
      if (l.prop) {
        l.pad && l.pad.drive && c.push(["ok", `Innkjøring fra felles vei${l.drvLen > 0.4 ? ` (${fmt(l.drvLen, 1)} m)` : ""} med 2 p-plasser`]);
        const got = (l.gar ? 2 : 0) + (l.pad ? l.pad.n : 0);
        tf.park && c.push(got >= (l.req || 2) && !l.parkClash ? ["ok", `${got} p-plasser${l.gar ? " (garasje + oppstilling)" : ""}`] : ["warn", `Parkering: ${got} av ${l.req || 2} plasser får plass`]);
        const nd = houseGapTo(l);
        gap > 0 && c.push(nd >= gap - 0.05 ? ["ok", `${isFinite(nd) ? fmt(nd, 1) + " m" : "God avstand"} til nærmeste bolig (min. ${fm1(gap)} m)`] : ["bad", `Bare ${fmt(nd, 1)} m til nabobolig – krav ${fm1(gap)} m (ellers brannvegg)`]);
        "plan" !== tf.plan && D.kommune && D.kommune.kunEnebolig && "ene" !== tf.type && !l.main && c.push(["bad", "Uten reguleringsplan tillates bare enebolig på ny tomt"]);
        const hG = 3 * (l.prop.etg || 1) + 0.4;
        p.gesims && hG > p.gesims + 0.01 && c.push(["bad", `${l.prop.etg || 1} etasjer gir ca. ${fm1(hG)} m gesims – maks ${fm1(p.gesims)} m`]);
        const tot = l.prop.area + (l.parkBYA || 0);
        c.push(tot <= l.maxBYA + 0.5 ? ["ok", `BYA ${fmt(tot)} av ${fmt(l.maxBYA)} m² (${fmt((100 * tot) / l.maxBYA)} %)${l.parkRes ? `, inkl. ${fmt(l.parkBYA)} m² til ${l.req} p-plasser` : ""}`] : ["bad", `BYA ${fmt(tot)} over maks ${fmt(l.maxBYA)} m²`]);
        if (p.mua > 0) {
          const ute = l.area - tot - 25,
            need = p.mua * (l.prop.u || 1);
          c.push(ute >= need ? ["ok", `Uteareal ca. ${fmt(ute)} m² (krav ${fmt(need)} m²)`] : ["bad", `For lite uteareal: ca. ${fmt(ute)} av ${fmt(need)} m²`]);
        }
      }
    }
    l.riv && c.push(["warn", "Forutsetter riving av eksisterende bygg"]);
    l.checks = c;
    l.ok = !c.some((e) => "bad" === e[0]);
  });
  const planMode = D.tf && "plan" === D.tf.plan;
  planMode && ny > 0 && out.push(["info", "Forutsetter ny reguleringsplan – antall nye tomter er ikke begrenset av kommuneplanens unntak"]);
  null != p.nyeTomter &&
    !planMode &&
    out.push(
      ny <= p.nyeTomter
        ? ["ok", `${ny} ny tomt${ny > 1 ? "er" : ""} – innenfor kommuneplanen (maks ${p.nyeTomter} uten reguleringsplan)`]
        : ["bad", p.nyeTomter ? `${ny} nye tomter, men kommuneplanen tillater bare ${p.nyeTomter} uten reguleringsplan` : "Kommuneplanen krever reguleringsplan for ny grunneiendom"],
    );
  !planMode && ny >= 4 && null == p.nyeTomter && out.push(["warn", `${ny} nye tomter vil normalt kreve reguleringsplan (pbl § 12-1)`]);
  D.F.nve.some((e) => 0 === e.dist && "skred" === e.kind) || (D.warn || []).some((e) => /310/.test(e.code))
    ? out.push(["warn", "Skredaktsomhet: hver tomt må dokumenteres sikker (TEK17 § 7-3) før deling godkjennes"])
    : 0;
  D.lnfA > 20 && out.push(["info", `LNF-delen (${fmt(D.lnfA)} m²) blir liggende på hovedteigen`]);
  roadChecks().forEach((x) => out.push(x));
  // lekeplass
  const U = lekUnits(),
    lr = lekRule(U);
  if (li) {
    const la = D.lekAreas || [],
      hs = L.filter((o) => o.prop).map((o) => fpoly(o.prop.rc)),
      farN = la.length ? hs.filter((h) => !la.some((a) => polyDist(h, a.g) <= li.dist)).length : 0;
    out.push([li.std ? "warn" : "ok", `${U} boenheter gir krav om ${li.navn.toLowerCase()} på minst ${fmt(li.need)} m² innen ${li.dist} m (${li.ref}). ${la.length ? `${la.length} lekeplass${la.length > 1 ? "er" : ""} på ${la.map((a) => fmt(a.area)).join(" + ")} m² er satt av` : `Tomt ${LOTNAME[li.k]} er satt av`}.`]);
    la.length && out.push(farN ? ["warn", `${farN} bolig${farN > 1 ? "er" : ""} ligger over ${li.dist} m fra nærmeste lekeplass`] : ["ok", `Alle boliger har lekeplass innen ${li.dist} m`]);
  }
  else if (lr && planMode && D.tf && !D.tf.lek) out.push(["bad", `${U} boenheter krever ${lr.navn.toLowerCase()} på minst ${fmt(lr.need)} m² (${lr.ref}) – slå på lekeplass`]);
  else if (lr && !planMode) out.push(["info", `Ved regulering vil ${U} boenheter kreve ${lr.navn.toLowerCase()} på minst ${fmt(lr.need)} m² (${lr.ref})`]);
  const rd = adkomst();
  rd &&
    out.push([
      "info",
      "K" === rd.cat ? "Ny eller utvidet avkjørsel fra kommunal vei krever tillatelse fra kommunen" : "F" === rd.cat ? "Avkjørsel fra fylkesvei krever tillatelse fra fylkeskommunen" : "E" === rd.cat || "R" === rd.cat ? "Avkjørsel fra riks-/europavei krever tillatelse fra Statens vegvesen" : "Privat vei: avklar vegrett for de nye tomtene med veieier/veglag",
    ]);
  out.push(["info", "Deling søkes etter pbl § 20-1 m, med oppmålingsforretning etter matrikkelloven"]);
  D.lotGlobal = out;
}
// korteste avstand fra boligen på en tomt til andre boliger (nye og eksisterende)
function houseGapTo(l) {
  if (!l.prop) return 1 / 0;
  const me = fpoly(l.prop.rc),
    gap = D.params.husAvst ?? 8,
    mb = bboxL(me);
  let best = 1 / 0;
  const test = (g) => {
    const bb = g._bb || (g._bb = bboxL(g));
    if (!bbNear(bb, mb, gap + 6)) return;
    best = Math.min(best, polyDist(me, g));
  };
  D.lots.forEach((o) => o && o !== l && o.prop && !o.keepExist && test(fpoly(o.prop.rc)));
  keptBuildings(D.tf || {}).forEach(test);
  return best;
}
// avstand mellom to polygoner (0 hvis de overlapper)
function polyDist(a, b) {
  const A = P2(a)[0][0],
    B = P2(b)[0][0];
  if (A.some((p) => pip(p, B)) || B.some((p) => pip(p, A))) return 0;
  const seg = (p, q, r) => {
    const dx = r[0] - q[0], dy = r[1] - q[1], t = Math.max(0, Math.min(1, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - q[0] - t * dx, p[1] - q[1] - t * dy);
  };
  let m = 1 / 0;
  for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < B.length - 1; j++) m = Math.min(m, seg(A[i], B[j], B[j + 1]), seg(B[j], A[i], A[i + 1]));
  return m;
}
function lotsSVG(o) {
  if (!D.lots) return "";
  const i = (e) =>
    P2(e)
      .map((e) => e.map((e) => "M" + e.map((e) => e[0].toFixed(2) + " " + (-e[1]).toFixed(2)).join("L") + "Z").join(""))
      .join("");
  let d = "";
  D.lots.forEach((l) => {
    if (!l) return;
    // avviksvisning: tomter med avvik i rødt, de andre dempet
    const dv = "dev" === D.lotView, isDev = dv && l.checks && l.checks.some((c) => "bad" === c[0] || "warn" === c[0]), hi = D.lotHi === l.k && D.lotView;
    d += `<path d="${i(l.g)}" fill="${isDev ? "#b23a30" : l.col}" fill-opacity="${dv ? (isDev ? 0.22 : 0.05) : l.main ? 0.1 : l.lek ? 0.28 : 0.2}" stroke="${isDev ? "#b23a30" : dv ? "#9a9a92" : l.col}" stroke-width="${(isDev || hi ? 0.55 : 0.32) * o}" fill-rule="evenodd" data-i="L${l.k}"/>`;
    l.lek && (d += lekSVG(l, o));
  });
  d += lekAreasSVG(o);
  D.lots.forEach((l) => {
  });
  D.lots.forEach((l) => {
    if (!l) return;
    let pt;
    try {
      pt = L(labelPt(Geo.inter(l.g, lotRegion()) || l.g));
    } catch (e) {
      return;
    }
    const many = D.lots.filter(Boolean).length > 10;
    // mange tomter: bokstaven står i huset, ellers over huset med areal under
    const inHouse = many && l.prop && D.showHouse;
    inHouse ? (pt = l.prop.c) : l.prop && D.showHouse && (pt = [pt[0], Math.max(...l.prop.rc.map((q) => q[1])) + 3.2 * o]);
    const lab = inHouse
      ? `<text x="${pt[0]}" y="${-pt[1]}" font-size="${1.25 * o}" text-anchor="middle" dominant-baseline="central" font-weight="700" fill="#fff" style="pointer-events:none">${LOTNAME[l.k]}</text>`
      : `<text x="${pt[0]}" y="${-pt[1]}" font-size="${(many ? 1.4 : 1.9) * o}" text-anchor="middle" font-weight="700" fill="${l.col}" stroke="#fff" stroke-width="${0.5 * o}" paint-order="stroke" style="pointer-events:none">${l.lek ? "Lekeplass" : LOTNAME[l.k]}${l.main && !many ? " (hoved)" : ""}</text>${many ? "" : `<text x="${pt[0]}" y="${-pt[1] + 2.2 * o}" font-size="${1.5 * o}" text-anchor="middle" fill="#16181a" stroke="#fff" stroke-width="${0.45 * o}" paint-order="stroke" style="pointer-events:none">${fmt(l.area)} m²</text>`}`;
    D.showHouse && (d += siteSVG(l, o));
    if (l.prop && D.showHouse) {
      const e = l.prop.rc;
      d += `<path d="M${e.map((e) => e[0] + " " + -e[1]).join("L")}Z" fill="#e8964a" fill-opacity=".95" stroke="#8a4a10" stroke-width="${0.22 * o}" data-h="${l.k}" class="hus" style="cursor:move"><title>Dra for å flytte – klikk for å strekke</title></path>`;
      l.gar &&
        (d += `<path d="M${l.gar.rc.map((e) => e[0] + " " + -e[1]).join("L")}Z" fill="#b9b3a8" stroke="#5f5a52" stroke-width="${0.2 * o}" data-g="${l.k}" class="hus" style="cursor:move"><title>Garasje – dra for å flytte</title></path>`);
    }
    d += lab;
  });
  d += cutHandlesSVG(hScale());
  return d;
}
function drawLots() {
  const g = $("#lotsL");
  if (!g) return;
  drawRoads();
  if (D.roadMode) return void (g.innerHTML = "");
  const o = Math.max(VB0[2], VB0[3]) / 100;
  g.innerHTML = lotsSVG(o);
  drawSel();
}
const CHIP = { ok: "ok", warn: "warn", bad: "bad", info: "info" };
function lotTable(compact) {
  if (!D.lots) return "";
  const L = D.lots.filter(Boolean);
  return (
    `<table class="t lt"><tr><th>Tomt</th><th>Areal</th>${compact ? "" : "<th>I byggeformål</th><th>Maks BYA</th>"}<th>Byggbart</th>${compact ? "" : "<th>Enebolig</th><th>Vei</th><th>Vurdering</th>"}</tr>` +
    L.map(
      (l) =>
        `<tr data-lot="${l.k}"><td><b style="color:${l.col}">${l.name}</b>${l.main ? '<div style="font-size:11.5px;color:var(--muted)">hovedteig' + (l.exist ? " · har bygg" : "") + "</div>" : ""}</td><td>${fmt(l.area)} m²</td>${compact ? "" : `<td>${fmt(l.fA)} m²</td><td>${fmt(l.maxBYA)} m²</td>`}<td>${fmt(l.bygA)} m²</td>${compact ? "" : `<td>${l.keepExist ? "Eksisterende" : l.prop ? `${fmt(l.prop.w, 1)}×${fmt(l.prop.d, 1)} m<div style="font-size:11.5px;color:var(--muted)">${fmt(l.prop.area)} m² BYA · ${fmt(l.prop.area * (l.prop.etg || 1))} m² BRA</div>` : "–"}</td><td>${l.rd <= 3 ? "Grenser til vei" : isFinite(l.rd) ? fmt(l.rd) + " m" : "–"}</td><td>${l.checks.map((c) => `<span class="chip ${CHIP[c[0]]}" style="margin:0 4px 4px 0">${esc(c[1])}</span>`).join("")}</td>`}</tr>`,
    ).join("") +
    "</table>"
  );
}
function renderLotSide() {
  const el = $("#lotSide");
  if (!el) return;
  if (!D.lots) return void (el.innerHTML = "");
  el.innerHTML = `<h4 style="margin-top:16px">Fradeling</h4>${lotTable(!0)}<div style="margin-top:8px">${D.lotGlobal
    .filter((e) => "info" !== e[0])
    .map((c) => `<div class="chip ${CHIP[c[0]]}" style="white-space:normal;margin:0 0 5px;border-radius:7px;display:block">${esc(c[1])}</div>`)
    .join("")}</div><p style="font-size:12px;color:var(--muted);margin:6px 0 0">Dra de stiplede delelinjene i kartet. Klikk på en tomt for å gjøre den til hovedteig.</p>`;
}
function renderLotSec() {
  const el = $("#lotSec");
  if (!el) return;
  if (!D.lots) return void (el.innerHTML = "");
  const L = D.lots.filter(Boolean),
    cnt = (l, t) => (l.checks || []).filter((c) => t === c[0]).length,
    dev = L.filter((l) => cnt(l, "bad") || cnt(l, "warn")),
    glob = (D.lotGlobal || []).filter((c) => "bad" === c[0] || "warn" === c[0]),
    areas = L.filter((l) => !l.main && !l.lek).map((l) => l.area),
    v = D.lotView || "",
    nDev = dev.length + glob.length,
    card = (l) => {
      const bad = cnt(l, "bad"), warn = cnt(l, "warn");
      return `<details class="lotc" data-lot="${l.k}" ${"dev" === v || D._lotOpen === l.k ? "open" : ""}><summary><i style="background:${l.col}"></i><b>${l.name}</b>${l.main ? "<em>hovedteig</em>" : l.lek ? "<em>lekeplass</em>" : ""}<span>${fmt(l.area)} m²</span><span class="chip ${bad ? "bad" : warn ? "warn" : "ok"}">${bad ? bad + " avvik" : warn ? warn + " sjekk" : "OK"}</span></summary>
      <div class="lotb"><div class="kv"><span>I byggeformål</span><b>${fmt(l.fA)} m²</b><span>Maks BYA</span><b>${fmt(l.maxBYA)} m²</b><span>Byggbart</span><b>${fmt(l.bygA)} m²</b>${l.prop ? `<span>Bolig</span><b>${fmt(l.prop.w, 1)} × ${fmt(l.prop.d, 1)} m · ${fmt(l.prop.area * (l.prop.etg || 1))} m² BRA</b>` : l.keepExist ? "<span>Bolig</span><b>Eksisterende</b>" : ""}${l.prop ? `<span>Til nærmeste bolig</span><b>${isFinite(houseGapTo(l)) ? fmt(houseGapTo(l), 1) + " m" : "–"}</b>` : ""}</div>
      ${(l.checks || []).filter((c) => "dev" !== v || "bad" === c[0] || "warn" === c[0]).map((c) => `<div class="ck2"><span class="dot ${c[0]}"></span>${esc(c[1])}</div>`).join("")}<div class="lotbtns">${l.main ? "" : `<button class="btn sm" data-main="${l.k}">Gjør til hovedteig</button>`}${l.lek ? '<button class="btn sm" data-lek="auto">Velg lekeplass automatisk</button>' : !l.main && D.tf && "plan" === D.tf.plan && D.tf.lek ? `<button class="btn sm" data-lek="${l.k}">Bruk som lekeplass</button>` : ""}</div></div></details>`;
    },
    globHTML = (list) => (list.length ? `<div class="glob">${list.map((c) => `<div class="ck2"><span class="dot ${c[0]}"></span>${esc(c[1])}</div>`).join("")}</div>` : "");
  // kompakt: én linje med tall. Listen og avvikene vises bare når man ber om dem
  el.innerHTML = `<div class="lotsum"><div><h5 class="tfh">Tomtene</h5><span>${L.length} tomter${areas.length ? ` · ${fmt(Math.min(...areas))}–${fmt(Math.max(...areas))} m²` : ""}</span></div>
    <div class="seg" id="lotView"><button data-v="all" class="${"all" === v ? "on" : ""}">Liste</button><button data-v="dev" class="${"dev" === v ? "on" : ""}${nDev ? " hasdev" : ""}">${nDev ? `Avvik (${nDev})` : "Ingen avvik"}</button></div></div>
    ${"dev" === v ? (nDev ? `<p class="hint">Tomter med avvik er markert rødt i kartet. Klikk en tomt i kartet for detaljer.</p>${dev.map(card).join("")}${globHTML(glob)}` : '<p class="hint">Alle tomtene følger reglene.</p>') : "all" === v ? L.map(card).join("") + globHTML(D.lotGlobal || []) : ""}`;
  el.querySelectorAll("#lotView button").forEach((b) => (b.onclick = () => ((D.lotView = D.lotView === b.dataset.v ? "" : b.dataset.v), renderLotSec(), drawLots())));
  el.querySelectorAll("details[data-lot]").forEach((d) => d.addEventListener("toggle", () => d.open && D.lotHi !== +d.dataset.lot && ((D._lotOpen = +d.dataset.lot), (D.lotHi = +d.dataset.lot), drawLots())));
  el.querySelectorAll("[data-main]").forEach((b) => (b.onclick = () => ((D.lotMain = +b.dataset.main), (D.tfSel = -1), makeLots(!1), tfRefresh())));
  el.querySelectorAll("[data-lek]").forEach((b) => (b.onclick = () => ((D.lekK = "auto" === b.dataset.lek ? null : +b.dataset.lek), (D.tfSel = -1), makeLots(!1), tfRefresh())));
}
let _lotT = 0;
function lotsChanged(full) {
  drawLots();
  renderLotSide();
  if (full) {
    D.tfSel = -1;
    renderLotSec();
    renderTFOut();
    clearTimeout(_lotT);
    _lotT = setTimeout(() => R3 && R3.refresh && R3.refresh(), 60);
  }
}
function setLotN(n) {
  D.lotN = n;
  n ? makeLots(!0) : (D.lots = null);
  syncTools();
  drawMap(!0);
  renderLotSide();
  renderLotSec();
  R3 && R3.refresh && R3.refresh();
}

// ===== Bakgrunnskart/teksturer i lokale UTM-koordinater (samme utsnitt som terrenget) =====
function texExt() {
  const T = D.T;
  if (T) return { x0: T.x0, y1: T.y1, w: T.W * T.res, h: T.H * T.res };
  const r = D.RT || D.R;
  return { x0: -r, y1: r, w: 2 * r, h: 2 * r };
}
function loadImg(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => ok(im);
    im.onerror = () => no(new Error("bilde"));
    im.src = src;
  });
}
function wmsURL(base, layers, ext, N, fmtS) {
  return (
    base +
    "?" +
    new URLSearchParams({
      SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: layers, STYLES: "", CRS: "EPSG:25833",
      BBOX: [O[0] + ext.x0, O[1] + ext.y1 - ext.h, O[0] + ext.x0 + ext.w, O[1] + ext.y1].join(","),
      WIDTH: N, HEIGHT: N, FORMAT: fmtS || "image/png", TRANSPARENT: "true",
    })
  );
}
async function texFoto(ext, N) {
  // Esri World Imagery (web mercator-fliser) omprojisert til UTM33
  const lat = D.c[1],
    z = Math.max(12, Math.min(18, Math.round(Math.log2((156543.03 * Math.cos((lat * Math.PI) / 180)) / (ext.w / N))))),
    S = 256 * 2 ** z,
    mp = (ll) => [((ll[0] + 180) / 360) * S, ((1 - Math.log(Math.tan((ll[1] * Math.PI) / 180) + 1 / Math.cos((ll[1] * Math.PI) / 180)) / Math.PI) / 2) * S],
    cs = [[ext.x0, ext.y1], [ext.x0 + ext.w, ext.y1], [ext.x0, ext.y1 - ext.h], [ext.x0 + ext.w, ext.y1 - ext.h]].map((p) => mp(LL(p))),
    tx0 = Math.floor(Math.min(...cs.map((c) => c[0])) / 256), tx1 = Math.floor(Math.max(...cs.map((c) => c[0])) / 256),
    ty0 = Math.floor(Math.min(...cs.map((c) => c[1])) / 256), ty1 = Math.floor(Math.max(...cs.map((c) => c[1])) / 256),
    nx = tx1 - tx0 + 1, ny = ty1 - ty0 + 1;
  if (nx * ny > 120) throw new Error("for mange fliser");
  const mos = document.createElement("canvas");
  ((mos.width = 256 * nx), (mos.height = 256 * ny));
  const mc = mos.getContext("2d"), jobs = [];
  let fail = 0;
  for (let y = ty0; y <= ty1; y++)
    for (let x = tx0; x <= tx1; x++)
      jobs.push(() =>
        loadImg(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`)
          .then((im) => mc.drawImage(im, 256 * (x - tx0), 256 * (y - ty0)))
          .catch(() => fail++),
      );
  for (let i = 0; i < jobs.length; i += 10) await Promise.all(jobs.slice(i, i + 10).map((f) => f()));
  if (fail > jobs.length / 2) throw new Error("flyfoto svarte ikke");
  const src = mc.getImageData(0, 0, mos.width, mos.height).data,
    W = mos.width, H = mos.height,
    out = document.createElement("canvas");
  ((out.width = N), (out.height = N));
  const oc = out.getContext("2d"), od = oc.createImageData(N, N), q = 16, G = N / q + 1, map = new Float32Array(G * G * 2);
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const m = mp(LL([ext.x0 + ((i * q) / N) * ext.w, ext.y1 - ((j * q) / N) * ext.h]));
      ((map[2 * (j * G + i)] = m[0] - 256 * tx0), (map[2 * (j * G + i) + 1] = m[1] - 256 * ty0));
    }
  for (let py = 0; py < N; py++) {
    const gj = Math.min(G - 2, Math.floor(py / q)), fy = (py - gj * q) / q;
    for (let px = 0; px < N; px++) {
      const gi = Math.min(G - 2, Math.floor(px / q)), fx = (px - gi * q) / q,
        a = 2 * (gj * G + gi), b = a + 2, c = a + 2 * G, d = c + 2,
        X = (map[a] * (1 - fx) + map[b] * fx) * (1 - fy) + (map[c] * (1 - fx) + map[d] * fx) * fy,
        Y = (map[a + 1] * (1 - fx) + map[b + 1] * fx) * (1 - fy) + (map[c + 1] * (1 - fx) + map[d + 1] * fx) * fy,
        sx = Math.max(0, Math.min(W - 1, X | 0)), sy = Math.max(0, Math.min(H - 1, Y | 0)),
        si = 4 * (sy * W + sx), oi = 4 * (py * N + px);
      ((od.data[oi] = src[si]), (od.data[oi + 1] = src[si + 1]), (od.data[oi + 2] = src[si + 2]), (od.data[oi + 3] = 255));
    }
  }
  oc.putImageData(od, 0, 0);
  return out;
}
async function texKart(ext, N) {
  const im = await loadImg(wmsURL("https://wms.geonorge.no/skwms1/wms.topo", "topo", ext, N));
  const c = document.createElement("canvas");
  ((c.width = N), (c.height = N));
  const x = c.getContext("2d");
  ((x.fillStyle = "#f4f2ec"), x.fillRect(0, 0, N, N), x.drawImage(im, 0, 0, N, N));
  return c;
}
async function texPlan(ext, N) {
  const c = document.createElement("canvas");
  ((c.width = N), (c.height = N));
  const x = c.getContext("2d");
  x.fillStyle = "#f4f2ec";
  x.fillRect(0, 0, N, N);
  try {
    const k = await texKart(ext, N);
    ((x.globalAlpha = 0.45), (x.filter = "grayscale(1)"), x.drawImage(k, 0, 0), (x.filter = "none"), (x.globalAlpha = 1));
  } catch (e) {}
  const lays = [
    [DIBK_KP, "arealformal_kp,arealformal_kdp,hensynssone-bestemmelsesomrade_kp,juridisklinje_kp"],
    [DIBK_RP, "arealformal_vn2,hensynssoner_vn2,rpjuridisklinje_vn2"],
  ];
  let ok = 0;
  for (const [b, l] of lays)
    try {
      const im = await loadImg(wmsURL(b, l, ext, N));
      ((x.globalAlpha = 0.85), x.drawImage(im, 0, 0, N, N), (x.globalAlpha = 1), ok++);
    } catch (e) {}
  if (!ok) throw new Error("plankart svarte ikke");
  return c;
}
function texTerreng(ext, N) {
  const c = document.createElement("canvas");
  ((c.width = N), (c.height = N));
  const x = c.getContext("2d");
  if (!D.T) return ((x.fillStyle = "#e9e5da"), x.fillRect(0, 0, N, N), c);
  const T = D.T, hs = new Image();
  return new Promise((ok) => {
    hs.onload = () => {
      x.drawImage(hs, 0, 0, N, N);
      // fargelegg formål svakt
      const P = (p) => [((p[0] - ext.x0) / ext.w) * N, ((ext.y1 - p[1]) / ext.h) * N];
      [...D.F.kpformal.map((e) => ({ ...e, kp: 1 })), ...D.F.formal].forEach((f) => {
        x.fillStyle = CATCOL[f.cat] || "#ddd";
        x.globalAlpha = f.kp && D.F.formal.length ? 0.22 : 0.42;
        x.beginPath();
        P2(f.geom).forEach((poly) => poly.forEach((ring) => ring.forEach((p, i) => (i ? x.lineTo(...P(p)) : x.moveTo(...P(p))))));
        x.fill("evenodd");
      });
      x.globalAlpha = 1;
      ok(c);
    };
    hs.src = D._hs || (D._hs = hillshade());
  });
}
async function getTex(kind) {
  D.tex = D.tex || {};
  if (D.tex[kind]) return D.tex[kind];
  const ext = texExt(),
    N = "foto" === kind ? 1536 : 2048,
    f = { foto: texFoto, kart: texKart, plan: texPlan, terreng: texTerreng }[kind];
  return (D.tex[kind] = Promise.resolve(f(ext, N)).catch((e) => {
    delete D.tex[kind];
    throw e;
  }));
}
// Tegner byggbart areal, tomtegrense og fradeling oppå et bakgrunnskart (for 3D-drapering)
function drawOverlay(x, N, ext) {
  const P = (p) => [((p[0] - ext.x0) / ext.w) * N, ((ext.y1 - p[1]) / ext.h) * N],
    path = (g) => {
      x.beginPath();
      P2(g).forEach((poly) => poly.forEach((ring) => ring.forEach((p, i) => (i ? x.lineTo(...P(p)) : x.moveTo(...P(p))))));
    },
    px = N / ext.w;
  if (D.byg && D.layers.byg) {
    path(D.byg);
    x.fillStyle = "rgba(47,122,79,.42)";
    x.fill("evenodd");
    x.setLineDash([5 * px, 2.5 * px]);
    x.lineWidth = Math.max(2, 0.6 * px);
    x.strokeStyle = "#1f6b3f";
    x.stroke();
    x.setLineDash([]);
  }
  (D.warn || []).forEach((w) => {
    if (!D.layers.byg) return;
    path(Geo.inter(w.g, Geo.buffer(D.plot, 40)) || w.g);
    x.setLineDash([3 * px, 2 * px]);
    x.lineWidth = Math.max(1.5, 0.35 * px);
    x.strokeStyle = "rgba(122,79,160,.8)";
    x.stroke();
    x.setLineDash([]);
  });
  D.F.teiger.forEach((t) => {
    if (t.own) return;
    path(t.g);
    x.lineWidth = Math.max(1, 0.25 * px);
    x.strokeStyle = "rgba(40,40,40,.55)";
    x.stroke();
  });
  (D.lots || []).forEach((l) => {
    if (!l) return;
    path(l.g);
    x.fillStyle = l.col + (l.main ? "1c" : "38");
    x.fill("evenodd");
    x.lineWidth = Math.max(2.5, 0.7 * px);
    x.strokeStyle = l.col;
    x.stroke();
    try {
      const pt = P(L(labelPt(Geo.inter(l.g, lotRegion()) || l.g))),
        fs = Math.max(22, 6.5 * px);
      x.font = `700 ${fs}px Inter, sans-serif`;
      x.textAlign = "center";
      x.lineWidth = fs / 4;
      x.strokeStyle = "#fff";
      x.fillStyle = l.col;
      const t = LOTNAME[l.k] + " · " + fmt(l.area) + " m²";
      (x.strokeText(t, pt[0], pt[1]), x.fillText(t, pt[0], pt[1]));
    } catch (e) {}
  });
  D.showHouse &&
    (D.lots || []).forEach((l) => {
      if (!l) return;
      l.drv && (path(l.drv), (x.fillStyle = "#c9c5bd"), x.fill("nonzero"));
      if (l.pad) {
        x.beginPath();
        l.pad.rc.forEach((q, i) => (i ? x.lineTo(...P(q)) : x.moveTo(...P(q))));
        x.closePath();
        x.fillStyle = "#c9c5bd";
        x.fill();
      }
    });
  const rp = roadPoly();
  rp && (path(rp), (x.fillStyle = "#b9b4aa"), x.fill("nonzero"), (x.lineWidth = Math.max(1.5, 0.3 * px)), (x.strokeStyle = "#7d786e"), x.stroke());
  path(D.plot);
  x.lineWidth = Math.max(3, 0.9 * px);
  x.strokeStyle = "#b5362c";
  x.stroke();
}

// ===== Verktøylinje for situasjonskartet og regelpanel =====
function toolsHTML() {
  return `<div class="mtools noprint" id="mapTools"><label class="tg2"><input type="checkbox" id="tByg" ${D.layers.byg ? "checked" : ""}><span>Byggbart</span></label><label class="tg2"><input type="checkbox" id="tHouse" ${D.showHouse ? "checked" : ""}><span>Hus</span></label><span class="sep"></span><div class="seg" id="tBg"><button data-v="terreng">Terreng</button><button data-v="foto">Flyfoto</button><button data-v="kart">Kart</button></div><span class="sep"></span><button class="btn sm" id="tRoad" title="Tegn felles vei på plankartet">Tegn vei</button><button class="btn sm pri" id="tTf">Testfit</button></div>`;
}
function syncTools() {
  const set = (id, v) =>
    document.querySelectorAll(`#${id} button`).forEach((b) => b.classList.toggle("on", String(b.dataset.v) === String(v)));
  set("tLots", D.lotN || 0);
  set("tBg", D.layers.bg);
  set("t3bg", D.layers.bg3);
  const a = $("#tAng");
  a && null != D.lotAng && (a.value = Math.round(((((D.lotAng * 180) / Math.PI) % 180) + 180) % 180));
  $("#tHouse") && ($("#tHouse").checked = !!D.showHouse);
  $("#t3house") && ($("#t3house").checked = !!D.showHouse);
}
function applyBg() {
  const im = $("#bgimg");
  if (!im) return;
  const k = D.layers.bg,
    cont = $("#cont");
  if ("terreng" === k) {
    im.setAttribute("href", D._hs || (D._hs = hillshade()));
    im.setAttribute("opacity", ".55");
    cont && (cont.style.display = "");
    return;
  }
  getTex(k)
    .then((c) => {
      if (D.layers.bg !== k || !$("#bgimg")) return;
      const e = texExt(), b = $("#bgimg");
      b.setAttribute("href", c._url || (c._url = c.toDataURL("image/jpeg", 0.86)));
      b.setAttribute("x", e.x0);
      b.setAttribute("y", -e.y1);
      b.setAttribute("width", e.w);
      b.setAttribute("height", e.h);
      b.setAttribute("opacity", "foto" === k ? ".9" : "plan" === k ? "1" : ".75");
      const ct = $("#cont");
      ct && (ct.style.display = "foto" === k ? "none" : "");
    })
    .catch((e) => toast("Bakgrunnskartet kunne ikke lastes (" + e.message + ")"));
}
function wireTools() {
  const seg = (id, f) =>
    document.querySelectorAll(`#${id} button`).forEach((b) => (b.onclick = () => f(b.dataset.v)));
  $("#tTf").onclick = () => openTF();
  $("#tRoad") && ($("#tRoad").onclick = () => (setView("kart"), roadMode(!0)));
  seg("tBg", (v) => {
    D.layers.bg = v;
    syncTools();
    applyBg();
  });
  $("#tByg").onchange = (e) => {
    D.layers.byg = e.target.checked;
    drawMap(!0);
    R3 && R3.refresh && R3.refresh();
  };
  const house = (v) => {
    D.showHouse = v;
    D.lots && makeLots(!1);
    syncTools();
    drawMap(!0);
    renderLotSec();
    R3 && R3.refresh && R3.refresh();
  };
  $("#tHouse").onchange = (e) => house(e.target.checked);
  $("#t3house") && ($("#t3house").onchange = (e) => house(e.target.checked));
  syncTools();
}
function regelHTML() {
  const p = D.params,
    k = D.kommune,
    r = D.rule,
    rows = [],
    src = (x) => ("kpa" === x ? `<span class="chip info">Kommuneplan</span>` : "std" === x ? `<span class="chip mute">Standard</span>` : "");
  const planTxt = D.regulert
    ? `Reguleringsplan «${esc(D.mainPlan ? D.mainPlan.name : "")}»${D.mainPlan && D.mainPlan.date ? " (" + esc(D.mainPlan.date) + ")" : ""}. ${"plan" === D.bya.src ? "Utnyttelsen er hentet fra plandataene." : "Plandataene har ikke utnyttelse – kommuneplanens tall er brukt som utgangspunkt. Last opp reguleringsbestemmelsene under «Mulighet» for riktige tall."}${D.rpNewer ? "" : " Planen er eldre enn kommuneplanen; ved motstrid kan kommuneplanen gå foran."}`
    : k
      ? `${esc(k.plan)}${r && r.ref ? " – " + esc(r.ref) : ""}${k.usikker ? ' <span class="chip warn">kontroller</span>' : ""}`
      : `Ingen lagrede bestemmelser for ${esc(D.p.kommunenavn || "kommunen")}. Standardverdier er brukt – last opp planbestemmelsene under «Mulighet».`;
  rows.push(["Gjeldende plan", planTxt + (k && k.url ? ` · <a href="${esc(k.url)}" target="_blank" rel="noopener">bestemmelser (PDF)</a>` : ""), ""]);
  rows.push([
    "Utnyttelse",
    `${p.byaM2 ? fmt(p.byaM2) + " m² BYA" : fmt(p.bya) + " % BYA av " + fmt(D.byaBase) + " m²" + (D.lnfA > 20 && !D.dispOnly ? " (bare byggeformålet)" : "")}${p.byaMax ? ", maks " + fmt(p.byaMax) + " m²" : ""} = <b>${fmt(D.maxBYA)} m²</b>`,
    src("kpa" === D.bya.src ? "kpa" : "antatt" === D.bya.src ? "std" : ""),
  ]);
  rows.push(["Høyder", `Gesims ${fm1(p.gesims)} m, møne ${fm1(p.mone)} m over gjennomsnittlig planert terreng`, src(D.psrc.gesims)]);
  rows.push(["Avstand nabogrense", `${fmt(p.nabo, 1)} m (pbl § 29-4). Garasje under 50 m²: ${fm1(p.garNabo ?? 1)} m`, ""]);
  rows.push(["Avstand mellom boliger", `${fm1(p.husAvst ?? 8)} m (TEK17 § 11-6 – mindre krever brannvegg)`, src("std")]);
  const vl = D.F.roads.filter((r) => r.setback > 0);
  rows.push([
    "Avstand til vei",
    `${vl.length ? vl.map((r) => `${esc(roadRef(r))}: ${r.setback} m fra senterlinje (veglova § 29)`).join("<br>") + "<br>" : D.regulert ? "Offentlig vei: byggegrense i reguleringsplanen<br>" : ""}Felles vei dere tegner: flytter ikke byggegrensene${(p.husVei ?? 0) > 0 ? `, men boligene holdes ${fm1(p.husVei)} m fra veikanten` : ""}`,
    src("std"),
  ]);
  p.mua > 0 && rows.push(["Uteoppholdsareal", `${fmt(p.mua)} m² per boenhet`, ""]);
  p.minTomt && rows.push(["Minste tomt ved deling", minTxt(p.minTomt), src(D.psrc.minTomt)]);
  null != p.nyeTomter && rows.push(["Nye tomter uten reguleringsplan", p.nyeTomter ? String(p.nyeTomter) : "Ingen – krever reguleringsplan", src("kpa")]);
  r && r.note && rows.push(["Fra bestemmelsene", esc(r.note), ""]);
  k && k.h310 && (D.warn || []).some((e) => /310/.test(e.code)) && rows.push(["Ras og skred (H310)", esc(k.h310), '<span class="chip warn">Krever dokumentasjon</span>']);
  k && k.extra && rows.push(["Også verdt å vite", k.extra.map(esc).join("<br>"), ""]);
  return `<div class="panel" style="margin-top:14px"><table class="t"><tr><th colspan="3">Bestemmelser lagt til grunn for byggbart areal</th></tr>${rows.map((x) => `<tr><td class="k">${x[0]}</td><td>${x[1]}</td><td style="width:150px;text-align:right">${x[2]}</td></tr>`).join("")}</table></div>`;
}

// ===== Testfit: eget arbeidsvindu for tomtedeling, boliger, parkering og innkjøring =====
const TF_MAXN = 60;
function tfMax() {
  const m = minLotA(),
    n = lotParts().reduce((s, o) => s + Math.floor(o.A / (0.98 * m)), 0);
  return Math.max(1, Math.min(TF_MAXN, n));
}
function tfLimit() {
  const mx = tfMax(),
    ny = D.params.nyeTomter;
  return D.tf && "plan" === D.tf.plan ? mx : null != ny ? Math.max(1, Math.min(mx, ny + 1)) : mx;
}
// hvor kvadratisk en tomt er: 1 = kvadrat, 0,5 = ca. 1:5
function lotCompact(g) {
  let per = 0;
  P2(g).forEach((poly) => poly.slice(0, 1).forEach((r) => { for (let i = 1; i < r.length; i++) per += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); }));
  return per ? (16 * Geo.area(g)) / (per * per) : 0;
}
function tfStats() {
  const L = (D.lots || []).filter(Boolean),
    houses = L.filter((l) => l.prop),
    kept = L.filter((l) => l.keepExist),
    unitsNew = houses.reduce((s, l) => s + (l.prop.u || 1), 0),
    maxB = L.reduce((s, l) => s + (l.keepExist ? 0 : l.maxBYA), 0),
    bad = L.reduce((s, l) => s + l.checks.filter((c) => "bad" === c[0]).length, 0) + (D.lotGlobal || []).filter((c) => "bad" === c[0]).length,
    warn = L.reduce((s, l) => s + l.checks.filter((c) => "warn" === c[0]).length, 0),
    bra = houses.reduce((s, l) => s + l.prop.area * (l.prop.etg || 1), 0),
    bya = houses.reduce((s, l) => s + l.prop.area + (l.parkBYA || 0), 0),
    areas = L.map((l) => l.area),
    maxPct = 0,
    noAcc = L.filter((l) => !l.rdOk && !l.keepExist).length;
  return {
    lots: L.length,
    houses: houses.length,
    kept: kept.length,
    units: unitsNew + kept.length,
    unitsNew,
    bra,
    bya,
    util: maxB ? bya / maxB : 0,
    bad,
    warn,
    maxPct,
    noAcc,
    minA: Math.min(...areas),
    maxA: Math.max(...areas),
    road: myRoads().reduce((s, r) => s + roadLen(r), 0),
    shape: L.reduce((s, l) => s + Math.max(0, 0.68 - lotCompact(l.g)), 0),
    score: -0.5 * myRoads().reduce((s, r) => s + roadLen(r), 0) - 160 * L.reduce((s, l) => s + Math.max(0, 0.68 - lotCompact(l.g)), 0) + 100 * unitsNew + 60 * kept.length + 0.25 * bra - 400 * bad - 6 * warn + 30 * (maxB ? bya / maxB : 0) - (Math.max(...areas) - Math.min(...areas)) / 300 - Math.max(0, maxPct - 8) - 60 * noAcc,
  };
}
const TFKEYS = ["roads", "lotN", "lotAng", "lotCuts", "lotLayout", "lotMain", "lots", "lotU", "lotRg", "lotGrid", "lotGlobal", "lotPartN", "lotGenKey", "lotGeoms"];
function tfSnap(extra) {
  const o = { method: D.tf.method, ...extra };
  TFKEYS.forEach((k) => (o[k] = "lotCuts" === k && D[k] ? D[k].map((c) => ({ ...c, p: c.p.slice() })) : "roads" === k ? myRoads().map((r) => ({ ...r, pts: r.pts.map((p) => p.slice()) })) : Array.isArray(D[k]) ? D[k].slice() : D[k]));
  o.stats = tfStats();
  // signatur: like forslag vises bare én gang (geometrien teller, ikke bare tallene)
  o.sig = `${o.lotN}|${Math.round(o.stats.units)}|${(D.lots || [])
    .filter(Boolean)
    .map((l) => {
      const c = L(labelPt(l.g));
      return Math.round(c[0] / 4) + "," + Math.round(c[1] / 4);
    })
    .sort()
    .join(";")}`;
  return o;
}
function tfApply(a) {
  TFKEYS.forEach((k) => (D[k] = "lotCuts" === k && a[k] ? a[k].map((c) => ({ ...c, p: c.p.slice() })) : "roads" === k ? (a.roads || []).map((r) => ({ ...r, pts: r.pts.map((p) => p.slice()) })) : Array.isArray(a[k]) ? a[k].slice() : a[k]));
  D.tf.method = a.method;
  D.tf.n = a.lotN;
  D.hEdit = {};
  D.sel = null;
}
// kjør en liste med kandidater, litt om gangen så vinduet ikke fryser
let _tfJob = 0;
// veiene et forslag bruker: egne tegnede veier, eller forslagets automatiske veier
function tfRoadsFor(c, manual) {
  D.roads = (c.roads && "keep" !== c.roads ? c.roads : manual).map((r) => ({ ...r, pts: r.pts.map((p) => p.slice()) }));
}
async function tfSearch(cands, title, merge) {
  const manualR = myRoads().filter((r) => !r.auto),
    job = ++_tfJob,
    tf = tfDefaults(),
    keepN = D.lotN,
    out = merge ? (D.tfAlts || []).slice() : [];
  D.showHouse = !0;
  const pr = $("#tfProg"),
    t0 = performance.now();
  for (let i = 0; i < cands.length; i++) {
    if (job !== _tfJob) return;
    if (out.length && performance.now() - t0 > 45e3) break;
    const c = cands[i];
    pr && (pr.innerHTML = `<div class="bar"><i style="width:${Math.round((100 * i) / cands.length)}%"></i></div><span>${esc(title)} … ${i + 1}/${cands.length}</span>`);
    await new Promise((r) => setTimeout(r, 0));
    try {
      D.lotN = c.n;
      tf.method = c.method;
      D.lotAng = c.ang;
      D.lotMain = null;
      D.lotCuts = null;
      D.hEdit = {};
      tfRoadsFor(c, manualR);
      makeLots(!0);
      if (!D.lots) continue;
      const s = tfSnap({ label: c.label });
      out.some((o) => o.sig === s.sig) || out.push(s);
    } catch (e) {
      console.warn(e);
    }
  }
  // for få ulike forslag? prøv flere vinkler til vi har minst 4
  const n0 = cands[0] && cands[0].n;
  if (!merge && n0 > 1 && out.length < 4) {
    const tried = new Set(cands.map((c) => c.method + ":" + c.ang.toFixed(3)));
    for (const c of tfCands(n0, !0)) {
      if (out.length >= 4 || job !== _tfJob) break;
      if (tried.has(c.method + ":" + c.ang.toFixed(3))) continue;
      await new Promise((r) => setTimeout(r, 0));
      try {
        D.lotN = c.n;
        tf.method = c.method;
        D.lotAng = c.ang;
        D.lotMain = null;
        D.lotCuts = null;
        D.hEdit = {};
        tfRoadsFor(c, manualR);
        makeLots(!0);
        if (!D.lots) continue;
        const s = tfSnap({ label: c.label });
        out.some((o) => o.sig === s.sig) || out.push(s);
      } catch (e) {}
    }
  }
  pr && (pr.innerHTML = "");
  // forslag uten avvik først – «beste utnyttelse» skal være innenfor reglene
  out.sort((a, b) => (a.stats.bad > 0) - (b.stats.bad > 0) || b.stats.score - a.stats.score);
  // vis helst varianter med boliger, men alltid minst 4 når det finnes
  const withH = out.some((o) => o.stats.houses > 0) ? out.filter((o) => o.stats.houses > 0 || 1 === o.lotN) : out,
    useful = withH.length >= 4 ? withH : [...withH, ...out.filter((o) => !withH.includes(o))];
  D.tfAlts = useful.slice(0, 8);
  D.tfSel = D.tfAlts.length ? 0 : -1;
  D.tfAlts.length ? tfApply(D.tfAlts[0]) : ((D.lotN = keepN), (D.roads = manualR), makeLots(!0));
  tfRefresh();
}
function tfCands(n, extra) {
  const R = lotRegion();
  if (!R) return [];
  const ax = lotAxis(R),
    c = [],
    deg = (a) => Math.round(((((a * 180) / Math.PI) % 180) + 180) % 180);
  if (1 === n) return [{ n: 1, method: "strips", ang: ax, label: "Hele tomten" }];
  const angs = extra ? [-36, -24, -12, 0, 12, 24, 36, 78, 90, 102].map((d) => ax + (d * Math.PI) / 180) : [ax, ax + Math.PI / 2, ax + Math.PI / 4];
  const big = n > 8 && !extra,
    roads = myRoads().length > 0;
  // feltplan: tomtene legges langs veier – egne veier, eller automatiske forslag til vei
  const manual = myRoads().filter((r) => !r.auto),
    feltOK = n >= 3 || (D.tf && "plan" === D.tf.plan);
  if (manual.length) c.push({ n, method: "felt", ang: ax, roads: "keep", label: `${n} tomter langs veien` });
  else if (feltOK)
    feltNets(n)
      .slice(0, extra ? 6 : 4)
      .forEach((net) => c.push({ n, method: "felt", ang: ax, roads: net.roads, label: `${n} tomter · ${net.label}` }));
  !c.length && frontRoads().length && c.push({ n, method: "front", ang: ax, label: `${n} tomter langs veien` });
  (big ? angs.slice(0, 2) : angs).forEach((a, i) => {
    const sn = Math.abs(Math.sin(a - ax)),
      way = sn > 0.9 ? "på langs" : sn < 0.3 ? "på tvers" : "på skrå";
    (!big || 0 === i) && c.push({ n, method: "strips", ang: a, label: `${n} tomter, striper ${way}${extra ? " " + deg(a) + "°" : ""}` });
    n >= 4 && (i < 2 || extra) && c.push({ n, method: "grid", ang: a, label: `${n} tomter i rutenett${extra ? " " + deg(a) + "°" : ""}` });
  });
  // alltid minst 4 varianter å velge mellom
  for (const d of [-22, 22, 67, 112, -45, 45]) {
    if (c.length >= 4 || extra) break;
    const a = ax + (d * Math.PI) / 180;
    c.push({ n, method: "strips", ang: a, label: `${n} tomter, striper ${deg(a)}°` });
  }
  return c;
}
function tfRun() {
  const tf = tfDefaults();
  D.lotN = Math.max(1, Math.min(TF_MAXN, tf.n || 2));
  tf.n = D.lotN;
  _edU = [];
  return tfSearch(tfCands(D.lotN), "Lager forslag");
}
function tfMore() {
  const tf = tfDefaults();
  return tfSearch(tfCands(tf.n || D.lotN || 2, !0), "Prøver flere varianter", !0);
}
function tfExpert() {
  const lim = tfLimit(),
    c = [],
    ns = [];
  if (lim <= 8) for (let n = 1; n <= lim; n++) ns.push(n);
  else [lim, lim - 1, lim - 2, Math.round(0.85 * lim), Math.round(0.7 * lim), Math.round(0.55 * lim)].forEach((n) => n >= 1 && !ns.includes(n) && ns.push(n));
  ns.forEach((n) => c.push(...tfCands(n)));
  D.tfExpertRan = !0;
  return tfSearch(c, "Finner beste utnyttelse");
}
function tfRefresh() {
  saveStudy();
  syncTools();
  drawMap(!0);
  renderLotSide();
  renderLotSec();
  renderTFOut();
  renderTFTeaser();
  mapHint();
  R3 && R3.refresh && R3.refresh();
}
function tfOff() {
  _tfJob++;
  D.sel = null;
  D.hEdit = {};
  D.lotN = 0;
  D.lots = null;
  D.tfAlts = null;
  D.showHouse = !1;
  tfRefresh();
}
function tfThumb(a) {
  const pts = P2(D.plot).flat(2),
    x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])),
    y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1])),
    pad = 0.06 * Math.max(x1 - x0, y1 - y0),
    o = Math.max(x1 - x0, y1 - y0) / 100,
    path = (g) => P2(g).map((e) => e.map((e) => "M" + e.map((e) => e[0].toFixed(1) + " " + (-e[1]).toFixed(1)).join("L") + "Z").join("")).join(""),
    rc = (r) => "M" + r.map((e) => e[0].toFixed(1) + " " + (-e[1]).toFixed(1)).join("L") + "Z";
  let d = "";
  D.byg && (d += `<path d="${path(D.byg)}" fill="#2f7a4f" fill-opacity=".16" fill-rule="evenodd"/>`);
  a.lots.forEach((l) => l && (d += `<path d="${path(l.g)}" fill="${l.col}" fill-opacity=".22" stroke="${l.col}" stroke-width="${0.9 * o}" fill-rule="evenodd"/>`));
  a.lots.forEach((l) => {
    if (!l) return;
    l.drv && (d += `<path d="${path(l.drv)}" fill="#cfccc4"/>`);
    l.pad && (d += `<path d="${rc(l.pad.rc)}" fill="#cfccc4"/>`);
    l.prop && (d += `<path d="${rc(l.prop.rc)}" fill="#e8964a" stroke="#8a4a10" stroke-width="${0.5 * o}"/>`);
    l.gar && (d += `<path d="${rc(l.gar.rc)}" fill="#b9b3a8" stroke="#5f5a52" stroke-width="${0.4 * o}"/>`);
  });
  roadPoly() && (d += `<path d="${path(roadPoly())}" fill="#b9b4aa"/>`);
  d += `<path d="${path(D.plot)}" fill="none" stroke="#b5362c" stroke-width="${1.1 * o}"/>`;
  D.F.bygg.filter((b) => b.on).forEach((b) => (d += `<path d="${path(b.g)}" fill="#6b6b6b" opacity="${a.lots.some((l) => l && l.keepExist) ? 1 : 0.3}"/>`));
  return `<svg viewBox="${x0 - pad} ${-(y1 + pad)} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}" preserveAspectRatio="xMidYMid meet">${d}</svg>`;
}
// ---- råd fra «eksperten»
function tfAdvice() {
  if (!D.lots) return "";
  const st = tfStats(),
    tf = tfDefaults(),
    L = D.lots.filter(Boolean),
    T = BOLIGTYPE[tf.type || "ene"],
    lim = tfLimit(),
    mx = tfMax(),
    road = adkomst(),
    pts = [];
  const best = D.tfAlts && D.tfAlts[0] && D.tfSel === 0;
  pts.push(
    `<b>${st.bad ? "Dette forslaget bryter med reglene" : best && D.tfExpertRan ? "Beste utnyttelse innenfor reglene" : "Forslaget er innenfor reglene"}</b>: ${st.lots} tomt${st.lots > 1 ? "er" : ""} (${st.lots - 1} ny${st.lots - 1 === 1 ? "" : "e"}), ${st.units} boenhet${st.units > 1 ? "er" : ""}, ca. ${fmt(st.bra)} m² ny BRA. Bruker ${fmt(100 * st.util)} % av tillatt BYA.`,
  );
  "plan" !== tf.plan && mx > lim && pts.push(`Tomten har plass til ${mx} tomter etter minste tomtestørrelse, men kommuneplanen tillater bare ${lim - 1} ny${lim - 1 === 1 ? "" : "e"} uten reguleringsplan. Velg «Ny regulering» for å se potensialet.`);
  st.util < 0.75 && st.houses && pts.push(`Det er BYA til overs. Øk fotavtrykket, velg ${2 === tf.etg ? "en større bolig" : "2 etasjer"}, eller ${"ene" === tf.type ? "prøv enebolig med utleiedel" : "flere tomter"}.`);
  const noRoad = L.filter((l) => !l.rdOk && !l.keepExist);
  noRoad.length && pts.push(`${noRoad.length} tomt${noRoad.length > 1 ? "er" : ""} mangler adkomst. Trykk <b>Tegn felles vei</b> og tegn veien fra eksisterende vei inn mellom tomtene – tomtene legges da langs veien.`);
  const gapBad = L.filter((l) => l.checks.some((c) => "bad" === c[0] && /nabobolig/.test(c[1])));
  gapBad.length && pts.push(`For liten avstand mellom boliger på ${gapBad.length} tomt${gapBad.length > 1 ? "er" : ""}. Velg færre tomter, mindre fotavtrykk, eller reduser avstanden hvis dere planlegger brannvegg.`);
  L.some((l) => l.checks.some((c) => "bad" === c[0] && /minste tomt/.test(c[1]))) && pts.push(`En tomt er under minste tomtestørrelse (${minTxt(D.params.minTomt)}). Dra delelinjen eller trykk «Like store».`);
  road && pts.push(`Adkomst fra ${esc(road.name || roadRef(road))} (${esc((VEGKAT[road.cat] || "vei").toLowerCase())}).`);
  (D.warn || []).some((e) => /310/.test(e.code)) && pts.push("Hensynssone for skred: dokumentasjon av sikkerhet kreves for hver ny tomt.");
  // kort: overskriften alltid, resten bak en lenke
  const more = pts.slice(1);
  return `<div class="tfadv"><div class="ico">💡</div><div><p>${pts[0]}</p>${more.length ? `<details class="advmore"><summary>${more.length} råd</summary>${more.map((p) => `<p>${p}</p>`).join("")}</details>` : ""}</div></div>`;
}
// ---- rapporten: kort sammendrag + knapp
function renderTFTeaser() {
  const el = $("#tfTeaser");
  if (!el) return;
  if (!D.lots) {
    el.innerHTML = `<div class="tft"><p>Se hvor mange tomter og boliger tomten kan gi – med parkering, avstand mellom husene og felles vei du tegner selv.</p><div class="tfb"><button class="btn pri" id="tfOpenX">Finn beste utnyttelse</button><button class="btn" id="tfOpen">Åpne Testfit</button></div></div>`;
  } else {
    const st = tfStats();
    el.innerHTML = `<div class="tft has"><div class="tth">${tfThumb({ lots: D.lots })}</div><div class="ttx"><b>Valgt forslag</b><p>${st.lots} tomter, ${st.units} boenhet${st.units > 1 ? "er" : ""}, ca. ${fmt(st.bra)} m² ny BRA</p><p class="tst ${st.bad ? "bad" : st.warn ? "warn" : "ok"}">${st.bad ? st.bad + " avvik fra reglene" : st.warn ? st.warn + " ting å sjekke" : "Innenfor reglene"}</p></div><div class="tfb"><button class="btn pri" id="tfOpen">Åpne Testfit</button><button class="btn quiet" id="tfClear">Fjern</button></div></div>`;
  }
  $("#tfOpen") && ($("#tfOpen").onclick = () => openTF());
  $("#tfOpenX") && ($("#tfOpenX").onclick = () => (openTF(), tfExpert()));
  $("#tfClear") && ($("#tfClear").onclick = tfOff);
}
// ---- selve vinduet
const TFW = { open: !1, moved: [] };
function tfWinHTML() {
  const tf = tfDefaults(),
    hasB = D.F.bygg.some((b) => b.on),
    n = D.p;
  return `<div class="tfw-h"><div class="tfw-ti"><b>Testfit</b><span>${esc(pmName())}</span></div><div class="tfw-st" id="tfwStats"></div>
    <button class="btn dark" data-pm title="Kart, sammendrag, 3D-modell og lenker i én mappe">📁 Prosjektmappe</button><button class="btn" data-kart title="Last ned situasjonskart i målestokk">Kart PDF</button><div class="seg" id="tfView"><button data-v="plan" class="on">Plan</button><button data-v="3d">3D</button></div><button class="btn" id="tfClose">Lukk ✕</button></div>
  <div class="tfw-b">
    <aside class="tfw-l">
      <div class="tg"><h5>1 · Mål</h5>
        <div class="tfrow"><span class="tfl">Plan</span><div class="seg" id="tfPlan"><button data-v="gjeldende">Gjeldende plan</button><button data-v="plan">Ny regulering</button></div></div>
        <div class="tfrow"><span class="tfl">Tomter</span><div class="stp"><button id="tfMinus" aria-label="Færre">−</button><input id="tfN" type="number" inputmode="numeric" min="1" max="${TF_MAXN}" value="${tf.n || ""}" aria-label="Antall tomter"><button id="tfPlus" aria-label="Flere">+</button></div><span class="hint" id="tfLim"></span></div>
        <button class="btn dark wide" id="tfX">⚡ Finn beste utnyttelse</button>
      </div>
      <div class="tg"><h5>2 · Bolig</h5>
        <div class="tfrow"><div class="seg col3" id="tfType"><button data-v="ene">Enebolig</button><button data-v="utleie">Med utleie</button><button data-v="tomanns">Tomanns</button></div></div>
        <div class="tfrow"><span class="tfl">Etasjer</span><div class="seg" id="tfEtg"><button data-v="1">1</button><button data-v="2">2</button></div></div>
        <div class="tfrow"><span class="tfl">Fotavtrykk</span><label class="ck"><input type="number" id="tfFp" min="40" max="400" step="5" value="${tf.fp || ""}" placeholder="maks lov" style="width:84px"> m²</label></div>
        ${hasB ? `<label class="ck"><input type="checkbox" id="tfKeep" ${tf.keep ? "checked" : ""}> Behold eksisterende bolig</label>` : ""}
      </div>
      <div class="tg"><h5>3 · Vei og parkering</h5>
        <button class="btn wide road" id="tfRoad">✎ ${myRoads().length ? "Endre felles vei" : "Tegn felles vei"}</button>
        <p class="hint" id="tfRoadInfo">${myRoads().length ? `${myRoads().length} vei${myRoads().length > 1 ? "er" : ""} tegnet. Tomtene legges langs veien.` : "Tegn adkomstveien selv på plankartet – med finger eller mus."}</p>
        <div class="tfrow"><span class="tfl">P-plasser</span><input type="number" id="tfPP" min="1" max="6" step="1" value="${tf.pPlass}" style="width:60px"><span class="hint">per bolig${D.kommune && D.kommune.pPlass ? " (kommunens krav)" : ""} – regnes med i BYA (18 m² per plass)</span></div>
        <label class="ck"><input type="checkbox" id="tfPark" ${tf.park ? "checked" : ""}> Tillegg: vis forslag til parkering</label>
        <label class="ck sub" id="tfGarL" ${tf.park ? "" : "hidden"}><input type="checkbox" id="tfGar" ${tf.garasje ? "checked" : ""}> med garasje 36 m² mot veien</label>
      </div>
      <div class="tg"><h5>4 · Avstander</h5>
        <div class="tfrow"><span class="tfl">Mellom boliger</span><input type="range" id="tfGap" min="4" max="20" step="0.5" value="${D.params.husAvst ?? 8}"><b id="tfGapV">${fm1(D.params.husAvst ?? 8)} m</b></div>
        <div class="tfrow"><span class="tfl">Til felles vei</span><input type="number" id="tfVei" min="0" max="15" step="0.5" value="${D.params.husVei ?? 0}" style="width:60px"><span class="hint">m fra veikant (0 = ingen krav)</span></div>
        <div class="tfrow"><span class="tfl">Til nabogrense</span><input type="number" id="tfNabo" min="0" max="15" step="0.5" value="${D.params.nabo}" style="width:60px"><span class="hint">m (pbl § 29-4)</span></div>
        <p class="hint">8 m mellom boliger er TEK17s krav uten brannvegg. Garasje under 50 m² kan stå 1 m fra nabogrensen.</p>
        <label class="ck"><input type="checkbox" id="tfLek" ${tf.lek !== !1 ? "checked" : ""}> Sett av lekeplass når antall boenheter krever det</label>
        <p class="hint" id="tfLekInfo">${(() => {
          const R = (D.kommune && D.kommune.lek) || DEFLEK;
          return R.trinn.map((t) => `${t.navn}: fra ${t.fra} boenheter, ${t.areal ? fmt(t.areal) : t.min + "–" + t.max} m², maks ${t.dist} m unna`).join(". ") + ` (${R.ref}). Gjelder ny regulering.`;
        })()}</p>
      </div>
      <div class="tg"><h5>5 · Deling</h5>
        ${D.lnfA > 20 && !D.dispOnly ? `<label class="ck"><input type="checkbox" id="tfLnf" ${tf.lnfFollow !== !1 ? "checked" : ""}> LNF/annet formål følger tomtene bak</label><p class="hint">Da er formålsgrensen ikke nabogrense, og 4 m-kravet gjelder bare mot de nye tomtegrensene.</p>` : ""}
        <div class="tfrow"><div class="seg" id="tfMeth"><button data-v="felt">Langs vei</button><button data-v="strips">Striper</button><button data-v="grid">Rutenett</button></div><button class="btn sm" id="tEq">Like store</button><button class="btn sm" id="tRot">Snu 90°</button></div>
        <label class="rng">Vinkel <input type="range" id="tAng" min="0" max="179" step="1"></label>
        <div class="tfrow"><span class="tfl">Min. bredde mot vei</span><input type="number" id="tfFront" min="0" max="40" step="1" value="${D.params.minFront || 0}" style="width:60px"><span class="hint">m (0 = av). Tomter som blir smalere mot veien regnes som avvik.</span></div>
      </div>
      <div class="tg btns"><button class="btn dark" id="tfGo">Lag forslag</button><button class="btn" id="tfMore">+ Flere varianter</button><button class="btn" id="tfOff2">Nullstill</button></div>
    </aside>
    <main class="tfw-m" id="tfStage"></main>
    <aside class="tfw-r"><div id="tfProg" class="tfprog"></div><div id="tfAdvice"></div><div id="tfOut"></div><div id="tfInfoBox"></div><div id="lotSec"></div></aside>
  </div>`;
}
function moveInto(node, target) {
  if (!node || !target) return;
  const ph = document.createComment("tf-home");
  node.parentNode.insertBefore(ph, node);
  TFW.moved.push([node, ph]);
  target.appendChild(node);
}
function openTF() {
  if (TFW.open) return;
  const w = document.createElement("div");
  w.id = "tfWin";
  w.className = "tfw";
  w.innerHTML = tfWinHTML();
  document.body.appendChild(w);
  document.body.classList.add("tfw-on");
  TFW.open = !0;
  TFW.moved = [];
  moveInto($("#map").parentNode, $("#tfStage"));
  moveInto($("#info"), $("#tfInfoBox"));
  TFW.view = "plan";
  wireTF();
  $("#tfClose").onclick = closeTF;
  document.querySelectorAll("#tfView button").forEach((b) => (b.onclick = () => tfView(b.dataset.v)));
  D.lots || ((D.tf.n = D.tf.n || Math.min(tfLimit(), Math.max(2, Math.min(3, tfMax())))), 0);
  requestAnimationFrame(() => {
    // zoom inn på tomten
    const pts = P2(D.plot).flat(2),
      x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])),
      y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1])),
      pd = 0.18 * Math.max(x1 - x0, y1 - y0) + 8;
    VB = [x0 - pd, -(y1 + pd), x1 - x0 + 2 * pd, y1 - y0 + 2 * pd];
    drawMap(!0);
    renderTFOut();
    renderLotSec();
    mapHint();
  });
}
function tfView(v) {
  TFW.view = v;
  document.querySelectorAll("#tfView button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  const mapBox = $("#map").parentNode,
    p3 = $("#p3d");
  if ("3d" === v) {
    mapBox.style.display = "none";
    p3.parentNode !== $("#tfStage") && moveInto(p3, $("#tfStage"));
    p3.style.display = "";
    R3 ? (R3.refresh(), R3.focus && R3.focus()) : init3D();
  } else {
    mapBox.style.display = "";
    p3 && p3.parentNode === $("#tfStage") && (p3.style.display = "none");
  }
}
function closeTF() {
  if (!TFW.open) return;
  D.roadMode && roadMode(!1);
  _tfJob++;
  TFW.moved.reverse().forEach(([node, ph]) => {
    node.style.display = "";
    ph.parentNode && (ph.parentNode.insertBefore(node, ph), ph.remove());
  });
  TFW.moved = [];
  $("#tfWin") && $("#tfWin").remove();
  document.body.classList.remove("tfw-on");
  TFW.open = !1;
  VB = VB0.slice();
  drawMap(!0);
  renderTFTeaser();
  mapHint();
  R3 && R3.refresh && R3.refresh();
}
// kvalitetsrapport for forslaget (inspirert av ParcelFlux): dekning, størrelser, bredde mot vei, hjørnetomter, restflater
function tfQualHTML() {
  const L = (D.lots || []).filter((l) => l && !l.lek);
  if (!L.length) return "";
  const A = L.map((l) => l.area).sort((a, b) => a - b), med = A[A.length >> 1],
    cov = D.bygA ? (100 * L.reduce((s, l) => s + (l.bygA || 0), 0)) / D.bygA : 0,
    F = L.filter((l) => l.rdOk && !l.keepExist && isFinite(l.front)), fm = F.length ? F.reduce((s, l) => s + l.front, 0) / F.length : 0,
    fmin = F.length ? F.reduce((m, l) => (l.front < m.front ? l : m), F[0]) : null,
    corner = L.filter((l) => l.corner).length,
    minA = (D.params && D.params.minTomt) || 0,
    rest = L.filter((l) => !l.main && ((minA && l.area < minA) || (l.bygA < 60 && !l.exist))),
    row = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
  return `<h5 class="tfh">Kvalitet på forslaget</h5><div class="tfq">
    ${row("Tomtestørrelse", `${fmt(A[0])}–${fmt(A[A.length - 1])} m² <small>(median ${fmt(med)})</small>`)}
    ${row("Byggbart etter deling", `${fmt(L.reduce((s, l) => s + (l.bygA || 0), 0))} m² <small>(${fmt(Math.min(100, cov))} % av ${fmt(D.bygA)} m²)</small>`)}
    ${F.length ? row("Bredde mot vei", `snitt ${fmt(fm)} m <small>(smalest ${fmt(fmin.front, 1)} m, ${esc(fmin.name)})</small>`) : ""}
    ${row("Hjørnetomter", corner ? `${corner}` : "ingen")}
    ${row("Restflater", rest.length ? `<span style="color:var(--red)">${rest.length}: ${rest.map((l) => esc(l.name)).join(", ")}</span>` : "ingen")}
  </div>${rest.length ? `<p class="hint">Restflater er for små eller har for lite byggbart areal. Prøv én tomt færre, «Like store» eller dra delelinjen inn mot nabotomta.</p>` : ""}`;
}
function renderTFOut() {
  const el = $("#tfOut");
  if (!el) return;
  const tf = tfDefaults(),
    seg = (id, v) => document.querySelectorAll(`#${id} button`).forEach((b) => b.classList.toggle("on", String(b.dataset.v) === String(v)));
  $("#tfN") && document.activeElement !== $("#tfN") && ($("#tfN").value = tf.n || "");
  $("#tfRoad") && ($("#tfRoad").textContent = "✎ " + (myRoads().length ? "Endre felles vei" : "Tegn felles vei"));
  $("#tfRoadInfo") && ($("#tfRoadInfo").textContent = myRoads().length ? `${myRoads().length} vei${myRoads().length > 1 ? "er" : ""} tegnet, ${fmt(Geo.area(Geo.inter(roadPoly(), D.plot)))} m². Tomtene legges langs veien.` : "Tegn adkomstveien selv på plankartet – med finger eller mus.");
  $("#tfLim") && (($("#tfLim").textContent = `reglene gir ${tfLimit()}${"plan" !== tf.plan && tfMax() > tfLimit() ? " uten regulering" : ""}`), $("#tfLim").classList.toggle("over", (tf.n || 0) > tfLimit()));
  seg("tfMeth", tf.method);
  seg("tfEtg", tf.etg);
  seg("tfType", tf.type || "ene");
  seg("tfPlan", tf.plan || "gjeldende");
  $("#tfAdvice") && ($("#tfAdvice").innerHTML = tfAdvice());
  const ws = $("#tfwStats");
  if (!D.lots) {
    ws && (ws.innerHTML = "");
    el.innerHTML = `<div class="tfempty"><b>Kom i gang</b><p>Trykk <b>⚡ Finn beste utnyttelse</b> for å la verktøyet prøve lovlige tomteantall og delinger, eller velg antall tomter selv og trykk <b>Lag forslag</b>.</p><p>Større felt: velg <b>Ny regulering</b>, tegn felles vei først, og skriv inn antall tomter (opptil 60). Tomtene legges langs veien.</p><p>Dra delelinjer og hus rett i kartet. Alt holdes innenfor byggbart areal, maks BYA og avstandskravene.</p></div>`;
    return;
  }
  const st = tfStats(),
    alts = D.tfAlts || [];
  ws &&
    (ws.innerHTML = `<span><b>${st.lots}</b> tomter</span><span><b>${st.units}</b> boenheter</span><span><b>${fmt(st.bra)}</b> m² BRA</span><span><b>${fmt(100 * st.util)} %</b> av BYA</span><span class="chip ${st.bad ? "bad" : st.warn ? "warn" : "ok"}">${st.bad ? st.bad + " avvik" : st.warn ? st.warn + " å sjekke" : "OK"}</span>`);
  const showAll = D.altAll || D.tfSel >= 4;
  el.innerHTML = `<h5 class="tfh">Forslag ${alts.length ? `(${alts.length})` : ""}</h5><div class="tfalts">${alts
    .map((a, i) => [a, i])
    .filter((x) => showAll || x[1] < 4)
    .map(
      ([a, i]) =>
        `<div class="tfalt ${i === D.tfSel ? "on" : ""}" data-alt="${i}">${0 === i ? '<span class="best">Best</span>' : ""}<div class="th">${tfThumb(a)}</div><div class="tt"><b>${i + 1}.</b> ${esc(a.label)}</div><div class="ts">${a.stats.units} boenh. · ${fmt(a.stats.bra)} m² BRA · ${fmt(100 * a.stats.util)} %</div><div>${a.stats.bad ? `<span class="chip bad">${a.stats.bad} avvik</span>` : a.stats.warn ? `<span class="chip warn">${a.stats.warn} å sjekke</span>` : '<span class="chip ok">OK</span>'}</div></div>`,
    )
    .join("")}${D.tfSel < 0 ? `<div class="tfalt on"><div class="th">${tfThumb({ lots: D.lots })}</div><div class="tt"><b>Egendefinert</b></div><div class="ts">justert i kartet</div></div>` : ""}</div>${alts.length > 4 && !(D.tfSel >= 4) ? `<button class="btn sm wide" id="altAll">${D.altAll ? "Vis færre" : `Vis alle ${alts.length} forslag`}</button>` : ""}`;
  el.insertAdjacentHTML("beforeend", tfQualHTML());
  $("#altAll") && ($("#altAll").onclick = () => ((D.altAll = !D.altAll), renderTFOut()));
  el.querySelectorAll("[data-alt]").forEach(
    (c) =>
      (c.onclick = () => {
        const i = +c.dataset.alt;
        D.tfSel = i;
        tfApply(D.tfAlts[i]);
        tfRefresh();
      }),
  );
}
function wireTF() {
  const tf = tfDefaults(),
    on = (id, ev, f) => $("#" + id) && ($("#" + id)[ev] = f),
    redo = () => tfRun();
  tf.n = tf.n || Math.min(tfLimit(), Math.max(2, Math.min(3, tfMax())));
  on("tfMinus", "onclick", () => ((tf.n = Math.max(1, (tf.n || 1) - 1)), redo()));
  on("tfPlus", "onclick", () => ((tf.n = Math.min(TF_MAXN, (tf.n || 1) + 1)), redo()));
  on("tfN", "onchange", (e) => ((tf.n = Math.max(1, Math.min(TF_MAXN, Math.round(num(e.target.value) || 1)))), (e.target.value = tf.n), tfRun()));
  on("tfPark", "onchange", (e) => ((tf.park = e.target.checked), ($("#tfGarL").hidden = !tf.park), D.lots ? (makeLots(!1), (D.tfSel = -1), tfRefresh()) : 0));
  on("tfLnf", "onchange", (e) => ((tf.lnfFollow = e.target.checked), D.lots ? (makeLots(!1), (D.tfSel = -1), tfRefresh()) : 0));
  on("tfLek", "onchange", (e) => ((tf.lek = e.target.checked), (D.lekK = null), D.lots ? (makeLots(!1), (D.tfSel = -1), tfRefresh()) : 0));
  on("tfRoad", "onclick", () => (TFW.view && "plan" !== TFW.view && tfView("plan"), roadMode(!0)));
  // avstander: plasser boligene på nytt uten å endre delingen
  const reRules = () => {
    D._rsM = {};
    compute();
    D.lots && (D.tfSel = -1);
    tfRefresh();
    renderHero();
  };
  on("tfGap", "oninput", (e) => $("#tfGapV") && ($("#tfGapV").textContent = fm1(+e.target.value) + " m"));
  on("tfGap", "onchange", (e) => ((D.params.husAvst = +e.target.value), reRules()));
  on("tfVei", "onchange", (e) => ((D.params.husVei = Math.max(0, num(e.target.value) ?? 0)), reRules()));
  on("tfNabo", "onchange", (e) => ((D.params.nabo = Math.max(0, num(e.target.value) ?? 4)), reRules()));
  on("tfFront", "onchange", (e) => ((D.params.minFront = Math.max(0, num(e.target.value) ?? 0)), D.lots && (lotChecks(), tfRefresh())));
  document.querySelectorAll("#tfPlan button").forEach((b) => (b.onclick = () => ((tf.plan = b.dataset.v), D.lots ? (D.tfExpertRan ? tfExpert() : tfRun()) : renderTFOut())));
  document.querySelectorAll("#tfMeth button").forEach((b) => (b.onclick = () => ((tf.method = b.dataset.v), D.lots ? ((D.tfSel = -1), makeLots(!0), tfRefresh()) : renderTFOut())));
  document.querySelectorAll("#tfEtg button").forEach((b) => (b.onclick = () => ((tf.etg = +b.dataset.v), redo())));
  document.querySelectorAll("#tfType button").forEach((b) => (b.onclick = () => ((tf.type = b.dataset.v), redo())));
  on("tfFp", "onchange", (e) => ((tf.fp = num(e.target.value) || 0), redo()));
  on("tfGar", "onchange", (e) => ((tf.garasje = e.target.checked), redo()));
  on("tfPP", "onchange", (e) => ((tf.pPlass = Math.max(1, num(e.target.value) || 2)), redo()));
  on("tfKeep", "onchange", (e) => ((tf.keep = e.target.checked), redo()));
  on("tfGo", "onclick", () => tfRun());
  on("tfMore", "onclick", () => (D.lots ? tfMore() : tfRun()));
  on("tfX", "onclick", () => tfExpert());
  on("tfOff2", "onclick", tfOff);
  const adj = (f) => {
    if (!D.lots) return;
    f();
    D.tfSel = -1;
    makeLots(!0);
    tfRefresh();
  };
  on("tEq", "onclick", () => adj(() => {}));
  on("tRot", "onclick", () => adj(() => (D.lotAng = (D.lotAng || 0) + Math.PI / 2)));
  on(
    "tAng",
    "oninput",
    debounce(() => {
      if (!D.lots) return;
      D.lotAng = (+$("#tAng").value * Math.PI) / 180;
      makeLots(!0);
      drawLots();
      renderLotSide();
    }, 60),
  );
  on("tAng", "onchange", () => adj(() => (D.lotAng = (+$("#tAng").value * Math.PI) / 180)));
  renderTFOut();
}
document.addEventListener("keydown", (e) => {
  if (D && D.roadMode && ("Delete" === e.key || "Backspace" === e.key) && null != D.roadSel && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) {
    e.preventDefault();
    return void ($("#rbDel") && $("#rbDel").click());
  }
  if ("Escape" !== e.key) return;
  if (D && D.roadMode) return void roadMode(!1);
  TFW.open && !e._sel && closeTF();
});

// ===== Lagre arbeidet per eiendom (veier, regler, tomtedeling, flyttede hus) =====
function studyKey() {
  const p = D.p;
  return "ms_s_" + p.knr + "-" + p.gnr + "-" + p.bnr + "-" + (p.fnr || 0);
}
let _svT = 0;
function saveStudy() {
  if (!D || !D.p || !D.plot) return;
  D._dirty = 1;
  clearTimeout(_svT);
  _svT = setTimeout(() => {
    try {
      localStorage.setItem(
        studyKey(),
        JSON.stringify({
          v: 1,
          t: Date.now(),
          params: D.params,
          roads: D.roads || [],
          tf: D.tf || null,
          showHouse: !!D.showHouse,
          lotN: D.lotN || 0,
          lotAng: D.lotAng,
          lotCuts: D.lotCuts || null,
          lotPartN: D.lotPartN || null,
          lotMain: D.lotMain,
          lotGenKey: D.lotGenKey || null,
          lotLayout: D.lotLayout || null,
          lotGeoms: D.lotGeoms || null,
          hEdit: D.hEdit || {},
        }),
      );
    } catch (e) {}
  }, 600);
}
function restoreStudy() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(studyKey()) || "null");
  } catch (e) {}
  if (!s || 1 !== s.v) return;
  D.params = { ...D.params, ...(s.params || {}) };
  D.roads = s.roads || [];
  s.tf && (D.tf = s.tf);
  D.showHouse = !!s.showHouse;
  D.lotN = s.lotN || 0;
  D.lotAng = s.lotAng;
  D.lotCuts = s.lotCuts;
  D.lotPartN = s.lotPartN;
  D.lotMain = s.lotMain;
  D.lotGenKey = s.lotGenKey;
  D.lotLayout = s.lotLayout;
  D.lotGeoms = s.lotGeoms;
  D.hEdit = s.hEdit || {};
  D._restored = s.t;
  D._rpK = null;
  compute();
}
function resetStudy() {
  try {
    localStorage.removeItem(studyKey());
  } catch (e) {}
  run({ ...D.p });
}

// ===== Egne veier: felles vei og innkjøring tegnet med finger eller mus =====
const myRoads = () => (D && D.roads) || [];
function roadKey() {
  return myRoads()
    .map((r) => r.w + ":" + r.pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(";"))
    .join("|");
}
const roadLine = (r) => turf.lineString(r.pts.map(LL));
function roadPoly() {
  const k = roadKey();
  if (D._rpK === k) return D._rp;
  const ps = myRoads()
    .map((r) => Geo.buffer(roadLine(r), r.w / 2))
    .filter(Boolean);
  D._rpK = k;
  D._rp = ps.length ? (1 === ps.length ? ps[0] : Geo.union(ps)) : null;
  return D._rp;
}
// sone innenfor «extra» meter fra veikanten
function roadSetPoly(extra) {
  if (!myRoads().length || !(extra > 0)) return roadPoly();
  D._rsM = D._rsM || {};
  const k = roadKey() + "@" + extra;
  if (k in D._rsM) return D._rsM[k];
  const ps = myRoads()
    .map((r) => Geo.buffer(roadLine(r), r.w / 2 + extra))
    .filter(Boolean);
  return (D._rsM[k] = ps.length ? (1 === ps.length ? ps[0] : Geo.union(ps)) : null);
}
function roadLen(r) {
  let s = 0;
  for (let i = 1; i < r.pts.length; i++) s += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
  return s;
}
// stigning: største snitt over 10 m
function roadSlope(r) {
  if (!D.T) return 0;
  const S = [];
  for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let j = 0; j < n; j++) S.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  S.push(r.pts[r.pts.length - 1]);
  const z = S.map((p) => zAt(p[0], p[1]));
  let mx = 0, acc = 0, i0 = 0;
  for (let i = 1; i < S.length; i++) {
    acc += Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]);
    for (; acc > 10 && i0 < i; i0++) {
      mx = Math.max(mx, (100 * Math.abs(z[i] - z[i0])) / acc);
      acc -= Math.hypot(S[i0 + 1][0] - S[i0][0], S[i0 + 1][1] - S[i0][1]);
    }
  }
  if (!mx && S.length > 1) {
    const L0 = roadLen(r);
    L0 > 2 && (mx = (100 * Math.abs(z[z.length - 1] - z[0])) / L0);
  }
  return mx;
}
// er veien koblet til en offentlig/privat vei?
function roadLinked(r) {
  const ends = [r.pts[0], r.pts[r.pts.length - 1]];
  return ends.some((e) =>
    D.F.roads.some((x) => {
      try {
        return x.geom && turf.nearestPointOnLine(x.geom, turf.point(LL(e)), { units: "meters" }).properties.dist <= 4;
      } catch (err) {
        return !1;
      }
    }) || myRoads().some((o) => o !== r && Geo.minDist(roadLine(o), turf.point(LL(e))) <= o.w / 2 + 1),
  );
}
function roadChecks() {
  const rs = myRoads();
  if (!rs.length) return [];
  const out = [],
    A = Geo.area(Geo.inter(roadPoly(), D.plot)),
    len = rs.reduce((s, r) => s + roadLen(r), 0),
    sl = Math.max(...rs.map(roadSlope));
  out.push(["info", `Felles vei: ca. ${fmt(len)} m lang, ${fmt(A)} m² av tomten – skilles ut som egen veigrunn eller sikres med tinglyst vegrett`]);
  // veinettet: hver vei må henge sammen (via andre egne veier) med en eksisterende vei
  const ok = rs.map((r) => {
      const ends = [r.pts[0], r.pts[r.pts.length - 1]];
      return ends.some((e) => D.F.roads.some((x) => {
        try {
          return x.geom && turf.nearestPointOnLine(x.geom, turf.point(LL(e)), { units: "meters" }).properties.dist <= 4;
        } catch (err) {
          return !1;
        }
      }));
    });
  for (let it = 0; it < rs.length; it++)
    rs.forEach((r, i) => !ok[i] && rs.some((o, j) => ok[j] && Geo.minDist(roadLine(o), roadLine(r)) <= o.w / 2 + 1) && (ok[i] = !0));
  ok.some((x) => !x) && out.push(["warn", "En tegnet vei er ikke koblet til eksisterende vei – trekk den helt ut til veien"]);
  sl > 12.5 ? out.push(["warn", `Veien er bratt (opptil ${fmt(sl)} %). Over 1:8 krever terrengtilpasning`]) : sl > 0 && out.push(["ok", `Stigning på veien maks ca. ${fmt(sl)} %`]);
  rs.some((r) => r.w < 4 && roadLen(r) > 40) && out.push(["warn", "Lang vei under 4 m bredde: legg inn møteplass eller bruk 5 m"]);
  rs.some((r) => roadLen(r) > 60 && r.w >= 4) && out.push(["info", "Blindvei over ca. 60 m bør ha snuplass for renovasjon og brannbil"]);
  return out;
}
// Ramer–Douglas–Peucker
function rdp(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const a = pts[0], b = pts[pts.length - 1];
  let mi = 0, md = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], L0 = Math.hypot(dx, dy) || 1,
      d = Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / L0;
    d > md && ((md = d), (mi = i));
  }
  return md > tol ? [...rdp(pts.slice(0, mi + 1), tol).slice(0, -1), ...rdp(pts.slice(mi), tol)] : [a, b];
}
// fest endepunkt til nærmeste vei
function roadSnap(p, skip) {
  const R = Math.max(4, 0.035 * VB[2]);
  let best = null;
  const tryL = (geom, off) => {
    try {
      const q = turf.nearestPointOnLine(geom, turf.point(LL(p)), { units: "meters" }),
        d = q.properties.dist;
      d <= R + off && (!best || d < best.d) && (best = { d, p: L(q.geometry.coordinates) });
    } catch (e) {}
  };
  D.F.roads.forEach((r) => r.geom && tryL(r.geom, 0));
  myRoads().forEach((r, i) => i !== skip && tryL(roadLine(r), r.w / 2));
  return best ? best.p : p;
}
function finishStroke(raw) {
  const tol = Math.max(0.5, 0.004 * VB[2]);
  let pts = rdp(raw, tol);
  if (pts.length < 2) return;
  pts[0] = roadSnap(pts[0]);
  pts[pts.length - 1] = roadSnap(pts[pts.length - 1]);
  const r = { pts, w: D.roadW || 5 };
  if (roadLen(r) < 5) return void toast("Tegn litt lenger for å lage en vei");
  D.roadU = D.roadU || [];
  D.roadU.push(JSON.stringify(myRoads()));
  D.roads = [...myRoads(), r];
  D.roadSel = D.roads.length - 1;
  drawRoads();
  renderRoadBar();
}
function roadsSVG() {
  const rs = myRoads();
  if (!rs.length) return "";
  const o = Math.max(VB0[2], VB0[3]) / 100,
    h = hScale(),
    pth = (g) => P2(g).map((e) => e.map((e) => "M" + e.map(sv).join("L") + "Z").join("")).join(""),
    rp = roadPoly();
  let d = "";
  if (!D.roadMode && (D.params.husVei ?? 0) > 0 && D.layers.byg) {
    const z = roadSetPoly(D.params.husVei ?? 0);
    z && (d += `<path d="${pth(z)}" fill="none" stroke="#8a8478" stroke-width="${0.12 * o}" stroke-dasharray="${0.6 * o} ${0.5 * o}" style="pointer-events:none"/>`);
  }
  rp && (d += `<path d="${pth(rp)}" fill="#cfcac0" stroke="#7d786e" stroke-width="${0.16 * o}" style="pointer-events:none"/>`);
  rs.forEach((r, i) => {
    const ln = "M" + r.pts.map(sv).join("L");
    d += `<path d="${ln}" fill="none" stroke="#fff" stroke-width="${0.14 * o}" stroke-dasharray="${0.9 * o} ${0.7 * o}" style="pointer-events:none"/>`;
    if (D.roadMode) {
      d += `<path d="${ln}" fill="none" stroke="${D.roadSel === i ? "#0b63ce" : "transparent"}" stroke-opacity=".35" stroke-width="${Math.max(r.w, 2.6 * h)}" stroke-linecap="round" stroke-linejoin="round" data-road="${i}" style="cursor:pointer"/>`;
      D.roadSel === i &&
        r.pts.forEach((p, j) => (d += `<circle data-rv="${i},${j}" cx="${p[0]}" cy="${-p[1]}" r="${1.15 * h}" fill="#fff" stroke="#0b63ce" stroke-width="${0.3 * h}" style="cursor:move"/>`));
    } else if (TFW.open && D.lots) {
      // i Testfit: trykk på veien for å få fram punktene, dra dem – tomtene legges på nytt
      d += `<path d="${ln}" fill="none" stroke="${D.roadPick === i ? "#2f7a4f" : "transparent"}" stroke-opacity=".3" stroke-width="${Math.max(r.w, 2.6 * h)}" stroke-linecap="round" stroke-linejoin="round" data-rpick="${i}" style="cursor:pointer"><title>Trykk for å endre veien</title></path>`;
      D.roadPick === i && r.pts.forEach((p, j) => {
        const dup = rs.some((q, k) => k < i && q.pts.some((x) => Math.hypot(x[0] - p[0], x[1] - p[1]) < 0.3));
        dup || (d += `<circle data-rv="${i},${j}" class="rvh" cx="${p[0]}" cy="${-p[1]}" r="${0.95 * h}" fill="#fff" stroke="#2f7a4f" stroke-width="${0.28 * h}"><title>Dra for å flytte veien – tomtene følger etter</title></circle>`);
      });
    }
  });
  return d;
}
function drawRoads() {
  const g = $("#veiL");
  g && (g.innerHTML = roadsSVG());
}
function drawStroke(pts) {
  const g = $("#drawL");
  if (!g) return;
  const w = D.roadW || 5;
  g.innerHTML = pts && pts.length > 1 ? `<path d="M${pts.map(sv).join("L")}" fill="none" stroke="#7d786e" stroke-opacity=".55" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/><path d="M${pts.map(sv).join("L")}" fill="none" stroke="#0b63ce" stroke-width="${0.35 * hScale()}"/>` : "";
}
function renderRoadBar() {
  const box = $("#map") && $("#map").parentNode;
  if (!box) return;
  let bar = $("#roadBar");
  if (!D.roadMode) return void (bar && bar.remove());
  bar || ((bar = document.createElement("div")), (bar.id = "roadBar"), (bar.className = "roadbar"), box.appendChild(bar));
  const rs = myRoads(),
    sel = null != D.roadSel && rs[D.roadSel],
    w = sel ? sel.w : D.roadW || 5,
    A = rs.length ? Geo.area(Geo.inter(roadPoly(), D.plot)) : 0;
  bar.innerHTML = `<div class="rb-t"><b>Tegn vei</b><span>${rs.length ? `${rs.length} vei${rs.length > 1 ? "er" : ""} · ${fmt(rs.reduce((s, r) => s + roadLen(r), 0))} m · ${fmt(A)} m² av tomten` : "Tegn fra eksisterende vei og inn på tomten. To fingre zoomer og flytter kartet."}</span></div>
  <div class="rb-c"><div class="seg" id="rbW">${[
    [3.5, "Innkjøring 3,5 m"],
    [5, "Felles vei 5 m"],
    [6, "6 m"],
  ]
    .map(([v, t]) => `<button data-v="${v}" class="${Math.abs(w - v) < 0.01 ? "on" : ""}">${t}</button>`)
    .join("")}</div>
  <span class="rb-a"><button class="btn sm" id="rbUndo" ${D.roadU && D.roadU.length ? "" : "disabled"}>↶ Angre</button>${sel ? '<button class="btn sm" id="rbDel">Slett valgt</button>' : ""}${rs.length ? '<button class="btn sm quiet" id="rbClear">Fjern alle</button>' : ""}<button class="btn sm pri" id="rbDone">Ferdig</button></span></div>`;
  bar.querySelectorAll("#rbW button").forEach(
    (b) =>
      (b.onclick = () => {
        D.roadW = +b.dataset.v;
        if (sel) {
          D.roadU = D.roadU || [];
          D.roadU.push(JSON.stringify(myRoads()));
          D.roads = rs.map((r, i) => (i === D.roadSel ? { ...r, w: D.roadW } : r));
          drawRoads();
        }
        renderRoadBar();
      }),
  );
  $("#rbUndo").onclick = () => {
    const u = D.roadU && D.roadU.pop();
    u && ((D.roads = JSON.parse(u)), (D.roadSel = null), drawRoads(), renderRoadBar());
  };
  $("#rbDel") &&
    ($("#rbDel").onclick = () => {
      D.roadU = D.roadU || [];
      D.roadU.push(JSON.stringify(myRoads()));
      D.roads = rs.filter((r, i) => i !== D.roadSel);
      D.roadSel = null;
      drawRoads();
      renderRoadBar();
    });
  $("#rbClear") &&
    ($("#rbClear").onclick = () => {
      D.roadU = D.roadU || [];
      D.roadU.push(JSON.stringify(myRoads()));
      D.roads = [];
      D.roadSel = null;
      drawRoads();
      renderRoadBar();
    });
  $("#rbDone").onclick = () => roadMode(!1);
}
function roadMode(on) {
  on = !!on;
  if (on === !!D.roadMode) return;
  D.roadMode = on;
  D.sel = null;
  if (on) {
    D._bgPrev = D.layers.bg;
    D.layers.bg = "plan";
    D.roadSel = null;
    D._roadK0 = roadKey();
  } else D.layers.bg = D._bgPrev || "terreng";
  document.body.classList.toggle("roadmode", on);
  drawMap(!0);
  syncTools();
  renderRoadBar();
  !on && roadKey() !== D._roadK0 && roadsChanged();
}
// veiene er endret: regn byggbart areal, tomter og boliger på nytt
function roadsChanged() {
  D._rpK = null;
  D._rsM = {};
  D._lpK = null;
  D.tfAlts = null;
  D.tfSel = -1;
  const n = D.lotN;
  compute();
  D.lotN = n;
  n && makeLots(!0);
  saveStudy();
  "function" == typeof tfRefresh ? tfRefresh() : drawMap(!0);
  renderHero();
}
function renderHero() {
  const h = document.querySelector(".hero .hn");
  h && (h.innerHTML = `${fmt(D.bygA)}<small> m²</small>`);
}

// ===== Direkte redigering i situasjonskartet: delelinjer og hus =====
function hScale() {
  // håndtak følger zoomnivået, så de er like store på skjermen
  return (Math.max((VB || VB0)[2], (VB || VB0)[3]) / 100) * (COARSE ? 1.35 : 0.85);
}
const COARSE = !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
let _hz = 0;
function rescaleHandles() {
  cancelAnimationFrame(_hz);
  _hz = requestAnimationFrame(() => (D.roadMode ? drawRoads() : D.lots ? drawLots() : drawSel()));
}
function svgPt(ev) {
  const e = $("#map"),
    a = e.getBoundingClientRect(),
    s = Math.max(VB[2] / a.width, VB[3] / a.height);
  return [VB[0] - (a.width * s - VB[2]) / 2 + (ev.clientX - a.left) * s, -(VB[1] - (a.height * s - VB[3]) / 2 + (ev.clientY - a.top) * s)];
}
const sv = (p) => `${p[0].toFixed(2)} ${(-p[1]).toFixed(2)}`;
function cutGeom(c) {
  const n = [Math.cos(c.a), Math.sin(c.a)],
    v = [-n[1], n[0]],
    G = cutRegion(c);
  let t0 = -20, t1 = 20;
  if (G) {
    const ts = P2(G).flat(2).map((q) => (q[0] - c.p[0]) * v[0] + (q[1] - c.p[1]) * v[1]);
    ((t0 = Math.min(...ts)), (t1 = Math.max(...ts)));
  }
  const A = [c.p[0] + v[0] * (t0 - 5), c.p[1] + v[1] * (t0 - 5)],
    B = [c.p[0] + v[0] * (t1 + 5), c.p[1] + v[1] * (t1 + 5)],
    M = [c.p[0] + v[0] * ((t0 + t1) / 2), c.p[1] + v[1] * ((t0 + t1) / 2)];
  return { n, v, A, B, M };
}
function cutHandlesSVG(o) {
  let d = "";
  (D.lotCuts || []).forEach((c, k) => {
    const g = cutGeom(c),
      rot = (p, end) =>
        `<g data-cut="${k}" data-ce="${end}" class="hnd" style="cursor:alias"><circle cx="${p[0]}" cy="${-p[1]}" r="${1.35 * o}" fill="#fff" stroke="#16181a" stroke-width="${0.28 * o}"/><path d="M${p[0] - 0.7 * o} ${-p[1]}a${0.7 * o} ${0.7 * o} 0 1 1 ${0.7 * o} ${0.7 * o}" fill="none" stroke="#16181a" stroke-width="${0.22 * o}"/><title>Dra for å rotere delelinjen</title></g>`,
      ar = (s) => [g.M[0] + g.n[0] * s, g.M[1] + g.n[1] * s];
    // bare en usynlig klikkflate til linjen er valgt – symbolene kommer når man trykker på grensen
    if (D.cutSel !== k) return void (d += `<line data-cut="${k}" data-ce="m" x1="${g.A[0]}" y1="${-g.A[1]}" x2="${g.B[0]}" y2="${-g.B[1]}" stroke="transparent" stroke-width="${3 * o}" style="cursor:pointer"><title>Trykk for å flytte eller rotere delelinjen</title></line>`);
    d += `<g data-cut="${k}" data-ce="m" class="hnd" style="cursor:move"><line x1="${g.A[0]}" y1="${-g.A[1]}" x2="${g.B[0]}" y2="${-g.B[1]}" stroke="transparent" stroke-width="${3 * o}"/><line x1="${g.A[0]}" y1="${-g.A[1]}" x2="${g.B[0]}" y2="${-g.B[1]}" stroke="#16181a" stroke-width="${0.32 * o}" stroke-dasharray="${1.2 * o} ${0.6 * o}"/><circle cx="${g.M[0]}" cy="${-g.M[1]}" r="${1.6 * o}" fill="#16181a"/><path d="M${sv(ar(-1.05 * o))}L${sv(ar(1.05 * o))}" stroke="#fff" stroke-width="${0.3 * o}"/><path d="M${sv(ar(-1.05 * o))}l${(0.45 * o * (g.n[0] + g.v[0])).toFixed(2)} ${(-0.45 * o * (g.n[1] + g.v[1])).toFixed(2)}M${sv(ar(-1.05 * o))}l${(0.45 * o * (g.n[0] - g.v[0])).toFixed(2)} ${(-0.45 * o * (g.n[1] - g.v[1])).toFixed(2)}M${sv(ar(1.05 * o))}l${(-0.45 * o * (g.n[0] + g.v[0])).toFixed(2)} ${(0.45 * o * (g.n[1] + g.v[1])).toFixed(2)}M${sv(ar(1.05 * o))}l${(-0.45 * o * (g.n[0] - g.v[0])).toFixed(2)} ${(0.45 * o * (g.n[1] - g.v[1])).toFixed(2)}" stroke="#fff" stroke-width="${0.25 * o}" fill="none"/><title>Dra for å flytte delelinjen</title></g>`;
    d += rot(g.A, "a") + rot(g.B, "b");
  });
  return d;
}
// ---- hus: mål, grenser og redigering
function houseKey(k) {
  return null == k || k < 0 ? "p" : k;
}
function houseOf(k, kind) {
  if (null == k || k < 0) return "gar" === kind ? null : D.prop;
  const l = D.lots && D.lots[k];
  return l ? ("gar" === kind ? l.gar : l.prop) : null;
}
function houseRegion(k, kind) {
  if (null == k || k < 0) return D.byg;
  const l = D.lots && D.lots[k];
  if (!l) return null;
  if ("gar" === kind) return l.gReg || l.byg;
  if (!l.byg) return null;
  // boligen skal holde minste avstand til andre boliger
  const others = D.lots.filter((o) => o && o !== l && o.prop && !o.keepExist).map((o) => fpoly(o.prop.rc)),
    z = gapZone([...others, ...keptBuildings(tfDefaults())], l.g);
  return z ? Geo.diff(l.byg, z) : l.byg;
}
function houseCap(k, kind) {
  const lot = null == k || k < 0 ? null : D.lots[k],
    max = lot ? lot.maxBYA : D.maxBYA,
    other = houseOf(k, "gar" === kind ? "house" : "gar");
  return max - (other ? other.area : "gar" === kind ? 0 : 36);
}
function mkProp(c, w, d, a, base) {
  const keep = D.prop;
  D.prop = { ...(base || {}), rc: rect(c[0], c[1], w, d, a), w, d, a, c: c.slice(), area: w * d };
  finishProp();
  const r = D.prop;
  D.prop = keep;
  return r;
}
function setHouse(k, kind, pr) {
  if (null == k || k < 0) "gar" === kind || (D.prop = pr);
  else "gar" === kind ? (D.lots[k].gar = pr) : (D.lots[k].prop = pr);
  D.hEdit = D.hEdit || {};
  const key = houseKey(k);
  D.hEdit[key] = D.hEdit[key] || {};
  D.hEdit[key][kind] = { c: pr.c.slice(), w: pr.w, d: pr.d, a: pr.a };
}
// bruk lagrede manuelle endringer etter automatisk plassering
function applyHouseEdits() {
  if (!D.hEdit || !D.showHouse) return;
  const one = (k) => {
    const e = D.hEdit[houseKey(k)];
    if (!e) return;
    ["house", "gar"].forEach((kind) => {
      const h = e[kind],
        R = h && houseRegion(k, kind);
      if (!R) return;
      const P = P2(R);
      const cur = houseOf(k, kind),
        pr = mkProp(h.c, h.w, h.d, h.a, cur || { etg: tfDefaults().etg });
      if (!rectIn(pr.rc, P)) return void delete e[kind];
      null == k || k < 0 ? "gar" === kind || (D.prop = pr) : "gar" === kind ? (D.lots[k].gar = pr) : (D.lots[k].prop = pr);
      // flyttet bolig: legg innkjøring og p-plasser på nytt
      k >= 0 && "house" === kind && D.lots[k].pad && D.lots[k].pad.drive && ((D.lots[k].pad = null), drivePlan(D.lots[k]));
    });
  };
  D.lots ? D.lots.forEach((l) => l && !l.keepExist && one(l.k)) : one(-1);
}
function houseOK(k, kind, pr, ex) {
  const R = ex || houseRegion(k, kind);
  return !!R && rectIn(pr.rc, P2(R)) && pr.area <= houseCap(k, kind) + 0.01;
}
function selSVG(o) {
  const s = D.sel;
  if (!s || !D.showHouse) return "";
  const h = houseOf(s.k, s.kind);
  if (!h) return "";
  const ghost = s.ghost,
    rc = h.rc,
    ex = [Math.cos(h.a), Math.sin(h.a)],
    ey = [-ex[1], ex[0]],
    at = (x, y) => [h.c[0] + ex[0] * x + ey[0] * y, h.c[1] + ex[1] * x + ey[1] * y],
    edges = [at(0, -h.d / 2), at(h.w / 2, 0), at(0, h.d / 2), at(-h.w / 2, 0)],
    rotP = at(0, h.d / 2 + 3.2 * o),
    cap = houseCap(s.k, s.kind),
    lot = s.k >= 0 && D.lots ? D.lots[s.k] : null,
    gross = h.area + (houseOf(s.k, "gar" === s.kind ? "house" : "gar") || { area: "gar" === s.kind ? 0 : 36 }).area,
    maxB = lot ? lot.maxBYA : D.maxBYA,
    pct = Math.min(1, gross / maxB);
  let d = "";
  if (s.region) {
    const R = s.region;
    d += `<path d="${P2(R).map((e) => e.map((e) => "M" + e.map(sv).join("L") + "Z").join("")).join("")}" fill="#2f7a4f" fill-opacity=".14" stroke="#1f6b3f" stroke-width="${0.35 * o}" fill-rule="evenodd" style="pointer-events:none"/>`;
  }
  ghost && (d += `<path d="M${ghost.rc.map(sv).join("L")}Z" fill="#c0392b" fill-opacity=".1" stroke="#c0392b" stroke-width="${0.3 * o}" stroke-dasharray="${0.8 * o} ${0.5 * o}" style="pointer-events:none"/>`);
  d += `<path d="M${rc.map(sv).join("L")}Z" fill="none" stroke="#0b63ce" stroke-width="${0.35 * o}" style="pointer-events:none"/>`;
  d += `<line x1="${at(0, h.d / 2)[0]}" y1="${-at(0, h.d / 2)[1]}" x2="${rotP[0]}" y2="${-rotP[1]}" stroke="#0b63ce" stroke-width="${0.25 * o}"/>`;
  edges.forEach((p, i) => {
    const dir = i % 2 ? ex : ey,
      ang = (Math.atan2(-dir[1], dir[0]) * 180) / Math.PI;
    d += `<rect data-hh="e${i}" x="${p[0] - 1 * o}" y="${-p[1] - 1 * o}" width="${2 * o}" height="${2 * o}" rx="${0.3 * o}" fill="#fff" stroke="#0b63ce" stroke-width="${0.3 * o}" transform="rotate(${ang} ${p[0]} ${-p[1]})" style="cursor:${Math.abs(Math.cos((ang * Math.PI) / 180)) > 0.7 ? "ew-resize" : "ns-resize"}"><title>Dra for å strekke</title></rect>`;
  });
  d += `<g data-hh="rot" style="cursor:alias"><circle cx="${rotP[0]}" cy="${-rotP[1]}" r="${1.5 * o}" fill="#0b63ce"/><path d="M${rotP[0] - 0.55 * o} ${-rotP[1]}a${0.55 * o} ${0.55 * o} 0 1 1 ${0.55 * o} ${0.55 * o}" fill="none" stroke="#fff" stroke-width="${0.22 * o}"/><title>Dra for å rotere</title></g>`;
  // målsetting og BYA-måler
  const lp = at(0, -h.d / 2 - 3.4 * o),
    txt = `${fmt(h.w, 1)} × ${fmt(h.d, 1)} m · ${fmt(h.area)} m²`,
    bw = 20 * o,
    by = -lp[1] + 1.2 * o;
  d += `<g style="pointer-events:none"><text x="${lp[0]}" y="${-lp[1]}" font-size="${2.1 * o}" text-anchor="middle" font-weight="700" fill="${ghost ? "#b35a00" : "#0b63ce"}" stroke="#fff" stroke-width="${0.5 * o}" paint-order="stroke">${ghost ? txt + " · " + esc(ghost.why) : txt}</text>
  <rect x="${lp[0] - bw / 2}" y="${by}" width="${bw}" height="${0.9 * o}" rx="${0.45 * o}" fill="#fff" stroke="#9aa" stroke-width="${0.1 * o}"/><rect x="${lp[0] - bw / 2}" y="${by}" width="${bw * pct}" height="${0.9 * o}" rx="${0.45 * o}" fill="${pct > 0.98 ? "#d68a00" : "#2f7a4f"}"/>
  <text x="${lp[0]}" y="${by + 2.7 * o}" font-size="${1.5 * o}" text-anchor="middle" fill="#3b3d40" stroke="#fff" stroke-width="${0.4 * o}" paint-order="stroke">BYA ${fmt(gross)} av ${fmt(maxB)} m²</text></g>`;
  return d;
}
function drawSel() {
  const g = $("#selL");
  g && (g.innerHTML = selSVG(hScale()));
}
function selectHouse(k, kind) {
  D.sel = { k, kind };
  drawSel();
  houseInfo();
}
function houseInfo() {
  const s = D.sel,
    n = $("#info");
  if (!s || !n) return;
  const h = houseOf(s.k, s.kind);
  if (!h) return;
  const etg = h.etg || tfDefaults().etg;
  n.innerHTML = `<b>${"gar" === s.kind ? "Garasje" : "Enebolig"}${s.k >= 0 && D.lots ? " på " + D.lots[s.k].name.toLowerCase() : ""}</b>${fmt(h.w, 1)} × ${fmt(h.d, 1)} m = ${fmt(h.area)} m² BYA${"gar" === s.kind ? "" : ` · ca. ${fmt(h.area * etg)} m² BRA (${etg} etg.)`}<br><span style="color:var(--muted)">Dra huset for å flytte, firkantene for å strekke og den blå sirkelen for å rotere. Huset holder seg innenfor byggbart areal og maks BYA.</span><div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" id="hAuto">Automatisk plassering</button><button class="btn sm" id="hR90">Roter 90°</button><button class="btn sm" id="hDone">Ferdig</button></div>`;
  $("#hDone").onclick = () => ((D.sel = null), drawSel(), (n.innerHTML = '<span style="color:var(--muted)">Klikk på et hus eller dra i delelinjene.</span>'));
  $("#hR90").onclick = () => {
    const h2 = mkProp(h.c, h.d, h.w, h.a, h);
    houseOK(s.k, s.kind, h2) ? (setHouse(s.k, s.kind, h2), editCommit()) : toast("Det er ikke plass til å snu huset her");
  };
  $("#hAuto").onclick = () => {
    const e = D.hEdit && D.hEdit[houseKey(s.k)];
    e && delete e[s.kind];
    D.lots ? makeLots(!1) : compute();
    editCommit();
  };
}
let _edU = [];
document.addEventListener("keydown", (e) => {
  if (!D || !$("#map") || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "")) return;
  if ((e.ctrlKey || e.metaKey) && "z" === e.key.toLowerCase()) return (e.preventDefault(), edUndo());
  if ("Escape" === e.key && D.sel) return ((e._sel = 1), (D.sel = null), drawSel());
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (dir && D.sel) {
    e.preventDefault();
    const h = houseOf(D.sel.k, D.sel.kind),
      st = e.shiftKey ? 1 : 0.25;
    if (!h) return;
    const pr = mkProp([h.c[0] + dir[0] * st, h.c[1] + dir[1] * st], h.w, h.d, h.a, h);
    houseOK(D.sel.k, D.sel.kind, pr) ? (_edU.push(edSnap()), setHouse(D.sel.k, D.sel.kind, pr), editCommit(), mapHint()) : toast("Huset kan ikke flyttes lenger den veien");
  }
});
function editCommit() {
  saveStudy();
  const sl = D.sel && D.lots && D.sel.k >= 0 && D.lots[D.sel.k];
  sl && sl.prop && (sl.drv || (sl.pad && sl.pad.drive) || (sl.acc && sl.acc.road && sl.acc.road.mine && !tfDefaults().park)) && ((sl.pad = null), drivePlan(sl));
  D.lots && lotChecks();
  D.lots ? (drawLots(), renderLotSide(), renderLotSec(), renderTFOut && renderTFOut()) : drawMap(!0);
  drawSel();
  houseInfo();
  clearTimeout(_lotT);
  _lotT = setTimeout(() => R3 && R3.refresh && R3.refresh(), 60);
}
// ---- peker-hendelser (kalles fra wireMap)
function edSnap() {
  return { cuts: D.lotCuts ? D.lotCuts.map((c) => ({ ...c, p: c.p.slice() })) : null, hEdit: JSON.parse(JSON.stringify(D.hEdit || {})) };
}
function edUndo() {
  const u = _edU.pop();
  if (!u) return void toast("Ingenting å angre");
  D.lotCuts = u.cuts;
  D.hEdit = u.hEdit;
  D.sel = null;
  D.lots ? (makeLots(!1), lotsChanged(!0)) : (compute(), drawMap(!0));
  drawSel();
  mapHint();
}
function mapHint() {
  const h = $("#mapHint");
  if (!h) return;
  const on = D.lots || (D.showHouse && D.prop);
  h.style.display = on ? "" : "none";
  on &&
    ((h.innerHTML = `${D.lots && ((D.lotCuts && D.lotCuts.length) || myRoads().length) ? '<span><i class="k1"></i>Trykk en grense eller vei for å endre den</span>' : ""}<span><i class="k3"></i>Klikk et hus – dra for å flytte og strekke</span><button id="edUndo" ${_edU.length ? "" : "disabled"}>↶ Angre</button>`),
    ($("#edUndo").onclick = edUndo));
}
function editDown(ev) {
  const st = editDown0(ev);
  st && (st.pre = edSnap());
  return st;
}
function editDown0(ev) {
  const t = ev.target.closest ? ev.target : null;
  if (!t) return null;
  const hh = t.closest("[data-hh]"),
    cut = t.closest("[data-cut]"),
    hs = t.closest("[data-h],[data-g]"),
    m = svgPt(ev);
  if (hh && D.sel) {
    const h = houseOf(D.sel.k, D.sel.kind);
    return h ? { mode: hh.getAttribute("data-hh"), h0: { ...h, c: h.c.slice() }, m0: m, region: houseRegion(D.sel.k, D.sel.kind) } : null;
  }
  if (cut) {
    const k = +cut.getAttribute("data-cut");
    D.cutSel !== k && ((D.cutSel = k), (D.roadPick = null), drawLots(), drawRoads());
    return { mode: "cut", k, end: cut.getAttribute("data-ce"), c0: { ...D.lotCuts[k], p: D.lotCuts[k].p.slice() }, m0: m };
  }
  if (hs) {
    const kind = hs.hasAttribute("data-g") ? "gar" : "house",
      k = +(hs.getAttribute("data-h") ?? hs.getAttribute("data-g"));
    D.sel = { k, kind };
    const h = houseOf(k, kind);
    drawSel();
    houseInfo();
    return h ? { mode: "move", h0: { ...h, c: h.c.slice() }, m0: m, region: houseRegion(k, kind) } : null;
  }
  return null;
}
function editMove(ev, st) {
  const m = svgPt(ev),
    snap = (x) => Math.round(10 * x) / 10;
  st.moved = !0;
  if ("cut" === st.mode) {
    const c = D.lotCuts[st.k],
      g = cutGeom(st.c0);
    if ("m" === st.end) {
      const s = (m[0] - st.c0.p[0]) * g.n[0] + (m[1] - st.c0.p[1]) * g.n[1] - ((st.m0[0] - st.c0.p[0]) * g.n[0] + (st.m0[1] - st.c0.p[1]) * g.n[1]);
      c.p = [st.c0.p[0] + g.n[0] * s, st.c0.p[1] + g.n[1] * s];
      c.a = st.c0.a;
    } else {
      const piv = "a" === st.end ? g.B : g.A;
      let v = [m[0] - piv[0], m[1] - piv[1]];
      const L0 = Math.hypot(...v);
      if (L0 < 2) return;
      v = [v[0] / L0, v[1] / L0];
      const vo = "a" === st.end ? [-g.v[0], -g.v[1]] : g.v;
      v[0] * vo[0] + v[1] * vo[1] < 0 && (v = [-v[0], -v[1]]);
      const vv = "a" === st.end ? [-v[0], -v[1]] : v;
      let a = Math.atan2(-vv[0], vv[1]);
      const da = Math.atan2(Math.sin(a - st.c0.a), Math.cos(a - st.c0.a));
      Math.abs(da) > (75 * Math.PI) / 180 && (a = st.c0.a + Math.sign(da) * ((75 * Math.PI) / 180));
      // vinkelen snappes mot opprinnelig retning
      Math.abs(Math.atan2(Math.sin(a - D.lotAng), Math.cos(a - D.lotAng))) < 0.04 && (a = D.lotAng);
      c.a = a;
      c.p = piv.slice();
    }
    st.raf ||
      (st.raf = requestAnimationFrame(() => {
        st.raf = 0;
        const keep = D.lots;
        makeLots(!1);
        if (!D.lots || D.lots.some((l) => !l || l.area < 40)) {
          // ugyldig – tilbake
          D.lotCuts[st.k] = { ...st.last || st.c0, p: (st.last || st.c0).p.slice() };
          D.lots = keep;
          return;
        }
        st.last = { ...c, p: c.p.slice() };
        drawLots();
        renderLotSide();
      }));
    return;
  }
  const h0 = st.h0,
    ex = [Math.cos(h0.a), Math.sin(h0.a)],
    ey = [-ex[1], ex[0]],
    dm = [m[0] - st.m0[0], m[1] - st.m0[1]],
    kind = D.sel.kind,
    k = D.sel.k,
    minS = "gar" === kind ? 3 : 4;
  const cand = (f) => {
    let c = h0.c.slice(), w = h0.w, d = h0.d, a = h0.a;
    if ("move" === st.mode) c = [snap(h0.c[0] + f * dm[0]), snap(h0.c[1] + f * dm[1])];
    else if ("rot" === st.mode) {
      const v = [m[0] - h0.c[0], m[1] - h0.c[1]];
      let ta = Math.atan2(v[1], v[0]) - Math.PI / 2;
      const step = (2.5 * Math.PI) / 180;
      ta = Math.round(ta / step) * step;
      [D.lotAng || 0, mainAngle(P2(D.plot))].forEach((r) => {
        for (let q = -4; q <= 4; q++) Math.abs(ta - (r + (q * Math.PI) / 2)) < 0.05 && (ta = r + (q * Math.PI) / 2);
      });
      a = h0.a + f * Math.atan2(Math.sin(ta - h0.a), Math.cos(ta - h0.a));
    } else {
      const i = +st.mode.slice(1),
        ax = i % 2 ? ex : ey,
        sgn = 1 === i || 2 === i ? 1 : -1,
        along = f * (dm[0] * ax[0] + dm[1] * ax[1]),
        half = i % 2 ? h0.w / 2 : h0.d / 2,
        size = snap(Math.max(minS, 2 * half + sgn * along)),
        shift = (size - 2 * half) / 2;
      c = [h0.c[0] + ax[0] * shift * sgn, h0.c[1] + ax[1] * shift * sgn];
      i % 2 ? (w = size) : (d = size);
    }
    return mkProp(c, w, d, a, h0);
  };
  if (!st.ex) {
    const other = houseOf(k, "gar" === kind ? "house" : "gar");
    st.ex = other ? Geo.diff(st.region, Geo.buffer(turf.polygon([other.rc.concat([other.rc[0]]).map(LL)]), 1)) : st.region;
    st.exP = P2(st.ex);
  }
  const cap = houseCap(k, kind),
    ok = (pr) => rectIn(pr.rc, st.exP) && pr.area <= cap + 0.01,
    full = cand(1);
  let pr = full;
  if (!ok(full)) {
    // skyv mot grensen: finn største lovlige del av bevegelsen
    let lo = 0, hi = 1;
    for (let it = 0; it < 14; it++) {
      const mid = (lo + hi) / 2;
      ok(cand(mid)) ? (lo = mid) : (hi = mid);
    }
    pr = lo > 0 ? cand(lo) : null;
    const lot = k >= 0 && D.lots ? D.lots[k] : null,
      gapHit = "gar" !== kind && lot && lot.byg && rectIn(full.rc, P2(lot.byg));
    D.sel.ghost = { rc: full.rc, why: full.area > cap + 0.01 ? `Maks BYA nådd (${fmt(cap)} m²)` : gapHit ? `Minst ${fm1(D.params.husAvst ?? 8)} m til nabobolig` : "Grense for byggbart areal" };
  } else D.sel.ghost = null;
  if (pr) {
    null == k || k < 0 ? "gar" === kind || (D.prop = pr) : "gar" === kind ? (D.lots[k].gar = pr) : (D.lots[k].prop = pr);
    st.ok = pr;
  }
  D.sel.region = st.region;
  st.raf ||
    (st.raf = requestAnimationFrame(() => {
      st.raf = 0;
      D.lots ? drawLots() : redrawProp();
      drawSel();
    }));
}
function editUp(st) {
  if (D.sel) ((D.sel.ghost = null), (D.sel.region = null));
  st.moved && st.pre && (_edU.push(st.pre), _edU.length > 30 && _edU.shift());
  setTimeout(mapHint, 0);
  if ("cut" === st.mode) {
    makeLots(!1);
    (!D.lots || D.lots.some((l) => !l || l.area < 40)) && st.last && ((D.lotCuts[st.k] = st.last), makeLots(!1));
    lotsChanged(!0);
    return;
  }
  st.ok && setHouse(D.sel.k, D.sel.kind, st.ok);
  editCommit();
}
function redrawProp() {
  const p = $("#propL");
  if (!p || !D.prop) return;
  const o = Math.max(VB0[2], VB0[3]) / 100;
  p.innerHTML = `<path d="M${D.prop.rc.map(sv).join("L")}Z" fill="#e8964a" fill-opacity=".92" stroke="#8a4a10" stroke-width="${0.2 * o}" data-h="-1" style="cursor:move"/>`;
}

// ===== Hverdagsvisning: kart til venstre, kort panel til høyre =====
function paneHTML(r, o, date) {
  const n = D.p,
    p = D.params,
    lim = tfLimit(),
    mx = tfMax(),
    v = D.verdict,
    slope = D.T ? plotSlope() : null,
    srcTxt = "plan" === D.bya.src ? "fra reguleringsplanen" : "kpa" === D.bya.src && D.kommune ? "fra kommuneplanen" : "best" === D.bya.src ? "fra bestemmelsene" : "manuell" === D.bya.src ? "justert av deg" : "antatt, sjekk planen",
    hSrc = "kpa" === D.psrc.gesims ? "fra kommuneplanen" : "standardverdi, sjekk planen",
    byaTxt = p.byaM2 ? `${fmt(p.byaM2)} m² BYA` : `${fmt(p.bya)} % av ${fmt(D.byaBase)} m²${p.byaMax ? `, men maks ${fmt(p.byaMax)} m²` : ""}`,
    row = (go, l, val, note) => `<button class="kr" data-go="${go}"><span class="kl">${l}</span><span class="kv">${val}</span>${note ? `<span class="kn">${note}</span>` : ""}<span class="chev" aria-hidden="true">›</span></button>`,
    fact = (go, l, val) => `<button class="fr" data-go="${go}"><span>${l}</span><b>${val}</b></button>`,
    hzNames = [...new Set(o.map((e) => ("flom" === e.kind ? "flom" : "kvikk" === e.kind ? "kvikkleire" : "skred")))],
    vShort = String(v.txt || "")
      .replace(/Byggbart areal ca\.[^.]*\.\s*/, "")
      .replace(/Maks BYA ca\. [^.]*\.\s*/, "")
      .replace(/\(formålet dekker[^)]*\)\.?\s*/, "")
      .trim(),
    cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  return `<header class="ph">
    <h1>${esc(n.adresse ? n.adresse.replace(/,\s*(\d{4})\s+(.+)$/, (m, z, by) => `, ${z} ${PM_TC(by)}`) : (n.kommunenavn ? PM_TC(n.kommunenavn) + " " : "Gnr. ") + n.gnr + "/" + n.bnr)}</h1>
    <p class="pm">${esc(PM_TC(n.kommunenavn))} kommune, gnr. ${n.gnr}/${n.bnr}${n.fnr ? "/" + n.fnr : ""} <a href="https://seeiendom.kartverket.no/eiendom/${esc(n.knr)}/${n.gnr}/${n.bnr}/${n.fnr || 0}/0" target="_blank" rel="noopener">Se eiendom</a> <a href="https://norgeskart.no/#!?project=norgeskart&layers=1002&zoom=17&lat=${Math.round(O[1])}&lon=${Math.round(O[0])}" target="_blank" rel="noopener">Norgeskart</a></p>
    <div class="acts noprint"><button class="btn dark pm" data-pm title="Kart, sammendrag, 3D-modell og lenker i én mappe">📁 Last ned prosjektmappe</button><div class="row2"><button data-kart>Kart PDF</button><button data-xp>3D-modell</button><button id="bPrint">Skriv ut</button><button id="bLink">Kopier lenke</button><button id="bNew">Ny tomt</button><button data-acguide>Archicad-tillegg</button></div></div>
  </header>
  <div class="vd ${v.lvl}" id="vd"><span class="dot" aria-hidden="true"></span><div><b>${esc(v.title)}</b>${vShort ? `<p>${esc(vShort)}</p>` : ""}</div></div>
  <button class="hero" data-go="kart"><span class="hn">${fmt(D.bygA)}<small> m²</small></span><span class="hl">kan bebygges${D.lnfA > 20 && !D.dispOnly ? " i " + esc(lcName(D.main ? D.main.name : "byggeformålet")) : ""}</span><span class="hs">Grønt i kartet. Minst ${fm1(p.nabo)} m fra nabogrensen, utenfor byggegrenser og faresoner.</span></button>
  <div class="krs">
    ${row("regler", "Maks bebygd areal", `${fmt(D.maxBYA)} m²`, `${byaTxt}, ${srcTxt}`)}
    ${row("regler", "Maks høyde", `${fm1(p.gesims)} m / ${fm1(p.mone)} m`, "Gesims / møne, " + hSrc)}
    ${row("testfit", "Antall tomter", lim > 1 ? `inntil ${lim}` : "1", lim > 1 ? `${lim - 1} ny uten reguleringsplan${mx > lim ? `, ${mx} med ny plan` : ""}` : mx > 1 ? `${mx} hvis tomten reguleres` : "for liten til å deles")}
  </div>
  <div id="tfTeaser"></div>
  <div class="frs">
    ${fact("plan", "Tomteareal", fmt(D.area) + " m²")}
    ${fact("plan", "Formål", esc(D.main ? D.main.name : "Ukjent"))}
    ${fact("vei", "Vei", r ? esc((r.name || roadRef(r)) + ", " + (VEGKAT[r.cat] || "vei").toLowerCase()) : "Ingen funnet")}
    ${fact("fare", "Faresoner", o.length ? esc(cap1(hzNames.join(", "))) + " på tomten" : "Ingen på tomten")}
    ${slope ? fact("3d", "Terreng", slope.pct < 2 ? "Flatt" : `${fmt(slope.pct)} % fall mot ${slope.dir}`) : ""}
    ${D.F.los ? fact("fare", "Grunn", esc(D.F.los.type)) : ""}
  </div>
  ${bsakHTML()}
  <h3 class="dlh">Detaljer</h3>
  <nav class="dl" id="detList"></nav>
  ${D._restored ? `<p class="resumed">Arbeidet ditt fra ${esc(new Date(D._restored).toLocaleDateString("no-NO", { day: "numeric", month: "long" }))} er hentet fram – veier, regler og tomtedeling. <button class="ib" id="resetStudy">Start på nytt</button></p>` : ""}
  <p class="stamp">Laget ${esc(date)} fra offentlige data. Erstatter ikke planbestemmelser, innmåling eller forhåndskonferanse.</p>`;
}
const ACC = [
  [/^Bestemmelser/, "regler", "Bestemmelser lagt til grunn"],
  [/Mulighet/, "mulig", "Hva kan bygges"],
  [/Plangrunnlag/, "plan", "Plangrunnlag"],
  [/Føringer/, "fare", "Faresoner og føringer"],
  [/Vei og adkomst/, "vei", "Vei og adkomst"],
  [/Neste steg/, "neste", "Neste steg"],
  [/Om analysen/, "om", "Om analysen"],
  [/Kilder/, "kilder", "Kilder"],
];
function accStatus(k) {
  const p = D.params,
    r = adkomst(),
    hz = D.F.nve.filter((e) => 0 === e.dist).length + (D.warn || []).length;
  return (
    {
      regler: `${D.kommune ? "Kommuneplan for " + D.kommune.navn : D.regulert ? "Reguleringsplan" : "Standardverdier"}, ${p.byaM2 ? fmt(p.byaM2) + " m²" : fmt(p.bya) + " %"} BYA`,
      mulig: "Typer bygg, og juster forutsetningene",
      plan: D.mainPlan ? D.mainPlan.name : "Ingen plan funnet",
      fare: hz ? hz + " på tomten" : "Ingen på tomten",
      vei: r ? `${r.name || roadRef(r)}, ${(VEGKAT[r.cat] || "vei").toLowerCase()}` : "Ingen vei funnet",
      neste: "Hva du gjør videre",
      om: "Hva som er registerdata og hva som er beregnet",
      kilder: "Hvor dataene kommer fra",
    }[k] || ""
  );
}
const PANE = { secs: {}, cur: null };
function paneize() {
  const box = $("#pSecs"),
    list = $("#detList");
  if (!box || !list) return;
  PANE.secs = {};
  PANE.cur = null;
  box.querySelectorAll(".n").forEach((e) => e.remove());
  let rows = "";
  [...box.querySelectorAll(":scope > section.s")].forEach((sec) => {
    const h = sec.querySelector("h2");
    if (!h) return;
    const m = ACC.find((a) => a[0].test(h.textContent));
    if (!m) return;
    sec.dataset.k = m[1];
    h.textContent = m[2];
    PANE.secs[m[1]] = { sec, title: m[2] };
    rows += `<button class="dr" data-det="${m[1]}"><span class="dt">${m[2]}</span><span class="ds">${esc(accStatus(m[1]))}</span><span class="chev" aria-hidden="true">›</span></button>`;
  });
  list.innerHTML = rows;
  list.querySelectorAll("[data-det]").forEach((b) => (b.onclick = () => openDet(b.dataset.det)));
  $("#detBack").onclick = closeDet;
  $("#report").querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => goTo(b.dataset.go)));
  document.querySelectorAll("#viewSw button").forEach((b) => (b.onclick = () => setView(b.dataset.v)));
  // infokort på kartet vises når noe er klikket
  const info = $("#info"),
    card = $("#infoCard");
  info &&
    card &&
    (new MutationObserver(() => {
      const t = info.textContent.trim();
      card.hidden = !t || /^Ingenting her/.test(t) || info.parentNode !== card;
    }).observe(info, { childList: !0, subtree: !0, characterData: !0 }),
    ($("#infoX").onclick = () => ((info.innerHTML = ""), (card.hidden = !0), D.sel && ((D.sel = null), drawSel()))));
  // verdikt: kort tekst som kan utvides
  const vd = $("#vd");
  vd && (vd.onclick = () => vd.classList.toggle("open"));
  $("#resetStudy") && ($("#resetStudy").onclick = resetStudy);
}
function openDet(k) {
  const s = PANE.secs[k];
  if (!s) return;
  PANE.cur && closeDet(!0);
  PANE.cur = k;
  $("#detTitle").textContent = s.title;
  $("#detBody").appendChild(s.sec);
  $("#paneList").hidden = !0;
  $("#paneDet").hidden = !1;
  $("#app").classList.add("wide");
  $("#pane").scrollTop = 0;
  window.innerWidth < 900 && $("#pane").scrollIntoView({ behavior: "smooth" });
}
function closeDet(quiet) {
  const k = PANE.cur;
  k && PANE.secs[k] && $("#pSecs").appendChild(PANE.secs[k].sec);
  PANE.cur = null;
  if (!0 === quiet) return;
  $("#paneDet").hidden = !0;
  $("#paneList").hidden = !1;
  $("#app").classList.remove("wide");
}
function setView(v) {
  const mb = $("#mapBox"),
    w3 = $("#p3wrap");
  if (!mb || !w3) return;
  document.querySelectorAll("#viewSw button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  if ("3d" === v) {
    mb.hidden = !0;
    w3.hidden = !1;
    R3 ? (R3.refresh(), R3.focus && R3.focus()) : setTimeout(() => (init3D(), R3 && R3.focus && R3.focus()), 20);
  } else {
    w3.hidden = !0;
    mb.hidden = !1;
  }
}
function goTo(k) {
  if ("testfit" === k) return openTF();
  if ("kart" === k || "3d" === k) {
    setView("3d" === k ? "3d" : "kart");
    window.innerWidth < 900 && $("#stage").scrollIntoView({ behavior: "smooth" });
    return;
  }
  openDet(k);
}
// ---- siste søk (lagres lokalt i nettleseren)
function recentGet() {
  try {
    return JSON.parse(localStorage.getItem("ms_recent") || "[]");
  } catch (e) {
    return [];
  }
}
function recentAdd() {
  try {
    const n = D.p,
      it = { knr: n.knr, gnr: n.gnr, bnr: n.bnr, fnr: n.fnr || 0, t: n.adresse || `${n.kommunenavn ? n.kommunenavn + " " : "Gnr. "}${n.gnr}/${n.bnr}`, s: `${n.kommunenavn ? n.kommunenavn + ", " : ""}${fmt(D.bygA)} m² byggbart`, ts: Date.now() },
      l = recentGet().filter((e) => !(e.knr == it.knr && e.gnr == it.gnr && e.bnr == it.bnr && (e.fnr || 0) == it.fnr));
    l.unshift(it);
    localStorage.setItem("ms_recent", JSON.stringify(l.slice(0, 6)));
  } catch (e) {}
}
function recentRender() {
  const el = $("#recent");
  if (!el) return;
  const l = recentGet();
  el.innerHTML = l.length
    ? `<h2>Sist sett</h2>${l.map((e, i) => `<button class="rc" data-rc="${i}"><b>${esc(e.t)}</b><span>${esc(e.s)}</span></button>`).join("")}`
    : "";
  el.querySelectorAll("[data-rc]").forEach(
    (b) =>
      (b.onclick = () => {
        const e = l[+b.dataset.rc];
        run({ knr: e.knr, gnr: +e.gnr, bnr: +e.bnr, fnr: +e.fnr || 0 });
      }),
  );
}

function house3D(e, m) {
  const t = "fritid" === D.cat || "spredtfritid" === D.cat,
    n = m(e.c[0], e.c[1]),
    r = t ? 3.2 : 1 === e.etg ? Math.min(D.params.gesims, 3.4) : Math.min(D.params.gesims, 6.3),
    a = Math.min(D.params.mone, r + (t ? 1.6 : 1 === e.etg ? 2.4 : 2.6)),
    o = new THREE.Group(),
    i = new THREE.MeshLambertMaterial({ color: 15242826 }),
    d = new THREE.MeshLambertMaterial({ color: 5981750, side: THREE.DoubleSide }),
    c = Math.min(...e.rc.map((e) => m(e[0], e[1]))),
    p = new THREE.Mesh(new THREE.BoxGeometry(e.w, r + (n - c), e.d), i);
  (p.position.set(0, (r - (n - c)) / 2, 0), (p.castShadow = p.receiveShadow = !0), o.add(p));
  const g = new THREE.BufferGeometry(),
    f = e.w / 2 + 0.4,
    u = e.d / 2 + 0.4;
  (g.setAttribute("position", new THREE.Float32BufferAttribute([-f, r, -u, f, r, -u, f, a, 0, -f, a, 0, -f, r, u, f, r, u], 3)),
    g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 5, 3, 5, 4]),
    g.computeVertexNormals());
  const k = new THREE.Mesh(g, d);
  ((k.castShadow = !0), o.add(k));
  const b = new THREE.BufferGeometry();
  (b.setAttribute("position", new THREE.Float32BufferAttribute([-e.w / 2, r, -e.d / 2, -e.w / 2, a, 0, -e.w / 2, r, e.d / 2, e.w / 2, r, -e.d / 2, e.w / 2, r, e.d / 2, e.w / 2, a, 0], 3)),
    b.computeVertexNormals(),
    o.add(new THREE.Mesh(b, new THREE.MeshLambertMaterial({ color: 15242826, side: THREE.DoubleSide }))));
  o.position.set(e.c[0], n, -e.c[1]);
  o.rotation.y = e.a;
  // konturlinjer som på de eksisterende byggene
  o.children.slice().forEach((ch) => {
    if (!ch.geometry) return;
    const ln = new THREE.LineSegments(new THREE.EdgesGeometry(ch.geometry, 25), new THREE.LineBasicMaterial({ color: 0x5a3a1c, transparent: !0, opacity: 0.6 }));
    ln.position.copy(ch.position);
    o.add(ln);
  });
  return o;
}
function garage3D(e, m) {
  const n = m(e.c[0], e.c[1]),
    c = Math.min(...e.rc.map((q) => m(q[0], q[1]))),
    h = 2.9,
    b = new THREE.Mesh(new THREE.BoxGeometry(e.w, h + (n - c), e.d), new THREE.MeshLambertMaterial({ color: 0xb9b3a8 }));
  b.position.set(e.c[0], n + (h - (n - c)) / 2, -e.c[1]);
  b.rotation.y = e.a;
  b.castShadow = b.receiveShadow = !0;
  return b;
}
// ===== Last ned 3D-modell – «det du ser» som e-Torg: terreng (høydedata.no), bygg med laser-tak, trær, kart og mulighetsstudien =====
proj4.defs("EPSG:25832", "+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs");
proj4.defs("EPSG:25835", "+proj=utm +zone=35 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs");
const XP_PRE = {
  archicad: { t: "Archicad", s: "IFC med terreng og bygg + 2D-kart (DXF) + kartbilder", f: ["ifc", "dxf2", "img"] },
  cad: { t: "AutoCAD / Revit", s: "2D-kart og 3D-modell som DXF i mm + kartbilder", f: ["dxf2", "dxf3", "img"] },
  sketch: { t: "SketchUp / Blender / Rhino", s: "OBJ og GLB med flyfoto på terrenget + 2D-kart", f: ["obj", "glb", "dxf2", "img"] },
  alt: { t: "Alt", s: "Alle formater, også punktsky (XYZ) av terrenget", f: ["ifc", "dxf2", "dxf3", "obj", "glb", "xyz", "img"] },
};
function xpZone() {
  const lon = D.c[0];
  return lon < 12 ? 32 : lon < 24 ? 33 : 35;
}
function xpOpt() {
  return (D.xpO = D.xpO || { pad: 50, pre: "archicad", zone: xpZone(), local: !0, study: !0, trees: !0 });
}
// område og koordinattransformasjoner
function xpCtx(o) {
  const epsg = "EPSG:258" + o.zone,
    A = 33 === o.zone ? (p) => [p[0] + O[0], p[1] + O[1]] : (p) => proj4("EPSG:25833", epsg, [p[0] + O[0], p[1] + O[1]]),
    Wg = (ll) => proj4("EPSG:4326", epsg, ll),
    inv = (p) => proj4(epsg, "EPSG:4326", p);
  let bb;
  if ("all" === o.pad) {
    const e = texExt(),
      cs = [[e.x0, e.y1], [e.x0 + e.w, e.y1], [e.x0, e.y1 - e.h], [e.x0 + e.w, e.y1 - e.h]].map(A);
    bb = [Math.min(...cs.map((c) => c[0])), Math.min(...cs.map((c) => c[1])), Math.max(...cs.map((c) => c[0])), Math.max(...cs.map((c) => c[1]))];
  } else {
    const pr = rings(D.plot).flat(2).map(Wg);
    bb = [Math.min(...pr.map((c) => c[0])) - o.pad, Math.min(...pr.map((c) => c[1])) - o.pad, Math.max(...pr.map((c) => c[0])) + o.pad, Math.max(...pr.map((c) => c[1])) + o.pad];
  }
  bb = [Math.floor(bb[0]), Math.floor(bb[1]), Math.ceil(bb[2]), Math.ceil(bb[3])];
  const org = o.local ? [100 * Math.floor(bb[0] / 100), 100 * Math.floor(bb[1] / 100)] : [0, 0];
  return { zone: o.zone, epsg, A, Wg, inv, bb, org, w: bb[2] - bb[0], h: bb[3] - bb[1] };
}
// terreng (DTM) og overflate (DOM) fra høydedata.no rett i valgt koordinatsystem
async function xpGrid(X) {
  const span = Math.max(X.w, X.h),
    res = span <= 320 ? 0.5 : span <= 700 ? 1 : 2,
    W = Math.round(X.w / res),
    H = Math.round(X.h / res),
    url = (s) =>
      `https://hoydedata.no/arcgis/rest/services/${s}/ImageServer/exportImage?` +
      new URLSearchParams({ bbox: X.bb.join(","), bboxSR: 25800 + X.zone, imageSR: 25800 + X.zone, size: W + "," + H, format: "bsq", pixelType: "F32", noData: "-9999", interpolation: "RSP_BilinearInterpolation", f: "image" }),
    parse = (u) => {
      if (!u || u.length < W * H * 4) return null;
      const f = new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + W * H * 4));
      let s = 0, n = 0;
      for (let i = 0; i < f.length; i++) (f[i] > -500 && f[i] < 3e3 ? (s += f[i], n++) : (f[i] = NaN));
      if (n < 0.2 * f.length) return null;
      // hull: nærmeste gyldige verdi i raden, ellers snitt
      const avg = s / n;
      for (let j = 0; j < H; j++) {
        let last = NaN;
        for (let i = 0; i < W; i++) {
          const k = j * W + i;
          f[k] == f[k] ? (last = f[k]) : (f[k] = last);
        }
        for (let i = W - 1; i >= 0; i--) {
          const k = j * W + i;
          f[k] == f[k] ? (last = f[k]) : (f[k] = last == last ? last : avg);
        }
      }
      return f;
    };
  const [dt, ds] = await Promise.all([NET.get(url("DTM"), { type: "bin", timeout: 90 }), NET.get(url("DOM"), { type: "bin", timeout: 90 }).catch(() => null)]);
  const z = parse(dt);
  if (!z) throw new Error("Fikk ikke terreng fra høydedata.no");
  return { x0: X.bb[0], y1: X.bb[3], res, W, H, z, s: parse(ds) };
}
function gz(G, E, N, arr) {
  arr = arr || G.z;
  const a = (E - G.x0) / G.res - 0.5,
    b = (G.y1 - N) / G.res - 0.5,
    i = Math.max(0, Math.min(G.W - 2, Math.floor(a))),
    j = Math.max(0, Math.min(G.H - 2, Math.floor(b))),
    u = Math.max(0, Math.min(1, a - i)),
    v = Math.max(0, Math.min(1, b - j)),
    W = G.W;
  return arr[j * W + i] * (1 - u) * (1 - v) + arr[j * W + i + 1] * u * (1 - v) + arr[(j + 1) * W + i] * (1 - u) * v + arr[(j + 1) * W + i + 1] * u * v;
}
// ---- geometri: alle meshes i absolutte koordinater {name, kind, V:[[E,N,Z]], F:[[a,b,c]], uv?}
function xpTerrain(G) {
  const k = Math.max(1, Math.ceil(Math.sqrt((G.W * G.H) / 90000))),
    nx = Math.floor((G.W - 1) / k) + 1,
    ny = Math.floor((G.H - 1) / k) + 1,
    V = [], F = [], uv = [], ww = G.W * G.res, hh = G.H * G.res;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const E = G.x0 + (i * k + 0.5) * G.res, N = G.y1 - (j * k + 0.5) * G.res;
      V.push([E, N, G.z[j * k * G.W + i * k]]);
      uv.push([(E - G.x0) / ww, 1 - (G.y1 - N) / hh]);
    }
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      F.push([a, a + nx, a + 1], [a + 1, a + nx, a + nx + 1]);
    }
  return { name: "Terreng", kind: "terrain", V, F, uv };
}
async function xpBuildings(X, G, o) {
  // FKB-omriss for hele området (kommunens kartgrunnlag); typer fra appens bygg
  let list = D.F.bygg.slice();
  const cs = [[X.bb[0], X.bb[1]], [X.bb[2], X.bb[1]], [X.bb[0], X.bb[3]], [X.bb[2], X.bb[3]]].map((p) => proj4(X.epsg, "EPSG:25833", p)),
    b33 = [Math.min(...cs.map((c) => c[0])), Math.min(...cs.map((c) => c[1])), Math.max(...cs.map((c) => c[0])), Math.max(...cs.map((c) => c[1]))],
    R = D.RT || D.R,
    inside = b33[0] >= O[0] - R && b33[2] <= O[0] + R && b33[1] >= O[1] - R && b33[3] <= O[1] + R;
  if (!inside || "fkb" !== D.F.byggSrc)
    try {
      const mk = await fkbMask("bygning", b33, 0.25),
        ps = maskPolys(mk, 6);
      ps.length &&
        (list = ps.map((p) => {
          const o2 = D.F.bygg.find((b) => Geo.area(Geo.inter(b.g, p.g)) > 0.3 * Math.min(p.area, b.area || 1));
          return { g: p.g, area: p.area, type: o2 ? o2.type : p.area < 40 ? "garage" : "house", lev: o2 && o2.lev, h: o2 && o2.h, on: Geo.area(Geo.inter(p.g, D.plot)) > Math.max(4, 0.3 * p.area) };
        }));
    } catch (e) {}
  const gone = o.study && D.lots ? new Set(D.F.bygg.filter((b) => b.on && D.lots.some((l) => l && !l.keepExist && Geo.area(Geo.inter(l.g, b.g)) > 0.4 * (b.area || 1))).map((b) => b.g)) : new Set(),
    goneG = [...gone],
    out = [], riv = [];
  const zG = (x, y) => { const p = X.A([x, y]); return gz(G, p[0], p[1]); },
    zS = G.s ? (x, y) => { const p = X.A([x, y]); return gz(G, p[0], p[1], G.s); } : null;
  list.forEach((b, n) => {
    const ring = rings(b.g)[0][0].map(X.Wg);
    if (!ring.some((p) => p[0] > X.bb[0] && p[0] < X.bb[2] && p[1] > X.bb[1] && p[1] < X.bb[3])) return;
    // revet i mulighetsstudien?
    if (goneG.length && goneG.some((g) => Geo.area(Geo.inter(g, b.g)) > 0.5 * (b.area || Geo.area(b.g)))) return void riv.push(ring);
    let me = null;
    try {
      me = bldMesh(b, zG, zS);
    } catch (e) {}
    if (!me) return;
    out.push({ name: (b.on ? "Eksisterende bygg på tomta" : "Bygg") + " " + (out.length + 1), kind: b.on ? "bygg_tomt" : "bygg", V: me.V.map((v) => [...X.A(v), v[2]]), F: me.F, ring, wallF: me.wallF, roofEnd: me.roofEnd });
  });
  return { list: out, riv };
}
function xpTrees(X, G, blds) {
  if (!G.s) return [];
  const W = G.W, H = G.H, res = G.res, S = G.s, Z = G.z, out = [],
    cv = document.createElement("canvas");
  // byggmaske (med 1,5 m buffer) så tak ikke blir trær
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  c.fillStyle = "#000";
  c.strokeStyle = "#000";
  c.lineWidth = 3 / res;
  blds.forEach((b) => {
    c.beginPath();
    b.ring.forEach((p, i) => c[i ? "lineTo" : "moveTo"]((p[0] - G.x0) / res, (G.y1 - p[1]) / res));
    c.closePath();
    c.fill();
    c.stroke();
  });
  const M = c.getImageData(0, 0, W, H).data,
    r = Math.max(2, Math.round(2.5 / res));
  for (let y = r; y < H - r; y++)
    for (let x = r; x < W - r; x++) {
      const i = y * W + x, h = S[i] - Z[i];
      if (h < 3 || h > 45 || M[4 * i + 3] > 0) continue;
      let top = !0;
      for (let dy = -r; dy <= r && top; dy++) for (let dx = -r; dx <= r; dx++) if ((dx || dy) && S[i + dy * W + dx] > S[i]) { top = !1; break; }
      if (!top) continue;
      const cu = Math.abs(S[i - 1] + S[i + 1] - 2 * S[i]) + Math.abs(S[i - W] + S[i + W] - 2 * S[i]);
      if (cu < 0.25 * res) continue;
      out.push({ x: G.x0 + (x + 0.5) * res, y: G.y1 - (y + 0.5) * res, z: Z[i], h, r: Math.max(1.2, Math.min(4, 0.18 * h)) });
      if (out.length > 4000) break;
    }
  // ryddig: høyeste tre først, ingen trær tettere enn 70 % av kronebredden, ingen under 4 m
  out.sort((a, b) => b.h - a.h);
  const keep = [];
  out.forEach((t) => t.h >= 4 && !keep.some((k) => Math.hypot(k.x - t.x, k.y - t.y) < Math.max(2.5, 0.7 * (k.r + t.r))) && keep.push(t));
  return keep;
}
function xpTreeMesh(T) {
  const V = [], F = [], s = 8;
  T.forEach((t) => {
    const b = V.length;
    V.push([t.x, t.y, t.z]);
    // stamme opp til kronen, krone som dobbel kjegle
    const zc = t.z + 0.6 * t.h;
    for (let k = 0; k < s; k++) {
      const a = (2 * Math.PI * k) / s;
      V.push([t.x + t.r * Math.cos(a), t.y + t.r * Math.sin(a), zc]);
    }
    V.push([t.x, t.y, t.z + t.h], [t.x, t.y, t.z + 0.3 * t.h]);
    for (let k = 0; k < s; k++) {
      const p = b + 1 + k, q = b + 1 + ((k + 1) % s);
      F.push([p, q, b + s + 1], [q, p, b + s + 2]);
    }
    // stamme: tynn trekant fra bakken
    const tw = 0.18;
    V.push([t.x - tw, t.y, t.z], [t.x + tw, t.y, t.z]);
    F.push([b + s + 3, b + s + 4, b + s + 2], [b + s + 4, b + s + 3, b + s + 2]);
  });
  return { name: "Trær (fra laserdata)", kind: "tre", V, F };
}
// husforslag som enkle volum med saltak (samme mål som i 3D-visningen)
function xpHouses(X, G) {
  const out = [], z = (x, y) => { const p = X.A([x, y]); return gz(G, p[0], p[1]); },
    fri = "fritid" === D.cat || "spredtfritid" === D.cat,
    lots = D.lots ? D.lots.filter(Boolean) : D.prop ? [{ prop: D.prop, name: "Hus" }] : [];
  lots.forEach((lt) => {
    const e = lt.prop;
    if (e) {
      const n = z(e.c[0], e.c[1]),
        r = fri ? 3.2 : 1 === e.etg ? Math.min(D.params.gesims, 3.4) : Math.min(D.params.gesims, 6.3),
        a = Math.min(D.params.mone, r + (fri ? 1.6 : 1 === e.etg ? 2.4 : 2.6)),
        lo = Math.min(...e.rc.map((q) => z(q[0], q[1]))) - 0.2,
        cA = Math.cos(e.a), sA = Math.sin(e.a),
        P = (px, py, h) => { const L0 = [e.c[0] + px * cA - py * sA, e.c[1] + px * sA + py * cA]; return [...X.A(L0), h]; },
        w = e.w / 2, d = e.d / 2, f = w + 0.4, u = d + 0.4,
        V = [P(-w, -d, lo), P(w, -d, lo), P(w, d, lo), P(-w, d, lo), P(-w, -d, n + r), P(w, -d, n + r), P(w, d, n + r), P(-w, d, n + r), P(-w, 0, n + a), P(w, 0, n + a), P(-f, -u, n + r), P(f, -u, n + r), P(f, u, n + r), P(-f, u, n + r), P(-f, 0, n + a), P(f, 0, n + a)],
        F = [[0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7], [4, 8, 7], [5, 6, 9], [0, 2, 1], [0, 3, 2]],
        wallF = F.length;
      F.push([10, 11, 15], [10, 15, 14], [13, 14, 15], [13, 15, 12]);
      out.push({ name: "Husforslag " + (lt.name || "").replace("Tomt ", ""), kind: "hus", V, F, wallF, ring: V.slice(0, 4), gulv: n, gesims: n + r, mone: n + a, c: X.A(e.c) });
    }
    const g = lt.gar;
    if (g) {
      const n = z(g.c[0], g.c[1]), lo = Math.min(...g.rc.map((q) => z(q[0], q[1]))) - 0.2, hi = n + 2.9,
        V = [...g.rc.map((q) => [...X.A(q), lo]), ...g.rc.map((q) => [...X.A(q), hi])],
        F = [[0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7], [4, 5, 6], [4, 6, 7], [0, 2, 1], [0, 3, 2]];
      out.push({ name: "Garasje/bod " + (lt.name || "").replace("Tomt ", ""), kind: "garasje", V, F, wallF: 8, ring: V.slice(0, 4) });
    }
  });
  return out;
}
// høydekurver med «marching squares» på lett glattet terreng
function xpContours(G, step) {
  const W = G.W, H = G.H, z = new Float32Array(W * H);
  // 3×3 glatting to ganger (fjerner laserstøy, beholder formen)
  let a = G.z;
  for (let it = 0; it < 2; it++) {
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        let s = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const x = i + di, y = j + dj; x >= 0 && y >= 0 && x < W && y < H && ((s += a[y * W + x]), n++); }
        z[j * W + i] = s / n;
      }
    a = Float32Array.from(z);
  }
  let mn = 1 / 0, mx = -1 / 0;
  for (const v of z) (v < mn && (mn = v), v > mx && (mx = v));
  const P = (i, j) => [G.x0 + (i + 0.5) * G.res, G.y1 - (j + 0.5) * G.res], out = [];
  for (let lv = Math.ceil(mn / step) * step; lv <= mx; lv += step) {
    const L0 = Math.round(lv * 100) / 100, segs = new Map(), adj = new Map(),
      ek = (i, j, h) => (h ? "h" : "v") + i + "_" + j,
      ep = (i, j, h) => {
        const z0 = z[j * W + i], z1 = h ? z[j * W + i + 1] : z[(j + 1) * W + i], t = (L0 - z0) / (z1 - z0 || 1e-9), p = P(i, j);
        return h ? [p[0] + t * G.res, p[1]] : [p[0], p[1] - t * G.res];
      },
      add = (a1, b1) => {
        const id = segs.size;
        segs.set(id, [a1, b1]);
        [a1, b1].forEach((k) => (adj.has(k) ? adj.get(k).push(id) : adj.set(k, [id])));
      };
    for (let j = 0; j < H - 1; j++)
      for (let i = 0; i < W - 1; i++) {
        const v0 = z[j * W + i] >= L0, v1 = z[j * W + i + 1] >= L0, v2 = z[(j + 1) * W + i + 1] >= L0, v3 = z[(j + 1) * W + i] >= L0,
          c = (v0 ? 1 : 0) | (v1 ? 2 : 0) | (v2 ? 4 : 0) | (v3 ? 8 : 0);
        if (0 === c || 15 === c) continue;
        const T = ek(i, j, 1), R = ek(i + 1, j, 0), B = ek(i, j + 1, 1), Lf = ek(i, j, 0),
          tab = { 1: [[Lf, T]], 2: [[T, R]], 3: [[Lf, R]], 4: [[R, B]], 5: [[Lf, T], [R, B]], 6: [[T, B]], 7: [[Lf, B]], 8: [[B, Lf]], 9: [[B, T]], 10: [[T, R], [B, Lf]], 11: [[B, R]], 12: [[R, Lf]], 13: [[R, T]], 14: [[T, Lf]] };
        tab[c].forEach((s) => add(s[0], s[1]));
      }
    const used = new Set(), pt = (k) => { const h = "h" === k[0], [i, j] = k.slice(1).split("_").map(Number); return ep(i, j, h); };
    segs.forEach((s, id) => {
      if (used.has(id)) return;
      used.add(id);
      const line = [s[0], s[1]];
      for (const dir of [1, 0]) {
        for (;;) {
          const end = dir ? line[line.length - 1] : line[0], nx = (adj.get(end) || []).find((x) => !used.has(x));
          if (void 0 === nx) break;
          used.add(nx);
          const q = segs.get(nx), o2 = q[0] === end ? q[1] : q[0];
          dir ? line.push(o2) : line.unshift(o2);
        }
      }
      const pts = line.map(pt), closed = line[0] === line[line.length - 1];
      if (pts.length < 3) return;
      const tol = 0.08 * Math.max(1, G.res * 2);
      let sp = pts;
      if (closed) {
        let far = 0, fd = -1;
        pts.forEach((q, k) => { const dd = Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]); dd > fd && ((fd = dd), (far = k)); });
        sp = [...rdp(pts.slice(0, far + 1), tol).slice(0, -1), ...rdp(pts.slice(far), tol)];
      } else sp = rdp(pts, tol);
      out.push({ z: L0, pts: sp, closed, idx: Math.abs(L0 / 5 - Math.round(L0 / 5)) < 1e-6 });
    });
  }
  return out;
}
// kvoter: tomtehjørner, rutenett på tomta, høyeste/laveste punkt, bygghjørner
function xpSpots(X, G, houses) {
  const out = [], seen = [],
    put = (E, N, t, pre) => {
      if (seen.some((s) => Math.hypot(s[0] - E, s[1] - N) < 3)) return;
      seen.push([E, N]);
      out.push({ E, N, z: gz(G, E, N), t, pre });
    },
    ring = rings(D.plot)[0][0].map(X.Wg);
  ring.slice(0, -1).forEach((p) => put(p[0], p[1], "hjørne"));
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]),
    st = D.area < 1500 ? 5 : D.area < 6000 ? 10 : 20;
  let hi = null, lo = null;
  for (let x = Math.ceil(Math.min(...xs) / st) * st; x < Math.max(...xs); x += st)
    for (let y = Math.ceil(Math.min(...ys) / st) * st; y < Math.max(...ys); y += st) {
      if (!pip([x, y], ring)) continue;
      put(x, y, "terreng");
    }
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 1)
    for (let y = Math.min(...ys); y < Math.max(...ys); y += 1) {
      if (!pip([x, y], ring)) continue;
      const v = gz(G, x, y);
      (!hi || v > hi.z) && (hi = { E: x, N: y, z: v });
      (!lo || v < lo.z) && (lo = { E: x, N: y, z: v });
    }
  hi && out.push({ ...hi, t: "høyeste punkt", pre: "Topp +" });
  lo && out.push({ ...lo, t: "laveste punkt", pre: "Bunn +" });
  houses.filter((h) => "hus" === h.kind).forEach((h) => {
    out.push({ E: h.c[0], N: h.c[1], z: h.gulv, t: "terreng midt i huset", pre: "T +" });
    out.push({ E: h.c[0], N: h.c[1] - 1.6, z: h.mone, t: "møne", pre: "Mone +" });
  });
  return out;
}
// 2D-linjer (alle i absolutte koordinater)
// klipp linjer mot området (segmentvis, Liang–Barsky)
function xpClipLine(pts, b) {
  const out = [];
  let cur = [];
  const inB = (p) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    let t0 = 0, t1 = 1;
    const dx = q[0] - p[0], dy = q[1] - p[1], P = [-dx, dx, -dy, dy], Q = [p[0] - b[0], b[2] - p[0], p[1] - b[1], b[3] - p[1]];
    let ok = !0;
    for (let k = 0; k < 4; k++) {
      if (0 === P[k]) { Q[k] < 0 && (ok = !1); continue; }
      const r = Q[k] / P[k];
      P[k] < 0 ? r > t0 && (t0 = r) : r < t1 && (t1 = r);
    }
    if (!ok || t0 > t1) { cur.length > 1 && out.push(cur); cur = []; continue; }
    const a = [p[0] + t0 * dx, p[1] + t0 * dy], c = [p[0] + t1 * dx, p[1] + t1 * dy];
    cur.length || cur.push(a);
    cur.push(c);
    if (t1 < 1) { cur.length > 1 && out.push(cur); cur = []; }
  }
  cur.length > 1 && out.push(cur);
  return out;
}
function xp2D(X, o, riv) {
  const L2 = [],
    ln = (layer, pts, closed) => {
      if (pts.length < 2) return;
      const b = X.bb, inB = (p) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
      if (closed) {
        const r = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1] ? pts.slice(0, -1) : pts;
        // helt innenfor: lukket flate; ellers bare de synlige linjene (ingen falske kanter langs utsnittet)
        if (r.every(inB)) return void (r.length > 2 && L2.push({ layer, pts: r, closed: !0 }));
        xpClipLine(r.concat([r[0]]), b).forEach((p) => L2.push({ layer, pts: p, closed: !1 }));
      } else xpClipLine(pts, X.bb).forEach((p) => L2.push({ layer, pts: p, closed: !1 }));
    },
    poly = (layer, g) => g && rings(g).forEach((pg) => pg.forEach((r) => ln(layer, r.map(X.Wg), !0))),
    loc = (layer, rc, closed) => ln(layer, rc.map(X.A), closed);
  poly("TOMT", D.plot);
  D.F.teiger.forEach((t) => t.own || poly("EIENDOMSGRENSER", t.g));
  D.F.bygg.forEach((b) => poly(b.on ? "BYGG_TOMT" : "BYGG", b.g));
  riv.forEach((r) => ln("BYGG_RIVES", r, !0));
  (D.F.roads || []).forEach((r) => r.geom && ((r.geom.geometry || r.geom).coordinates || []).forEach((l) => ln("VEI_SENTERLINJE", l.map(X.Wg), !1)));
  D.byg && poly("BYGGBART_AREAL", D.byg);
  if (o.study) {
    roadPoly() && poly("VEI_TEGNET", roadPoly());
    (D.lots || []).forEach((l) => {
      if (!l) return;
      poly("TOMTEFORSLAG", l.g);
      l.prop && loc("HUSFORSLAG", l.prop.rc, !0);
      l.gar && loc("GARASJE_BOD", l.gar.rc, !0);
      l.pad && loc("PARKERING", l.pad.rc, !0);
      l.drv && poly("INNKJORING", l.drv);
    });
    !D.lots && D.prop && loc("HUSFORSLAG", D.prop.rc, !0);
    (D.lekAreas || []).forEach((a) => poly("LEKEPLASS", a.g));
  }
  return L2;
}
// ---- skrivere
const XP_COL = { terrain: [0.62, 0.66, 0.52], bygg: [0.85, 0.83, 0.79], bygg_tomt: [0.85, 0.8, 0.72], tak: [0.55, 0.53, 0.5], hus: [0.93, 0.89, 0.8], husTak: [0.36, 0.33, 0.3], garasje: [0.73, 0.7, 0.66], tre: [0.36, 0.5, 0.3] };
const xn = (v) => (Math.round(v * 1e3) / 1e3).toFixed(3);
function ifcStr(s) {
  return "'" + String(s).replace(/'/g, "''").replace(/\\/g, "\\\\").replace(/[^\x20-\x7e]/g, (c) => "\\X2\\" + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0") + "\\X0\\") + "'";
}
function ifcGuid() {
  const c = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  let s = c[Math.floor(Math.random() * 4)];
  for (let i = 1; i < 22; i++) s += c[Math.floor(Math.random() * 64)];
  return "'" + s + "'";
}
function xpIFC(X, meshes, meta) {
  const L = [];
  let n = 0;
  const e = (s) => (L.push("#" + ++n + "=" + s + ";"), "#" + n),
    org = X.org;
  e("IFCPERSON($,$," + ifcStr("") + ",$,$,$,$,$)");
  const org1 = e("IFCORGANIZATION($," + ifcStr("Vårdal Arkitekter") + ",$,$,$)");
  e("IFCPERSONANDORGANIZATION(#1," + org1 + ",$)");
  const app = e("IFCAPPLICATION(" + org1 + ",'13'," + ifcStr("Mulighetsstudie") + ",'MS')"),
    oh = e("IFCOWNERHISTORY(#3," + app + ",$,.ADDED.,$,$,$," + Math.floor(Date.now() / 1e3) + ")"),
    uL = e("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)"),
    uA = e("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)"),
    uV = e("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)"),
    uR = e("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)"),
    units = e(`IFCUNITASSIGNMENT((${uL},${uA},${uV},${uR}))`),
    p0 = e("IFCCARTESIANPOINT((0.,0.,0.))"),
    dz = e("IFCDIRECTION((0.,0.,1.))"),
    dx = e("IFCDIRECTION((1.,0.,0.))"),
    ax = e(`IFCAXIS2PLACEMENT3D(${p0},${dz},${dx})`),
    tn = e("IFCDIRECTION((0.,1.))"),
    ctx = e(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${ax},${tn})`),
    body = e(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`),
    crs = e(`IFCPROJECTEDCRS('EPSG:258${X.zone}',${ifcStr("ETRS89 / UTM sone " + X.zone + "N")},'ETRS89','NN2000','UTM','${X.zone}N',${uL})`);
  e(`IFCMAPCONVERSION(${ctx},${crs},${xn(org[0])},${xn(org[1])},0.,1.,0.,1.)`);
  const proj = e(`IFCPROJECT(${ifcGuid()},${oh},${ifcStr(meta.title)},${ifcStr("Mulighetsstudie – kart og terreng")},$,$,$,(${ctx}),${units})`),
    lpS = e(`IFCLOCALPLACEMENT($,${ax})`),
    site = e(`IFCSITE(${ifcGuid()},${oh},${ifcStr(meta.site)},${ifcStr(meta.desc)},$,${lpS},$,$,.ELEMENT.,$,$,0.,$,$)`),
    lpB = e(`IFCLOCALPLACEMENT(${lpS},${ax})`),
    bld = e(`IFCBUILDING(${ifcGuid()},${oh},${ifcStr("Omgivelser")},$,$,${lpB},$,$,.ELEMENT.,$,$,$)`),
    lpF = e(`IFCLOCALPLACEMENT(${lpB},${ax})`),
    sto = e(`IFCBUILDINGSTOREY(${ifcGuid()},${oh},${ifcStr("Kart")},$,$,${lpF},$,$,.ELEMENT.,0.)`);
  e(`IFCRELAGGREGATES(${ifcGuid()},${oh},$,$,${proj},(${site}))`);
  e(`IFCRELAGGREGATES(${ifcGuid()},${oh},$,$,${site},(${bld}))`);
  e(`IFCRELAGGREGATES(${ifcGuid()},${oh},$,$,${bld},(${sto}))`);
  const styles = {},
    style = (k) => {
      if (styles[k]) return styles[k];
      const c = XP_COL[k] || [0.8, 0.8, 0.8],
        rgb = e(`IFCCOLOURRGB($,${c.map((v) => v.toFixed(3)).join(",")})`),
        sh = e(`IFCSURFACESTYLESHADING(${rgb},0.)`);
      return (styles[k] = e(`IFCSURFACESTYLE(${ifcStr(k)},.BOTH.,(${sh}))`));
    },
    els = [],
    pt = (v) => `(${xn(v[0] - org[0])},${xn(v[1] - org[1])},${xn(v[2])})`,
    face = (V, F, st) => {
      const pl = e(`IFCCARTESIANPOINTLIST3D((${V.map(pt).join(",")}))`),
        fs = e(`IFCTRIANGULATEDFACESET(${pl},$,$,(${F.map((f) => `(${f[0] + 1},${f[1] + 1},${f[2] + 1})`).join(",")}),$)`);
      e(`IFCSTYLEDITEM(${fs},(${style(st)}),$)`);
      return fs;
    };
  meshes.forEach((m) => {
    // vegger og tak som egne flater (egne farger)
    const items = [];
    if (m.wallF && m.wallF < m.F.length) {
      const roofEnd = m.roofEnd || m.F.length,
        walls = m.F.slice(0, m.wallF).concat(m.F.slice(roofEnd)),
        roof = m.F.slice(m.wallF, roofEnd),
        isH = "hus" === m.kind;
      items.push(face(m.V, walls, m.kind), face(m.V, roof, isH ? "husTak" : "tak"));
    } else items.push(face(m.V, m.F, m.kind));
    const rep = e(`IFCSHAPEREPRESENTATION(${body},'Body','Tessellation',(${items.join(",")}))`),
      pds = e(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`),
      lp = e(`IFCLOCALPLACEMENT(${lpF},${ax})`),
      g = ifcGuid(),
      nm = ifcStr(m.name),
      ds = ifcStr(m.desc || "");
    els.push(
      "terrain" === m.kind
        ? e(`IFCGEOGRAPHICELEMENT(${g},${oh},${nm},${ds},$,${lp},${pds},$,.TERRAIN.)`)
        : "tre" === m.kind
          ? e(`IFCGEOGRAPHICELEMENT(${g},${oh},${nm},${ds},'Vegetasjon',${lp},${pds},$,.USERDEFINED.)`)
          : e(`IFCBUILDINGELEMENTPROXY(${g},${oh},${nm},${ds},${ifcStr(m.kind)},${lp},${pds},$,.NOTDEFINED.)`),
    );
  });
  e(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${ifcGuid()},${oh},$,$,(${els.join(",")}),${sto})`);
  const ts = new Date().toISOString().slice(0, 19);
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');\nFILE_NAME(${ifcStr(meta.file)},'${ts}',(${ifcStr("Vårdal Arkitekter")}),(${ifcStr("Vårdal Arkitekter")}),'Mulighetsstudie','Mulighetsstudie','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n${L.join("\n")}\nENDSEC;\nEND-ISO-10303-21;\n`;
}
const XP_LAY = { TOMT: 1, EIENDOMSGRENSER: 8, BYGG: 252, BYGG_TOMT: 30, BYGG_RIVES: 6, VEI_SENTERLINJE: 9, VEI_TEGNET: 40, BYGGBART_AREAL: 3, TOMTEFORSLAG: 5, HUSFORSLAG: 2, GARASJE_BOD: 42, PARKERING: 151, INNKJORING: 151, LEKEPLASS: 84, KOTE_1M: 254, KOTE_5M: 33, KOTE_TEKST: 33, KVOTER: 7, RUTENETT_100M: 251, TERRENG: 82, BYGG_3D: 253, TAK_3D: 13, HUSFORSLAG_3D: 2, TRAER: 94 };
function xpDXF(X, ents) {
  const mm = (v) => Math.round(v * 1e3),
    o = X.org,
    E = [],
    g = (...a) => { for (let i = 0; i < a.length; i += 2) E.push(a[i], a[i + 1]); },
    used = new Set();
  ents.forEach((t) => {
    used.add(t.layer);
    if ("line" === t.k) {
      const flat = t.pts.every((p) => p.length < 3);
      g(0, "POLYLINE", 8, t.layer, 66, 1, 10, 0, 20, 0, 30, flat ? mm(t.z || 0) : 0, 70, (t.closed ? 1 : 0) | (flat ? 0 : 8));
      t.pts.forEach((p) => g(0, "VERTEX", 8, t.layer, 10, mm(p[0] - o[0]), 20, mm(p[1] - o[1]), 30, flat ? mm(t.z || 0) : mm(p[2]), 70, flat ? 0 : 32));
      g(0, "SEQEND", 8, t.layer);
    } else if ("text" === t.k) g(0, "TEXT", 8, t.layer, 10, mm(t.p[0] - o[0]), 20, mm(t.p[1] - o[1]), 30, mm(t.z || 0), 40, mm(t.h), 1, t.s, 50, (t.rot || 0).toFixed(1));
    else if ("point" === t.k) g(0, "POINT", 8, t.layer, 10, mm(t.p[0] - o[0]), 20, mm(t.p[1] - o[1]), 30, mm(t.p[2]));
    else if ("face" === t.k) {
      const [a, b, c] = t.v;
      g(0, "3DFACE", 8, t.layer, 10, mm(a[0] - o[0]), 20, mm(a[1] - o[1]), 30, mm(a[2]), 11, mm(b[0] - o[0]), 21, mm(b[1] - o[1]), 31, mm(b[2]), 12, mm(c[0] - o[0]), 22, mm(c[1] - o[1]), 32, mm(c[2]), 13, mm(c[0] - o[0]), 23, mm(c[1] - o[1]), 33, mm(c[2]));
    }
  });
  const H = [],
    h = (...a) => { for (let i = 0; i < a.length; i += 2) H.push(a[i], a[i + 1]); };
  h(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 9, "$INSBASE", 10, 0, 20, 0, 30, 0, 9, "$EXTMIN", 10, mm(X.bb[0] - o[0]), 20, mm(X.bb[1] - o[1]), 30, 0, 9, "$EXTMAX", 10, mm(X.bb[2] - o[0]), 20, mm(X.bb[3] - o[1]), 30, 0, 0, "ENDSEC");
  h(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LTYPE", 70, 1, 0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, 0, 0, "ENDTAB");
  h(0, "TABLE", 2, "LAYER", 70, used.size + 1, 0, "LAYER", 2, "0", 70, 0, 62, 7, 6, "CONTINUOUS");
  used.forEach((l) => h(0, "LAYER", 2, l, 70, 0, 62, XP_LAY[l] || 7, 6, "CONTINUOUS"));
  h(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  const all = H.concat(E, [0, "ENDSEC", 0, "EOF"]), out = [];
  for (let i = 0; i < all.length; i += 2) out.push(String(all[i]).padStart(3, " "), String(all[i + 1]));
  return out.join("\r\n") + "\r\n";
}
// OBJ (Y opp, lokalt nullpunkt), med flyfoto som tekstur på terrenget
function xpOBJ(X, meshes, hasImg) {
  const o = X.org, v = [], mtl = ["# Mulighetsstudie – materialer"], used = new Set();
  let base = 1, tb = 1;
  v.push("# Mulighetsstudie – 3D-modell. Enhet meter, Y opp. Lokalt nullpunkt E " + o[0] + " N " + o[1] + " (EPSG:258" + X.zone + "), høyder NN2000.", "mtllib modell.mtl");
  const put = (m, F, mat) => {
    if (!F.length) return;
    used.add(mat);
    v.push("usemtl " + mat);
    F.forEach((f) => v.push(m.uv ? `f ${f[0] + base}/${f[0] + tb} ${f[1] + base}/${f[1] + tb} ${f[2] + base}/${f[2] + tb}` : `f ${f[0] + base} ${f[1] + base} ${f[2] + base}`));
  };
  meshes.forEach((m) => {
    v.push("o " + m.name.replace(/\s+/g, "_"));
    m.V.forEach((p) => v.push(`v ${xn(p[0] - o[0])} ${xn(p[2])} ${xn(-(p[1] - o[1]))}`));
    m.uv && m.uv.forEach((t) => v.push(`vt ${t[0].toFixed(5)} ${t[1].toFixed(5)}`));
    if (m.wallF && m.wallF < m.F.length) {
      const re = m.roofEnd || m.F.length;
      put(m, m.F.slice(0, m.wallF).concat(m.F.slice(re)), m.kind);
      put(m, m.F.slice(m.wallF, re), "hus" === m.kind ? "husTak" : "tak");
    } else put(m, m.F, m.kind);
    base += m.V.length;
    m.uv && (tb += m.uv.length);
  });
  used.forEach((k) => {
    const c = XP_COL[k] || [0.8, 0.8, 0.8];
    mtl.push("newmtl " + k, "Kd " + c.join(" "), "Ka 0 0 0", "Ks 0 0 0", "d 1", "illum 1");
    "terrain" === k && hasImg && mtl.push("Kd 1 1 1", "map_Kd flyfoto.jpg");
  });
  return { obj: v.join("\n") + "\n", mtl: mtl.join("\n") + "\n" };
}
// GLB (glTF 2.0) – Y opp, lokalt nullpunkt, flyfoto som tekstur
function xpGLB(X, meshes, jpg) {
  const o = X.org, bins = [], views = [], acc = [], mats = [], gm = [], nodes = [], matIx = {};
  let off = 0;
  const push = (arr, target) => {
      const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - (b.length % 4)) % 4;
      bins.push(b, new Uint8Array(pad));
      views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) });
      off += b.length + pad;
      return views.length - 1;
    },
    mat = (k) => {
      if (k in matIx) return matIx[k];
      const c = XP_COL[k] || [0.8, 0.8, 0.8], m = { name: k, pbrMetallicRoughness: { baseColorFactor: [...c, 1], metallicFactor: 0, roughnessFactor: 0.9 }, doubleSided: !0 };
      "terrain" === k && jpg && ((m.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1]), (m.pbrMetallicRoughness.baseColorTexture = { index: 0 }));
      mats.push(m);
      return (matIx[k] = mats.length - 1);
    };
  meshes.forEach((m) => {
    const P = new Float32Array(m.V.length * 3);
    let mn = [1 / 0, 1 / 0, 1 / 0], mx = [-1 / 0, -1 / 0, -1 / 0];
    m.V.forEach((p, i) => {
      const q = [p[0] - o[0], p[2], -(p[1] - o[1])];
      q.forEach((v, k) => ((P[3 * i + k] = v), v < mn[k] && (mn[k] = v), v > mx[k] && (mx[k] = v)));
    });
    acc.push({ bufferView: push(P, 34962), componentType: 5126, count: m.V.length, type: "VEC3", min: mn, max: mx });
    const pa = acc.length - 1;
    let ta = null;
    if (m.uv) {
      const T = new Float32Array(m.uv.length * 2);
      m.uv.forEach((t, i) => ((T[2 * i] = t[0]), (T[2 * i + 1] = 1 - t[1])));
      acc.push({ bufferView: push(T, 34962), componentType: 5126, count: m.uv.length, type: "VEC2" });
      ta = acc.length - 1;
    }
    const parts = m.wallF && m.wallF < m.F.length ? [[m.F.slice(0, m.wallF).concat(m.F.slice(m.roofEnd || m.F.length)), m.kind], [m.F.slice(m.wallF, m.roofEnd || m.F.length), "hus" === m.kind ? "husTak" : "tak"]] : [[m.F, m.kind]],
      prims = [];
    parts.forEach(([F, k]) => {
      if (!F.length) return;
      // glTF: mot klokka sett utenfra. Speiling (y → -z) bevarer rotasjonsretningen.
      const I = new Uint32Array(F.length * 3);
      F.forEach((f, i) => ((I[3 * i] = f[0]), (I[3 * i + 1] = f[1]), (I[3 * i + 2] = f[2])));
      acc.push({ bufferView: push(I, 34963), componentType: 5125, count: I.length, type: "SCALAR" });
      prims.push({ attributes: { POSITION: pa, ...(null !== ta ? { TEXCOORD_0: ta } : {}) }, indices: acc.length - 1, material: mat(k) });
    });
    gm.push({ name: m.name, primitives: prims });
    nodes.push({ name: m.name, mesh: gm.length - 1 });
  });
  const J = { asset: { version: "2.0", generator: "Vårdal Arkitekter – Mulighetsstudie" }, scene: 0, scenes: [{ name: "Modell", nodes: nodes.map((_, i) => i) }], nodes, meshes: gm, materials: mats, accessors: acc, bufferViews: views };
  if (jpg) {
    const iv = push(jpg);
    J.images = [{ bufferView: iv, mimeType: "image/jpeg", name: "flyfoto" }];
    J.textures = [{ source: 0, sampler: 0 }];
    J.samplers = [{ magFilter: 9729, minFilter: 9987 }];
  }
  J.buffers = [{ byteLength: off }];
  J.extras = { origoE: o[0], origoN: o[1], crs: "EPSG:258" + X.zone, hoyde: "NN2000" };
  let js = new TextEncoder().encode(JSON.stringify(J));
  const jp = (4 - (js.length % 4)) % 4, jsP = new Uint8Array(js.length + jp).fill(32);
  jsP.set(js);
  const total = 12 + 8 + jsP.length + 8 + off, out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, !0);
  dv.setUint32(4, 2, !0);
  dv.setUint32(8, total, !0);
  dv.setUint32(12, jsP.length, !0);
  dv.setUint32(16, 0x4e4f534a, !0);
  out.set(jsP, 20);
  let p = 20 + jsP.length;
  dv.setUint32(p, off, !0);
  dv.setUint32(p + 4, 0x004e4942, !0);
  p += 8;
  bins.forEach((b) => (out.set(b, p), (p += b.length)));
  return out;
}
// kartbilder i valgt koordinatsystem
async function xpWMS(base, layers, X, N, M, fmt, bg) {
  const u = base + "?" + new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: layers, STYLES: "", CRS: X.epsg, BBOX: X.bb.join(","), WIDTH: N, HEIGHT: M, FORMAT: fmt || "image/png", TRANSPARENT: bg ? "true" : "false" }),
    bin = await NET.get(u, { type: "bin", timeout: 90 });
  if (!bin || bin.length < 2000 || 60 === bin[0]) throw new Error("WMS svarte ikke");
  const im = await createImageBitmap(new Blob([bin])), c = document.createElement("canvas");
  c.width = N;
  c.height = M;
  const x = c.getContext("2d");
  bg && ((x.fillStyle = bg), x.fillRect(0, 0, N, M));
  x.drawImage(im, 0, 0, N, M);
  return c;
}
async function xpEsri(X, N, M) {
  // reserve: Esri-flyfoto omprojisert piksel for piksel
  const ll = X.inv([(X.bb[0] + X.bb[2]) / 2, (X.bb[1] + X.bb[3]) / 2]),
    z = Math.max(12, Math.min(18, Math.round(Math.log2((156543.03 * Math.cos((ll[1] * Math.PI) / 180)) / (X.w / N))))),
    S = 256 * 2 ** z,
    mp = (q) => [((q[0] + 180) / 360) * S, ((1 - Math.log(Math.tan((q[1] * Math.PI) / 180) + 1 / Math.cos((q[1] * Math.PI) / 180)) / Math.PI) / 2) * S],
    cs = [[X.bb[0], X.bb[1]], [X.bb[2], X.bb[1]], [X.bb[0], X.bb[3]], [X.bb[2], X.bb[3]]].map((p) => mp(X.inv(p))),
    tx0 = Math.floor(Math.min(...cs.map((c) => c[0])) / 256), tx1 = Math.floor(Math.max(...cs.map((c) => c[0])) / 256),
    ty0 = Math.floor(Math.min(...cs.map((c) => c[1])) / 256), ty1 = Math.floor(Math.max(...cs.map((c) => c[1])) / 256);
  if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 200) throw new Error("for mange fliser");
  const mos = document.createElement("canvas");
  mos.width = 256 * (tx1 - tx0 + 1);
  mos.height = 256 * (ty1 - ty0 + 1);
  const mc = mos.getContext("2d"), jobs = [];
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) jobs.push(() => loadImg(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`).then((im) => mc.drawImage(im, 256 * (x - tx0), 256 * (y - ty0))).catch(() => {}));
  for (let i = 0; i < jobs.length; i += 10) await Promise.all(jobs.slice(i, i + 10).map((f) => f()));
  const src = mc.getImageData(0, 0, mos.width, mos.height).data, Wm = mos.width, Hm = mos.height, out = document.createElement("canvas");
  out.width = N;
  out.height = M;
  const oc = out.getContext("2d"), od = oc.createImageData(N, M), q = 16;
  for (let py = 0; py < M; py += q)
    for (let px = 0; px < N; px += q) {
      const c00 = mp(X.inv([X.bb[0] + (px / N) * X.w, X.bb[3] - (py / M) * X.h])), c11 = mp(X.inv([X.bb[0] + ((px + q) / N) * X.w, X.bb[3] - ((py + q) / M) * X.h]));
      for (let j = py; j < Math.min(M, py + q); j++)
        for (let i = px; i < Math.min(N, px + q); i++) {
          const fx = (i - px) / q, fy = (j - py) / q,
            sx = Math.max(0, Math.min(Wm - 1, (c00[0] + fx * (c11[0] - c00[0]) - 256 * tx0) | 0)),
            sy = Math.max(0, Math.min(Hm - 1, (c00[1] + fy * (c11[1] - c00[1]) - 256 * ty0) | 0)),
            si = 4 * (sy * Wm + sx), oi = 4 * (j * N + i);
          od.data[oi] = src[si];
          od.data[oi + 1] = src[si + 1];
          od.data[oi + 2] = src[si + 2];
          od.data[oi + 3] = 255;
        }
    }
  oc.putImageData(od, 0, 0);
  return out;
}
const xpBlob = (c, t, q) => new Promise((ok) => c.toBlob((b) => b.arrayBuffer().then((a) => ok(new Uint8Array(a))), t, q));
function xpWorld(X, N, M) {
  const rx = X.w / N, ry = X.h / M;
  return [rx, 0, 0, -ry, X.bb[0] - X.org[0] + rx / 2, X.bb[3] - X.org[1] - ry / 2].map((v) => v.toFixed(6)).join("\r\n") + "\r\n";
}
// ---- ZIP (deflate der nettleseren kan, ellers lagret)
const XP_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function xpCrc(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = XP_CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function xpDeflate(b) {
  if (!window.CompressionStream) return null;
  try {
    const s = new Blob([b]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  } catch (e) {
    return null;
  }
}
async function xpZip(files) {
  const parts = [], cen = [], enc = new TextEncoder();
  let off = 0;
  const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 65535, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 65535;
  for (const f of files) {
    const data = "string" == typeof f.data ? enc.encode(f.data) : f.data,
      name = enc.encode(f.name),
      crc = xpCrc(data),
      z = /\.(jpg|png|glb)$/i.test(f.name) ? null : await xpDeflate(data),
      body = z && z.length < data.length ? z : data,
      meth = body === data ? 0 : 8,
      h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, !0); h.setUint16(4, 20, !0); h.setUint16(6, 0x0800, !0); h.setUint16(8, meth, !0); h.setUint16(10, dt, !0); h.setUint16(12, dd, !0);
    h.setUint32(14, crc, !0); h.setUint32(18, body.length, !0); h.setUint32(22, data.length, !0); h.setUint16(26, name.length, !0); h.setUint16(28, 0, !0);
    parts.push(new Uint8Array(h.buffer), name, body);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, !0); c.setUint16(4, 20, !0); c.setUint16(6, 20, !0); c.setUint16(8, 0x0800, !0); c.setUint16(10, meth, !0); c.setUint16(12, dt, !0); c.setUint16(14, dd, !0);
    c.setUint32(16, crc, !0); c.setUint32(20, body.length, !0); c.setUint32(24, data.length, !0); c.setUint16(28, name.length, !0); c.setUint32(42, off, !0);
    cen.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + body.length;
  }
  const cs = cen.reduce((s, b) => s + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, !0); e.setUint16(8, files.length, !0); e.setUint16(10, files.length, !0); e.setUint32(12, cs, !0); e.setUint32(16, off, !0);
  return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: "application/zip" });
}
// ---- hovedløp
async function xpBuild(o, prog) {
  const X = xpCtx(o), f = XP_PRE[o.pre].f, files = [], P = (t) => prog && prog(t),
    nm = (D.p.adresse || "gnr " + D.p.gnr + "-" + D.p.bnr).replace(/[\\/:*?"<>|]/g, "-"),
    meta = { title: nm, site: nm + " (" + (D.p.kommunenavn || "") + " " + D.p.gnr + "/" + D.p.bnr + ")", desc: "Gnr " + D.p.gnr + " bnr " + D.p.bnr, file: nm + ".ifc" };
  P("Henter terreng og overflate fra høydedata.no …");
  const G = await xpGrid(X);
  P("Henter bygg fra kommunens kartgrunnlag (FKB) og lager tak fra laserdata …");
  const B = await xpBuildings(X, G, o), H = o.study ? xpHouses(X, G) : [];
  P("Finner trær i laserdata og lager høydekurver …");
  const T = o.trees ? xpTrees(X, G, B.list.concat(H)) : [],
    terr = xpTerrain(G),
    meshes = [terr, ...B.list, ...H];
  terr.desc = "Terrengmodell (DTM) fra høydedata.no, " + G.res + " m rutenett, NN2000";
  T.length && meshes.push({ ...xpTreeMesh(T), desc: T.length + " trær funnet i laserdata (DOM–DTM)" });
  const C1 = xpContours(G, 1), SP = xpSpots(X, G, H), L2 = xp2D(X, o, B.riv);
  // 2D-tegning
  const ents = [];
  L2.forEach((l) => ents.push({ k: "line", layer: l.layer, pts: l.pts, closed: l.closed }));
  C1.forEach((c) => {
    ents.push({ k: "line", layer: c.idx ? "KOTE_5M" : "KOTE_1M", pts: c.pts, closed: c.closed, z: c.z });
    if (c.idx && c.pts.length > 6) {
      const i = c.pts.length >> 1, a = c.pts[i - 1], b = c.pts[i + 1];
      let r = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
      (r > 90 || r < -90) && (r += 180);
      ents.push({ k: "text", layer: "KOTE_TEKST", p: c.pts[i], z: c.z, h: 0.9, s: String(Math.round(c.z)), rot: r });
    }
  });
  SP.forEach((s) => {
    ents.push({ k: "point", layer: "KVOTER", p: [s.E, s.N, s.z] });
    ents.push({ k: "text", layer: "KVOTER", p: [s.E + 0.4, s.N + 0.3], z: s.z, h: 0.7, s: (s.pre || "+") + s.z.toFixed(2) });
  });
  for (let x = Math.ceil(X.bb[0] / 100) * 100; x <= X.bb[2]; x += 100) ents.push({ k: "line", layer: "RUTENETT_100M", pts: [[x, X.bb[1]], [x, X.bb[3]]] });
  for (let y = Math.ceil(X.bb[1] / 100) * 100; y <= X.bb[3]; y += 100) ents.push({ k: "line", layer: "RUTENETT_100M", pts: [[X.bb[0], y], [X.bb[2], y]] });
  const base = nm + "/";
  let jpg = null, ortoKilde = "";
  if (f.includes("img") || f.includes("obj") || f.includes("glb")) {
    P("Henter flyfoto og basiskart …");
    const N = Math.min(3000, Math.round(X.w / 0.25)), M = Math.round((N * X.h) / X.w);
    // Norge i bilder krever avtale; samme flyfoto som 3D-visningen (Esri), omprojisert til valgt UTM-sone
    let ort = null;
    try {
      ort = await xpEsri(X, N, M);
      ortoKilde = "Esri World Imagery";
    } catch (e2) {}
    if (ort) {
      jpg = await xpBlob(ort, "image/jpeg", 0.88);
      files.push({ name: base + "kart/flyfoto.jpg", data: jpg }, { name: base + "kart/flyfoto.jgw", data: xpWorld(X, N, M) });
    }
    if (f.includes("img")) {
      const N2 = Math.min(4000, Math.round(X.w / 0.1)), M2 = Math.round((N2 * X.h) / X.w);
      try {
        const k = await xpWMS(FKB_WMS, "fkb", X, N2, M2, "image/png", "#ffffff");
        files.push({ name: base + "kart/basiskart_fkb.png", data: await xpBlob(k, "image/png") }, { name: base + "kart/basiskart_fkb.pgw", data: xpWorld(X, N2, M2) });
      } catch (e) {}
    }
  }
  P("Skriver filer …");
  await sleep(30);
  if (f.includes("ifc")) files.push({ name: base + nm + ".ifc", data: xpIFC(X, meshes, meta) });
  if (f.includes("dxf2")) files.push({ name: base + nm + " 2D-kart.dxf", data: xpDXF(X, ents) });
  if (f.includes("dxf3")) {
    const e3 = [];
    meshes.forEach((m) => {
      const lay = "terrain" === m.kind ? "TERRENG" : "tre" === m.kind ? "TRAER" : "hus" === m.kind || "garasje" === m.kind ? "HUSFORSLAG_3D" : "BYGG_3D";
      m.F.forEach((q, i) => e3.push({ k: "face", layer: m.wallF && i >= m.wallF && i < (m.roofEnd || m.F.length) && "BYGG_3D" === lay ? "TAK_3D" : lay, v: q.map((k) => m.V[k]) }));
    });
    files.push({ name: base + nm + " 3D-modell.dxf", data: xpDXF(X, e3) });
  }
  if (f.includes("obj")) {
    const r = xpOBJ(X, meshes, !!jpg);
    files.push({ name: base + "obj/modell.obj", data: r.obj }, { name: base + "obj/modell.mtl", data: r.mtl });
    jpg && files.push({ name: base + "obj/flyfoto.jpg", data: jpg });
  }
  if (f.includes("glb")) files.push({ name: base + nm + ".glb", data: xpGLB(X, meshes, jpg) });
  if (f.includes("xyz")) {
    const r = [];
    for (let j = 0; j < G.H; j++) for (let i = 0; i < G.W; i++) r.push(`${(G.x0 + (i + 0.5) * G.res).toFixed(2)} ${(G.y1 - (j + 0.5) * G.res).toFixed(2)} ${G.z[j * G.W + i].toFixed(2)}`);
    files.push({ name: base + "terreng_" + G.res + "m_EPSG258" + X.zone + ".xyz", data: r.join("\n") + "\n" });
  }
  P("Henter veiflater, murer, hekker og master fra kommunens kartgrunnlag …");
  let SF = [], DT = { walls: [], fences: [], hedges: [], masts: [] };
  const blR = B.list.concat(H).filter((q) => q.ring);
  try {
    [SF, DT] = await Promise.all([xpSurfaces(X, G, L2).catch(() => []), xpDetails(X, G, blR).catch(() => DT)]);
  } catch (e) {}
  files.push({ name: base + "mulighetsstudie.json", data: xpManifest(X, G, o, L2, C1, SP, files.map((q) => q.name.slice(base.length)), { B: B.list, H, T: T.length ? T : xpTrees(X, G, B.list.concat(H)), SF, DT }) });
  const zs = [];
  SP.forEach((s) => zs.push(s.z));
  files.push({ name: base + "LES MEG.txt", data: xpReadme(X, G, o, { nB: B.list.length, nH: H.length, nT: T.length, nC: C1.length, ortoKilde, files: files.map((q) => q.name.slice(base.length)) }) });
  if (o.raw) return { files, base, stats: { nB: B.list.length, nT: T.length, nH: H.length } };
  P("Pakker zip …");
  return { blob: await xpZip(files), name: nm + " – 3D-modell.zip", X, G, stats: { nB: B.list.length, nT: T.length, nH: H.length } };
}
// Veiflater (FKB «veg») og jernbane som polygoner med høyder fra terrenget, for solide veier i Archicad.
// Masken deles i ruter på 24 m så et veinett aldri kan lukke inn et helt kvartal.
// Detaljer fra FKB: murer og gjerder (bygnanlegglinje), hekker (naturinfo) og master/lysmaster (ledning_punkt).
// Linjene hentes som rastermaske, deles i biter på 6 m og tilpasses rette segmenter. Høydeforskjell i
// terrenget på hver side avgjør om en mur er støttemur, og laserhøyden gir høyden på hekker og master.
async function fkbAlpha(layer, bb, res) {
  const W = Math.round((bb[2] - bb[0]) / res), H = Math.round((bb[3] - bb[1]) / res), A = new Uint8Array(W * H), T = 1200, jobs = [];
  for (let ty = 0; ty < H; ty += T)
    for (let tx = 0; tx < W; tx += T) {
      const w = Math.min(T, W - tx), h = Math.min(T, H - ty), sub = [bb[0] + tx * res, bb[3] - (ty + h) * res, bb[0] + (tx + w) * res, bb[3] - ty * res];
      jobs.push(urlBitmap(fkbURL(layer, sub, w, h)).then((img) => {
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const x = c.getContext("2d");
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, w, h).data;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) A[(ty + j) * W + tx + i] = d[4 * (j * w + i) + 3];
      }));
    }
  await Promise.all(jobs);
  return { W, H, res, x0: bb[0], y1: bb[3], A };
}
function maskComps(mk, thr, tile) {
  // sammenhengende piksler (8-nabo), delt i ruter på «tile» piksler
  const { W, H, A } = mk, lab = new Int32Array(W * H), out = [];
  let id = 0;
  for (let s0 = 0; s0 < W * H; s0++) {
    if (A[s0] < thr || lab[s0]) continue;
    id++;
    const st = [s0], px = [], tx0 = tile ? Math.floor((s0 % W) / tile) : 0, ty0 = tile ? Math.floor(Math.floor(s0 / W) / tile) : 0;
    lab[s0] = id;
    while (st.length) {
      const q = st.pop(), x = q % W, y = (q - x) / W;
      px.push([x, y, A[q]]);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          if (tile && (Math.floor(nx / tile) !== tx0 || Math.floor(ny / tile) !== ty0)) continue;
          const r = ny * W + nx;
          A[r] >= thr && !lab[r] && ((lab[r] = id), st.push(r));
        }
    }
    out.push(px);
  }
  return out;
}
async function xpDetails(X, G, blds) {
  const b = X.bb, res = 0.25,
    cs = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map((p) => proj4(X.epsg, "EPSG:25833", p)),
    b33 = [Math.min(...cs.map((c) => c[0])), Math.min(...cs.map((c) => c[1])), Math.max(...cs.map((c) => c[0])), Math.max(...cs.map((c) => c[1]))],
    toX = (mk, x, y) => X.Wg(proj4("EPSG:25833", "EPSG:4326", [mk.x0 + (x + 0.5) * mk.res, mk.y1 - (y + 0.5) * mk.res])),
    inB = (p) => p[0] > b[0] + 0.5 && p[0] < b[2] - 0.5 && p[1] > b[1] + 0.5 && p[1] < b[3] - 0.5,
    zG = (p) => { const z = gz(G, p[0], p[1]); return isFinite(z) ? z : 0; },
    zS = (p) => { if (!G.s) return NaN; const z = gz(G, p[0], p[1], G.s); return isFinite(z) ? z : NaN; },
    inBld = (p) => blds.some((q) => q.ring && pip(p, q.ring.concat([q.ring[0]]))),
    // rette segmenter fra en pikselgruppe (hovedakse), forkastes hvis gruppen ikke er linjeformet
    seg = (mk, px) => {
      if (px.length < 6) return null;
      const P = px.map((q) => toX(mk, q[0], q[1]));
      let mx = 0, my = 0;
      P.forEach((p) => ((mx += p[0]), (my += p[1])));
      mx /= P.length; my /= P.length;
      let sxx = 0, syy = 0, sxy = 0;
      P.forEach((p) => { const dx = p[0] - mx, dy = p[1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
      const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), u = [Math.cos(th), Math.sin(th)];
      let a0 = 1 / 0, a1 = -1 / 0, wd = 0;
      P.forEach((p) => { const t = (p[0] - mx) * u[0] + (p[1] - my) * u[1], n = -(p[0] - mx) * u[1] + (p[1] - my) * u[0]; a0 = Math.min(a0, t); a1 = Math.max(a1, t); wd = Math.max(wd, Math.abs(n)); });
      if (a1 - a0 < 1.2 || wd > 0.9) return null;
      return { a: [mx + u[0] * a0, my + u[1] * a0], b: [mx + u[0] * a1, my + u[1] * a1], u, alpha: px.reduce((t, q) => t + q[2], 0) / px.length };
    },
    out = { walls: [], fences: [], hedges: [], masts: [] };
  // murer og gjerder
  try {
    const mk = await fkbAlpha("bygnanlegglinje", b33, res);
    maskComps(mk, 60, 24).forEach((px) => {
      const s = seg(mk, px);
      if (!s || !inB(s.a) || !inB(s.b)) return;
      const n = [-s.u[1], s.u[0]], L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), k = Math.max(2, Math.round(L / 1));
      const dz = [], lo = [], hi = [];
      for (let i = 0; i <= k; i++) {
        const p = [s.a[0] + ((s.b[0] - s.a[0]) * i) / k, s.a[1] + ((s.b[1] - s.a[1]) * i) / k],
          at = (k) => zG([p[0] + n[0] * k, p[1] + n[1] * k]),
          zl = at(1.2), zr = at(-1.2),
          // trekk fra vanlig terrengfall på tvers, så skrånende tomter ikke gir falske støttemurer
          sl = (at(3.5) - zl + (zr - at(-3.5))) / 4.6;
        dz.push(zl - zr - sl * 2.4); lo.push(Math.min(zl, zr)); hi.push(Math.max(zl, zr));
      }
      const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], d = med(dz), ad = Math.abs(d);
      if (ad > 0.35 && ad < 6) {
        // støttemur: fra lav side til 0,2 m over høy side; tykkelse 0,3 m
        out.walls.push({ layer: "STOTTEMUR", a: s.a, b: s.b, z0: med(lo) - 0.1, z1: med(hi) + 0.2, t: 0.3 });
      } else if (s.alpha > 170) {
        out.walls.push({ layer: "MUR", a: s.a, b: s.b, z0: zG(s.a) - 0.1, z1: zG(s.a) + 1.0, t: 0.25 });
      } else out.fences.push({ layer: "GJERDE", a: s.a, b: s.b, z: zG(s.a), h: 1.2 });
    });
  } catch (e) {}
  // hekker
  try {
    const mk = await fkbAlpha("naturinfo", b33, res);
    maskComps(mk, 60, 24).forEach((px) => {
      const s = seg(mk, px);
      if (!s || !inB(s.a) || !inB(s.b)) return;
      const hs = [];
      for (let t = 0; t <= 1; t += 0.2) { const p = [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t], h = zS(p) - zG(p); isFinite(h) && hs.push(h); }
      hs.sort((x, y) => x - y);
      let h = hs.length ? hs[Math.floor(0.7 * (hs.length - 1))] : 1.5;
      (!(h > 0.6) || h > 4) && (h = 1.5);
      out.hedges.push({ layer: "HEKK", a: s.a, b: s.b, z0: Math.min(zG(s.a), zG(s.b)) - 0.1, h: Math.round(h * 10) / 10, t: 0.9 });
    });
  } catch (e) {}
  // master: punktsymboler -> sentrum; høyde fra laser (ellers 8 m), lysmast hvis FKB sier belysning
  try {
    const mk = await fkbAlpha("ledning_punkt", b33, res);
    const pts = maskComps(mk, 80, 0).filter((px) => px.length >= 2 && px.length < 400).map((px) => {
      let x = 0, y = 0;
      px.forEach((q) => ((x += q[0]), (y += q[1])));
      return toX(mk, x / px.length, y / px.length);
    }).filter((p) => inB(p) && !inBld(p));
    for (const p of pts.slice(0, 150)) {
      let mxh = 0;
      for (let dx = -0.8; dx <= 0.8; dx += 0.4) for (let dy = -0.8; dy <= 0.8; dy += 0.4) { const h = zS([p[0] + dx, p[1] + dy]) - zG(p); isFinite(h) && (mxh = Math.max(mxh, h)); }
      out.masts.push({ x: p[0], y: p[1], z: zG(p), h: mxh > 4 && mxh < 25 ? Math.round(mxh * 10) / 10 : 8, kind: "Mast" });
    }
    // slå opp type for mastene (lysmast / strømmast), maks 60 oppslag
    const q = out.masts.slice(0, 60);
    await Promise.all(q.map(async (m, i) => {
      await new Promise((r) => setTimeout(r, 40 * i));
      try {
        const ll = X.inv([m.x, m.y]), d = 0.00002,
          url = FKB_WMS + "?" + new URLSearchParams({ service: "WMS", version: "1.3.0", request: "GetFeatureInfo", layers: "ledning_punkt", query_layers: "ledning_punkt", crs: "EPSG:4326", bbox: [ll[1] - d, ll[0] - 2 * d, ll[1] + d, ll[0] + 2 * d].join(","), width: 3, height: 3, i: 1, j: 1, feature_count: 3, info_format: "text/plain" });
        const t = await NET.get(url, { type: "text", timeout: 15 });
        /belysning|gatelys|lys/i.test(t) ? (m.kind = "Lysmast") : /lavspent|høyspent|hoyspent|tele/i.test(t) && (m.kind = "Strømmast");
      } catch (e) {}
    }));
  } catch (e) {}
  // lenk sammen biter som henger sammen til hele murer, hekker og gjerder; fjern korte stumper
  const chain = (list, minLen) => {
    const used = new Array(list.length).fill(!1), runs = [], near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.2;
    list.forEach((s0, i) => {
      if (used[i]) return;
      used[i] = !0;
      const run = [s0];
      let grew = !0;
      while (grew) {
        grew = !1;
        list.forEach((s1, j) => {
          if (used[j]) return;
          const h = run[0], t = run[run.length - 1];
          if (near(t.b, s1.a)) run.push(s1); else if (near(t.b, s1.b)) run.push({ ...s1, a: s1.b, b: s1.a }); else if (near(h.a, s1.b)) run.unshift(s1); else if (near(h.a, s1.a)) run.unshift({ ...s1, a: s1.b, b: s1.a }); else return;
          used[j] = grew = !0;
        });
      }
      // skjøt bitene så det ikke blir glipper
      for (let k = 1; k < run.length; k++) { const m = [(run[k - 1].b[0] + run[k].a[0]) / 2, (run[k - 1].b[1] + run[k].a[1]) / 2]; run[k - 1] = { ...run[k - 1], b: m }; run[k] = { ...run[k], a: m }; }
      const len = run.reduce((t, q) => t + Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), 0);
      len >= minLen && runs.push({ segs: run, len });
    });
    return runs;
  };
  const walls = chain(out.walls, 3).map((r) => {
    const st = r.segs.filter((q) => "STOTTEMUR" === q.layer).reduce((t, q) => t + Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), 0);
    const isS = st > 0.5 * r.len;
    return { layer: isS ? "STOTTEMUR" : "MUR", t: isS ? 0.3 : 0.25, len: r.len, segs: r.segs.map((q) => ({ a: q.a, b: q.b, z0: q.z0, z1: isS ? Math.max(q.z1, q.z0 + 0.5) : q.z0 + 1.1 })) };
  });
  const hedges = chain(out.hedges, 3).map((r) => {
    const h = r.segs.map((q) => q.h).sort((x, y) => x - y)[r.segs.length >> 1];
    return { layer: "HEKK", t: 0.9, len: r.len, segs: r.segs.map((q) => ({ a: q.a, b: q.b, z0: q.z0, z1: q.z0 + h })) };
  });
  const fences = chain(out.fences, 4).map((r) => ({ layer: "GJERDE", h: 1.2, len: r.len, segs: r.segs.map((q) => ({ a: q.a, b: q.b, z: q.z })) }));
  return { walls: walls.concat(hedges), fences, masts: out.masts };
}
async function xpSurfaces(X, G, L2) {
  const out = [], b = X.bb,
    cs = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map((p) => proj4(X.epsg, "EPSG:25833", p)),
    b33 = [Math.min(...cs.map((c) => c[0])), Math.min(...cs.map((c) => c[1])), Math.max(...cs.map((c) => c[0])), Math.max(...cs.map((c) => c[1]))],
    zAt = (E, N) => {
      const z = gz(G, Math.min(b[2] - 0.3, Math.max(b[0] + 0.3, E)), Math.min(b[3] - 0.3, Math.max(b[1] + 0.3, N)));
      return isFinite(z) ? z : 0;
    },
    dens = (ring, st) => {
      const r = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], c = ring[(i + 1) % ring.length], d = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.ceil(d / st));
        for (let k = 0; k < n; k++) r.push([a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n]);
      }
      return r;
    },
    inBox = (p) => p[0] > b[0] + 0.3 && p[0] < b[2] - 0.3 && p[1] > b[1] + 0.3 && p[1] < b[3] - 0.3,
    add = (layer, ringXY) => {
      let r = ringXY.filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.05);
      if (r.length > 2 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < 0.05) r.pop();
      if (r.length < 3 || !r.every(inBox)) {
        // klipp mot kartutsnittet
        try {
          const g = turf.intersect(turf.polygon([[...r, r[0]]]), turf.bboxPolygon([b[0] + 0.3, b[1] + 0.3, b[2] - 0.3, b[3] - 0.3]));
          if (!g) return;
          (g.geometry.type === "Polygon" ? [g.geometry.coordinates] : g.geometry.coordinates).forEach((pc) => add(layer, pc[0].slice(0, -1)));
        } catch (e) {}
        return;
      }
      let A = 0;
      for (let i = 0; i < r.length; i++) A += r[i][0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * r[i][1];
      if (Math.abs(A) / 2 < 4) return;
      A < 0 && r.reverse();
      out.push({ layer, pts: dens(r, 2).map((p) => [p[0], p[1], zAt(p[0], p[1])]) });
    };
  // hele veinett som én solid flate med hull (kvartalene), glattet: lukking fyller små hakk og
  // brudd i masken, så en gate blir én sammenhengende vei i stedet for mange småbiter
  const morph = (M, W, H, r, grow) => {
    const T = new Uint8Array(W * H), O2 = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = grow ? 0 : 1;
      for (let d = -r; d <= r; d++) { const q = x + d; const m = q < 0 || q >= W ? (grow ? 0 : 1) : M[y * W + q]; grow ? m && (v = 1) : m || (v = 0); }
      T[y * W + x] = v;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = grow ? 0 : 1;
      for (let d = -r; d <= r; d++) { const q = y + d; const m = q < 0 || q >= H ? (grow ? 0 : 1) : T[q * W + x]; grow ? m && (v = 1) : m || (v = 0); }
      O2[y * W + x] = v;
    }
    return O2;
  };
  const ringZ = (ring) => dens(ring, 2).map((p) => [p[0], p[1], zAt(p[0], p[1])]);
  for (const [lay, name] of [["veg", "VEI"], ["bane", "BANE"]]) {
    let mk;
    try {
      mk = await fkbMask(lay, b33, 0.25);
    } catch (e) {
      continue;
    }
    const { W, H } = mk;
    // lukking (1 m) og deretter åpning (0,5 m): tetter brudd, fjerner fliser og små utstikkere
    let M = morph(morph(mk.M, W, H, 4, !0), W, H, 4, !1);
    M = morph(morph(M, W, H, 2, !1), W, H, 2, !0);
    // hull = bakgrunn som ikke henger sammen med kanten av utsnittet
    const bgM = new Uint8Array(W * H), st = [];
    for (let i = 0; i < W * H; i++) bgM[i] = M[i] ? 0 : 1;
    const push = (i) => bgM[i] && ((bgM[i] = 0), st.push(i));
    for (let x = 0; x < W; x++) push(x), push((H - 1) * W + x);
    for (let y = 0; y < H; y++) push(y * W), push(y * W + W - 1);
    while (st.length) {
      const i = st.pop(), x = i % W, y = (i - x) / W;
      x > 0 && push(i - 1); x < W - 1 && push(i + 1); y > 0 && push(i - W); y < H - 1 && push(i + W);
    }
    const outer = maskPolys({ ...mk, M }, 30, 0.5).map((q) => rings(q.g)[0][0].slice(0, -1).map(X.Wg));
    const holes = maskPolys({ ...mk, M: bgM }, 6, 0.5).map((q) => rings(q.g)[0][0].slice(0, -1).map(X.Wg));
    outer.forEach((r) => {
      let A = 0;
      for (let i = 0; i < r.length; i++) A += r[i][0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * r[i][1];
      A < 0 && r.reverse();
      const R = r.concat([r[0]]), hs = holes.filter((h) => {
        const c = h.reduce((t, p) => [t[0] + p[0] / h.length, t[1] + p[1] / h.length], [0, 0]);
        return pip(c, R) && pip(h[0], R);
      });
      // klipp mot kartutsnittet (masken er litt større enn utsnittet)
      let parts = [[r, hs]];
      try {
        const cl = (q) => q.concat([q[0]]);
        const g = turf.intersect(turf.polygon([cl(r), ...hs.map((h) => cl(h.slice().reverse()))]), turf.bboxPolygon([b[0] + 0.3, b[1] + 0.3, b[2] - 0.3, b[3] - 0.3]));
        parts = g ? (g.geometry.type === "Polygon" ? [g.geometry.coordinates] : g.geometry.coordinates).map((pc) => [pc[0].slice(0, -1), pc.slice(1).map((h) => h.slice(0, -1))]) : [];
      } catch (e) {}
      parts.forEach(([o2, h2]) => {
        let A2 = 0;
        for (let i = 0; i < o2.length; i++) A2 += o2[i][0] * o2[(i + 1) % o2.length][1] - o2[(i + 1) % o2.length][0] * o2[i][1];
        Math.abs(A2) / 2 > 20 && out.push({ layer: name, pts: ringZ(A2 < 0 ? o2.reverse() : o2), holes: h2.filter((h) => h.length > 2).map(ringZ) });
      });
    });
  }
  // egne veier, innkjøringer og parkering fra mulighetsstudien
  L2.forEach((l) => l.closed && ["VEI_TEGNET", "INNKJORING", "PARKERING"].includes(l.layer) && add("NY_VEI", l.pts.slice(0, l.pts[0][0] === l.pts[l.pts.length - 1][0] && l.pts[0][1] === l.pts[l.pts.length - 1][1] ? -1 : undefined)));
  return out;
}
// kartpakke-manifest som Archicad-tillegget (Tapir-skript) leser: alt i lokale meter, høyder NN2000
function xpManifest(X, G, o, L2, C1, SP, names, E3) {
  E3 = E3 || { B: [], H: [], T: [], SF: [] };
  const r3 = (v) => Math.round(v * 1000) / 1000, loc = (p) => [r3(p[0] - X.org[0]), r3(p[1] - X.org[1])],
    b = X.bb, ins = 0.5, inB = (p) => p[0] > b[0] + ins && p[0] < b[2] - ins && p[1] > b[1] + ins && p[1] < b[3] - ins,
    zAt = (E, N) => {
      const z = gz(G, Math.min(b[2] - ins, Math.max(b[0] + ins, E)), Math.min(b[3] - ins, Math.max(b[1] + ins, N)));
      return isFinite(z) ? r3(z) : 0;
    };
  // terreng som Archicad-mesh: ytterkant med høyder hver 10. m + høydekurvene som nivålinjer
  const out = [], st = 10, x0 = b[0] + ins, y0 = b[1] + ins, x1 = b[2] - ins, y1 = b[3] - ins;
  for (let x = x0; x < x1; x += st) out.push([x, y0]);
  for (let y = y0; y < y1; y += st) out.push([x1, y]);
  for (let x = x1; x > x0; x -= st) out.push([x, y1]);
  for (let y = y1; y > y0; y -= st) out.push([x0, y]);
  // terreng direkte fra høydemodellen (DTM): rader med punkter, så veier og bygg treffer samme høyde
  const span = Math.max(x1 - x0, y1 - y0), gs = Math.max(2, Math.ceil(span / 110)), rows = [];
  for (let y = y0 + gs / 2; y < y1; y += gs) {
    const r = [];
    for (let x = x0 + gs / 2; x < x1; x += gs) r.push([...loc([x, y]), zAt(x, y)]);
    r.length > 1 && rows.push(r);
  }
  // lett terreng: fjern punkter som ligger på en rett linje i profilen (avvik under 12 cm)
  const simp = (r, tol) => {
    if (r.length < 3) return r;
    const keep = new Uint8Array(r.length); keep[0] = keep[r.length - 1] = 1;
    const st2 = [[0, r.length - 1]];
    while (st2.length) {
      const [a, c] = st2.pop(); let m = -1, dm = tol;
      for (let i = a + 1; i < c; i++) {
        const t = (r[i][0] - r[a][0]) / (r[c][0] - r[a][0] || 1e-9), d = Math.abs(r[i][2] - (r[a][2] + t * (r[c][2] - r[a][2])));
        d > dm && ((dm = d), (m = i));
      }
      m > 0 && ((keep[m] = 1), st2.push([a, m], [m, c]));
    }
    return r.filter((_, i) => keep[i]).map((q) => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100, Math.round(q[2] * 100) / 100]);
  };
  const nAll = rows.reduce((a, r) => a + r.length, 0);
  for (let i = 0; i < rows.length; i++) rows[i] = simp(rows[i], 0.12);
  D._terrPts = [nAll, rows.reduce((a, r) => a + r.length, 0)];
  const sub = [];
  C1.forEach((c) => {
    let run = [];
    const flush = () => (run.length > 1 && sub.push({ z: r3(c.z), major: !!c.idx, pts: rdp(run, 0.3).map(loc) }), (run = []));
    c.pts.forEach((p) => (inB(p) ? run.push(p) : flush()));
    flush();
  });
  const img = (f) => names.includes(f) && { file: f, x: r3(b[0] - X.org[0]), y: r3(b[1] - X.org[1]), w: X.w, h: X.h },
    texts = [];
  (D.lots || []).forEach((l) => {
    if (!l || !o.study) return;
    const c = X.A(L(labelPt(l.g)));
    texts.push({ layer: "TOMTEFORSLAG", x: r3(c[0] - X.org[0]), y: r3(c[1] - X.org[1]), t: `${l.name}\n${fmt(l.area)} m²` });
  });
  const cE = (b[0] + b[2]) / 2, cN = (b[1] + b[3]) / 2, ll = X.inv([cE, cN]);
  return JSON.stringify({
    format: "mulighetsstudie-kartpakke",
    version: 2,
    name: pmName(),
    adresse: D.p.adresse || "",
    kommune: PM_TC(D.p.kommunenavn),
    gnr: D.p.gnr,
    bnr: D.p.bnr,
    fnr: D.p.fnr || 0,
    laget: new Date().toISOString(),
    crs: { epsg: X.epsg, zone: X.zone, name: `ETRS89 / UTM zone ${X.zone}N`, vertical: "NN2000" },
    origin: { E: X.org[0], N: X.org[1], local: !!o.local },
    center: { E: r3(cE), N: r3(cN), lon: ll[0], lat: ll[1], z: zAt(cE, cN) },
    bbox: [...loc([b[0], b[1]]), ...loc([b[2], b[3]])],
    files: { ifc: names.find((n) => /\.ifc$/i.test(n)) || null, dxf2d: names.find((n) => /2D-kart\.dxf$/i.test(n)) || null },
    images: [img("kart/basiskart_fkb.png") && { ...img("kart/basiskart_fkb.png"), name: "Basiskart FKB" }, img("kart/flyfoto.jpg") && { ...img("kart/flyfoto.jpg"), name: "Flyfoto" }].filter(Boolean),
    terrain: { outline: out.map((p) => [...loc(p), zAt(p[0], p[1])]), sublines: sub, rows, step: gs },
    buildings: [...E3.B.map((m) => ({ layer: "bygg_tomt" === m.kind ? "BYGG_TOMT_3D" : "BYGG_3D", name: m.name, V: m.V.map((v) => [...loc(v), r3(v[2])]), F: m.F })),
      ...(o.study ? E3.H : []).map((m) => ({ layer: "garasje" === m.kind ? "GARASJE_3D" : "HUSFORSLAG_3D", name: m.name, V: m.V.map((v) => [...loc(v), r3(v[2])]), F: m.F }))],
    trees: E3.T.filter((t) => inB([t.x, t.y])).map((t) => ({ x: r3(t.x - X.org[0]), y: r3(t.y - X.org[1]), z: r3(t.z), h: Math.round(t.h * 10) / 10, d: Math.round(2 * t.r * 10) / 10 })),
    surfaces: E3.SF.map((f) => ({ layer: f.layer, pts: f.pts.map((p) => [...loc(p), r3(p[2])]), holes: (f.holes || []).map((h) => h.map((p) => [...loc(p), r3(p[2])])) })),
    walls: ((E3.DT || {}).walls || []).map((w) => ({ layer: w.layer, t: w.t, len: r3(w.len), segs: w.segs.map((q) => ({ a: loc(q.a), b: loc(q.b), z0: r3(q.z0), z1: r3(q.z1) })) })),
    fences: ((E3.DT || {}).fences || []).map((f) => ({ layer: f.layer, h: f.h, len: r3(f.len), segs: f.segs.map((q) => ({ a: loc(q.a), b: loc(q.b), z: r3(q.z) })) })),
    masts: ((E3.DT || {}).masts || []).map((m) => ({ x: r3(m.x - X.org[0]), y: r3(m.y - X.org[1]), z: r3(m.z), h: m.h, kind: m.kind })),
    terrainPoints: D._terrPts || null,
    lines: L2.map((l) => ({ layer: l.layer, closed: !!l.closed, pts: l.pts.map(loc) })),
    spots: SP.map((s) => ({ x: r3(s.E - X.org[0]), y: r3(s.N - X.org[1]), z: r3(s.z), t: (s.pre || "+") + s.z.toFixed(2) })),
    texts,
  });
}
function xpReadme(X, G, o, s) {
  const lok = o.local;
  return [
    "MULIGHETSSTUDIE – 3D-MODELL OG KART",
    "Vårdal Arkitekter · laget " + new Date().toLocaleString("nb-NO"),
    "",
    "Eiendom:  " + (D.p.adresse || "") + "  (" + (D.p.kommunenavn || "") + ", gnr " + D.p.gnr + " bnr " + D.p.bnr + ")",
    "Område:   " + X.w + " × " + X.h + " m  (" + ("all" === o.pad ? "hele 3D-utsnittet" : "tomta + " + o.pad + " m rundt") + ")",
    "",
    "KOORDINATER",
    "  Koordinatsystem: EUREF89 / UTM sone " + X.zone + "N (EPSG:258" + X.zone + ")",
    "  Høyder:          NN2000, i meter over havet (ekte høyder i alle filer)",
    lok
      ? "  Nullpunkt:       LOKALT – modellens 0,0 er Ø " + X.org[0] + "  N " + X.org[1] + " (100 m-rute i sørvest, som Norkart/e-Torg)"
      : "  Nullpunkt:       Ekte UTM-koordinater (GLB bruker likevel lokalt nullpunkt Ø " + X.org[0] + " N " + X.org[1] + ")",
    "  Ekte koordinat = modellkoordinat + (" + X.org[0] + ", " + X.org[1] + ")",
    "  Område i UTM:    Ø " + X.bb[0] + "–" + X.bb[2] + "   N " + X.bb[1] + "–" + X.bb[3],
    "",
    "INNHOLD",
    "  Terreng:  høydedata.no (DTM, laser), " + G.res + " m rutenett",
    "  Bygg:     " + s.nB + " bygg. Omriss fra FKB (kommunens kartgrunnlag), tak formet etter laserdata (DOM)",
    "  Trær:     " + s.nT + " trær funnet i laserdata (forenklet form, høyde og kronebredde fra laser)",
    "  Kurver:   " + s.nC + " høydekurver, 1 m (lag KOTE_1M) og 5 m (KOTE_5M) beregnet fra terrengmodellen",
    "  Kvoter:   tomtehjørner, rutenett på tomta, høyeste og laveste punkt (lag KVOTER, punkt med z-verdi)",
    s.nH ? "  Studie:   " + s.nH + " husforslag/garasjer fra mulighetsstudien (lag HUSFORSLAG / HUSFORSLAG_3D)" : "",
    s.ortoKilde ? "  Flyfoto:  " + s.ortoKilde : "",
    "",
    "FILER",
    ...s.files.map((f) => "  " + f),
    "",
    "SLIK BRUKER DU DET",
    "  Archicad:  Slå sammen (Merge) IFC-filen inn i prosjektet. Terrenget kommer som ett objekt, hvert bygg som eget objekt.",
    "             Modellen ligger rundt prosjektnullpunktet når lokalt nullpunkt er valgt. IFC-filen har georeferanse",
    "             (IfcMapConversion), så Archicad kan plassere målepunktet (Survey Point) riktig.",
    "             2D-kartet (DXF) er i millimeter med samme nullpunkt – plasser det i 0,0.",
    "  AutoCAD:   DXF-filene er i millimeter. 2D-kartet har lag for tomt, naboer, bygg, kurver og kvoter.",
    "  SketchUp/Blender/Rhino: åpne GLB eller OBJ (meter, Y opp). Flyfotoet ligger som tekstur på terrenget.",
    "  Kartbilder: .jgw/.pgw er world-filer i samme koordinater som modellen (bildet dekker hele området).",
    "",
    "MERK",
    "  Terreng og tak er målt med laser og kan avvike noen desimeter. Bygg som er revet eller nye etter",
    "  laserskanningen får standardhøyde. Kontroller mot oppmåling før prosjektering.",
    "",
    "KILDER: høydedata.no (Kartverket) · FKB/Geonorge · Matrikkelen · " + (s.ortoKilde || "flyfoto") + " · Mulighetsstudie",
  ]
    .filter((l) => "" !== l || !0)
    .join("\r\n");
}
// ---- dialog
function xpSize(o) {
  try {
    const X = xpCtx(o);
    return X.w + " × " + X.h + " m";
  } catch (e) {
    return "";
  }
}
function xpEnsureCSS() {
  if (document.getElementById("xpcss")) return;
  const st = document.createElement("style");
  st.id = "xpcss";
  st.textContent = ".xpw{position:fixed;inset:0;z-index:1200;background:rgba(20,24,22,.42);display:flex;align-items:center;justify-content:center;padding:16px}.xpd{background:#fff;border-radius:16px;width:min(560px,100%);max-height:calc(100vh - 32px);overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.25);padding:22px 24px}.xpd h3{margin:0;font-size:20px;font-weight:600}.xpd .sub{color:var(--muted);font-size:13.5px;margin:4px 0 16px}.xpd .row{margin:14px 0}.xpd .lb{display:block;font-size:12.5px;font-weight:600;margin-bottom:6px}.xpd .seg{flex-wrap:wrap}.xpd .seg button{padding:7px 12px;font-size:13.5px}.xpp{display:grid;grid-template-columns:1fr 1fr;gap:8px}.xpp button{text-align:left;border:1px solid var(--line2);background:#fff;border-radius:10px;padding:10px 12px;font-size:13px;color:var(--muted);line-height:1.35}.xpp button b{display:block;color:var(--ink);font-size:14.5px;margin-bottom:2px}.xpp button.on{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc) inset;background:var(--accs,#eef5f0)}.xpd .cks{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:13.5px}.xpd .note2{font-size:12.5px;color:var(--muted);margin-top:6px}.xpd .ft{display:flex;gap:10px;align-items:center;margin-top:18px}.xpd .ft .sp{flex:1}.xpd .prog{font-size:13px;color:var(--ink);min-height:18px}.xpd .prog.err{color:var(--red)}@media (max-width:520px){.xpp{grid-template-columns:1fr}}";
  document.head.appendChild(st);
}
function openXP() {
  if (!D || !D.plot) return;
  const o = xpOpt(), has = !!(D.lots || D.prop);
  let w = $("#xpw");
  if (!w) {
    xpEnsureCSS();
    w = document.createElement("div");
    w.id = "xpw";
    w.className = "xpw";
    document.body.appendChild(w);
    w.addEventListener("click", (e) => e.target === w && !w._busy && (w.hidden = !0));
  }
  const pads = [[25, "+25 m"], [50, "+50 m"], [100, "+100 m"], [200, "+200 m"], ["all", "Hele 3D-visningen"]];
  w.innerHTML = `<div class="xpd" role="dialog" aria-label="Last ned 3D-modell"><h3>Last ned 3D-modell</h3><p class="sub">Terreng fra høydedata.no, bygg med tak fra laserdata, trær, høydekurver, kvoter og kart – klar for tegneprogrammet.</p>
  <div class="row"><span class="lb">Område rundt tomta</span><div class="seg" id="xpPad">${pads.map((p) => `<button data-v="${p[0]}" class="${String(o.pad) === String(p[0]) ? "on" : ""}">${p[1]}</button>`).join("")}</div><div class="note2" id="xpSz">${xpSize(o)}</div></div>
  <div class="row"><span class="lb">Skal brukes i</span><div class="xpp" id="xpPre">${Object.entries(XP_PRE).map(([k, p]) => `<button data-v="${k}" class="${o.pre === k ? "on" : ""}"><b>${p.t}</b>${p.s}</button>`).join("")}</div></div>
  <div class="row"><span class="lb">Ta med</span><div class="cks"><label class="ck"><input type="checkbox" id="xpTr" ${o.trees ? "checked" : ""}> Trær</label>${has ? `<label class="ck"><input type="checkbox" id="xpSt" ${o.study ? "checked" : ""}> Mulighetsstudien (tomter og hus)</label>` : ""}</div></div>
  <div class="row"><span class="lb">Koordinater</span><div class="seg" id="xpLoc"><button data-v="1" class="${o.local ? "on" : ""}">Lokalt nullpunkt</button><button data-v="0" class="${o.local ? "" : "on"}">Ekte UTM</button></div> <select id="xpZ" style="margin-left:8px;font:inherit;font-size:13px;border:1px solid var(--line2);border-radius:7px;padding:5px 6px">${[32, 33, 35].map((z) => `<option value="${z}" ${o.zone === z ? "selected" : ""}>UTM ${z}</option>`).join("")}</select>
  <div class="note2">Lokalt nullpunkt er anbefalt for Archicad (som Norkart): små tall, ingen presisjonsproblemer. Høyder er alltid NN2000.</div></div>
  <div class="row note2">Archicad 28 og 30: zip-filen er også en kartpakke for <a href="${AC_PLUGIN}" download>Archicad-tillegget</a>, som henter terreng, solide veier, bygg, trær, tomt, koter og kart rett inn, hver ting på eget lag. <a href="#" data-acguide>Slik installerer du</a></div>
  <div class="ft"><span class="prog" id="xpPg"></span><span class="sp"></span><button class="btn" id="xpX">Avbryt</button><button class="btn dark" id="xpGo">Last ned .zip</button></div></div>`;
  w.hidden = !1;
  const seg = (id, fn) => w.querySelectorAll("#" + id + " button").forEach((b) => (b.onclick = () => { w.querySelectorAll("#" + id + " button").forEach((x) => x.classList.toggle("on", x === b)); fn(b.dataset.v); $("#xpSz").textContent = xpSize(o); }));
  seg("xpPad", (v) => (o.pad = "all" === v ? "all" : +v));
  seg("xpPre", (v) => (o.pre = v));
  seg("xpLoc", (v) => (o.local = "1" === v));
  $("#xpZ").onchange = (e) => ((o.zone = +e.target.value), ($("#xpSz").textContent = xpSize(o)));
  $("#xpTr").onchange = (e) => (o.trees = e.target.checked);
  $("#xpSt") && ($("#xpSt").onchange = (e) => (o.study = e.target.checked));
  o.study = o.study && has;
  $("#xpX").onclick = () => !w._busy && (w.hidden = !0);
  $("#xpGo").onclick = async () => {
    if (w._busy) return;
    w._busy = !0;
    const pg = $("#xpPg"), go = $("#xpGo");
    go.disabled = !0;
    pg.className = "prog";
    try {
      const r = await xpBuild(o, (t) => (pg.textContent = t));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(r.blob);
      a.download = r.name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 4e3);
      pg.textContent = `Lastet ned: ${r.stats.nB} bygg, ${r.stats.nT} trær${r.stats.nH ? ", " + r.stats.nH + " husforslag" : ""} (${(r.blob.size / 1048576).toFixed(1)} MB)`;
      D._xpLast = r;
    } catch (e) {
      pg.className = "prog err";
      pg.textContent = "Klarte ikke å lage modellen: " + e.message;
    }
    go.disabled = !1;
    w._busy = !1;
  };
}
document.addEventListener("click", (e) => e.target.closest && e.target.closest("[data-xp]") && openXP());

// ===== Last ned kart (PDF) i målestokk 1:500 / 1:1000 / 1:2000 =====
const KP_PAPER = { A4: [297, 210], A3: [420, 297] };
function kpOpt() {
  return (D.kpO = D.kpO || { scale: 1000, paper: "A4", orient: "land", bg: "fkb", byg: !0, study: !0, grid: !0 });
}
// arkets kartramme i mm og området på bakken i meter
function kpFrame(o) {
  const [a, b] = KP_PAPER[o.paper], pw = "land" === o.orient ? a : b, ph = "land" === o.orient ? b : a,
    m = 10, tb = 26,
    fw = pw - 2 * m, fh = ph - 2 * m - tb,
    gw = (fw * o.scale) / 1000, gh = (fh * o.scale) / 1000;
  return { pw, ph, m, tb, fx: m, fy: m + tb, fw, fh, gw, gh };
}
function kpCtx(o) {
  const zone = xpZone(), epsg = "EPSG:258" + zone, Wg = (ll) => proj4("EPSG:4326", epsg, ll),
    fr = kpFrame(o),
    c = Wg(turf.centroid(D.plot).geometry.coordinates),
    bb = [c[0] - fr.gw / 2, c[1] - fr.gh / 2, c[0] + fr.gw / 2, c[1] + fr.gh / 2];
  return { zone, epsg, Wg, inv: (p) => proj4(epsg, "EPSG:4326", p), bb, w: fr.gw, h: fr.gh, org: [0, 0], fr };
}
// tekst i PDF (WinAnsi): æøå og andre tegn som oktal-koder
function kpStr(s) {
  const map = { "–": 0x96, "—": 0x97, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "…": 0x85, "€": 0x80 };
  let out = "";
  for (const ch of String(s)) {
    let c = map[ch] || ch.charCodeAt(0);
    if (c > 255) c = 63;
    out += 40 === c || 41 === c || 92 === c ? "\\" + ch : c < 32 || c > 126 ? "\\" + c.toString(8).padStart(3, "0") : ch;
  }
  return "(" + out + ")";
}
// enkel PDF-skriver: én side, JPEG-bakgrunn, vektorlinjer og tekst (Helvetica)
function kpPDF(pw, ph, content, img) {
  const pt = (v) => (v * 72) / 25.4, enc = new TextEncoder(), parts = [], offs = [];
  let len = 0;
  const add = (x) => {
      const b = "string" == typeof x ? enc.encode(x) : x;
      parts.push(b);
      len += b.length;
    },
    obj = (n, body) => {
      offs[n] = len;
      add(`${n} 0 obj\n`);
      body();
      add("\nendobj\n");
    };
  add("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, () => add("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => add("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
  obj(3, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(pw).toFixed(2)} ${pt(ph).toFixed(2)}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> ${img ? "/XObject << /Im1 7 0 R >>" : ""} >> >>`));
  const cs = enc.encode(content);
  obj(4, () => {
    add(`<< /Length ${cs.length} >>\nstream\n`);
    add(cs);
    add("\nendstream");
  });
  obj(5, () => add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
  obj(6, () => add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
  img &&
    obj(7, () => {
      add(`<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`);
      add(img.data);
      add("\nendstream");
    });
  const n = img ? 8 : 7, xref = len;
  add(`xref\n0 ${n}\n0000000000 65535 f \n`);
  for (let i = 1; i < n; i++) add(String(offs[i]).padStart(10, "0") + " 00000 n \n");
  add(`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}
async function kpBuild(o, prog) {
  const X = kpCtx(o), fr = X.fr, P = (t) => prog && prog(t),
    pt = (v) => (v * 72) / 25.4,
    // bakke (E,N) → arkets punkter (origo nede til venstre)
    tx = (E) => pt(fr.fx + ((E - X.bb[0]) / X.w) * fr.fw),
    ty = (N) => pt(fr.fy + ((N - X.bb[1]) / X.h) * fr.fh),
    f2 = (v) => v.toFixed(2),
    C = [],
    col = (hex, stroke) => {
      const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
      return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} ${stroke ? "RG" : "rg"}`;
    },
    path = (pts, close) => pts.map((p, i) => `${f2(tx(p[0]))} ${f2(ty(p[1]))} ${i ? "l" : "m"}`).join(" ") + (close ? " h" : ""),
    poly = (g, opt) => {
      if (!g) return;
      rings(g).forEach((pg) => {
        const d = pg.map((r) => path(r.map(X.Wg), !0)).join(" ");
        C.push("q", `${f2(pt(opt.w || 0.25))} w`, opt.dash ? `[${opt.dash.map((v) => f2(pt(v))).join(" ")}] 0 d` : "[] 0 d", opt.fill ? col(opt.fill) : "", opt.stroke ? col(opt.stroke, !0) : "", d, opt.fill && opt.stroke ? "B" : opt.fill ? "f" : "S", "Q");
      });
    },
    text = (s, x, y, size, bold, align, color) => {
      const w = 0.5 * size * String(s).length;
      C.push("BT", `/${bold ? "F2" : "F1"} ${size} Tf`, col(color || "#16181a"), `${f2(x - ("c" === align ? w / 2 : "r" === align ? w : 0))} ${f2(y)} Td`, `${kpStr(s)} Tj`, "ET");
    };
  // bakgrunn
  P("Henter kartgrunnlag …");
  const dpi = 200, N = Math.min(4000, Math.round((fr.fw / 25.4) * dpi)), M = Math.round((N * fr.fh) / fr.fw);
  let cv = null, src = "";
  try {
    if ("foto" === o.bg) {
      cv = await xpEsri(X, N, M);
      src = "Flyfoto: Esri World Imagery";
    } else {
      cv = await xpWMS(FKB_WMS, "fkb", X, N, M, "image/png", "#ffffff");
      src = "Kartgrunnlag: FKB (kommunenes kart), Geonorge/Kartverket";
    }
  } catch (e) {
    try {
      cv = await xpWMS("https://wms.geonorge.no/skwms1/wms.topo", "topo", X, N, M, "image/png", "#ffffff");
      src = "Kartgrunnlag: Topografisk norgeskart, Kartverket";
    } catch (e2) {}
  }
  let img = null;
  if (cv) {
    const b = await xpBlob(cv, "image/jpeg", 0.9);
    img = { w: cv.width, h: cv.height, data: b };
  }
  P("Tegner kartet …");
  // alt i kartet klippes mot rammen
  C.push("q", `${f2(pt(fr.fx))} ${f2(pt(fr.fy))} ${f2(pt(fr.fw))} ${f2(pt(fr.fh))} re W n`);
  img && C.push("q", `${f2(pt(fr.fw))} 0 0 ${f2(pt(fr.fh))} ${f2(pt(fr.fx))} ${f2(pt(fr.fy))} cm`, "/Im1 Do", "Q");
  // rutenett-kryss med koordinater
  if (o.grid) {
    const st = o.scale <= 500 ? 25 : o.scale <= 1000 ? 50 : 100, k = 1.5;
    C.push("q", "0.3 w", col("#2b2b2b", !0));
    for (let E = Math.ceil(X.bb[0] / st) * st; E < X.bb[2]; E += st)
      for (let Nn = Math.ceil(X.bb[1] / st) * st; Nn < X.bb[3]; Nn += st) {
        const x = tx(E), y = ty(Nn);
        C.push(`${f2(x - pt(k))} ${f2(y)} m ${f2(x + pt(k))} ${f2(y)} l ${f2(x)} ${f2(y - pt(k))} m ${f2(x)} ${f2(y + pt(k))} l S`);
      }
    C.push("Q");
  }
  // innhold fra studien
  o.byg && D.byg && poly(D.byg, { stroke: "#2f7a4f", w: 0.35, dash: [2, 1.2] });
  if (o.study && D.lots) {
    roadPoly() && poly(roadPoly(), { fill: "#d9d5cc", stroke: "#6d685f", w: 0.2 });
    D.lots.filter(Boolean).forEach((l) => {
      poly(l.g, { stroke: "#1f4e8c", w: 0.3 });
      const asG = (rc) => turf.polygon([rc.concat([rc[0]]).map(LL)]);
      l.gar && poly(asG(l.gar.rc), { fill: "#bdb6aa", stroke: "#4a463f", w: 0.2 });
      l.prop && poly(asG(l.prop.rc), { fill: "#e8964a", stroke: "#7a3f0e", w: 0.25 });
    });
  } else if (o.study && D.prop && D.showHouse) poly(turf.polygon([D.prop.rc.concat([D.prop.rc[0]]).map(LL)]), { fill: "#e8964a", stroke: "#7a3f0e", w: 0.25 });
  poly(D.plot, { stroke: "#c0392b", w: 0.6 });
  // tekster: tomtenavn og areal
  if (o.study && D.lots) {
    const fs = o.scale >= 2000 ? 5.5 : 7;
    D.lots.filter(Boolean).forEach((l) => {
      const p = X.Wg(l.prop ? LL(l.prop.c) : labelPt(l.g));
      text(LOTNAME[l.k], tx(p[0]), ty(p[1]) - fs * 0.35, fs, !0, "c", l.prop ? "#ffffff" : "#1f4e8c");
      o.scale <= 1000 && text(fmt(l.area) + " m²", tx(p[0]), ty(p[1]) - fs * 1.5, fs - 1.5, !1, "c", "#1f4e8c");
    });
  }
  const lp = X.Wg(labelPt(D.plot));
  !(o.study && D.lots) && text(`${D.p.gnr}/${D.p.bnr}`, tx(lp[0]), ty(lp[1]), 9, !0, "c", "#c0392b");
  C.push("Q");
  // rammen
  C.push("q", "0.5 w", col("#16181a", !0), `${f2(pt(fr.fx))} ${f2(pt(fr.fy))} ${f2(pt(fr.fw))} ${f2(pt(fr.fh))} re S`, "Q");
  // koordinater langs kanten
  if (o.grid) {
    const st = o.scale <= 500 ? 50 : o.scale <= 1000 ? 100 : 200;
    for (let E = Math.ceil(X.bb[0] / st) * st; E < X.bb[2]; E += st) text("Ø " + Math.round(E), tx(E) + 2, pt(fr.fy + fr.fh) - 9, 5.5, !1, "l", "#2b2b2b");
    for (let Nn = Math.ceil(X.bb[1] / st) * st; Nn < X.bb[3]; Nn += st) text("N " + Math.round(Nn), pt(fr.fx) + 3, ty(Nn) + 2, 5.5, !1, "l", "#2b2b2b");
  }
  // nordpil (kartnord = UTM-nord)
  const nx = pt(fr.fx + fr.fw - 12), ny = pt(fr.fy + fr.fh - 18);
  C.push("q", col("#ffffff"), `${f2(nx - 14)} ${f2(ny - 12)} 28 40 re f`, col("#16181a"), `${f2(nx)} ${f2(ny + 22)} m ${f2(nx - 7)} ${f2(ny)} l ${f2(nx)} ${f2(ny + 5)} l h f`, "0.6 w", col("#16181a", !0), `${f2(nx)} ${f2(ny + 22)} m ${f2(nx + 7)} ${f2(ny)} l ${f2(nx)} ${f2(ny + 5)} l h S`, "Q");
  text("N", nx, ny - 9, 8, !0, "c");
  // målestokklinjal
  const bl = o.scale <= 500 ? 20 : o.scale <= 1000 ? 50 : 100, seg = bl / 4, bx = pt(fr.fx + 6), by = pt(fr.fy + 7), sw = (m) => pt((m * 1000) / o.scale);
  C.push("q", col("#ffffff"), `${f2(bx - 5)} ${f2(by - 10)} ${f2(sw(bl) + 30)} 24 re f`, "0.4 w", col("#16181a", !0));
  for (let i = 0; i < 4; i++) C.push(i % 2 ? col("#ffffff") : col("#16181a"), `${f2(bx + sw(seg * i))} ${f2(by)} ${f2(sw(seg))} 3 re B`);
  C.push("Q");
  [0, bl / 2, bl].forEach((v) => text(String(v), bx + sw(v), by + 5.5, 6, !1, "c"));
  text("m", bx + sw(bl) + 9, by + 0.5, 6, !1, "l");
  // tittelfelt
  const tY = pt(fr.m), tH = pt(fr.tb - 4), tW = pt(fr.pw - 2 * fr.m), L0 = pt(fr.m);
  C.push("q", "0.5 w", col("#16181a", !0), `${f2(L0)} ${f2(tY)} ${f2(tW)} ${f2(tH)} re S`, `${f2(L0 + tW * 0.45)} ${f2(tY)} m ${f2(L0 + tW * 0.45)} ${f2(tY + tH)} l S`, `${f2(L0 + tW * 0.75)} ${f2(tY)} m ${f2(L0 + tW * 0.75)} ${f2(tY + tH)} l S`, "Q");
  const nm = D.p.adresse || `Gnr. ${D.p.gnr}/${D.p.bnr}`;
  text(o.study && D.lots ? "Situasjonskart – mulighetsstudie" : "Situasjonskart", L0 + 8, tY + tH - 15, 12, !0);
  text(nm, L0 + 8, tY + tH - 30, 9);
  text(`${D.p.kommunenavn ? D.p.kommunenavn + " kommune · " : ""}gnr. ${D.p.gnr} bnr. ${D.p.bnr}${D.p.fnr ? " fnr. " + D.p.fnr : ""} · tomteareal ${fmt(D.area)} m²`, L0 + 8, tY + tH - 42, 7.5, !1, "l", "#4a4d50");
  text(o.study && D.lots ? `${D.lots.filter(Boolean).length} tomter i forslaget · rød: eiendomsgrense · grønn stiplet: byggbart areal` : "Rød: eiendomsgrense · grønn stiplet: byggbart areal", L0 + 8, tY + 8, 6.5, !1, "l", "#4a4d50");
  const c2 = L0 + tW * 0.45 + 8;
  text(`Målestokk 1:${o.scale}`, c2, tY + tH - 15, 12, !0);
  text(`Arkformat ${o.paper} ${"land" === o.orient ? "liggende" : "stående"} · ${fmt(X.w)} × ${fmt(X.h)} m`, c2, tY + tH - 30, 7.5, !1, "l", "#4a4d50");
  text(`EUREF89 UTM sone ${X.zone} · høyder NN2000`, c2, tY + tH - 42, 7.5, !1, "l", "#4a4d50");
  text(src, c2, tY + 8, 6.5, !1, "l", "#4a4d50");
  const c3 = L0 + tW * 0.75 + 8;
  text("VÅRDAL ARKITEKTER", c3, tY + tH - 15, 10, !0);
  text("Dato " + new Date().toLocaleDateString("nb-NO"), c3, tY + tH - 30, 7.5, !1, "l", "#4a4d50");
  text("Skriv ut i 100 % (ikke tilpass siden)", c3, tY + 8, 6.5, !1, "l", "#4a4d50");
  P("Lager PDF …");
  return { blob: kpPDF(fr.pw, fr.ph, C.filter(Boolean).join("\n"), img), name: `Kart 1-${o.scale} ${nm.replace(/[\\/:*?"<>|]/g, "-")}.pdf` };
}
function openKP() {
  if (!D || !D.plot) return;
  const o = kpOpt(), has = !!(D.lots || D.prop);
  let w = $("#kpw");
  if (!w) {
    w = document.createElement("div");
    w.id = "kpw";
    w.className = "xpw";
    document.body.appendChild(w);
    w.addEventListener("click", (e) => e.target === w && !w._busy && (w.hidden = !0));
    // samme stil som 3D-nedlastingen
    $("#xpw") || openXP.css || (() => {
      const st = document.createElement("style");
      st.textContent = ".xpw{position:fixed;inset:0;z-index:1200;background:rgba(20,24,22,.42);display:flex;align-items:center;justify-content:center;padding:16px}.xpd{background:#fff;border-radius:16px;width:min(560px,100%);max-height:calc(100vh - 32px);overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.25);padding:22px 24px}.xpd h3{margin:0;font-size:20px;font-weight:600}.xpd .sub{color:var(--muted);font-size:13.5px;margin:4px 0 16px}.xpd .row{margin:14px 0}.xpd .lb{display:block;font-size:12.5px;font-weight:600;margin-bottom:6px}.xpd .seg{flex-wrap:wrap}.xpd .seg button{padding:7px 12px;font-size:13.5px}.xpd .cks{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:13.5px}.xpd .note2{font-size:12.5px;color:var(--muted);margin-top:6px}.xpd .ft{display:flex;gap:10px;align-items:center;margin-top:18px}.xpd .ft .sp{flex:1}.xpd .prog{font-size:13px;color:var(--ink);min-height:18px}.xpd .prog.err{color:var(--red)}";
      document.head.appendChild(st);
      openXP.css = 1;
    })();
  }
  const seg = (id, items, cur) => `<div class="seg" id="${id}">${items.map(([v, t]) => `<button data-v="${v}" class="${String(cur) === String(v) ? "on" : ""}">${t}</button>`).join("")}</div>`,
    size = () => {
      const f = kpFrame(o);
      return `Kartet viser ${fmt(f.gw)} × ${fmt(f.gh)} m rundt tomta`;
    };
  w.innerHTML = `<div class="xpd" role="dialog" aria-label="Last ned kart som PDF"><h3>Last ned kart (PDF)</h3><p class="sub">Situasjonskart i riktig målestokk med tittelfelt, nordpil, målestokklinjal og koordinater – klart til å skrive ut eller legge ved søknaden.</p>
  <div class="row"><span class="lb">Målestokk</span>${seg("kpS", [[500, "1:500"], [1000, "1:1000"], [2000, "1:2000"]], o.scale)}<div class="note2" id="kpSz">${size()}</div></div>
  <div class="row"><span class="lb">Ark</span>${seg("kpP", [["A4", "A4"], ["A3", "A3"]], o.paper)} ${seg("kpO", [["land", "Liggende"], ["port", "Stående"]], o.orient)}</div>
  <div class="row"><span class="lb">Bakgrunn</span>${seg("kpB", [["fkb", "Basiskart (FKB)"], ["foto", "Flyfoto"]], o.bg)}</div>
  <div class="row"><span class="lb">Ta med</span><div class="cks"><label class="ck"><input type="checkbox" id="kpByg" ${o.byg ? "checked" : ""}> Byggbart areal</label>${has ? `<label class="ck"><input type="checkbox" id="kpSt" ${o.study ? "checked" : ""}> Mulighetsstudien (tomter og hus)</label>` : ""}<label class="ck"><input type="checkbox" id="kpG" ${o.grid ? "checked" : ""}> Rutenett og koordinater</label></div></div>
  <div class="ft"><span class="prog" id="kpPg"></span><span class="sp"></span><button class="btn" id="kpX">Avbryt</button><button class="btn dark" id="kpGo">Last ned PDF</button></div></div>`;
  w.hidden = !1;
  const bind = (id, fn) => w.querySelectorAll("#" + id + " button").forEach((b) => (b.onclick = () => { w.querySelectorAll("#" + id + " button").forEach((x) => x.classList.toggle("on", x === b)); fn(b.dataset.v); $("#kpSz").textContent = size(); }));
  bind("kpS", (v) => (o.scale = +v));
  bind("kpP", (v) => (o.paper = v));
  bind("kpO", (v) => (o.orient = v));
  bind("kpB", (v) => (o.bg = v));
  $("#kpByg").onchange = (e) => (o.byg = e.target.checked);
  $("#kpG").onchange = (e) => (o.grid = e.target.checked);
  $("#kpSt") && ($("#kpSt").onchange = (e) => (o.study = e.target.checked));
  $("#kpX").onclick = () => !w._busy && (w.hidden = !0);
  $("#kpGo").onclick = async () => {
    if (w._busy) return;
    w._busy = !0;
    const pg = $("#kpPg");
    pg.className = "prog";
    try {
      const r = await kpBuild(o, (t) => (pg.textContent = t));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(r.blob);
      a.download = r.name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 4e3);
      pg.textContent = `Lastet ned: ${r.name}`;
      D._kpLast = r;
    } catch (e) {
      pg.className = "prog err";
      pg.textContent = "Klarte ikke å lage kartet: " + e.message;
    }
    w._busy = !1;
  };
}
document.addEventListener("click", (e) => e.target.closest && e.target.closest("[data-kart]") && openKP());


// ===== Eksisterende bolig: lenker til byggesaksarkiv / eldre tegninger =====
const BSAK = {
  3907: { u: "https://www.sandefjord.kommune.no/engasjer-deg/politikk-og-innsyn/sok-etter-saker-og-dokumenter/#/?Datasource=9bb75e38-95d6-447c-9079-2b842a40a46a&Sakstype=at-9bb75e38__95d6__447c__9079__2b842a40a46a-BS%21uwUEuz&Sakstype=at-9bb75e38__95d6__447c__9079__2b842a40a46a-BST%21OvQ1mA&Sakstype=at-9bb75e38__95d6__447c__9079__2b842a40a46a-DS%21Pe7FaL", q: 1, h: "Åpner søk på adressen. Eldre saker: velg datakilde «Sandefjord 2001–2016», «Andebu» eller «Stokke» til venstre." },
  301: { u: "https://www.oslo.kommune.no/plan-bygg-og-eiendom/kart-og-eiendomsinformasjon/tegninger-og-ferdigattester/", h: "Gå til Saksinnsyn og se fanen «Byggesaker»." },
  3201: { u: "https://www.baerum.kommune.no/tjenester/plan-bygg-og-geodata/innsyn-i-sak/", h: "Byggesaker fra 1913 ligger i docTorg, nyere i Innsyn+." },
  3203: { u: "https://www.asker.kommune.no/om-asker-kommune/innsyn/historisk-plan-og-byggesak/", h: "Historiske saker ligger i docTorg (innlogging med ID-porten)." },
  4601: { u: "https://www.bergen.kommune.no/innbyggerhjelpen/planer-bygg-og-eiendom/bygging/byggesak/saksinnsyn", h: "Saker etter 2005 i Saksinnsyn, eldre via Min side eller kartbutikk." },
};
function bsakHTML() {
  const b = (D.F && D.F.bygg ? D.F.bygg : []).filter((e) => e.on);
  if (!b.length) return "";
  const p = D.p, kn = (p.kommunenavn || "").toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase()), gb = `${p.gnr}/${p.bnr}${p.fnr ? "/" + p.fnr : ""}`,
    k = BSAK[+p.knr],
    gq = encodeURIComponent(`${kn} kommune byggesaksarkiv innsyn byggesak tegninger`),
    ad = (p.adresse || "").split(",")[0].trim(),
    ku = k ? k.u + (k.q && ad ? "&searchTerm=" + encodeURIComponent(ad).replace(/%20/g, "+") : "") : `https://www.google.com/search?q=${gq}`,
    A = (u, t, s) => `<a href="${esc(u)}" target="_blank" rel="noopener" style="display:block;padding:9px 12px;border:1px solid var(--line,#ddd);border-radius:8px;text-decoration:none;color:inherit;margin-top:6px"><b style="display:block;font-size:14px">${t} ↗</b><span style="font-size:12.5px;color:var(--muted)">${s}</span></a>`,
    a = b.reduce((s, e) => s + e.area, 0);
  return `<div class="bsak noprint" style="margin:18px 0 6px"><h3 class="dlh" style="margin-bottom:4px">Eksisterende bygg på tomta</h3>
    <p style="font-size:13px;color:var(--muted);margin:0 0 4px">${b.length} bygg, ca. ${fmt(a)} m² fotavtrykk. Godkjente tegninger, søknader og ferdigattest finner du i kommunens byggesaksarkiv. Søk på gnr/bnr <b>${esc(gb)}</b> <button class="ib" id="bsakCopy" style="margin-left:4px">Kopier gnr/bnr</button></p>
    ${A(ku, k ? `Byggesaksarkiv – ${esc(kn)} kommune` : `Finn byggesaksarkivet i ${esc(kn || "kommunen")}`, k ? esc(k.h) : "Søk etter kommunens innsynsløsning for byggesaker, og søk der på gnr/bnr.")}
    ${A(`https://seeiendom.kartverket.no/eiendom/${p.knr}/${p.gnr}/${p.bnr}/${p.fnr || 0}/0`, "Se eiendom – Kartverket", "Bygningsdata fra matrikkelen: bygningstype, byggeår, bruksareal og tinglyste dokumenter.")}
    ${A("https://www.infoland.no/", "Bestill byggesaksdokumenter – Infoland", "Kjøp komplett byggesak eller bygningstegninger hvis kommunen ikke har dem på nett.")}
    <p style="font-size:12px;color:var(--muted);margin:6px 0 0">Finner du ikke tegningene: send en innsynsbegjæring til kommunens postmottak med gnr/bnr. Eldre saker er ofte ikke skannet.</p></div>`;
}
document.addEventListener("click", (e) => {
  const t = e.target.closest && e.target.closest("#bsakCopy");
  if (!t) return;
  const p = D.p, v = `${p.gnr}/${p.bnr}${p.fnr ? "/" + p.fnr : ""}`;
  (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => (t.textContent = "Kopiert ✓"), () => (t.textContent = v));
  setTimeout(() => (t.textContent = "Kopier gnr/bnr"), 2500);
});


// ===== Archicad-tillegg (Tapir-skript) =====
const AC_PLUGIN = "archicad/Mulighetsstudie-Archicad-tillegg.zip";
function openACGuide() {
  xpEnsureCSS();
  let w = $("#acw");
  if (!w) {
    w = document.createElement("div");
    w.id = "acw";
    w.className = "xpw";
    document.body.appendChild(w);
    w.addEventListener("click", (e) => e.target === w && (w.hidden = !0));
  }
  w.innerHTML = `<div class="xpd" role="dialog" aria-label="Archicad-tillegg"><h3>Archicad-tillegg</h3><p class="sub">Henter kartpakken fra Mulighetsstudie rett inn i Archicad 25 til 30 (også 28 og 30), med terreng, solide veier og innkjøringer, bygg med tak, trær som Archicad-objekter, tomt, tomter, koter og kart i riktig posisjon, hver ting på sitt eget «MS»-lag så du kan skru av og på.</p>
  <ol style="margin:0 0 0 18px;padding:0;font-size:14px;line-height:1.55">
    <li style="margin-bottom:8px"><b>Installer Tapir</b> (gratis, én gang). <a href="https://github.com/ENZYME-APD/tapir-archicad-automation/releases/latest" target="_blank" rel="noopener">Last ned Tapir Installer</a>, kjør den, og den legger seg inn i alle Archicad-versjonene dine.</li>
    <li style="margin-bottom:8px"><b>Installer Mulighetsstudie-skriptet.</b> <a href="${AC_PLUGIN}" download>Last ned Archicad-tillegget</a>, pakk ut og dobbeltklikk <i>Installer (Windows).bat</i> eller <i>Installer (Mac).command</i>.<br><span class="note2">Hele kontoret med automatiske oppdateringer: i Tapir Palette → Script Manager → Add scripts → A GitHub repository: <code>Made-Simple-And-Fresh</code> / <code>mulighetsstudie</code> / mappe <code>archicad/tapir</code>.</span></li>
    <li style="margin-bottom:8px"><b>Last ned kartpakken</b> her i appen: Prosjektmappe (med 3D-modell) eller 3D-modell.</li>
    <li><b>Importer i Archicad:</b> Tapir Palette → <i>Mulighetsstudie - importer kartpakke</i> → velg zip-filen eller mappen → Importer.</li>
  </ol>
  <div class="ft"><span class="sp"></span><a class="btn" href="${AC_PLUGIN}" download>Last ned tillegget</a><button class="btn dark" id="acX">Lukk</button></div></div>`;
  w.hidden = !1;
  $("#acX").onclick = () => (w.hidden = !0);
}
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("[data-acguide]");
  a && (e.preventDefault(), openACGuide());
});
// ===== Prosjektmappe: alt samlet i én mappe som heter det samme som adressen =====
const PM_TC = (s) => String(s || "").toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
function pmName() {
  const p = D.p, a = (p.adresse || "").trim(), k = PM_TC(p.kommunenavn);
  let n = a ? a.replace(/,\s*(\d{4})\s+(.+)$/, (m, z, by) => `, ${z} ${PM_TC(by)}`) : `${k ? k + " " : ""}gnr ${p.gnr}-${p.bnr}${p.fnr ? "-" + p.fnr : ""}`;
  return n.replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim().slice(0, 120);
}
function pmOpt() {
  return (D.pmO = D.pmO || { kart: [500, 1000, 2000], foto: !0, x3d: !0, pre: "archicad", study: !0 });
}
// lite IndexedDB-lager for mappen brukeren valgte sist
const pmIDB = (mode, fn) =>
  new Promise((ok, no) => {
    const r = indexedDB.open("mulighetsstudie", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction("kv", mode), q = fn(tx.objectStore("kv"));
      tx.oncomplete = () => ok(q && q.result);
      tx.onerror = () => no(tx.error);
    };
  });
const pmGetDir = () => pmIDB("readonly", (s) => s.get("dir")).catch(() => null);
const pmSetDir = (h) => pmIDB("readwrite", (s) => s.put(h, "dir")).catch(() => null);
const pmCanDir = () => "function" == typeof window.showDirectoryPicker && window.self === window.top;
async function pmPickDir(force) {
  let h = force ? null : await pmGetDir();
  if (h) {
    try {
      let q = await h.queryPermission({ mode: "readwrite" });
      "granted" !== q && (q = await h.requestPermission({ mode: "readwrite" }));
      "granted" !== q && (h = null);
    } catch (e) {
      h = null;
    }
  }
  if (!h) {
    h = await window.showDirectoryPicker({ id: "mulighetsstudie", mode: "readwrite", startIn: "documents" });
    await pmSetDir(h);
  }
  return h;
}
async function pmWrite(root, files, prog) {
  const cache = new Map();
  const dirOf = async (parts) => {
    let h = root, key = "";
    for (const p of parts) {
      key += "/" + p;
      if (!cache.has(key)) cache.set(key, await h.getDirectoryHandle(p, { create: !0 }));
      h = cache.get(key);
    }
    return h;
  };
  let i = 0;
  for (const f of files) {
    const parts = f.name.split("/"), fn = parts.pop(), d = await dirOf(parts), fh = await d.getFileHandle(fn, { create: !0 }), w = await fh.createWritable();
    await w.write("string" == typeof f.data ? new Blob([f.data], { type: "text/plain" }) : f.data instanceof Blob ? f.data : new Blob([f.data]));
    await w.close();
    prog && prog(`Lagrer filer … ${++i} av ${files.length}`);
  }
}
const pmBytes = async (b) => (b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : b);
// SVG → JPEG (for sammendraget)
async function pmRaster(svg, W, H) {
  const s = svg.replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" `),
    u = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" }));
  try {
    const im = await loadImg(u), c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const x = c.getContext("2d");
    x.fillStyle = "#fbfaf7";
    x.fillRect(0, 0, W, H);
    x.drawImage(im, 0, 0, W, H);
    return { canvas: c, jpg: await xpBlob(c, "image/jpeg", 0.9), png: await xpBlob(c, "image/png") };
  } finally {
    URL.revokeObjectURL(u);
  }
}
// ett-sides sammendrag (A4 stående) med tomteplan, nøkkeltall og tomteliste
async function pmSummary() {
  const W = 210, H = 297, M = 16, pt = (v) => (v * 72) / 25.4, C = [], p = D.p, P = D.params,
    col = (hex) => {
      const n = parseInt(hex.slice(1), 16);
      return `${((n >> 16) / 255).toFixed(3)} ${(((n >> 8) & 255) / 255).toFixed(3)} ${((n & 255) / 255).toFixed(3)}`;
    },
    text = (s, x, y, size, bold, color) => C.push("BT", `/${bold ? "F2" : "F1"} ${size} Tf`, `${col(color || "#16181a")} rg`, `${pt(x).toFixed(2)} ${pt(H - y).toFixed(2)} Td`, `${kpStr(s)} Tj`, "ET"),
    wrap = (s, size, wmm) => {
      const max = Math.max(10, Math.floor(pt(wmm) / (0.5 * size))), out = [];
      let line = "";
      String(s).split(/\s+/).forEach((w) => ((line + " " + w).trim().length > max ? (out.push(line), (line = w)) : (line = (line + " " + w).trim())));
      line && out.push(line);
      return out;
    },
    rule = (y, c) => C.push(`${col(c || "#d2cfc8")} RG`, "0.5 w", `${pt(M).toFixed(2)} ${pt(H - y).toFixed(2)} m ${pt(W - M).toFixed(2)} ${pt(H - y).toFixed(2)} l S`);
  let y = M + 6;
  text("MULIGHETSSTUDIE", M, y, 8, !0, "#6d6f72");
  text("VÅRDAL ARKITEKTER", W - M - 40, y, 8, !0, "#2e4a40");
  y += 9;
  text(pmName(), M, y, 17, !0);
  y += 6;
  text(`${PM_TC(p.kommunenavn)} kommune · gnr. ${p.gnr} bnr. ${p.bnr}${p.fnr ? " fnr. " + p.fnr : ""} · laget ${new Date().toLocaleDateString("no-NO")}`, M, y, 9, !1, "#4a4d50");
  y += 5;
  rule(y);
  // tomteplan
  const iw = W - 2 * M, ih = 92;
  let img = null;
  try {
    const r = await pmRaster(tfThumb({ lots: (D.lots || []).filter(Boolean) }), 1600, Math.round((1600 * ih) / iw));
    img = { w: r.canvas.width, h: r.canvas.height, data: r.jpg };
    C.push("q", `${pt(iw).toFixed(2)} 0 0 ${pt(ih).toFixed(2)} ${pt(M).toFixed(2)} ${pt(H - y - 3 - ih).toFixed(2)} cm`, "/Im1 Do", "Q");
  } catch (e) {}
  y += ih + 9;
  // konklusjon
  const v = D.verdict || {};
  v.title && (text(v.title, M, y, 11.5, !0, "lvl" in v && "bad" === v.lvl ? "#b5362c" : "#2e4a40"), (y += 5));
  v.txt && wrap(v.txt, 8.5, iw).slice(0, 4).forEach((l) => (text(l, M, y, 8.5, !1, "#3b3d40"), (y += 4)));
  y += 3;
  // nøkkeltall i to kolonner
  const rd = adkomst(), hz = [...new Set(D.F.nve.filter((e) => 0 === e.dist).map((e) => ("flom" === e.kind ? "flom" : "kvikk" === e.kind ? "kvikkleire" : "skred")))],
    st = D.lots ? tfStats() : null,
    facts = [
      ["Tomteareal", fmt(D.area) + " m²"],
      ["Formål", D.main ? D.main.name : "Ukjent"],
      ["Maks bebygd areal", fmt(D.maxBYA) + " m²" + (P.byaM2 ? "" : ` (${fmt(P.bya)} % BYA)`)],
      ["Maks høyde", `gesims ${fm1(P.gesims)} m / møne ${fm1(P.mone)} m`],
      ["Byggbart areal", fmt(D.bygA) + " m²"],
      ["Antall tomter", `inntil ${tfLimit()}${tfMax() > tfLimit() ? ` (${tfMax()} med ny plan)` : ""}`],
      ["Vei", rd ? `${rd.name || roadRef(rd)}, ${(VEGKAT[rd.cat] || "vei").toLowerCase()}` : "Ingen funnet"],
      ["Faresoner", hz.length ? hz.join(", ") + " på tomten" : "Ingen på tomten"],
    ];
  st && facts.push(["Forslaget", `${st.lots} tomter · ${st.units} boenheter · ${fmt(st.bra)} m² BRA`], ["Status", st.bad ? `${st.bad} avvik` : st.warn ? `${st.warn} punkter å sjekke` : "Ingen avvik"]);
  const cw = iw / 2;
  facts.forEach((f, i) => {
    const cx = M + (i % 2) * cw, cy = y + Math.floor(i / 2) * 10;
    text(f[0].toUpperCase(), cx, cy, 6.5, !0, "#6d6f72");
    text(String(f[1]).slice(0, 52), cx, cy + 4.2, 9.5, !0);
  });
  y += Math.ceil(facts.length / 2) * 10 + 3;
  // tomteliste
  const L = (D.lots || []).filter(Boolean);
  if (L.length) {
    rule(y - 1);
    y += 4;
    const cols = [[M, "Tomt"], [M + 22, "Areal"], [M + 44, "Byggbart"], [M + 68, "Bolig"], [M + 118, "Mot vei"], [M + 140, "Status"]];
    cols.forEach((c) => text(c[1].toUpperCase(), c[0], y, 6.5, !0, "#6d6f72"));
    y += 4.5;
    for (const l of L) {
      if (y > H - 24) {
        text(`… og ${L.length - L.indexOf(l)} tomter til (se Tomter.csv)`, M, y, 8, !1, "#6d6f72");
        y += 4.5;
        break;
      }
      const bad = (l.checks || []).filter((c) => "bad" === c[0]).length, warn = (l.checks || []).filter((c) => "warn" === c[0]).length;
      text(l.name + (l.main ? " (hovedteig)" : l.lek ? " (lek)" : ""), cols[0][0], y, 8.5, !0, l.col);
      text(fmt(l.area) + " m²", cols[1][0], y, 8.5);
      text(fmt(l.bygA) + " m²", cols[2][0], y, 8.5);
      text(l.keepExist ? "Eksisterende" : l.prop ? `${fmt(l.prop.w, 1)} × ${fmt(l.prop.d, 1)} m, ${fmt(l.prop.area * (l.prop.etg || 1))} m² BRA` : "–", cols[3][0], y, 8.5);
      text(isFinite(l.front) && l.rdOk ? fmt(l.front) + " m" : l.rdOk ? "ja" : "nei", cols[4][0], y, 8.5);
      text(bad ? bad + " avvik" : warn ? warn + " å sjekke" : "OK", cols[5][0], y, 8.5, !0, bad ? "#b5362c" : warn ? "#8a5a12" : "#2f7a4f");
      y += 4.6;
    }
  }
  rule(H - 16);
  wrap("Laget fra offentlige data (Kartverket, DiBK, NVE, NVDB, hoydedata.no). Erstatter ikke planbestemmelser, innmåling eller forhåndskonferanse med kommunen.", 7, iw).forEach((l, i) => text(l, M, H - 11.5 + i * 3.4, 7, !1, "#6d6f72"));
  return kpPDF(W, H, C.join("\n"), img);
}
function pmCSV() {
  const L = (D.lots || []).filter(Boolean), q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Tomt", "Areal m2", "I byggeformal m2", "Maks BYA m2", "Byggbart m2", "Bolig", "BYA bolig m2", "BRA m2", "Mot vei m", "Hjornetomt", "Avvik", "Merknader"]];
  L.forEach((l) =>
    rows.push([l.name, Math.round(l.area), Math.round(l.fA || 0), Math.round(l.maxBYA || 0), Math.round(l.bygA || 0), l.keepExist ? "Eksisterende" : l.prop ? `${fmt(l.prop.w, 1)}x${fmt(l.prop.d, 1)} m` : "", l.prop ? Math.round(l.prop.area) : "", l.prop ? Math.round(l.prop.area * (l.prop.etg || 1)) : "", isFinite(l.front) ? Math.round(l.front) : "", l.corner ? "ja" : "", (l.checks || []).filter((c) => "bad" === c[0]).length, (l.checks || []).map((c) => c[1]).join("; ")]),
  );
  return "\ufeff" + rows.map((r) => r.map(q).join(";")).join("\r\n") + "\r\n";
}
function pmGeoJSON() {
  const F = [{ type: "Feature", properties: { type: "eiendom", gnr: D.p.gnr, bnr: D.p.bnr, areal: Math.round(D.area) }, geometry: D.plot.geometry || D.plot }];
  D.byg && F.push({ type: "Feature", properties: { type: "byggbart", areal: Math.round(D.bygA) }, geometry: D.byg.geometry || D.byg });
  (D.lots || []).filter(Boolean).forEach((l) => {
    F.push({ type: "Feature", properties: { type: "tomt", navn: l.name, areal: Math.round(l.area), byggbart: Math.round(l.bygA || 0) }, geometry: l.g.geometry || l.g });
    l.prop && F.push({ type: "Feature", properties: { type: "bolig", tomt: l.name, bya: Math.round(l.prop.area), etasjer: l.prop.etg || 1 }, geometry: { type: "Polygon", coordinates: [l.prop.rc.map(LL).concat([LL(l.prop.rc[0])])] } });
  });
  roadPoly() && F.push({ type: "Feature", properties: { type: "felles vei" }, geometry: roadPoly().geometry || roadPoly() });
  return JSON.stringify({ type: "FeatureCollection", name: pmName(), crs: { type: "name", properties: { name: "urn:ogc:def:crs:OGC:1.3:CRS84" } }, features: F });
}
const pmURL = (u) => `[InternetShortcut]\r\nURL=${u}\r\n`;
function pmLinks() {
  const p = D.p, kn = PM_TC(p.kommunenavn), k = BSAK[+p.knr], ad = (p.adresse || "").split(",")[0].trim(),
    arkiv = k ? k.u + (k.q && ad ? "&searchTerm=" + encodeURIComponent(ad).replace(/%20/g, "+") : "") : `https://www.google.com/search?q=${encodeURIComponent(kn + " kommune byggesaksarkiv innsyn byggesak tegninger")}`,
    seeiendom = `https://seeiendom.kartverket.no/eiendom/${p.knr}/${p.gnr}/${p.bnr}/${p.fnr || 0}/0`,
    norgeskart = `https://norgeskart.no/#!?project=norgeskart&layers=1002&zoom=17&lat=${Math.round(O[1])}&lon=${Math.round(O[0])}`,
    studie = location.href.split("#")[0] + "#t" + p.knr + "-" + p.gnr + "-" + p.bnr + (p.fnr ? "-" + p.fnr : "");
  return { arkiv, arkivT: k ? `Byggesaksarkiv – ${kn} kommune` : `Finn byggesaksarkivet i ${kn || "kommunen"}`, arkivH: k ? k.h : "Søk etter kommunens innsyn for byggesaker og søk på gnr/bnr.", seeiendom, norgeskart, studie, infoland: "https://www.infoland.no/" };
}
function pmLinksHTML(lk, exist) {
  const a = (u, t, s) => `<li><a href="${esc(u)}">${esc(t)}</a><br><small>${esc(s)}</small></li>`;
  return `<!DOCTYPE html><html lang="no"><head><meta charset="utf-8"><title>Lenker – ${esc(pmName())}</title><style>body{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px;color:#16181a}li{margin:12px 0}small{color:#6d6f72}a{color:#2e4a40;font-weight:600}</style></head><body><h1 style="font-size:22px">${esc(pmName())}</h1><p>Gnr/bnr ${D.p.gnr}/${D.p.bnr}${D.p.fnr ? "/" + D.p.fnr : ""}</p><ul>
  ${a(lk.studie, "Åpne mulighetsstudien igjen", "Samme tomt i Mulighetsstudie-appen")}
  ${exist ? a(lk.arkiv, lk.arkivT, lk.arkivH + " Godkjente tegninger, søknader og ferdigattest.") : ""}
  ${a(lk.seeiendom, "Se eiendom – Kartverket", "Bygningsdata: byggeår, bruksareal og tinglyste dokumenter")}
  ${a(lk.norgeskart, "Norgeskart", "Kart og flyfoto")}
  ${exist ? a(lk.infoland, "Infoland", "Kjøp komplett byggesak eller tegninger") : ""}
  </ul></body></html>`;
}
function pmReadme(list, o) {
  const p = D.p;
  return [
    `Prosjektmappe: ${pmName()}`,
    `${PM_TC(p.kommunenavn)} kommune, gnr ${p.gnr} bnr ${p.bnr}${p.fnr ? " fnr " + p.fnr : ""}`,
    `Laget ${new Date().toLocaleString("no-NO")} med Vårdal Arkitekter – Mulighetsstudie`,
    "",
    "Innhold:",
    ...list.map((n) => "  " + n),
    "",
    "Kartene er i riktig målestokk når de skrives ut i 100 % (ikke «tilpass siden»).",
    ...(o.x3d ? ["3D-modellen har egen LES MEG i 03 3D-modell med import til Archicad."] : []),
    "Tallene er beregnet fra offentlige data og erstatter ikke planbestemmelser, innmåling eller forhåndskonferanse.",
  ].join("\r\n");
}
async function pmBuild(o, prog) {
  const P = (t) => prog && prog(t), files = [], root = pmName() + "/", exist = D.F.bygg.some((b) => b.on), study = o.study && !!(D.lots || D.prop);
  // 01 Kart
  for (const sc of o.kart) {
    P(`Lager kart 1:${sc} …`);
    const r = await kpBuild({ ...kpOpt(), scale: sc, bg: "fkb", study });
    files.push({ name: root + `01 Kart/Kart 1-${sc}.pdf`, data: await pmBytes(r.blob) });
  }
  if (o.foto) {
    P("Lager flyfotokart 1:1000 …");
    const r = await kpBuild({ ...kpOpt(), scale: 1000, bg: "foto", study });
    files.push({ name: root + "01 Kart/Flyfoto 1-1000.pdf", data: await pmBytes(r.blob) });
  }
  // 02 Mulighetsstudie
  P("Skriver sammendrag …");
  files.push({ name: root + "02 Mulighetsstudie/Sammendrag.pdf", data: await pmBytes(await pmSummary()) });
  if (D.lots) {
    files.push({ name: root + "02 Mulighetsstudie/Tomter.csv", data: pmCSV() });
    try {
      const r = await pmRaster(tfThumb({ lots: D.lots.filter(Boolean) }), 2400, 1600);
      files.push({ name: root + "02 Mulighetsstudie/Tomteplan.png", data: r.png });
    } catch (e) {}
  }
  files.push({ name: root + "02 Mulighetsstudie/Tomt og forslag.geojson", data: pmGeoJSON() });
  // 03 3D-modell
  if (o.x3d) {
    const r = await xpBuild({ ...xpOpt(), pre: o.pre, study, raw: !0 }, (t) => P("3D-modell: " + t.toLowerCase()));
    r.files.forEach((f) => files.push({ name: root + "03 3D-modell/" + f.name.slice(r.base.length), data: f.data }));
  }
  // 04 Eksisterende bygg + lenker
  const lk = pmLinks();
  if (exist) {
    files.push({ name: root + "04 Eksisterende bygg/Byggesaksarkiv.url", data: pmURL(lk.arkiv) });
    files.push({ name: root + "04 Eksisterende bygg/Se eiendom (Kartverket).url", data: pmURL(lk.seeiendom) });
    files.push({ name: root + "04 Eksisterende bygg/Bestill tegninger (Infoland).url", data: pmURL(lk.infoland) });
  }
  files.push({ name: root + "Lenker.html", data: pmLinksHTML(lk, exist) });
  files.push({ name: root + "LES MEG.txt", data: pmReadme(files.map((f) => f.name.slice(root.length)), o) });
  return { files, root };
}
function pmCSS() {
  if ($("#pmcss")) return;
  const st = document.createElement("style");
  st.id = "pmcss";
  st.textContent =
    ".pmtree{font-size:13px;background:#faf9f6;border:1px solid var(--line);border-radius:10px;padding:10px 12px;line-height:1.7}.pmtree b{font-weight:600}.pmtree div{padding-left:16px;color:#3b3d40}.pmtree div small{color:var(--muted)}.pmok{background:#eef5f0;border:1px solid #d6e3d6;border-radius:10px;padding:10px 12px;font-size:13.5px;margin-top:10px}" +
    ".acts{margin-top:14px;display:flex;flex-direction:column;gap:8px}.acts .btn.pm{display:flex;align-items:center;justify-content:center;gap:8px;padding:11px 14px;font-size:15px;font-weight:600}.acts .row2{display:flex;flex-wrap:wrap;gap:6px}.acts .row2 button{flex:1 1 30%;border:1px solid var(--line2);background:#fff;border-radius:8px;padding:6px 10px;font-size:13px;color:var(--ink);white-space:nowrap}.acts .row2 button:hover{border-color:var(--ink)}" +
    ".tfq{display:grid;grid-template-columns:1fr;gap:1px;background:var(--line);border:1px solid var(--line);border-radius:10px;overflow:hidden;margin:4px 0 8px}.tfq div{display:flex;justify-content:space-between;gap:10px;background:#fff;padding:7px 10px;font-size:12.5px}.tfq span{color:var(--muted)}.tfq b{font-weight:600;text-align:right}.tfq small{color:var(--muted);font-weight:400}";
  document.head.appendChild(st);
}
function openPM() {
  if (!D || !D.plot) return;
  pmCSS();
  xpEnsureCSS();
  const o = pmOpt(), has = !!(D.lots || D.prop), exist = D.F.bygg.some((b) => b.on), dirOK = pmCanDir();
  let w = $("#pmw");
  if (!w) {
    w = document.createElement("div");
    w.id = "pmw";
    w.className = "xpw";
    document.body.appendChild(w);
    w.addEventListener("click", (e) => e.target === w && !w._busy && (w.hidden = !0));
  }
  const ck = (id, on, t) => `<label class="ck"><input type="checkbox" id="${id}" ${on ? "checked" : ""}> ${t}</label>`,
    tree = () => `<div class="pmtree"><b>📁 ${esc(pmName())}</b>
      ${o.kart.length || o.foto ? `<div>📁 01 Kart <small>${[...o.kart.map((s) => "1:" + s), o.foto ? "flyfoto" : ""].filter(Boolean).join(", ")}</small></div>` : ""}
      <div>📁 02 Mulighetsstudie <small>sammendrag (PDF)${D.lots ? ", tomteliste, tomteplan" : ""}, GeoJSON</small></div>
      ${o.x3d ? `<div>📁 03 3D-modell <small>${esc(XP_PRE[o.pre].t)}: ${esc(XP_PRE[o.pre].s)} + kartpakke for Archicad-tillegget</small></div>` : ""}
      ${exist ? `<div>📁 04 Eksisterende bygg <small>lenker til byggesaksarkiv og tegninger</small></div>` : ""}
      <div>📄 Lenker.html, LES MEG.txt</div></div>`;
  w.innerHTML = `<div class="xpd" role="dialog" aria-label="Last ned prosjektmappe"><h3>Last ned prosjektmappe</h3><p class="sub">Alt du trenger for tomta, samlet i én mappe som heter det samme som adressen.</p>
  <div class="row" id="pmTree">${tree()}</div>
  <div class="row"><span class="lb">Kart (PDF)</span><div class="cks">${[500, 1000, 2000].map((s) => ck("pmK" + s, o.kart.includes(s), "1:" + s)).join("")}${ck("pmF", o.foto, "Flyfoto 1:1000")}</div></div>
  <div class="row"><span class="lb">3D-modell</span><div class="cks">${ck("pm3", o.x3d, "Ta med")}</div><div class="seg" id="pmPre" style="margin-top:8px">${Object.entries(XP_PRE).map(([k, p]) => `<button data-v="${k}" class="${o.pre === k ? "on" : ""}">${p.t}</button>`).join("")}</div></div>
  ${has ? `<div class="row"><span class="lb">Mulighetsstudien</span><div class="cks">${ck("pmS", o.study, "Vis tomter og hus i kart og 3D")}</div></div>` : ""}
  <div class="row acrow"><span class="lb">Archicad 28 og 30</span><div class="note2" style="margin:0">Med 3D-modell får mappen en kartpakke som <b>Archicad-tillegget</b> henter rett inn: terreng som mesh, solide veier og innkjøringer, bygg med tak, husforslag, trær som Archicad-objekter, tomt, tomter, koter og kart, hver ting på sitt eget lag. <a href="${AC_PLUGIN}" download>Last ned Archicad-tillegget</a> (én gang) · <a href="#" data-acguide>Slik installerer du</a></div></div>
  <div class="row note2" id="pmWhere">${dirOK ? "Første gang velger du hvor mappen skal ligge (f.eks. Dokumenter/Mulighetsstudier). Neste gang lagres den samme sted automatisk." : "Nettleseren lar ikke appen lage mapper direkte. Du får en .zip med hele mappen. Pakk den ut der du vil ha den."}</div>
  <div class="ft"><span class="prog" id="pmPg"></span><span class="sp"></span>${dirOK ? `<button class="btn" id="pmCh" title="Velg en annen mappe">Bytt sted</button><button class="btn" id="pmZ" title="Hele mappen som én .zip-fil">Last ned .zip</button>` : ""}<button class="btn" id="pmX">Avbryt</button><button class="btn dark" id="pmGo">${dirOK ? "Lagre mappe" : "Last ned .zip"}</button></div><div id="pmRes"></div></div>`;
  w.hidden = !1;
  const re = () => ($("#pmTree").innerHTML = tree());
  [500, 1000, 2000].forEach((s) => ($("#pmK" + s).onchange = (e) => ((o.kart = [500, 1000, 2000].filter((x) => (x === s ? e.target.checked : o.kart.includes(x)))), re())));
  $("#pmF").onchange = (e) => ((o.foto = e.target.checked), re());
  $("#pm3").onchange = (e) => ((o.x3d = e.target.checked), re());
  $("#pmS") && ($("#pmS").onchange = (e) => (o.study = e.target.checked));
  w.querySelectorAll("#pmPre button").forEach((b) => (b.onclick = () => (w.querySelectorAll("#pmPre button").forEach((x) => x.classList.toggle("on", x === b)), (o.pre = b.dataset.v), re())));
  $("#pmX").onclick = () => !w._busy && (w.hidden = !0);
  const go = async (force, zipOnly) => {
    if (w._busy) return;
    w._busy = !0;
    const pg = $("#pmPg"), btn = $("#pmGo");
    btn.disabled = !0;
    pg.className = "prog";
    $("#pmRes").innerHTML = "";
    let dir = null;
    try {
      if (dirOK && !zipOnly) {
        try {
          dir = await pmPickDir(force);
        } catch (e) {
          if ("AbortError" === e.name) throw e;
          dir = null; // f.eks. blokkert i innebygd visning: bruk zip
        }
      }
      const r = await pmBuild(o, (t) => (pg.textContent = t));
      if (dir) {
        await pmWrite(dir, r.files, (t) => (pg.textContent = t));
        pg.textContent = "";
        $("#pmRes").innerHTML = `<div class="pmok">✓ Lagret ${r.files.length} filer i <b>${esc(dir.name)}/${esc(pmName())}</b></div>`;
      } else {
        pg.textContent = "Pakker zip …";
        const z = await xpZip(r.files), a = document.createElement("a");
        a.href = URL.createObjectURL(z);
        a.download = pmName() + ".zip";
        document.body.appendChild(a);
        a.click();
        setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 4e3);
        pg.textContent = "";
        $("#pmRes").innerHTML = `<div class="pmok">✓ Lastet ned <b>${esc(pmName())}.zip</b> (${(z.size / 1048576).toFixed(1)} MB) med ${r.files.length} filer. Pakk ut der du vil ha mappen.</div>`;
      }
    } catch (e) {
      pg.className = "prog" + ("AbortError" === e.name ? "" : " err");
      pg.textContent = "AbortError" === e.name ? "Ingen mappe valgt." : "Klarte ikke å lage mappen: " + e.message;
    }
    btn.disabled = !1;
    w._busy = !1;
  };
  $("#pmGo").onclick = () => go(!1);
  $("#pmCh") && ($("#pmCh").onclick = () => go(!0));
  $("#pmZ") && ($("#pmZ").onclick = () => go(!1, !0));
}
document.addEventListener("click", (e) => e.target.closest && e.target.closest("[data-pm]") && openPM());
"loading" !== document.readyState ? pmCSS() : document.addEventListener("DOMContentLoaded", pmCSS);

let R3 = null;
function init3D() {
  const e = $("#three");
  if (!window.THREE) return void ($("#cap3d").textContent = "3D kunne ikke lastes.");
  R3 && (R3.stop(), (R3 = null));
  const t = D.T,
    n = e.clientWidth || 900,
    r = e.clientHeight || 620,
    a = new THREE.WebGLRenderer({ canvas: e, antialias: !0, alpha: !0, preserveDrawingBuffer: !0 });
  (a.setClearColor(0, 0), a.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)), a.setSize(n, r, !1), (a.shadowMap.enabled = !0), (a.shadowMap.type = THREE.PCFSoftShadowMap));
  const s = new THREE.Scene(),
    o = new THREE.PerspectiveCamera(40, n / r, 0.5, 5e3);
  s.add(new THREE.HemisphereLight(16777215, 12103064, 0.75));
  const i = new THREE.DirectionalLight(16774112, 0.75);
  (i.position.set(-80, 120, -60),
    (i.castShadow = !0),
    i.shadow.mapSize.set(2048, 2048),
    (i.shadow.bias = -0.0004),
    (i.shadow.normalBias = 0.04),
    Object.assign(i.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 1, far: 700 }),
    s.add(i));
  const l = (e, t, n) => new THREE.Vector3(e, n, -t),
    d = t ? plotZ().min : 0,
    m = (e, n) => (t ? zAt(e, n) : 0) - d,
    ext = texExt();
  // --- terreng med UV-koordinater for drapering
  let terr = null,
    vcMat = null;
  if (t) {
    const e = Math.max(1, Math.ceil(Math.max(t.W, t.H) / 260)),
      n = Math.floor((t.W - 1) / e) + 1,
      r = Math.floor((t.H - 1) / e) + 1,
      a = new Float32Array(n * r * 3),
      o = new Float32Array(n * r * 3),
      uv = new Float32Array(n * r * 2),
      i = new THREE.Color(12042906),
      l = new THREE.Color(14998986),
      m = new THREE.Color(12572386);
    for (let s = 0; s < r; s++)
      for (let r = 0; r < n; r++) {
        const c = s * n + r,
          p = t.x0 + (r * e + 0.5) * t.res,
          g = t.y1 - (s * e + 0.5) * t.res,
          f = t.z[Math.min(t.H - 1, s * e) * t.W + Math.min(t.W - 1, r * e)];
        ((a[3 * c] = p), (a[3 * c + 1] = f - d), (a[3 * c + 2] = -g));
        ((uv[2 * c] = (p - ext.x0) / ext.w), (uv[2 * c + 1] = 1 - (ext.y1 - g) / ext.h));
        const u = Math.max(0, Math.min(1, (f - t.zmin) / Math.max(10, t.zmax - t.zmin))),
          h = f <= 0.15 ? m : i.clone().lerp(l, 0.7 * u);
        ((o[3 * c] = h.r), (o[3 * c + 1] = h.g), (o[3 * c + 2] = h.b));
      }
    const c = [];
    for (let e = 0; e < r - 1; e++)
      for (let t = 0; t < n - 1; t++) {
        const r = e * n + t;
        c.push(r, r + n, r + 1, r + 1, r + n, r + n + 1);
      }
    const p = new THREE.BufferGeometry();
    (p.setAttribute("position", new THREE.BufferAttribute(a, 3)),
      p.setAttribute("color", new THREE.BufferAttribute(o, 3)),
      p.setAttribute("uv", new THREE.BufferAttribute(uv, 2)),
      p.setIndex(c),
      p.computeVertexNormals());
    vcMat = new THREE.MeshLambertMaterial({ vertexColors: !0 });
    terr = new THREE.Mesh(p, vcMat);
    ((terr.receiveShadow = !0), s.add(terr));
    // skjørt rundt terrengkanten så modellen ser ut som en blokk
    const sk = [],
      zb = t.zmin - d - 6,
      edge = [];
    for (let x = 0; x < n; x++) edge.push(x);
    for (let y = 1; y < r; y++) edge.push(y * n + n - 1);
    for (let x = n - 2; x >= 0; x--) edge.push((r - 1) * n + x);
    for (let y = r - 2; y >= 0; y--) edge.push(y * n);
    for (let k = 0; k < edge.length - 1; k++) {
      const A = edge[k], B = edge[k + 1],
        ax = a[3 * A], ay = a[3 * A + 1], az = a[3 * A + 2],
        bx = a[3 * B], by = a[3 * B + 1], bz = a[3 * B + 2];
      sk.push(ax, ay, az, bx, by, bz, bx, zb, bz, ax, ay, az, bx, zb, bz, ax, zb, az);
    }
    const sg = new THREE.BufferGeometry();
    (sg.setAttribute("position", new THREE.Float32BufferAttribute(sk, 3)), sg.computeVertexNormals());
    s.add(new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0xcfc6b4, side: THREE.DoubleSide })));
  } else {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 13489080 }));
    ((e.rotation.x = -Math.PI / 2), (e.receiveShadow = !0), s.add(e));
  }
  // --- tekstur: bakgrunn + byggbart/fradeling
  const NT = 2048,
    comp = document.createElement("canvas");
  ((comp.width = NT), (comp.height = NT));
  const tex = new THREE.CanvasTexture(comp);
  tex.anisotropy = Math.min(8, a.capabilities.getMaxAnisotropy());
  const texMat = new THREE.MeshLambertMaterial({ map: tex });
  let baseC = null,
    want = D.layers.bg3;
  const compose = () => {
    if (!terr || !baseC) return;
    const x = comp.getContext("2d");
    x.clearRect(0, 0, NT, NT);
    baseC ? x.drawImage(baseC, 0, 0, NT, NT) : ((x.fillStyle = "#e8e3d6"), x.fillRect(0, 0, NT, NT));
    drawOverlay(x, NT, ext);
    tex.needsUpdate = !0;
    terr.material = texMat;
  };
  const setBase = (k) => {
    want = k;
    D.layers.bg3 = k;
    syncTools();
    $("#cap3d").dataset.st = "Laster " + { foto: "flyfoto", kart: "kart", plan: "plankart", terreng: "terreng" }[k] + " …";
    cap();
    getTex(k)
      .then((c) => {
        if (want !== k) return;
        baseC = c;
        compose();
        $("#cap3d").dataset.st = "";
        cap();
      })
      .catch((e) => {
        $("#cap3d").dataset.st = "Kunne ikke laste " + k + " – viser terreng";
        cap();
        "terreng" !== k && setBase("terreng");
      });
  };
  // --- linjer drapert på terrenget
  const drape = (e, t, n, r, grp) =>
    P2(e).forEach((e) =>
      e.forEach((e) => {
        const a = [];
        for (let t = 1; t < e.length; t++) {
          const r = e[t - 1], s = e[t], o = Math.max(1, Math.ceil(Math.hypot(s[0] - r[0], s[1] - r[1]) / 1.5));
          for (let e = 0; e < o; e++) {
            const t = e / o, i = r[0] + (s[0] - r[0]) * t, d = r[1] + (s[1] - r[1]) * t;
            a.push(l(i, d, m(i, d) + n));
          }
        }
        a.push(a[0].clone());
        const o = new THREE.BufferGeometry().setFromPoints(a),
          i = r
            ? new THREE.Line(o, new THREE.LineDashedMaterial({ color: t, dashSize: 1.2, gapSize: 0.7 }))
            : new THREE.Line(o, new THREE.LineBasicMaterial({ color: t }));
        (r && i.computeLineDistances(), grp.add(i));
      }),
    );
  add3DBuildings(s, m);
  const dyn = new THREE.Group();
  s.add(dyn);
  const volume = () => {
    if (!D.byg || !t) return;
    const polys = P2(D.byg);
    let zs = [];
    polys.forEach((p) => p[0].forEach((q) => zs.push(m(q[0], q[1]))));
    const zmin = Math.min(...zs) - 0.5,
      zavg = zs.reduce((a, b) => a + b, 0) / zs.length,
      top = zavg + D.params.mone,
      ges = zavg + D.params.gesims;
    polys.forEach((p) => {
      const sh = new THREE.Shape(p[0].slice(0, -1).map((q) => new THREE.Vector2(q[0], q[1])));
      p.slice(1).forEach((h) => sh.holes.push(new THREE.Path(h.slice(0, -1).map((q) => new THREE.Vector2(q[0], q[1])))));
      const g = new THREE.ExtrudeGeometry(sh, { depth: top - zmin, bevelEnabled: !1 });
      (g.rotateX(-Math.PI / 2), g.translate(0, zmin, 0));
      const me = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x2f7a4f, transparent: !0, opacity: 0.16, depthWrite: !1, side: THREE.DoubleSide }));
      dyn.add(me);
      dyn.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: 0x1f6b3f, transparent: !0, opacity: 0.7 })));
      const gl = p[0].map((q) => new THREE.Vector3(q[0], ges, -q[1]));
      dyn.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(gl), new THREE.LineDashedMaterial({ color: 0x1f6b3f, dashSize: 1, gapSize: 0.6 })).computeLineDistances());
    });
    D._vol = { zavg: zavg + d, top: top + d, ges: ges + d };
  };
  const rebuild = () => {
    while (dyn.children.length) {
      const c = dyn.children.pop();
      (c.geometry && c.geometry.dispose(), c.traverse && c.traverse((x) => x.geometry && x.geometry.dispose()));
    }
    const ep = extPoly(2);
    D.F.teiger.forEach((e) => {
      if (e.own) return;
      const g = Geo.inter(e.g, ep);
      g && drape(g, 5592405, 0.12, !1, dyn);
    });
    drape(D.plot, 12597547, 0.3, !1, dyn);
    D.byg && D.layers.byg && drape(D.byg, 3111503, 0.22, !0, dyn);
    (D.lots || []).forEach((lt) => lt && drape(lt.g, new THREE.Color(lt.col).getHex(), 0.35, !1, dyn));
    if (D.showHouse)
      D.lots
        ? D.lots.forEach((lt) => {
            lt && lt.prop && dyn.add(house3D(lt.prop, m));
            lt && lt.gar && dyn.add(garage3D(lt.gar, m));
          })
        : D.prop && dyn.add(house3D(D.prop, m));
    $("#t3vol") && $("#t3vol").checked && volume();
    compose();
    cap();
  };
  const u = D.prop ? l(D.prop.c[0], D.prop.c[1], m(D.prop.c[0], D.prop.c[1]) + 2) : (() => {
      const c = L(turf.pointOnFeature(D.plot).geometry.coordinates);
      return l(c[0], c[1], m(c[0], c[1]) + 2);
    })(),
    h = Math.max(45, 1.5 * Math.sqrt(D.area));
  o.position.set(u.x + 0.8 * h, u.y + 0.75 * h, u.z + 0.9 * h);
  const k = new THREE.OrbitControls(o, e);
  (k.target.copy(u), (k.enableDamping = !0), (k.maxPolarAngle = 0.49 * Math.PI), (k.maxDistance = 1600), k.update(), s.add(i.target), i.target.position.copy(u));
  const cams = {
    persp: () => o.position.set(u.x + 0.8 * h, u.y + 0.75 * h, u.z + 0.9 * h),
    top: () => o.position.set(u.x, u.y + 2.6 * h, u.z + 0.01),
    s: () => o.position.set(u.x, u.y + 0.45 * h, u.z + 1.6 * h),
  };
  let spin = !1;
  const b = () => {
    const e = +$("#sDate").value, t = +$("#sHour").value, n = (D.c[1] * Math.PI) / 180, r = D.c[0],
      a = e > 86 && e < 300 ? 1 : 0,
      s = ((23.44 * Math.PI) / 180) * Math.sin((2 * Math.PI * (284 + e)) / 365),
      o = (2 * Math.PI * (e - 81)) / 364,
      l = (15 * (t - 1 - a + r / 15 + (9.87 * Math.sin(2 * o) - 7.53 * Math.cos(o) - 1.5 * Math.sin(o)) / 60 - 12) * Math.PI) / 180,
      d = Math.sin(n) * Math.sin(s) + Math.cos(n) * Math.cos(s) * Math.cos(l),
      m = Math.asin(d);
    let c = Math.atan2(Math.sin(l), Math.cos(l) * Math.sin(n) - Math.tan(s) * Math.cos(n)) + Math.PI;
    const p = Math.max(m, 0.02), g = Math.sin(c) * Math.cos(p), f = Math.cos(c) * Math.cos(p), hh = Math.sin(p);
    (i.position.set(u.x + 200 * g, u.y + 200 * hh, u.z - 200 * f), (i.intensity = m > 0 ? 0.85 : 0.05));
    const k = Math.floor(t), b = Math.round(60 * (t - k));
    $("#sLbl").textContent = `kl. ${String(k).padStart(2, "0")}:${String(b).padStart(2, "0")} · ${m > 0 ? "solhøyde " + fmt((180 * m) / Math.PI) + "°, fra " + ["nord", "nordøst", "øst", "sørøst", "sør", "sørvest", "vest", "nordvest"][Math.round((((180 * c) / Math.PI) % 360) / 45) % 8] : "sola er nede"}`;
  };
  (($("#sDate").oninput = b), ($("#sHour").oninput = b), b());
  const cap = () => {
    const c = $("#cap3d");
    c.textContent = t
      ? `${c.dataset.st ? c.dataset.st + " · " : ""}Terreng ${fmt(ext.w)} × ${fmt(ext.h)} m fra hoydedata.no · ${D.F.bygg.length} bygg ${"laser" === D.F.byggSrc ? "utledet fra laserdata" : "fkb" === D.F.byggSrc ? "fra kommunens kart (FKB), tak tilpasset laserdata" : "fra OpenStreetMap, tak tilpasset laserdata"} · Grønt: byggbart areal${D.lots ? " · Farger: fradeling" : ""}${$("#t3vol") && $("#t3vol").checked && D._vol ? ` · Tillatt høyde: gesims kote ${fmt(D._vol.ges, 1)}, møne kote ${fmt(D._vol.top, 1)}` : ""}${"foto" === D.layers.bg3 ? " · Flyfoto: Esri World Imagery" : "kart" === D.layers.bg3 || "plan" === D.layers.bg3 ? " · Kart: Kartverket" + ("plan" === D.layers.bg3 ? ", plan: DiBK" : "") : ""}`
      : "Høydedata manglet – flatt terreng vist.";
  };
  let y, v = !0;
  const w = () => {
    v && (spin && ((k.autoRotate = !0), (k.autoRotateSpeed = 1.2)), k.update(), a.render(s, o), (y = requestAnimationFrame(w)));
  };
  w();
  const M = new ResizeObserver(() => {
    const t = e.clientWidth, n = e.clientHeight;
    t && n && (a.setSize(t, n, !1), (o.aspect = t / n), o.updateProjectionMatrix());
  });
  M.observe(e);
  // --- kontroller
  document.querySelectorAll("#t3bg button").forEach((x) => (x.onclick = () => setBase(x.dataset.v)));
  document.querySelectorAll("#t3cam button").forEach(
    (x) =>
      (x.onclick = () => {
        "spin" === x.dataset.v ? ((spin = !spin), (k.autoRotate = spin), x.classList.toggle("on", spin)) : (cams[x.dataset.v](), k.target.copy(u), k.update());
      }),
  );
  $("#t3vol").onchange = rebuild;
  $("#t3png").onclick = () => {
    a.render(s, o);
    const lnk = document.createElement("a");
    ((lnk.download = `3D ${D.p.adresse || D.p.gnr + "-" + D.p.bnr}.png`), (lnk.href = e.toDataURL("image/png")), lnk.click());
  };
  $("#t3fs").onclick = () => {
    const p = $("#p3d");
    document.fullscreenElement ? document.exitFullscreen() : p.requestFullscreen && p.requestFullscreen();
  };
  R3 = {
    stop() {
      ((v = !1), cancelAnimationFrame(y), M.disconnect(), a.dispose());
    },
    refresh: rebuild,
    focus() {
      const c = L(labelPt(D.byg || D.plot));
      u.copy(l(c[0], c[1], m(c[0], c[1]) + 2));
      cams.persp();
      k.target.copy(u);
      k.update();
    },
  };
  rebuild();
  setBase(D.layers.bg3 || "foto");
}

((NET.ready = NET.init()),
  wireSearch($("#q"), $("#go"), $("#hits")),
  wireSearch($("#q2"), $("#go2"), $("#hits2")),
  document.querySelectorAll("[data-ex]").forEach(
    (e) =>
      (e.onclick = () => {
        (($("#q").value = e.dataset.ex), doSearch(e.dataset.ex, $("#hits")));
      }),
  ),
  ($("#home").onclick = () => view("landing")),
  recentRender(),
  showEnv(),
  (async () => {
    const e = (location.hash || "").match(/^#t(\d{4})-(\d+)-(\d+)(?:-(\d+))?$/);
    e &&
      (await NET.ready) &&
      "blocked" !== NET.mode &&
      run({ knr: e[1], gnr: +e[2], bnr: +e[3], fnr: e[4] ? +e[4] : 0 });
  })());

// ===== installer som app (PWA) =====
(() => {
  const ok = "serviceWorker" in navigator && window.self === window.top && /^(https:|http:\/\/localhost)/.test(location.href);
  ok && navigator.serviceWorker.register("sw.js").catch(() => {});
  let ev = null;
  const btn = () => document.getElementById("bInstall"),
    standalone = () => matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    ev = e;
    btn() && !standalone() && (btn().hidden = !1);
  });
  window.addEventListener("appinstalled", () => (btn() && (btn().hidden = !0), toast && toast("Mulighetsstudie er installert. Du finner den i Start-menyen og på skrivebordet.")));
  document.addEventListener("click", async (e) => {
    if (!e.target.closest || !e.target.closest("#bInstall") || !ev) return;
    ev.prompt();
    const r = await ev.userChoice;
    "accepted" === r.outcome && (btn().hidden = !0);
    ev = null;
  });
})();
