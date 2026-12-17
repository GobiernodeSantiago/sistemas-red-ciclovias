"""
Convierte la planilla de planificación comunal (PIIMEP y PLADECO) en data/planificacion.js para el visor interno.

Uso (PowerShell):
    python procesamiento\\procesar_planificacion.py                    # usa PLANILLA (abajo)
    python procesamiento\\procesar_planificacion.py ruta\\a\\planilla.xlsx

Lee las hojas Instrumentos (estado del PIIMEP y PLADECO por comuna), Matriz (alineamiento por comuna) e
Iniciativas (iniciativas que tocan los tramos del sistema y su relación con la ciclovía).
"""
import json
import sys
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook

RAIZ = Path(__file__).resolve().parent.parent
# ---------------- CONFIGURACIÓN
PLANILLA = Path(r"C:\Plan_Maestro\Visor_capas\planificacion\planificacion_comunal.xlsx")
RESPALDO = RAIZ / "planificacion" / "planificacion_comunal.xlsx"   # se usa si PLANILLA no existe
SALIDA = RAIZ / "data" / "planificacion.js"
# ----------------

COLS = {
    "Instrumentos": {"Comuna": "comuna", "Sistema(s)": "sistemas", "Ejes del sistema en la comuna": "ejes",
                     "PIIMEP: estado": "piimep", "PIIMEP: decreto / fecha": "piimep_decreto",
                     "PIIMEP: enlace": "piimep_enlace", "PIIMEP: ¿cartera por calle disponible en línea?": "piimep_cartera",
                     "PLADECO: estado": "pladeco", "PLADECO: enlace": "pladeco_enlace", "Próximo paso": "proximo",
                     "Revisado": "revisado"},
    "Iniciativas": {"ID": "id", "Comuna": "comuna", "Sistema": "sistema", "Instrumento": "instrumento", "Página (PDF)": "pagina",
                    "Código en el instrumento": "codigo", "Iniciativa": "nombre", "Tipo": "tipo", "Calle / tramo": "calle",
                    "Eje del sistema (visor)": "eje", "Desde tramo (visor)": "desde", "Hasta tramo (visor)": "hasta",
                    "Estado en el instrumento": "estado", "Prioridad / plazo": "prioridad",
                    "Relación con la ciclovía": "relacion", "Qué dice el documento": "segun_documento", "Observación para la ciclovía (borrador GORE)": "comentario",
                    "Fuente (documento)": "fuente", "Enlace": "enlace", "Verificación": "verificacion"},
    "Matriz": {"Comuna": "comuna", "Sistema(s)": "sistemas", "PIIMEP vigente": "piimep_vigente",
               "PIIMEP contempla ciclovías": "piimep_ciclovias",
               "PIIMEP con iniciativa en el eje del sistema": "piimep_eje", "PLADECO vigente": "pladeco_vigente",
               "PLADECO con lineamiento de ciclovías o movilidad activa": "pladeco_lineamiento",
               "PLADECO menciona el eje del sistema": "pladeco_eje", "Puntaje (%)": "puntaje",
               "Alineamiento": "alineamiento", "Lectura": "lectura", "Gestión sugerida": "gestion",
               "Página PIIMEP (PDF)": "pagina_piimep", "Página PLADECO (PDF)": "pagina_pladeco", "Lectura PIIMEP": "lectura_piimep", "Lectura PLADECO": "lectura_pladeco"},
}


def valor(v):
    if isinstance(v, (datetime, date)):
        return v.strftime("%Y-%m-%d")
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def hoja(wb, nombre):
    if nombre not in wb.sheetnames:
        return []
    filas = wb[nombre].iter_rows(values_only=True)
    cab = [str(c).strip() if c else "" for c in next(filas)]
    mapa = COLS[nombre]
    out = []
    for f in filas:
        r = {mapa[c]: valor(v) for c, v in zip(cab, f) if c in mapa}
        if any(v not in (None, "") for v in r.values()):
            out.append({k: v for k, v in r.items() if v not in (None, "")})
    return out


def cargar_js(ruta):
    t = ruta.read_text(encoding="utf-8")
    return json.loads(t[t.index("=") + 1:].strip().rstrip(";"))


NO_SON_SISTEMA = {"Santa Rosa"}


def cruces_por_comuna():
    """Sistemas y ciclovías que cruzan cada comuna de la región, con km dentro de la comuna.
    Se calcula con las capas del visor (data/capas.js y data/datos.js), así sirve para las 52 comunas."""
    try:
        from shapely.geometry import shape
        import unicodedata
    except ImportError:
        print("Aviso: falta shapely; no se calculan los sistemas por comuna (pip install shapely)")
        return {}
    base = Path(__file__).resolve().parent.parent / "data"
    capas, datos = cargar_js(base / "capas.js"), cargar_js(base / "datos.js")
    lineas = []   # (nombre del sistema, geometría)
    for f in datos["geo"]["sistemas"]["features"]:
        lineas.append((f["properties"]["sistema"].replace("Sistema ", ""), shape(f["geometry"])))
    # Ejes que están en la capa de sistemas pero no son parte de ningún sistema (decisión del equipo, 17-12-2026)
    lineas = [(n, g) for n, g in lineas if n not in NO_SON_SISTEMA]
    conocidos = {n for n, _ in lineas}
    for f in capas.get("fact_tramos", {}).get("features", []):
        n = f["properties"].get("sistema") or ""
        n = {"NS": "Norte Sur", "VM": "Vicuña Mackenna"}.get(n, n)
        if n and n not in conocidos:
            lineas.append((n, shape(f["geometry"])))
    def nom(c):
        c = unicodedata.normalize("NFD", c).encode("ascii", "ignore").decode().upper()
        return c.strip()
    out = {}
    for f in capas["comunas"]["features"]:
        pol = shape(f["geometry"])
        km = {}
        for n, g in lineas:
            if g.intersects(pol):
                largo = g.intersection(pol).length * 100   # grados -> km aprox. (como en el resto del visor)
                if largo >= 0.05:
                    km[n] = km.get(n, 0) + largo
        out[nom(f["properties"]["COMUNA"])] = [{"sistema": n, "km": round(v, 1)} for n, v in sorted(km.items(), key=lambda x: -x[1])]
    return out


def ejes_pmc_por_comuna():
    """Ejes del Plan Maestro de Ciclovías (PMC) que cruzan cada comuna, por escala
    (Metropolitano, Intercomunal, Comunal), con km aproximados dentro de la comuna.
    Capas del visor: pmc_metro (ejes metropolitanos) y pmc_ci (ejes comunales e intercomunales)."""
    try:
        from shapely.geometry import shape
        import unicodedata
    except ImportError:
        return {}
    base = Path(__file__).resolve().parent.parent / "data"
    capas = cargar_js(base / "capas.js")
    def titulo(t):
        t = str(t or "").strip()
        return t.title() if t.isupper() else t
    lineas = []   # (escala, nombre, estado, geometría)
    for f in capas.get("pmc_metro", {}).get("features", []):
        pr = f["properties"]
        lineas.append(("Metropolitano", titulo(pr.get("nombre")), pr.get("esttado") or "", shape(f["geometry"])))
    for f in capas.get("pmc_ci", {}).get("features", []):
        pr = f["properties"]
        lineas.append((pr.get("escala") or "Comunal", titulo(pr.get("nombre")), "", shape(f["geometry"])))
    def nom(c):
        return unicodedata.normalize("NFD", c).encode("ascii", "ignore").decode().upper().strip()
    orden = {"Metropolitano": 0, "Intercomunal": 1, "Comunal": 2}
    out = {}
    for f in capas["comunas"]["features"]:
        pol = shape(f["geometry"])
        km = {}
        for esc, n, est, g in lineas:
            if g.intersects(pol):
                largo = g.intersection(pol).length * 100   # grados -> km aprox. (como en el resto del visor)
                if largo >= 0.05:
                    k = (esc, n, est)
                    km[k] = km.get(k, 0) + largo
        out[nom(f["properties"]["COMUNA"])] = [
            {"escala": esc, "eje": n, "km": round(v, 1), **({"estado": est} if est else {})}
            for (esc, n, est), v in sorted(km.items(), key=lambda x: (orden.get(x[0][0], 9), -x[1]))]
    return out


def main():
    ruta = Path(sys.argv[1]) if len(sys.argv) > 1 else (PLANILLA if PLANILLA.exists() else RESPALDO)
    wb = load_workbook(ruta, data_only=True)
    datos = {"fuente": ruta.name, "generado": date.today().isoformat(),
             "instrumentos": hoja(wb, "Instrumentos"), "iniciativas": hoja(wb, "Iniciativas"),
             "matriz": [m for m in hoja(wb, "Matriz") if m.get("comuna") and m.get("alineamiento")]}
    datos["cruces"] = cruces_por_comuna()
    datos["ejes_pmc"] = ejes_pmc_por_comuna()
    for i in datos["iniciativas"]:
        if not i.get("relacion"):
            i["relacion"] = "Por definir"
    SALIDA.write_text("window.PLANIFICACION = " + json.dumps(datos, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    print(f"{ruta.name}: {len(datos['instrumentos'])} comunas, {len(datos['iniciativas'])} iniciativas, "
          f"matriz de {len(datos['matriz'])} comunas -> {SALIDA}")


if __name__ == "__main__":
    main()
