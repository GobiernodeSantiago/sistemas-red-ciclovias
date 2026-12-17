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
    "Iniciativas": {"ID": "id", "Comuna": "comuna", "Sistema": "sistema", "Instrumento": "instrumento",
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
               "Lectura PIIMEP": "lectura_piimep", "Lectura PLADECO": "lectura_pladeco"},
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


def main():
    ruta = Path(sys.argv[1]) if len(sys.argv) > 1 else (PLANILLA if PLANILLA.exists() else RESPALDO)
    wb = load_workbook(ruta, data_only=True)
    datos = {"fuente": ruta.name, "generado": date.today().isoformat(),
             "instrumentos": hoja(wb, "Instrumentos"), "iniciativas": hoja(wb, "Iniciativas"),
             "matriz": [m for m in hoja(wb, "Matriz") if m.get("comuna") and m.get("alineamiento")]}
    for i in datos["iniciativas"]:
        if not i.get("relacion"):
            i["relacion"] = "Por definir"
    SALIDA.write_text("window.PLANIFICACION = " + json.dumps(datos, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    print(f"{ruta.name}: {len(datos['instrumentos'])} comunas, {len(datos['iniciativas'])} iniciativas, "
          f"matriz de {len(datos['matriz'])} comunas -> {SALIDA}")


if __name__ == "__main__":
    main()
