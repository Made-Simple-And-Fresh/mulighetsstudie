# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///

# /// tapir
# category = "modeling-geometry"
# archicad-versions = [25, 26, 27, 28, 29, 30]
# min-tapir-version = "2.0.1"
# changes = "model"
# ///

'''
Mulighetsstudie - importer kartpakke

Henter kartpakken fra Mulighetsstudie (Vårdal Arkitekter) inn i prosjektet, alt i riktig posisjon og hver ting på sitt eget lag: terreng som redigerbar mesh fra høydemodellen, solide veier, innkjøringer og jernbane, bygg med tak som Morph, husforslag, trær som Archicad-objekter i riktig høyde, eiendomsgrense, byggbart areal, tomter, koter, kvoter og kartbilder.

by Vårdal Arkitekter. Mulighetsstudie: https://made-simple-and-fresh.github.io/mulighetsstudie/
Bruker bare Pythons standardbibliotek og Tapir-kommandoer (Tapir 2.0.1 eller nyere, Archicad 25-30).
'''

import argparse
import glob
import json
import os
import re
import sys
import urllib.request
import zipfile

SCRIPT_NAME = "Mulighetsstudie - importer kartpakke"

_p = argparse.ArgumentParser()
_p.add_argument("--host", default="http://127.0.0.1")
_p.add_argument("--port", type=int, default=19723)
ARGS, _ = _p.parse_known_args()


# ---------------------------------------------------------------- Archicad
class ACError(Exception):
    pass


def ac(command, parameters=None):
    if not command.startswith("API."):
        command = "API." + command
    req = urllib.request.Request(f"{ARGS.host}:{ARGS.port}", data=json.dumps({"command": command, "parameters": parameters or {}}).encode("utf8"), headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            res = json.loads(r.read())
    except OSError as e:
        raise ACError(f"Får ikke kontakt med Archicad på port {ARGS.port}: {e}") from e
    if not res.get("succeeded"):
        err = res.get("error") or {}
        raise ACError(f"{command}: {err.get('message', 'feilet')}")
    return res.get("result") or {}


DROPPED = []  # felt som eldre Tapir-versjoner ikke kjenner, og som vi derfor sendte uten


def _drop(obj, parts):
    """ Fjern feltet på stien (f.eks. ['textsData', '0', 'layerIndex']) – i alle elementer når stien går gjennom en liste. """
    if not parts:
        return False
    k, rest = parts[0], parts[1:]
    if isinstance(obj, list):
        return any([_drop(o, rest) for o in obj]) if k.isdigit() else False
    if not isinstance(obj, dict) or k not in obj:
        return False
    if not rest:
        del obj[k]
        return True
    return _drop(obj[k], rest)


def tapir(command, parameters=None):
    parameters = json.loads(json.dumps(parameters or {}))
    for _ in range(8):
        try:
            return _tapir(command, parameters)
        except ACError as e:
            m = re.search(r"additionalProperties'.*?field on path '#/([^']+)'", str(e))
            if not m or not _drop(parameters, m.group(1).split("/")):
                raise
            DROPPED.append(f"{command}: {m.group(1).split('/')[-1]}")
    return _tapir(command, parameters)


def _tapir(command, parameters):
    res = ac("ExecuteAddOnCommand", {"addOnCommandId": {"commandNamespace": "TapirCommand", "commandName": command}, "addOnCommandParameters": parameters or {}})
    out = res.get("addOnCommandResponse")
    if out is None:
        raise ACError(f"{command}: ingen svar. Er Tapir installert og oppdatert?")
    if isinstance(out, dict) and "error" in out:
        raise ACError(f"{command}: {out['error'].get('message', out['error'])}")
    return out


def item_errors(items):
    return [str((i.get("error") or {}).get("message", i.get("error"))) for i in items or [] if isinstance(i, dict) and "error" in i]


# ---------------------------------------------------------------- kartpakke
def open_package(path):
    """ Tar en .zip, en mappe eller mulighetsstudie.json. Gir (mappen manifestet ligger i, manifestet). """
    path = os.path.abspath(path)
    if path.lower().endswith(".zip"):
        # pakk ut i en mappe med samme navn som zip-filen; pakk ut på nytt hvis zip-filen er nyere
        dest = os.path.splitext(path)[0]
        old = glob.glob(os.path.join(dest, "**", "mulighetsstudie.json"), recursive=True)
        if not old or os.path.getmtime(path) > min(os.path.getmtime(f) for f in old):
            with zipfile.ZipFile(path) as z:
                z.extractall(dest)
            for f in glob.glob(os.path.join(dest, "**", "mulighetsstudie.json"), recursive=True):
                os.utime(f)
        path = dest
    if os.path.isdir(path):
        found = sorted(glob.glob(os.path.join(path, "**", "mulighetsstudie.json"), recursive=True), key=len)
        if not found:
            raise ACError("Fant ikke mulighetsstudie.json i kartpakken. Last ned på nytt fra Mulighetsstudie (med 3D-modell).")
        path = found[0]
    with open(path, encoding="utf8") as f:
        m = json.load(f)
    if m.get("format") != "mulighetsstudie-kartpakke":
        raise ACError("Filen er ikke en kartpakke fra Mulighetsstudie.")
    return os.path.dirname(path), m


LAYERS = {
    # 3D
    "TERRENG": "MS Terreng",
    "VEI": "MS Vei",
    "BANE": "MS Jernbane",
    "NY_VEI": "MS Ny vei og innkjøring",
    "BYGG_3D": "MS Bygg",
    "BYGG_TOMT_3D": "MS Bygg på tomta",
    "HUSFORSLAG_3D": "MS Husforslag 3D",
    "GARASJE_3D": "MS Garasje og bod 3D",
    "TRAER": "MS Trær",
    "STOTTEMUR": "MS Støttemur",
    "MUR": "MS Mur",
    "GJERDE": "MS Gjerde",
    "HEKK": "MS Hekk",
    "MAST": "MS Master og lysmaster",
    # 2D
    "TOMT": "MS Eiendomsgrense",
    "EIENDOMSGRENSER": "MS Naboeiendommer",
    "BYGG": "MS Bygg 2D",
    "BYGG_TOMT": "MS Bygg på tomta 2D",
    "BYGG_RIVES": "MS Bygg som rives",
    "VEI_SENTERLINJE": "MS Vei senterlinje",
    "BYGGBART_AREAL": "MS Byggbart areal",
    "VEI_TEGNET": "MS Ny vei 2D",
    "TOMTEFORSLAG": "MS Tomteforslag",
    "HUSFORSLAG": "MS Husforslag 2D",
    "GARASJE_BOD": "MS Husforslag 2D",
    "PARKERING": "MS Parkering 2D",
    "INNKJORING": "MS Parkering 2D",
    "LEKEPLASS": "MS Lekeplass",
    "KOTE_1M": "MS Koter",
    "KOTE_5M": "MS Koter 5 m",
    "KVOTER": "MS Kvoter",
    "KART": "MS Kartbilder",
    "IFC": "MS IFC",
}


def ensure_layers(names):
    tapir("CreateLayers", {"layerDataArray": [{"name": n, "isHidden": False, "isLocked": False} for n in sorted(set(names))], "overwriteExisting": True})
    idx = {}
    for a in tapir("GetAttributesByType", {"attributeType": "Layer"}).get("attributes", []):
        try:
            idx[a["name"]] = int(a["index"])
        except (KeyError, ValueError, TypeError):
            pass
    return idx


def find_surface(words):
    """Finn en overflate (Surface) i prosjektet hvis navn inneholder et av ordene. Gir guid eller None."""
    try:
        at = tapir("GetAttributesByType", {"attributeType": "Surface"}).get("attributes", [])
    except Exception:
        return None
    for w in words:
        for a in at:
            if w.lower() in str(a.get("name", "")).lower():
                g = (a.get("attributeId") or {}).get("guid")
                if g:
                    return g
    return None


def box(a, b, t, z0, z1):
    """Lukket boks (Morph) langs linjen a-b med tykkelse t, fra z0 til z1."""
    import math
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / L * t / 2, dx / L * t / 2
    q = [(a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny), (b[0] - nx, b[1] - ny), (a[0] - nx, a[1] - ny)]
    V = [[x, y, z0] for x, y in q] + [[x, y, z1] for x, y in q]
    F = [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3]]  # normaler ut
    return V, F


def tree_body(x, y, z, h, d):
    """Enkelt tre som Morph: stamme og en rund krone (åttekant med tre ringer)."""
    import math
    r, V, F = max(0.6, d / 2), [], []
    sv, sf = box((x - 0.1, y), (x + 0.1, y), 0.2, z, z + 0.45 * h)
    V += sv
    F += sf
    rings = [(0.35, 0.55), (0.55, 1.0), (0.8, 0.8)]
    b0 = len(V)
    for zr, rr in rings:
        for k in range(8):
            a = 2 * math.pi * k / 8
            V.append([x + r * rr * math.cos(a), y + r * rr * math.sin(a), z + zr * h])
    bot, top = len(V), len(V) + 1
    V.append([x, y, z + 0.28 * h])
    V.append([x, y, z + h])
    for k in range(8):
        j = (k + 1) % 8
        F.append([b0 + j, b0 + k, bot])
        for ri in range(2):
            lo, hi = b0 + 8 * ri, b0 + 8 * (ri + 1)
            F.append([lo + k, lo + j, hi + j, hi + k])
        F.append([b0 + 16 + k, b0 + 16 + j, top])
    return V, F


def clean(pts):
    out = []
    for p in pts:
        if not out or abs(p[0] - out[-1][0]) > 1e-4 or abs(p[1] - out[-1][1]) > 1e-4:
            out.append(p)
    return out


def chunks(a, n):
    for i in range(0, len(a), n):
        yield a[i:i + n]


def c3(p, dz=0.0):
    return {"x": p[0], "y": p[1], "z": p[2] + dz}


TREE_WORDS = ["Tree", "Tre ", "Løvtre", "Bartre", "Trær"]


def find_tree_parts():
    """ Trær i bibliotekene som er lastet (Archicad 30-biblioteket har f.eks. «Tree ... 30»). Beste kandidat først. """
    seen, out = set(), []
    for w in TREE_WORDS:
        try:
            for lp in tapir("FindLibraryParts", {"kind": "Object", "nameContains": w}).get("libraryParts", []):
                n = lp.get("name", "")
                if n and n not in seen:
                    seen.add(n)
                    out.append(n)
        except ACError:
            break
    bad = ("2d", "symbol", "plan", "label", "marker", "stamme", "trunk", "pot", "potte", "row", "rekke", "street", "group", "gruppe", "shrub", "busk", "palm")

    def score(n):
        l = n.lower()
        if any(b in l for b in bad):
            return -99
        sc = 0
        sc += 6 if "30" in l else 3 if any(v in l for v in ("29", "28", "27")) else 0
        sc += 4 if any(v in l for v in ("detailed", "detaljert", "model", "3d")) else 0
        sc += 2 if any(v in l for v in ("deciduous", "løv", "leaf", "broad")) else 0
        return sc

    out = [n for n in out if score(n) > -99]
    return sorted(out, key=lambda n: -score(n))


def do_import(folder, m, opt, log):
    made, errs = 0, []
    log("Lager lag (MS …) …")
    L = ensure_layers(list(LAYERS.values()))
    lay = lambda key: L.get(LAYERS.get(key, "MS " + key.title()))

    def with_layer(d, key):
        li = lay(key)
        li and d.update(layerIndex=li)
        return d

    def run(label, cmd, key, items, size=150):
        nonlocal made
        if not items:
            return
        log(label)
        for c in chunks(items, size):
            try:
                errs.extend(item_errors(tapir(cmd, {key: c}).get("elements")))
                made += len(c)
            except ACError as e:
                errs.append(str(e))

    if opt["geo"]:
        log("Setter georeferanse (survey point) …")
        crs = m.get("crs", {})
        o, c = m.get("origin", {}), m.get("center", {})
        try:
            tapir("SetGeoLocation", {
                "projectLocation": {"longitude": c.get("lon"), "latitude": c.get("lat"), "altitude": c.get("z", 0)},
                "surveyPoint": {
                    "position": {"eastings": o.get("E", 0), "northings": o.get("N", 0), "elevation": 0},
                    "positionInProject": {"x": 0, "y": 0, "z": 0},
                    "geoReferencingParameters": {"crsName": crs.get("epsg", ""), "description": crs.get("name", ""), "geodeticDatum": "ETRS89", "verticalDatum": crs.get("vertical", "NN2000"), "mapProjection": "UTM", "mapZone": f"{crs.get('zone', '')}N"},
                },
            })
        except ACError as e:
            errs.append(str(e))

    # terreng: rader med punkter rett fra høydemodellen (v2), ellers høydekurvene (v1)
    t = m.get("terrain", {})
    if opt["mesh"] and t.get("outline"):
        rows = t.get("rows")
        # meshens nivå legges 1,5 m under laveste punkt, og høydene regnes fra det nivået.
        # Da blir terrenget en tynn, solid skive i stedet for en blokk helt ned til kote 0.
        zs = [p[2] for p in t["outline"]] + ([p[2] for r in rows for p in r] if rows else [s["z"] for s in t.get("sublines", [])])
        base = round(min(zs) - 1.5, 2) if zs else 0.0
        subs = [{"coordinates": [{"x": p[0], "y": p[1], "z": p[2] - base} for p in r]} for r in rows] if rows else [{"coordinates": [{"x": p[0], "y": p[1], "z": s["z"] - base} for p in clean(s["pts"])]} for s in t.get("sublines", []) if len(s.get("pts", [])) > 1]
        log(f"Lager terreng som mesh ({len(subs)} {'rader fra høydemodellen' if rows else 'høydekurver'}) …")
        data = with_layer({"level": base, "skirtType": "SolidBodyWithSkirt", "skirtLevel": 0.0, "ridges": "AllSmooth", "floorIndex": 0, "polygonCoordinates": [c3(p, -base) for p in t["outline"]]}, "TERRENG")
        g = find_surface(["Gress", "Grass", "Plen", "Lawn", "Terreng", "Terrain"])
        g and data.update(topMaterial={"overridden": True, "attributeId": {"guid": g}})
        try:
            r = tapir("CreateMeshes", {"meshesData": [dict(data, sublines=subs)] if subs else [data]})
            e = item_errors(r.get("elements"))
            if e and subs:
                r = tapir("CreateMeshes", {"meshesData": [data]})
                e = item_errors(r.get("elements")) or ["terrenget ble laget uten høydepunktene inni"]
            errs.extend("Terreng: " + x for x in e)
            made += 1
        except ACError as e:
            errs.append(str(e))

    # veier, jernbane, egne veier og innkjøringer: tynne meshflater 8 cm over terrenget, 30 cm tykke
    if opt["roads"] and m.get("surfaces"):
        def road(f):
            # hele veinettet som én solid flate 15 cm over terrenget, med kvartalene som hull
            pts = clean(f["pts"])
            hs = [clean(h) for h in f.get("holes", []) if len(clean(h)) > 2]
            lv = round(min(p[2] for p in pts) - 0.3, 2)
            d = {"level": lv, "skirtType": "SolidBodyWithSkirt", "skirtLevel": 0.0, "ridges": "AllSmooth", "floorIndex": 0, "polygonCoordinates": [c3(p, 0.15 - lv) for p in pts]}
            hs and d.update(holes=[{"polygonCoordinates": [c3(p, 0.15 - lv) for p in h]} for h in hs])
            return with_layer(d, f.get("layer", "VEI"))
        items = [road(f) for f in m["surfaces"] if len(clean(f.get("pts", []))) > 2]
        g = find_surface(["Asfalt", "Asphalt", "Vei", "Road", "Paving"])
        g and [it.update(topMaterial={"overridden": True, "attributeId": {"guid": g}}) for it in items]
        run(f"Lager {len(items)} solide vei- og baneflater …", "CreateMeshes", "meshesData", items, 50)

    # bygg og husforslag som Morph med tak
    def morph(b, flip=False):
        return with_layer({"basePoint": {"x": 0, "y": 0, "z": 0}, "floorIndex": 0, "body": {"bodyType": "Solid", "vertices": [{"x": v[0], "y": v[1], "z": v[2]} for v in b["V"]], "polygons": [{"vertexIds": list(reversed(f)) if flip else list(f)} for f in b["F"] if len(f) > 2]}}, b.get("layer", "BYGG_3D"))

    blds = [b for b in m.get("buildings", []) if opt["bygg"] if b.get("layer") in ("BYGG_3D", "BYGG_TOMT_3D")] + [b for b in m.get("buildings", []) if opt["hus"] and b.get("layer") in ("HUSFORSLAG_3D", "GARASJE_3D")]
    if blds:
        log(f"Lager {len(blds)} bygg som Morph med tak …")
        bad = []
        for c in chunks(blds, 40):
            try:
                r = tapir("CreateMorphs", {"morphsData": [morph(b) for b in c]}).get("elements", [])
                for b, e in zip(c, r):
                    if isinstance(e, dict) and "error" in e:
                        bad.append(b)
                    else:
                        made += 1
            except ACError as e:
                errs.append(str(e))
        if bad:  # motsatt flate-retning
            try:
                r = tapir("CreateMorphs", {"morphsData": [morph(b, True) for b in bad]}).get("elements", [])
                ok = sum(1 for e in r if not (isinstance(e, dict) and "error" in e))
                made += ok
                ok < len(bad) and errs.append(f"{len(bad) - ok} bygg kunne ikke lages som Morph: " + "; ".join(item_errors(r)[:2]))
            except ACError as e:
                errs.append(str(e))

    def body(V, F, key):
        return with_layer({"basePoint": {"x": 0, "y": 0, "z": 0}, "floorIndex": 0, "body": {"bodyType": "Solid", "vertices": [{"x": v[0], "y": v[1], "z": v[2]} for v in V], "polygons": [{"vertexIds": f} for f in F]}}, key)

    # trær som Archicad-objekter i riktig høyde og kronebredde, eller enkle Morph-trær hvis ingen tre-objekt er valgt
    if opt["trees"] and m.get("trees") and opt.get("treePart"):
        items = [with_layer({"libraryPartName": opt["treePart"], "coordinates": {"x": tr["x"], "y": tr["y"], "z": tr["z"]}, "dimensions": {"x": max(1.0, tr["d"]), "y": max(1.0, tr["d"]), "z": max(2.0, tr["h"])}, "floorIndex": 0}, "TRAER") for tr in m["trees"]]
        run(f"Setter inn {len(items)} trær ({opt['treePart']}) …", "CreateObjects", "objectsData", items)
    elif opt["trees"] and m.get("trees"):
        items = [body(*tree_body(tr["x"], tr["y"], tr["z"], max(2.0, tr["h"]), max(1.0, tr["d"])), "TRAER") for tr in m["trees"]]
        run(f"Lager {len(items)} trær som enkle Morph-er (fant ikke noe tre-objekt i biblioteket) …", "CreateMorphs", "morphsData", items, 60)

    # murer, støttemurer, hekker, gjerder og master
    if opt.get("details", True):
        def run_body(segs, t, zf):
            # én Morph per hel mur/hekk/gjerde: en boks per bit, satt sammen
            V, F = [], []
            for q in segs:
                z0, z1 = zf(q)
                v, f = box(q["a"], q["b"], t, z0, z1)
                F += [[i + len(V) for i in ff] for ff in f]
                V += v
            return V, F
        W = m.get("walls", [])
        walls = [body(*run_body(w["segs"] if "segs" in w else [w], w.get("t", 0.3), lambda q: (q["z0"], q["z1"])), w.get("layer", "MUR")) for w in W]
        walls += [body(*run_body(f["segs"] if "segs" in f else [f], 0.05, lambda q, h=f.get("h", 1.2): (q["z"], q["z"] + h)), "GJERDE") for f in m.get("fences", [])]
        nS = sum(1 for w in W if w.get("layer") == "STOTTEMUR")
        nH = sum(1 for w in W if w.get("layer") == "HEKK")
        walls and run(f"Lager {nS} støttemurer, {len(W) - nS - nH} murer, {nH} hekker og {len(m.get('fences', []))} gjerder …", "CreateMorphs", "morphsData", walls, 60)
        masts = []
        for ms in m.get("masts", []):
            x, y, z, h = ms["x"], ms["y"], ms["z"], ms.get("h", 8)
            V, F = box((x - 0.1, y), (x + 0.1, y), 0.2, z, z + h)
            masts.append(body(V, F, "MAST"))
            if ms.get("kind") == "Lysmast":
                V, F = box((x, y), (x + 0.7, y), 0.25, z + h - 0.15, z + h)
                masts.append(body(V, F, "MAST"))
        masts and run(f"Lager {len(m.get('masts', []))} master og lysmaster …", "CreateMorphs", "morphsData", masts, 80)

    if opt["img"]:
        for im in m.get("images", []):
            log(f"Legger inn {im.get('name', 'kartbilde')} …")
            d = with_layer({"path": os.path.join(folder, im["file"]), "position": {"x": im["x"], "y": im["y"]}, "anchorPoint": "BottomLeft", "width": im["w"], "height": im["h"], "drawIndex": 1}, "KART")
            try:
                errs.extend(item_errors(tapir("CreatePictures", {"picturesData": [d]}).get("elements")))
                made += 1
            except ACError as e:
                if "registered" in str(e):
                    errs.append("Kartbildene krever nyere Tapir (2.0.1+). Oppdater Tapir, eller legg inn kart/" + os.path.basename(im["file"]) + " med Fil > Plasser fil.")
                    break
                errs.append(str(e))

    if opt["lines"]:
        items = []
        for l in m.get("lines", []):
            pts = clean(l["pts"])
            if l.get("closed") and len(pts) > 2:
                pts = pts + [pts[0]]
            if len(pts) >= 2:
                items.append(with_layer({"coordinates": [{"x": p[0], "y": p[1]} for p in pts]}, l["layer"]))
        run(f"Tegner {len(items)} linjer (tomt, byggbart, tomter, hus, veier) …", "CreatePolylines", "polylinesData", items, 200)

    if opt["koter"]:
        items = [with_layer({"coordinates": [{"x": p[0], "y": p[1]} for p in clean(s["pts"])]}, "KOTE_5M" if s.get("major") else "KOTE_1M") for s in t.get("sublines", []) if len(clean(s["pts"])) >= 2]
        run(f"Tegner {len(items)} høydekurver …", "CreatePolylines", "polylinesData", items, 200)

    if opt["text"]:
        tx = [with_layer({"coordinate": {"x": q["x"], "y": q["y"], "z": 0}, "text": q["t"], "height": 2.5, "floorIndex": 0}, q.get("layer", "TOMTEFORSLAG")) for q in m.get("texts", [])]
        tx += [with_layer({"coordinate": {"x": q["x"], "y": q["y"], "z": 0}, "text": q["t"], "height": 1.8, "floorIndex": 0}, "KVOTER") for q in m.get("spots", [])]
        run(f"Skriver {len(tx)} tekster (tomtenavn og kvoter) …", "CreateTexts", "textsData", tx, 200)

    if opt["ifc"] and m.get("files", {}).get("ifc"):
        log("Henter også IFC-filen (eget lag-sett fra IFC) …")
        try:
            tapir("IFCFileOperation", {"method": "merge", "ifcFilePath": os.path.join(folder, m["files"]["ifc"]), "storyIndex": 0})
            made += 1
        except ACError as e:
            errs.append(str(e))
    return made, errs


# ---------------------------------------------------------------- vindu
def _point_tcl():
    if sys.platform == "win32":
        return
    for var, pat, mark in (("TCL_LIBRARY", "tcl8.*", "init.tcl"), ("TK_LIBRARY", "tk8.*", "tk.tcl")):
        if not os.environ.get(var):
            f = sorted(glob.glob(os.path.join(sys.base_prefix, "lib", pat, mark)))
            if f:
                os.environ[var] = os.path.dirname(f[-1])


def main():
    _point_tcl()
    import tkinter as tk
    from tkinter import filedialog, ttk

    try:
        import ctypes
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except (AttributeError, OSError):
        pass
    root = tk.Tk()
    root.title(SCRIPT_NAME)
    root.minsize(640, 560)
    root.attributes("-topmost", True)
    st = ttk.Style(root)
    pref = {"win32": "vista", "darwin": "aqua"}.get(sys.platform, "clam")
    pref in st.theme_names() and st.theme_use(pref)
    fr = ttk.Frame(root, padding=14)
    fr.pack(fill="both", expand=True)
    fr.columnconfigure(0, weight=1)
    ttk.Label(fr, text="Importer kartpakke fra Mulighetsstudie", font=("Segoe UI", 13, "bold")).grid(row=0, column=0, columnspan=2, sticky="w")
    ttk.Label(fr, text="Velg .zip-filen du lastet ned (Prosjektmappe eller 3D-modell), eller den utpakkede mappen.", wraplength=600, foreground="#555").grid(row=1, column=0, columnspan=2, sticky="w", pady=(2, 10))
    path = tk.StringVar()
    ttk.Entry(fr, textvariable=path).grid(row=2, column=0, sticky="ew")

    def pick():
        f = filedialog.askopenfilename(parent=root, title="Velg kartpakke", filetypes=[("Kartpakke", "*.zip *.json"), ("Alle filer", "*.*")])
        if f:
            path.set(f)
            show_info()

    btns = ttk.Frame(fr)
    btns.grid(row=2, column=1, padx=(6, 0))
    ttk.Button(btns, text="Velg fil …", command=pick).pack(side="left")
    ttk.Button(btns, text="Mappe …", command=lambda: (path.set(filedialog.askdirectory(parent=root, title="Velg utpakket kartpakke") or path.get()), show_info())).pack(side="left", padx=(4, 0))
    info = ttk.Label(fr, text="", foreground="#2e4a40", wraplength=600)
    info.grid(row=3, column=0, columnspan=2, sticky="w", pady=(6, 6))
    opts = {}
    box = ttk.LabelFrame(fr, text="Ta med", padding=8)
    box.grid(row=4, column=0, columnspan=2, sticky="ew")
    for i, (k, t, v) in enumerate([
        ("mesh", "Terreng som Archicad-mesh fra høydemodellen", True),
        ("roads", "Solide veier, innkjøringer og jernbane", True),
        ("bygg", "Bygg med tak (Morph)", True),
        ("hus", "Husforslag fra mulighetsstudien (3D)", True),
        ("trees", "Trær som Archicad-objekter, i riktig høyde og bredde:", True),
        ("details", "Støttemurer, murer, hekker, gjerder og master/lysmaster", True),
        ("lines", "Eiendomsgrense, byggbart areal, tomter, hus og veier (2D)", True),
        ("koter", "Høydekurver (2D)", True),
        ("text", "Tomtenavn og kvoter", True),
        ("img", "Kartbilder: basiskart og flyfoto", True),
        ("geo", "Sett georeferanse (survey point i UTM, høyder NN2000)", True),
        ("ifc", "Også IFC-filen (bare hvis du trenger den, gir dobbelt terreng)", False),
    ]):
        opts[k] = tk.BooleanVar(value=v)
        ttk.Checkbutton(box, text=t, variable=opts[k]).grid(row=i, column=0, sticky="w")
        if k == "trees":
            treeVar = tk.StringVar(value="")
            treeBox = ttk.Combobox(box, textvariable=treeVar, width=34)
            treeBox.grid(row=i, column=1, sticky="w", padx=(6, 0))
    logw = tk.Text(fr, height=8, wrap="word", relief="flat", background="#f6f5f2", font=("Segoe UI", 9))
    logw.grid(row=5, column=0, columnspan=2, sticky="nsew", pady=(10, 6))
    fr.rowconfigure(5, weight=1)

    def log(t):
        logw.insert("end", t + "\n")
        logw.see("end")
        root.update()

    def show_info():
        try:
            if not path.get():
                return
            folder, m = open_package(path.get())
            if not treeBox["values"]:
                try:
                    parts = find_tree_parts()
                    treeBox["values"] = parts
                    parts and treeVar.set(parts[0])
                except ACError:
                    pass
            info.config(text=f"{m.get('name')} · gnr {m.get('gnr')}/{m.get('bnr')} · {m.get('crs', {}).get('name', '')} · origo E {m.get('origin', {}).get('E')} N {m.get('origin', {}).get('N')}", foreground="#2e4a40")
        except Exception as e:  # noqa: BLE001
            info.config(text=str(e), foreground="#b5362c")

    def run():
        try:
            if not path.get():
                return log("Velg kartpakken først.")
            ac("IsAlive")
            folder, m = open_package(path.get())
            log(f"Importerer {m.get('name')} …")
            o = {k: v.get() for k, v in opts.items()}
            o["treePart"] = treeVar.get().strip()
            if o["trees"] and not o["treePart"]:
                log("Fant ikke noe tre i bibliotekene. Skriv navnet på et tre-objekt i feltet, eller fjern krysset for trær.")
            made, errs = do_import(folder, m, o, log)
            log(f"✓ Ferdig: {made} elementer laget." + (f" {len(errs)} merknader:" if errs else ""))
            if DROPPED:
                log("  • Eldre Tapir: sendte uten " + ", ".join(sorted(set(DROPPED))) + ". Oppdater Tapir for alt (lag på mesh og tekst, survey point).")
                DROPPED.clear()
            for e in errs[:15]:
                log("  • " + e)
            log("Tips: Alt ligger på egne lag som heter «MS …» (Dokument > Lag). Høydene er NN2000.")
        except Exception as e:  # noqa: BLE001
            log("Feil: " + str(e))

    foot = ttk.Frame(fr)
    foot.grid(row=6, column=0, columnspan=2, sticky="e")
    ttk.Button(foot, text="Lukk", command=root.destroy).pack(side="right")
    ttk.Button(foot, text="Importer", command=run).pack(side="right", padx=(0, 6))
    if len(sys.argv) > 1 and os.path.exists(sys.argv[-1]):
        path.set(sys.argv[-1])
        show_info()
    root.mainloop()


if __name__ == "__main__":
    main()
