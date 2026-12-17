"""
Convierte la ficha de actores y conflictos (Excel) en data/actores.js para el visor interno.

Uso (PowerShell):
    python procesamiento\\procesar_actores.py                       # usa FICHA (abajo)
    python procesamiento\\procesar_actores.py ruta\\a\\ficha.xlsx

Lee las hojas Actores, Conflictos, Relaciones y Prensa. Calcula el cuadrante poder–interés y la
prominencia (no depende de que Excel haya recalculado las fórmulas). Omite filas vacías y la fila
de ejemplo de la plantilla («EJEMPLO: borrar…»).

Regla de datos: la ficha no debe tener datos de personas. Este repositorio es privado, pero igual
se revisa: si una columna de texto trae algo con forma de correo o teléfono, el script avisa.
"""
import json
import re
import sys
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook

RAIZ = Path(__file__).resolve().parent.parent
# ---------------- CONFIGURACIÓN
FICHA = Path(r"C:\Plan_Maestro\Visor_capas\actores\ficha_actores_conflictos.xlsx")
EJEMPLO = RAIZ / "actores" / "ejemplo_ficha_NS.xlsx"   # se usa si FICHA no existe
SALIDA = RAIZ / "data" / "actores.js"
# ----------------

COLS = {
    "Actores": {"ID": "id", "Sistema": "sistema", "Eje": "eje", "Tramo": "tramo", "Comuna": "comuna",
                "Nombre del actor": "nombre", "Tipo de actor": "tipo", "Ámbito": "ambito",
                "Rol frente al proyecto": "rol", "Postura": "postura", "Influencia": "influencia",
                "Interés": "interes", "Legitimidad": "legitimidad", "Urgencia": "urgencia",
                "Temas de interés o preocupación": "temas", "Canal institucional": "canal", "Fuente": "fuente",
                "Enlace a la fuente": "enlace", "Fecha registro": "fecha", "Latitud": "lat", "Longitud": "lon",
                "Observaciones": "obs"},
    "Conflictos": {"ID": "id", "Sistema": "sistema", "Alcance": "alcance", "Desde tramo": "desde",
                   "Hasta tramo": "hasta", "Lado": "lado", "Precisión de la ubicación": "precision", "Comuna": "comuna",
                   "Conflicto": "titulo", "Categoría": "categoria", "Descripción": "descripcion",
                   "Impacto en el diseño": "impacto", "Actores involucrados (IDs)": "actores", "Gravedad": "gravedad",
                   "Estado": "estado", "Etapa afectada": "etapa", "Medida o gestión propuesta": "medida",
                   "Próximo paso": "proximo", "Responsable de la gestión": "responsable", "Fuente": "fuente",
                   "Enlace a la fuente": "enlace", "Fecha registro": "fecha", "Última actualización": "actualizado",
                   "Latitud": "lat", "Longitud": "lon", "Observaciones": "obs",
                   # columnas de la versión anterior de la ficha
                   "Eje": "eje", "Tramo": "tramo"},
    "Relaciones": {"ID": "id", "Actor A (ID)": "a", "Actor B (ID)": "b", "Tipo de relación": "tipo",
                   "Intensidad": "intensidad", "Descripción": "descripcion", "Fuente": "fuente",
                   "Enlace a la fuente": "enlace", "Fecha registro": "fecha"},
    "Prensa": {"Fecha nota": "fecha", "Medio": "medio", "Titular": "titular", "Enlace": "enlace",
               "Sistema": "sistema", "Eje o calle": "eje", "Comuna": "comuna",
               "Organizaciones mencionadas": "organizaciones", "Tema o conflicto": "tema",
               "IDs relacionados": "ids", "Revisado por equipo": "revisado"},
}
CORREO = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
FONO = re.compile(r"(\+?56)?\s?9\s?\d{4}\s?\d{4}")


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
    ws = wb[nombre]
    filas = ws.iter_rows(values_only=True)
    cab = [str(c).strip() if c else "" for c in next(filas)]
    mapa = COLS[nombre]
    out = []
    for f in filas:
        r = {mapa[c]: valor(v) for c, v in zip(cab, f) if c in mapa}
        datos = {k: v for k, v in r.items() if k not in ("fecha",) and v not in (None, "")}
        if not datos or str(r.get("obs") or "").startswith("EJEMPLO: borrar"):
            continue
        if nombre != "Prensa" and not r.get("id"):
            continue
        out.append(r)
    return out


def cuadrante(a):
    inf, intr = a.get("influencia"), a.get("interes")
    if not inf or not intr:
        return None
    if inf == "Alto":
        return "Mantener satisfecho" if intr == "Bajo" else "Gestionar de cerca"
    return "Monitorear" if intr == "Bajo" else "Mantener informado"


def prominencia(a):
    p, l, u = a.get("influencia") == "Alto", a.get("legitimidad") == "Sí", a.get("urgencia") == "Sí"
    if not (a.get("influencia") or a.get("legitimidad") or a.get("urgencia")):
        return None
    if p and l and u: return "Definitivo"
    if p and l: return "Dominante"
    if p and u: return "Peligroso"
    if l and u: return "Dependiente"
    if p: return "Latente: dormido"
    if l: return "Latente: discrecional"
    if u: return "Latente: demandante"
    return "No prioritario"


def num(v):
    try:
        return round(float(str(v).replace(",", ".")), 6)
    except (TypeError, ValueError):
        return None


def main():
    ruta = Path(sys.argv[1]) if len(sys.argv) > 1 else (FICHA if FICHA.exists() else EJEMPLO)
    wb = load_workbook(ruta, data_only=True)
    act, conf, rel, pren = (hoja(wb, n) for n in ("Actores", "Conflictos", "Relaciones", "Prensa"))
    for a in act:
        a["cuadrante"], a["prominencia"] = cuadrante(a), prominencia(a)
    for r in act + conf:
        r["lat"], r["lon"] = num(r.get("lat")), num(r.get("lon"))
    avisos = []
    for c in conf:
        lin = (c.get("alcance") or "").startswith(("Tramo", "Varios"))
        if lin and not c.get("desde"):
            avisos.append(f"  Conflictos {c['id']}: alcance «{c['alcance']}» sin «Desde tramo»")
        if not lin and c.get("lat") is None and not c.get("desde"):
            avisos.append(f"  Conflictos {c['id']}: sin ubicación (ni coordenadas ni tramo)")
    for c in conf:
        c["actores"] = [x.strip() for x in str(c.get("actores") or "").replace(";", ",").split(",") if x.strip()]
    for nombre, filas in (("Actores", act), ("Conflictos", conf), ("Relaciones", rel), ("Prensa", pren)):
        for r in filas:
            for k, v in r.items():
                if k == "enlace" or not isinstance(v, str):
                    continue
                if CORREO.search(v) or FONO.search(v):
                    avisos.append(f"  {nombre} {r.get('id', '')} [{k}]: parece un correo o teléfono")
    ids = {a["id"] for a in act}
    for c in conf:
        for x in c["actores"]:
            if x not in ids:
                avisos.append(f"  Conflictos {c['id']}: el actor {x} no está en la hoja Actores")
    salida = {"generado": date.today().isoformat(), "fuente": ruta.name, "ejemplo": ruta == EJEMPLO,
              "actores": act, "conflictos": conf, "relaciones": rel, "prensa": pren}
    SALIDA.write_text("window.ACTORES = " + json.dumps(salida, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"{ruta.name}: {len(act)} actores, {len(conf)} conflictos, {len(rel)} relaciones, {len(pren)} notas de prensa")
    print(f"Escrito {SALIDA}")
    if avisos:
        print("Revisar:\n" + "\n".join(avisos))


if __name__ == "__main__":
    main()
