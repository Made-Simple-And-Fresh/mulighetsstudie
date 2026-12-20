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

Henter kartpakken fra Mulighetsstudie (Vårdal Arkitekter) inn i prosjektet: terreng som redigerbar mesh fra høydekurvene, bygg med tak fra IFC, eiendomsgrense, byggbart areal, tomteforslag, hus, veier, koter, kvoter og kartbilder, alt i riktig posisjon og på egne lag.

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
        with zipfile.ZipFile(path) as z:
            names = [n for n in z.namelist() if n.strip("/")]
            tops = {n.split("/")[0] for n in names}
            # én toppmappe i zip-en (som fra Mulighetsstudie): pakk ut ved siden av zip-filen
            dest = os.path.dirname(path) if len(tops) == 1 and all("/" in n for n in names) else os.path.splitext(path)[0]
            target = os.path.join(dest, next(iter(tops))) if dest == os.path.dirname(path) else dest
            if not glob.glob(os.path.join(target, "**", "mulighetsstudie.json"), recursive=True):
                z.extractall(dest)
        path = target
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
    "TOMT": "MS Eiendomsgrense",
    "EIENDOMSGRENSER": "MS Naboeiendommer",
    "BYGG": "MS Bygg 2D",
    "BYGG_TOMT": "MS Bygg på tomta 2D",
    "BYGG_RIVES": "MS Bygg som rives",
    "VEI_SENTERLINJE": "MS Vei senterlinje",
    "BYGGBART_AREAL": "MS Byggbart areal",
    "VEI_TEGNET": "MS Ny vei",
    "TOMTEFORSLAG": "MS Tomteforslag",
    "HUSFORSLAG": "MS Husforslag",
    "GARASJE_BOD": "MS Husforslag",
    "PARKERING": "MS Parkering",
    "INNKJORING": "MS Parkering",
    "LEKEPLASS": "MS Lekeplass",
    "KOTE_1M": "MS Koter",
    "KOTE_5M": "MS Koter 5 m",
    "KVOTER": "MS Kvoter",
    "KART": "MS Kartbilder",
    "TERRENG": "MS Terreng",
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


def clean(pts):
    out = []
    for p in pts:
        if not out or abs(p[0] - out[-1][0]) > 1e-4 or abs(p[1] - out[-1][1]) > 1e-4:
            out.append(p)
    return out


def chunks(a, n):
    for i in range(0, len(a), n):
        yield a[i:i + n]


def do_import(folder, m, opt, log):
    made, errs = 0, []
    names = [LAYERS[k] for k in LAYERS]
    log("Lager lag (MS …) …")
    L = ensure_layers(names)
    lay = lambda key: L.get(LAYERS.get(key, "MS " + key.title()))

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

    if opt["ifc"] and m.get("files", {}).get("ifc"):
        p = os.path.join(folder, m["files"]["ifc"])
        log("Henter inn bygg og terreng fra IFC (kan ta litt tid) …")
        try:
            r = tapir("IFCFileOperation", {"method": "merge", "ifcFilePath": p, "storyIndex": 0})
            if isinstance(r, dict) and r.get("success") is False:
                errs.append("IFC: " + str((r.get("error") or {}).get("message", "feilet")))
            else:
                made += 1
        except ACError as e:
            errs.append(str(e))

    if opt["mesh"] and m.get("terrain", {}).get("outline"):
        t = m["terrain"]
        subs = [{"coordinates": [{"x": p[0], "y": p[1], "z": s["z"]} for p in clean(s["pts"])]} for s in t.get("sublines", []) if len(s.get("pts", [])) > 1]
        log(f"Lager terreng som mesh med {len(subs)} høydekurver …")
        data = {"level": 0.0, "skirtType": "SolidBodyWithSkirt", "skirtLevel": 2.0, "floorIndex": 0, "polygonCoordinates": [{"x": p[0], "y": p[1], "z": p[2]} for p in t["outline"]]}
        lt = lay("TERRENG")
        lt and data.update(layerIndex=lt)
        try:
            r = tapir("CreateMeshes", {"meshesData": [dict(data, sublines=subs)] if subs else [data]})
            e = item_errors(r.get("elements"))
            if e and subs:  # prøv uten nivålinjer om Archicad nekter
                r = tapir("CreateMeshes", {"meshesData": [data]})
                e = item_errors(r.get("elements")) or ["terrenget ble laget uten høydekurver"]
            errs += ["Mesh: " + x for x in e]
            made += 1
        except ACError as e:
            errs.append(str(e))

    if opt["img"]:
        for im in m.get("images", []):
            log(f"Legger inn {im.get('name', 'kartbilde')} …")
            d = {"path": os.path.join(folder, im["file"]), "position": {"x": im["x"], "y": im["y"]}, "anchorPoint": "BottomLeft", "width": im["w"], "height": im["h"], "drawIndex": 1}
            lk = lay("KART")
            lk and d.update(layerIndex=lk)
            try:
                errs += item_errors(tapir("CreatePictures", {"picturesData": [d]}).get("elements"))
                made += 1
            except ACError as e:
                if "CreatePictures" in str(e) and "registered" in str(e):
                    errs.append("Kartbildene krever nyere Tapir (2.0.1+). Oppdater Tapir, eller legg inn kart/" + os.path.basename(im["file"]) + " med Fil > Plasser fil (riktig posisjon står i .pgw/.jgw).")
                    break
                errs.append(str(e))

    if opt["lines"]:
        items = []
        for l in m.get("lines", []):
            pts = clean(l["pts"])
            if l.get("closed") and len(pts) > 2:
                pts = pts + [pts[0]]
            if len(pts) < 2:
                continue
            d = {"coordinates": [{"x": p[0], "y": p[1]} for p in pts]}
            li = lay(l["layer"])
            li and d.update(layerIndex=li)
            items.append(d)
        log(f"Tegner {len(items)} linjer (tomt, byggbart, tomter, hus, veier) …")
        for c in chunks(items, 200):
            try:
                r = tapir("CreatePolylines", {"polylinesData": c})
                errs += item_errors(r.get("elements"))
                made += len(c)
            except ACError as e:
                errs.append(str(e))

    if opt["koter"]:
        items = []
        for s in m.get("terrain", {}).get("sublines", []):
            pts = clean(s["pts"])
            if len(pts) < 2:
                continue
            d = {"coordinates": [{"x": p[0], "y": p[1]} for p in pts]}
            li = lay("KOTE_5M" if s.get("major") else "KOTE_1M")
            li and d.update(layerIndex=li)
            items.append(d)
        log(f"Tegner {len(items)} høydekurver …")
        for c in chunks(items, 200):
            try:
                errs += item_errors(tapir("CreatePolylines", {"polylinesData": c}).get("elements"))
                made += len(c)
            except ACError as e:
                errs.append(str(e))

    if opt["text"]:
        tx = [{"coordinate": {"x": t["x"], "y": t["y"], "z": 0}, "text": t["t"], "height": 2.5, "floorIndex": 0, "layerIndex": lay(t.get("layer", "TOMTEFORSLAG"))} for t in m.get("texts", [])]
        tx += [{"coordinate": {"x": s["x"], "y": s["y"], "z": 0}, "text": s["t"], "height": 1.8, "floorIndex": 0, "layerIndex": lay("KVOTER")} for s in m.get("spots", [])]
        tx = [{k: v for k, v in t.items() if v is not None} for t in tx]
        log(f"Skriver {len(tx)} tekster (tomtenavn og kvoter) …")
        for c in chunks(tx, 200):
            try:
                errs += item_errors(tapir("CreateTexts", {"textsData": c}).get("elements"))
                made += len(c)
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
    root.minsize(520, 460)
    root.attributes("-topmost", True)
    st = ttk.Style(root)
    pref = {"win32": "vista", "darwin": "aqua"}.get(sys.platform, "clam")
    pref in st.theme_names() and st.theme_use(pref)
    fr = ttk.Frame(root, padding=14)
    fr.pack(fill="both", expand=True)
    fr.columnconfigure(0, weight=1)
    ttk.Label(fr, text="Importer kartpakke fra Mulighetsstudie", font=("Segoe UI", 13, "bold")).grid(row=0, column=0, columnspan=2, sticky="w")
    ttk.Label(fr, text="Velg .zip-filen du lastet ned (Prosjektmappe eller 3D-modell), eller den utpakkede mappen.", wraplength=480, foreground="#555").grid(row=1, column=0, columnspan=2, sticky="w", pady=(2, 10))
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
    info = ttk.Label(fr, text="", foreground="#2e4a40", wraplength=480)
    info.grid(row=3, column=0, columnspan=2, sticky="w", pady=(6, 6))
    opts = {}
    box = ttk.LabelFrame(fr, text="Ta med", padding=8)
    box.grid(row=4, column=0, columnspan=2, sticky="ew")
    for i, (k, t, v) in enumerate([
        ("mesh", "Terreng som Archicad-mesh fra høydekurvene (redigerbart)", True),
        ("ifc", "Bygg og tak fra IFC (inkl. terreng som eget objekt)", True),
        ("lines", "Eiendomsgrense, byggbart areal, tomter, hus og veier (2D)", True),
        ("koter", "Høydekurver (2D)", True),
        ("text", "Tomtenavn og kvoter", True),
        ("img", "Kartbilder: basiskart og flyfoto", True),
        ("geo", "Sett georeferanse (survey point i UTM, høyder NN2000)", True),
    ]):
        opts[k] = tk.BooleanVar(value=v)
        ttk.Checkbutton(box, text=t, variable=opts[k]).grid(row=i, column=0, sticky="w")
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
            made, errs = do_import(folder, m, {k: v.get() for k, v in opts.items()}, log)
            log(f"✓ Ferdig: {made} elementer laget." + (f" {len(errs)} merknader:" if errs else ""))
            if DROPPED:
                log("  • Eldre Tapir: sendte uten " + ", ".join(sorted(set(DROPPED))) + ". Oppdater Tapir for alt (lag på mesh og tekst, survey point).")
                DROPPED.clear()
            for e in errs[:15]:
                log("  • " + e)
            log("Tips: Lagene heter «MS …». Høydene er NN2000 – sett prosjektnull til havnivå, eller bruk Etasjer > Referansenivåer.")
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
