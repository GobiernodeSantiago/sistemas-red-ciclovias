"""
Calcula la "activación de red" de cada Sistema de ciclovías sobre la red existente
y genera data/datos.js para el visor (index.html).

Uso:  python procesar_red.py
(editar las rutas de CONFIGURACIÓN si cambian los archivos de entrada)

Método (sin corrección topológica):
  - Dos tramos se consideran conectados si están a <= TOLERANCIA_M metros.
  - Nivel 0: tramos existentes que forman parte del propio sistema (superpuestos).
  - Nivel 1: existentes que tocan el sistema (tributarios directos); nivel 2: los que
    tocan a los de nivel 1; etc. (saltos de red).
  - Distancia de red: km recorridos por la red existente desde el sistema hasta el
    inicio de cada tramo.
  - Efecto red: fragmentos de red existente (componentes conexas) que el sistema une.
  - Brechas: extremos sueltos a entre TOLERANCIA_M y BRECHA_MAX_M de otro tramo.
"""
import json
import heapq
from itertools import combinations
from datetime import date
from pathlib import Path

import geopandas as gpd
import networkx as nx
import numpy as np
import pandas as pd
from shapely.geometry import Point
from shapely import shortest_line

# ---------------------------------------------------------------- CONFIGURACIÓN
ENTRADA = Path(r"C:\Plan_Maestro\Visor_capas")
SISTEMAS = ENTRADA / "sistemas_ciclovias_propuesta.geojson"
EXISTENTES = ENTRADA / "ciclovias_existentes_nov26_PMC.geojson"
CAMPO_SISTEMA = "Sistema"
CAMPO_TIPO = "tipo"
CAMPO_NOMBRE = "name"

TOLERANCIA_M = 50        # distancia para considerar dos tramos conectados (antes 15; 50 une cortes como los de Av. Matta)
SUPERPOSICION_M = 15     # ancho para decidir si un tramo va "encima" de otro (nivel 0, tramos ya cubiertos)
BRECHA_MAX_M = 300       # brechas más largas no se consideran
SOLAPE_SISTEMA = 0.5     # fracción de un existente dentro del sistema para ser "nivel 0"
RADIO_BRECHAS_M = 3000   # sólo se exportan brechas a esta distancia de algún sistema

# Pestaña «Alameda T3»: red ciclista continua que consolida el eje Alameda antes y después del tramo 3
ALAMEDA_T3 = {
    "tramo3": ENTRADA / "Alameda_tramo3.geojson",
    "osm": ENTRADA / "ciclovias_OSM.geojson",
    # tramos 1 y 2 (existentes) y ciclovía actual de bajo estándar sobre el tramo 3 (no cuenta como red)
    "eje12": {"EJE_VIA": "Alameda", "COMUNA": "Santiago"},
    "bajo_estandar": {"EJE_VIA": "Av Libertador Bernardo O Higgins", "COMUNA": "Estación Central"},
    # OSM sólo completa lo que falta en el catastro en estos corredores (OSM dibuja un trazo por costado)
    "osm_corredores": ["Pajaritos"],
    "tol_eje_m": 50,      # el eje va por un costado de la Alameda (nunca menos que TOLERANCIA_M)
    "inicio": "Exposición",
    # largos oficiales del eje (ficha del proyecto); si se dejan en None se usa el largo medido en las capas
    "km_oficial": {"eje12": 4.52, "eje3": 3.76},
}

SALIDA = Path(__file__).resolve().parent.parent / "data" / "datos.js"
SALIDA_CAPAS = SALIDA.parent / "capas.js"

# Capas de referencia (sólo visualización, no entran en el cálculo de red) -> data/capas.js.
# id: nombre interno usado por el visor; campos: atributos que se exportan para los popups;
# derivar: función opcional que agrega campos calculados (se define más abajo).
CAPAS_REFERENCIA = [
    {"id": "osm", "archivo": ENTRADA / "ciclovias_OSM.geojson", "derivar": lambda g: derivar_osm(g),
     "campos": ["osm_id", "name", "tipo_infra", "vía", "superficie", "sentido", "iluminada", "width"]},
    {"id": "pmc_metro", "archivo": ENTRADA / "PMC_Metropolitanos.geojson",
     "campos": ["nombre", "cod", "km", "tramo_RS", "inicio", "termino", "esttado"]},
    {"id": "pmc_ci", "archivo": ENTRADA / "PMC_Comunales_Intercomunales.geojson",
     "campos": ["nombre", "COD_EJE", "escala", "km", "comunas", "macrozona", "anteproyec"]},
    {"id": "eva", "archivo": ENTRADA / "factibilidad_EVA_112026.geojson",
     "campos": ["rank", "id", "nombre", "escala", "macrozona", "comunas", "km", "costo_total_MCLP", "score",
                "factibilidad", "num_pistas", "pend_media_pct", "pend_max_pct", "explicacion"]},
    {"id": "proyectadas", "archivo": ENTRADA / "ciclovias_proyctadas_diseño_enejecucion_otrascarteras_jul26.geojson",
     "campos": ["EJE_VIA", "COMUNA", "INICIO", "FIN", "KM", "TIPO", "CARAC_FUNC", "ETAPA", "ETAPA_DET", "CARTERA",
                "NOMBRE_PRO", "NORMATIVA"]},
    {"id": "chimba", "archivo": ENTRADA / "Chimba.geojson",
     "campos": ["Eje", "Tramo", "estado", "CateVial", "SentTransi", "NPistas", "km"]},
    {"id": "alameda_t3", "archivo": ENTRADA / "Alameda_tramo3.geojson",
     "campos": ["EJE_VIA", "COMUNA", "INICIO", "FIN", "CARAC_FUNC", "ETAPA_DET", "CARTERA", "NORMATIVA"]},
    {"id": "mapocho", "archivo": ENTRADA / "Mapocho_pedaleable.geojson", "campos": []},
    {"id": "accesos_mapocho", "archivo": ENTRADA / "accesos_mapocho.geojson", "campos": ["id"]},
    {"id": "ferias", "archivo": ENTRADA / "ferias_libres_persas_RM.geojson", "derivar": lambda g: derivar_ferias(g),
     "campos": ["nombre", "comuna", "tipo", "diasTexto", "horario", "ubic", "puestos", "relCiclovia"]},
    {"id": "pasos", "archivo": ENTRADA / "Pasos_bajo_sobre_nivel_tuneles.geojson", "derivar": lambda g: derivar_pasos(g),
     "campos": ["name", "estructura", "vía"]},
    {"id": "paraderos", "archivo": ENTRADA / "paraderos_bus_GTFS.json", "campos": [], "decimales": 5},
    {"id": "comunas", "archivo": ENTRADA / "comunas.geojson", "campos": ["COMUNA", "PROVINCIA", "CUT"],
     "simplificar": 10, "decimales": 5},   # límites comunales: basta precisión de ~10 m
    {"id": "siniestros", "archivo": ENTRADA / "siniestros_bicicleta_2020_2024_RM.geojson", "decimales": 5,
     "derivar": lambda g: derivar_siniestros(g),
     "campos": ["anio", "comuna", "tipo", "tipo_grupo", "causa", "lugar", "ubic", "severidad", "peso",
                "fall", "grav", "meng", "leve"]},
    # Factibilidad por Sistema: una subcarpeta por sistema en factibilidad_sistemas (NS, ...). "patron" junta
    # todos los archivos que calcen y agrega el campo "sistema" con el nombre de la subcarpeta.
    # "solo_cod": sólo el archivo terminado en _<COD> (ej. factibilidad_tramos_VM.geojson); se ignoran copias de
    # trabajo como factibilidad_tramos_VM_kmz.geojson o _v2.
    {"id": "fact_tramos", "patron": "factibilidad_sistemas/*/factibilidad_tramos_*.geojson", "solo_cod": True,
     "derivar": lambda g: derivar_fact_tramos(g), "campos": ["sistema", "name", "eje", "tramo", "factibilidad"]},
    {"id": "fact_perfiles", "patron": "factibilidad_sistemas/*/pines_perfiles_*.geojson", "solo_cod": True,
     "derivar": lambda g: derivar_fact_perfiles(g),
     "campos": ["sistema", "name", "num", "titulo", "perfil_existente", "perfil_proy_A", "perfil_proy_B"]},
    # Emplazamiento de Vicuña Mackenna (trazado completo del KMZ): sólo se muestra en la pestaña VM
    {"id": "emplaz_VM", "archivo": ENTRADA / "factibilidad_sistemas" / "VM" / "emplazamiento_VM.geojson",
     "derivar": lambda g: derivar_emplazamiento(g), "campos": ["name", "eje", "factibilidad"]},
    {"id": "fact_conflictos", "patron": "factibilidad_sistemas/*/puntos_conflict*.geojson",
     "campos": ["sistema", "descripcion"]},
]

# Colores y estilo por categoría de tramo (se asignan por coincidencia de texto en
# el campo tipo, en este orden; los tipos no reconocidos toman los colores de RESERVA).
# trazo: "continuo", "guiones" o "puntos". Simbología acordada (igual a la leyenda de QGIS).
# El orden de esta lista es el orden de la leyenda; la definición se muestra como glosario.
ESTILO_TIPOS = [
    # (texto a buscar, etiqueta, color, trazo, definición)
    ("con diseño", "Con diseño", "#b48ee6", "continuo", "Ciclovía ya cuenta con diseño"),
    ("en diseño", "En diseño", "#b48ee6", "puntos", "Ciclovía en etapa de diseño"),
    ("priorizado", "Eje PMC priorizado", "#2eb82e", "continuo", "Ciclovía perteneciente al PMC priorizado por EVA"),
    ("no evaluado", "Eje PMC no evaluado", "#2eb82e", "puntos",
     "Ciclovía perteneciente al PMC cuya factibilidad no ha sido evaluada"),
    ("existente", "Existente", "#1b2f7a", "continuo",   # azul marino: distinto de la red existente/activada
     "Ciclovía existente (a evaluar su requerimiento de normalización)"),
    ("propuesta", "Propuesta", "#f2c200", "continuo",
     "Ciclovía no pertenece a PMC y se propone para dar conectividad al sistema"),
    ("planificad", "Planificado", "#eb6834", "continuo", ""),
    ("alternativ", "Alternativa", "#e87ba4", "guiones", ""),
]
# Textos de "tipo" que se tratan como trazado alternativo (se muestran sólo con "Con alternativas",
# en línea discontinua). Ej.: ["alternativ", "propuesta"]
TIPOS_ALTERNATIVA = ["alternativ"]
RESERVA = ["#4a3aa7", "#1baf7a", "#898781"]
# ------------------------------------------------------------------------------


def es_alternativa(tipo):
    return any(t in str(tipo).lower() for t in TIPOS_ALTERNATIVA)


def es_existente(tipo):
    return "existente" in str(tipo).lower()


def orden_tipo(t):
    """Posición de la categoría en ESTILO_TIPOS (orden de la leyenda)."""
    tl = str(t).lower()
    return next((i for i, e in enumerate(ESTILO_TIPOS) if e[0] in tl), len(ESTILO_TIPOS))


def estilo_tipos(tipos):
    out, reserva = {}, list(RESERVA)
    for t in tipos:
        tl = str(t).lower()
        for clave, etiqueta, color, trazo, definicion in ESTILO_TIPOS:
            if clave in tl:
                out[t] = {"etiqueta": etiqueta, "color": color, "trazo": trazo, "definicion": definicion}
                break
        else:
            out[t] = {"etiqueta": str(t), "color": reserva.pop(0) if reserva else "#898781",
                      "trazo": "guiones" if es_alternativa(t) else "continuo", "definicion": ""}
    return out


def pares_cercanos(geoms_a, gdf_b, tol):
    """Pares (i, j) con geoms_a[i] a <= tol de gdf_b[j]."""
    ia, ib = gdf_b.sindex.query(geoms_a, predicate="dwithin", distance=tol)
    return list(zip(ia.tolist(), ib.tolist()))


def main():
    sis = gpd.read_file(SISTEMAS)
    ex = gpd.read_file(EXISTENTES)
    crs = sis.crs if sis.crs and sis.crs.is_projected else "EPSG:32719"
    sis = sis.to_crs(crs).reset_index(drop=True)
    ex = ex.to_crs(crs).reset_index(drop=True)
    sis = sis[sis.geometry.notna() & ~sis.geometry.is_empty].reset_index(drop=True)
    ex = ex[ex.geometry.notna() & ~ex.geometry.is_empty].reset_index(drop=True)
    ex["km_calc"] = ex.geometry.length / 1000
    sis["km_calc"] = sis.geometry.length / 1000
    if CAMPO_NOMBRE not in sis.columns:   # la capa de sistemas puede no traer nombre de tramo
        sis[CAMPO_NOMBRE] = None

    # --- Grafo de la red existente (tramos = nodos, cercanía <= tol = aristas)
    g_ex = nx.Graph()
    g_ex.add_nodes_from(range(len(ex)))
    for i, j in pares_cercanos(ex.geometry, ex, TOLERANCIA_M):
        if i < j:
            g_ex.add_edge(i, j)
    comp = {}
    comps = sorted(nx.connected_components(g_ex), key=len, reverse=True)
    for cid, c in enumerate(comps):
        for n in c:
            comp[n] = cid
    ex["comp"] = ex.index.map(comp)
    comp_km = ex.groupby("comp")["km_calc"].sum()
    ex["comp_km"] = ex["comp"].map(comp_km).round(2)
    print(f"Red existente: {len(ex)} tramos, {len(comps)} fragmentos (tol {TOLERANCIA_M} m)")

    # --- Escenarios: cada sistema y "todos" (se consideran todos los tramos de cada sistema)
    nombres = list(dict.fromkeys(sis[CAMPO_SISTEMA].dropna().tolist()))
    sistemas = [{"key": f"s{k + 1}", "nombre": n} for k, n in enumerate(nombres)]
    sistemas.append({"key": "all", "nombre": "Todos los sistemas"})
    sis["skey"] = sis[CAMPO_SISTEMA].map({s["nombre"]: s["key"] for s in sistemas})

    stats = {}
    for s in sistemas:
        sel = sis if s["key"] == "all" else sis[sis["skey"] == s["key"]]
        key = s["key"]
        hop, dist, st = activar(sel, ex, g_ex)
        ex[f"h_{key}"] = ex.index.map(hop)
        ex[f"d_{key}"] = ex.index.map(lambda i: round(dist[i], 2) if i in dist else None)
        stats[key] = st
        print(f"  {s['nombre']:30s} nivel1={st['km_nivel1']:6.1f} km  "
              f"fragmentos unidos={st['fragmentos_unidos']:3d}  "
              f"red conectada={st['km_red_conectada']:7.1f} km (mayor previa {st['km_mayor_previa']:.1f})")

    # Combinaciones de 2 o más sistemas (sólo indicadores; los niveles por tramo se combinan en el visor
    # tomando el mínimo entre los sistemas elegidos). Clave: s1+s3, en el orden de `sistemas`.
    claves = [s["key"] for s in sistemas if s["key"] != "all"]
    for r in range(2, len(claves)):
        for combo in combinations(claves, r):
            stats["+".join(combo)] = activar(sis[sis["skey"].isin(combo)], ex, g_ex)[2]
    print(f"Indicadores calculados para {len(stats)} combinaciones de sistemas")

    brechas = calcular_brechas(sis, ex)
    print(f"Brechas exportadas: {len(brechas)}")

    # --- Exportar
    tipos = list(dict.fromkeys(sis[CAMPO_TIPO].fillna("Sin tipo").tolist()))
    sis[CAMPO_TIPO] = sis[CAMPO_TIPO].fillna("Sin tipo")
    sis_out = sis[[CAMPO_NOMBRE, CAMPO_TIPO, CAMPO_SISTEMA, "skey", "km_calc", "geometry"]].rename(
        columns={CAMPO_NOMBRE: "nombre", CAMPO_TIPO: "tipo", CAMPO_SISTEMA: "sistema", "km_calc": "km"})
    estilos = estilo_tipos(tipos)
    sis_out["trazo"] = sis_out["tipo"].map(lambda t: estilos[t]["trazo"])
    sis_out["km"] = sis_out["km"].round(2)

    cols_ex = [c for c in ["IDENTIFICA", "EJE_VIA", "COMUNA", "INICIO", "FIN", "TIPO", "CARAC_FUNC",
                           "EMPLAZA_TE", "CARTERA", "YEAR_EJECU"] if c in ex.columns]
    cols_esc = [c for c in ex.columns if c[:2] in ("h_", "d_")]
    ex_out = ex[cols_ex + ["km_calc", "comp", "comp_km"] + cols_esc + ["geometry"]].rename(columns={"km_calc": "km"})
    ex_out["km"] = ex_out["km"].round(2)

    datos = {
        "generado": date.today().isoformat(),
        "tolerancia_m": TOLERANCIA_M,
        "brecha_max_m": BRECHA_MAX_M,
        "red_existente": {"tramos": len(ex), "km": round(ex.km_calc.sum(), 1), "fragmentos": len(comps)},
        "sistemas": sistemas,
        "tipos": [{"tipo": t, **estilos[t]} for t in sorted(tipos, key=lambda t: orden_tipo(t))],
        "stats": stats,
        "geo": {"sistemas": a_geojson(sis_out), "existentes": a_geojson(ex_out), "brechas": a_geojson(brechas)},
    }
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text("window.DATOS = " + json.dumps(datos, ensure_ascii=False, separators=(",", ":")) + ";\n",
                      encoding="utf-8")
    print(f"OK -> {SALIDA} ({SALIDA.stat().st_size / 1e6:.1f} MB)")
    exportar_referencia(crs)


def exportar_referencia(crs):
    """Capas de referencia -> data/capas.js (window.CAPAS = {id: GeoJSON})."""
    capas = {}
    for c in CAPAS_REFERENCIA:
        if c.get("patron"):   # varios archivos (uno por sistema) -> una capa con el campo "sistema"
            archivos = sorted(ENTRADA.glob(c["patron"]))
            if c.get("solo_cod"):
                otros = [a for a in archivos if not a.stem.endswith("_" + a.parent.name)]
                if otros:
                    print(f"  ({c['id']}: se ignoran copias de trabajo: {', '.join(a.name for a in otros)})")
                archivos = [a for a in archivos if a not in otros]
            if not archivos:
                print(f"AVISO: ningún archivo calza con {c['patron']}, se omite la capa {c['id']}")
                continue
            g = gpd.GeoDataFrame(pd.concat([gpd.read_file(a).to_crs(crs).assign(sistema=a.parent.name)
                                            for a in archivos], ignore_index=True), crs=crs)
        elif not Path(c["archivo"]).exists():
            print(f"AVISO: no existe {c['archivo']}, se omite la capa {c['id']}")
            continue
        else:
            g = gpd.read_file(c["archivo"], on_invalid="ignore").to_crs(crs)   # omite líneas de un solo punto
        g = g[g.geometry.notna() & ~g.geometry.is_empty].copy()
        if c.get("derivar"):
            g = c["derivar"](g)
        g = g[[k for k in c.get("campos", []) if k in g.columns] + ["geometry"]]
        if "km" in g.columns:
            g["km"] = pd.to_numeric(g["km"], errors="coerce").round(2)
        if g.geom_type.str.contains("Line").any():
            g["km_geom"] = (g.geometry.length / 1000).round(3)   # largo medido (para totales)
        capas[c["id"]] = a_geojson(g, decimales=c.get("decimales", 6), simplificar=c.get("simplificar", 1.0))
        print(f"Capa de referencia {c['id']}: {len(g)} elementos")
    try:
        capas["an_alameda_t3"], capas["an_alameda_t3_resumen"] = analisis_alameda_t3(crs)
    except Exception as e:   # el análisis es un agregado: si falla, el resto del visor se genera igual
        print(f"AVISO: no se pudo calcular el análisis Alameda T3: {e}")
    SALIDA_CAPAS.write_text("window.CAPAS = " + json.dumps(capas, ensure_ascii=False, separators=(",", ":")) + ";\n",
                            encoding="utf-8")
    print(f"OK -> {SALIDA_CAPAS} ({SALIDA_CAPAS.stat().st_size / 1e6:.1f} MB)")
    marcar_version()


def analisis_alameda_t3(crs):
    """Red ciclista continua (componente conexo, tolerancia TOLERANCIA_M) a la que se accede desde el eje Alameda,
    sin y con el tramo 3. La ciclovía actual de bajo estándar sobre el tramo 3 no cuenta como red.
    Devuelve (GeoJSON con el campo 'grupo', resumen)."""
    from shapely.ops import linemerge, unary_union, nearest_points
    cfg = ALAMEDA_T3
    t3 = gpd.read_file(cfg["tramo3"]).to_crs(crs)
    ex = gpd.read_file(EXISTENTES, on_invalid="ignore").to_crs(crs)
    ex = ex[ex.geometry.notna() & ~ex.geometry.is_empty].copy()
    es = lambda filtro: np.logical_and.reduce([ex[k].fillna("").eq(v) for k, v in filtro.items()])
    ej12, bajo = ex[es(cfg["eje12"])], ex[es(cfg["bajo_estandar"])]
    if ej12.empty or bajo.empty:
        raise ValueError("no se encontraron los tramos 1-2 o la ciclovía de bajo estándar en la capa de existentes")
    red = ex.drop(ej12.index).drop(bajo.index)[["EJE_VIA", "COMUNA", "INICIO", "FIN", "geometry"]]
    red = red.assign(fuente="catastro", km=red.length / 1000)
    # OSM: tramos del corredor (completos, para la conectividad); sólo suma km lo que falta en el catastro
    osm = gpd.read_file(cfg["osm"]).to_crs(crs)
    osm = osm[osm["name"].fillna("").str.contains("|".join(cfg["osm_corredores"]))]
    cubierto = ex.buffer(SUPERPOSICION_M).union_all()
    fuera = osm.geometry.difference(cubierto)
    osm = gpd.GeoDataFrame({"EJE_VIA": osm["name"].values, "COMUNA": None, "INICIO": None, "FIN": None,
                            "fuente": "OSM", "km": (fuera.length / 1000).values, "geometry": osm.geometry.values}, crs=crs)
    if len(osm):   # comuna de OSM: la del tramo del catastro más cercano
        cerca = gpd.sjoin_nearest(osm[["geometry"]], red[["COMUNA", "geometry"]], how="left")
        osm["COMUNA"] = cerca.groupby(level=0)["COMUNA"].first()
    red = pd.concat([red, osm], ignore_index=True)
    b = red.buffer(TOLERANCIA_M / 2)
    g = nx.Graph(); g.add_nodes_from(red.index)
    ia, ib = b.sindex.query(b, predicate="intersects"); g.add_edges_from(zip(ia.tolist(), ib.tolist()))

    def alcanzados(ejes):
        semillas = red.index[red.distance(unary_union(list(ejes))) <= cfg["tol_eje_m"]]
        return set().union(*[nx.node_connected_component(g, s) for s in semillas]) if len(semillas) else set()

    sin = alcanzados(ej12.geometry)
    con = alcanzados(list(ej12.geometry) + list(t3.geometry))
    nuevos = con - sin
    # tramos OSM alcanzados: como OSM dibuja un trazo por costado, se ajusta su total al largo del hueco que cubren
    o_nuevos = [i for i in nuevos if red.at[i, "fuente"] == "OSM" and red.at[i, "km"] > 0]
    if o_nuevos:
        km_osm = red.loc[o_nuevos, "km"].sum()
        hueco = unary_union(list(red.loc[o_nuevos].geometry.difference(cubierto)))
        # largo del hueco ≈ largo del trazo más largo después de unir los dos costados con un buffer
        largo = max((p.exterior.length / 2 for p in getattr(hueco.buffer(20), "geoms", [hueco.buffer(20)])), default=0) / 1000
        largo = min(km_osm, largo) if largo else km_osm / 2
        red.loc[o_nuevos, "km"] *= largo / km_osm
    for i in red.index:
        if red.at[i, "fuente"] == "OSM" and i not in o_nuevos:
            red.at[i, "km"] = 0.0
    # posición en el eje (desde Exposición) de las ciclovías que lo tocan
    linea = linemerge(unary_union(list(t3.geometry)))
    if linea.geom_type == "MultiLineString":
        linea = max(linea.geoms, key=lambda x: x.length)
    if linea.coords[0][0] < linea.coords[-1][0]:   # Exposición es el extremo oriente
        linea = linea.reverse()
    t3u = unary_union(list(t3.geometry))
    directos = [i for i in nuevos if red.at[i, "fuente"] == "catastro" and red.geometry[i].distance(t3u) <= cfg["tol_eje_m"]]
    filas = []
    red["fila"] = -1   # fila de la tabla de conectividad de cada tramo (para destacarlo en el visor)
    for i in sorted(directos, key=lambda i: linea.project(nearest_points(linea, red.geometry[i])[0])):
        r = red.loc[i]
        red.at[i, "fila"] = len(filas)
        filas.append({"nombre": r.EJE_VIA, "comuna": r.COMUNA, "km": round(r.km, 2), "tipo": "directa",
                      "conexion": f"Alameda con {r.EJE_VIA}",
                      "pos_km": round(linea.project(nearest_points(linea, r.geometry)[0]) / 1000, 2)})
    # el resto de lo que se suma, agrupado por la ciclovía directa por la que se llega
    resto = nuevos - set(directos)
    sub = g.subgraph(nuevos)
    grupos = {}
    for i in resto:
        if red.at[i, "km"] <= 0:
            continue
        via = min(directos, key=lambda d: nx.shortest_path_length(sub, i, d) if nx.has_path(sub, i, d) else 1e9) \
            if directos else None
        k = (red.at[i, "COMUNA"] or (red.at[via, "COMUNA"] if via is not None else None), via)
        grupos.setdefault(k, []).append(i)
    for (comuna, via), ids in grupos.items():
        if red.loc[ids, "km"].sum() < 0.05:   # restos de OSM junto al catastro (cuentan en el total, sin fila propia)
            continue
        nombres = list(dict.fromkeys(red.loc[ids].sort_values("fuente").EJE_VIA.fillna("")))
        red.loc[ids, "fila"] = len(filas)
        filas.append({"nombre": ", ".join(nombres), "comuna": comuna, "km": round(red.loc[ids, "km"].sum(), 2),
                      "tipo": "indirecta", "conexion": f"vía {red.at[via, 'EJE_VIA']}" if via is not None else ""})
    of = cfg.get("km_oficial") or {}
    k12 = of.get("eje12") or ej12.length.sum() / 1000
    k3 = of.get("eje3") or t3.length.sum() / 1000
    # se redondea antes de sumar, para que las cifras publicadas cuadren entre sí (eje + red = total)
    km_sin, km_con = round(red.loc[list(sin), "km"].sum(), 1), round(red.loc[list(con), "km"].sum(), 1)
    resumen = {
        "km_eje12": round(k12, 2), "km_eje3": round(k3, 2), "km_bajo_estandar": round(bajo.length.sum() / 1000, 2),
        "km_red_sin_t3": round(km_sin, 1), "km_red_con_t3": round(km_con, 1),
        "consolida_eje12": round(k12 + km_sin, 1), "consolida_t3": round(k3 + km_con - km_sin, 1),
        "consolida_total": round(k12 + k3 + km_con, 1),
        "km_osm": round(red.loc[o_nuevos, "km"].sum(), 2) if o_nuevos else 0,
        "tolerancia_m": TOLERANCIA_M, "tol_eje_m": cfg["tol_eje_m"], "filas": filas,
    }
    capa = pd.concat([
        gpd.GeoDataFrame({"grupo": "eje12", "nombre": "Ciclovía Alameda, tramos 1 y 2", "geometry": ej12.geometry}, crs=crs),
        gpd.GeoDataFrame({"grupo": "eje3", "nombre": "Ciclovía Alameda, tramo 3", "geometry": t3.geometry}, crs=crs),
        gpd.GeoDataFrame({"grupo": "bajo", "nombre": "Ciclovía actual de bajo estándar", "geometry": bajo.geometry}, crs=crs),
        red.loc[[i for i in sin if red.at[i, "km"] > 0]].assign(grupo="red_sin").rename(columns={"EJE_VIA": "nombre"}),
        red.loc[[i for i in nuevos if red.at[i, "fuente"] == "catastro" or red.at[i, "km"] > 0]]
            .assign(grupo="red_nueva").rename(columns={"EJE_VIA": "nombre"}),
    ], ignore_index=True)
    capa["km_geom"] = (capa.length / 1000).round(3)
    capa["fila"] = capa["fila"].fillna(-1).astype(int)
    capa = gpd.GeoDataFrame(capa[["grupo", "nombre", "COMUNA", "INICIO", "FIN", "fuente", "km_geom", "fila", "geometry"]], crs=crs)
    print(f"Alameda T3: red sin T3 {km_sin:.1f} km, con T3 {km_con:.1f} km; consolida eje 1-2 {resumen['consolida_eje12']} "
          f"+ T3 {resumen['consolida_t3']} = {resumen['consolida_total']} km")
    return a_geojson(capa), resumen


def marcar_version():
    """Pone ?v=<fecha-hora> a los archivos de datos en index.html, para que el navegador no use una copia vieja."""
    import re
    from datetime import datetime
    index = SALIDA.parent.parent / "index.html"
    v = datetime.now().strftime("%Y%m%d%H%M")
    html = index.read_text(encoding="utf-8")
    nuevo = re.sub(r'src="data/(datos|capas)\.js(\?v=\d+)?"', rf'src="data/\1.js?v={v}"', html)
    if nuevo != html:
        index.write_text(nuevo, encoding="utf-8", newline="")
        print(f"Versión de datos en index.html: {v}")


def derivar_pasos(g):
    """Tipo de estructura a partir de other_tags de OSM."""
    t = g["other_tags"].fillna("")
    g["estructura"] = np.select(
        [t.str.contains('"tunnel"=>"(?:yes|building_passage|culvert)"', regex=True), t.str.contains('"bridge"=>', regex=False)],
        ["Túnel / paso bajo nivel", "Puente / paso sobre nivel"], "Otro desnivel")
    g["vía"] = g["highway"].map({"motorway": "Autopista", "motorway_link": "Enlace de autopista", "trunk": "Troncal",
                                 "primary": "Primaria", "primary_link": "Enlace primaria", "secondary": "Secundaria",
                                 "secondary_link": "Enlace secundaria", "tertiary": "Terciaria", "tertiary_link": "Enlace terciaria",
                                 "residential": "Residencial", "unclassified": "Local"}).fillna(g["highway"])
    return g


def derivar_siniestros(g):
    """Agrupa los 21 tipos de siniestro de Carabineros en 7 categorías."""
    grupos = {
        "Colisión lateral": ["COLISION LATERAL", "CHOQUE LATERAL", "CHOQUE LADO/LADO", "CHOQUE LADO/FRENTE",
                             "CHOQUE FRENTE/LADO", "CHOQUE LADO/POSTERIOR", "CHOQUE POSTERIOR/LADO"],
        "Colisión frontal": ["COLISION FRONTAL", "CHOQUE FRONTAL", "CHOQUE FRENTE/FRENTE"],
        "Colisión por alcance": ["COLISION POR ALCANCE", "CHOQUE FRENTE/POSTERIOR", "CHOQUE POSTERIOR/FRENTE",
                                 "CHOQUE POSTERIOR/POSTERIOR", "CHOQUE POSTERIOR"],
        "Colisión perpendicular": ["COLISION PERPENDICULAR"],
        "Volcadura / caída": ["VOLCADURA"],
        "Atropello": ["ATROPELLO"],
    }
    mapa = {t: grp for grp, ts in grupos.items() for t in ts}
    g["tipo_grupo"] = g["tipo"].str.strip().str.upper().map(mapa).fillna("Otro / sin especificar")
    return g


def derivar_osm(g):
    """Ciclovías OSM (exportación directa de etiquetas): resume las etiquetas en campos legibles."""
    g = g[~g["@id"].astype(str).str.startswith("relation/")].copy()   # rutas (relaciones) duplican los tramos
    col = lambda k: g[k].fillna("").astype(str) if k in g.columns else pd.Series("", index=g.index)
    hw = col("highway")
    cw = col("cycleway") + " " + col("cycleway:left") + " " + col("cycleway:right") + " " + \
        col("cycleway:both") + " " + col("cycleway:lanes")
    g["tipo_infra"] = np.select(
        [hw == "construction", hw == "cycleway", cw.str.contains("track"),
         cw.str.contains(r"(?<!shared_)lane", regex=True), cw.str.contains("shared_lane")],
        ["En construcción", "Ciclovía exclusiva (vía propia)", "Ciclovía segregada junto a la calzada",
         "Ciclobanda pintada en la calzada", "Pista compartida con vehículos"], "Calle con ciclovía (sin detalle)")
    g["vía"] = hw.map({"primary": "Primaria", "primary_link": "Enlace primaria", "secondary": "Secundaria",
                       "secondary_link": "Enlace secundaria", "tertiary": "Terciaria", "tertiary_link": "Enlace terciaria",
                       "residential": "Residencial", "unclassified": "Local", "living_street": "Calle de convivencia",
                       "service": "Servicio", "motorway_link": "Enlace de autopista"})
    sup = col("cycleway:surface").where(col("cycleway:surface") != "", col("surface"))
    g["superficie"] = sup.map({"asphalt": "Asfalto", "concrete": "Hormigón", "paved": "Pavimentada",
                               "paving_stones": "Adoquín", "compacted": "Compactada", "gravel": "Grava",
                               "fine_gravel": "Maicillo", "ground": "Tierra", "dirt": "Tierra", "unpaved": "Sin pavimentar"})
    g["sentido"] = np.where(hw != "cycleway", None,
                            col("oneway").map({"yes": "Un sentido", "no": "Doble sentido"}))
    g["iluminada"] = col("lit").map({"yes": "Sí", "no": "No"})
    g["osm_id"] = g["@id"]
    return g


def derivar_fact_tramos(g):
    """name = "<sistema>_<eje>_<tramo>" (ej. "NS_SD_Matta a Copiapo") -> campos eje y tramo.
    Si name no trae el prefijo del sistema (ej. VM, exportado de KMZ), el eje sale de la última carpeta de
    "folders" ("Vicuna Mackenna; Pio Nono" -> "Pio Nono") y el tramo es el name completo."""
    nombre = g["name"].fillna("").astype(str).str.strip()
    partes = nombre.str.split("_", n=2, expand=True).reindex(columns=[0, 1, 2])
    con_codigo = partes[0].eq(g["sistema"]) & partes[2].notna()
    carpeta = g["folders"].fillna("").astype(str) if "folders" in g.columns else pd.Series("", index=g.index)
    eje_carpeta = carpeta.str.split(";").map(lambda xs: xs[-1].strip() if len(xs) > 1 else None)
    g["eje"] = partes[1].where(con_codigo, eje_carpeta)
    g["tramo"] = partes[2].where(con_codigo, nombre)
    # "<EJE>_<tramo>" sin el código del sistema (ej. Bonilla: "GOB_Serrano a La Estrella")
    corto = nombre.str.extract(r"^([A-ZÁÉÍÓÚÑ]{2,5})_(.+)$")
    solo_eje = ~con_codigo & corto[0].notna()
    g.loc[solo_eje, "eje"] = corto.loc[solo_eje, 0]
    g.loc[solo_eje, "tramo"] = corto.loc[solo_eje, 1].str.strip()
    g["factibilidad"] = g["factibilidad"].fillna("").str.strip()
    return g


def derivar_emplazamiento(g):
    """Eje desde "folders"; factibilidad desde "factibilidadt" (corrige "En dise�o" -> "En diseño")."""
    carpeta = g["folders"].fillna("").astype(str) if "folders" in g.columns else pd.Series("", index=g.index)
    g["eje"] = carpeta.str.split(";").map(lambda xs: xs[-1].strip() if len(xs) > 1 else None)
    col = "factibilidad" if "factibilidad" in g.columns else "factibilidadt"
    g["factibilidad"] = g[col].fillna("").astype(str).str.strip().str.replace("dise�o", "diseño", regex=False)
    return g


def derivar_fact_perfiles(g):
    """Enlaces de Streetmix: quita espacios y saltos de línea sobrantes.
    num = número del pin para el círculo del mapa ("01"); titulo = "Perfil 01 · <calle>".
    Sirve para name = "01" (NS) o "Perfil 1 Providencia" (VM)."""
    import re
    if "perfil_proy" in g.columns:   # un solo proyectado con el nombre corto (ej. Bonilla)
        g["perfil_proy_A"] = g["perfil_proy_A"].fillna(g["perfil_proy"]) if "perfil_proy_A" in g.columns else g["perfil_proy"]
    for k in ["perfil_existente", "perfil_proy_A", "perfil_proy_B"]:
        if k not in g.columns:
            g[k] = None
        g[k] = g[k].where(g[k].notna(), None).map(lambda s: s.strip() or None if isinstance(s, str) else None)

    def partes(nombre):
        nombre = str(nombre or "").strip()
        m = re.match(r"^(?:perfil\s*)?(\d+)\s*[-–·:_]?\s*(.*)$", nombre, re.I)
        if not m:
            return nombre, f"Perfil {nombre}" if nombre else "Perfil"
        num = m.group(1).zfill(2)
        return num, f"Perfil {num}" + (f" · {m.group(2)}" if m.group(2) else "")
    g["num"], g["titulo"] = zip(*g["name"].map(partes)) if len(g) else ([], [])
    return g


def derivar_ferias(g):
    g["horario"] = g["inicio"].fillna("?").astype(str) + " – " + g["levante"].fillna("?").astype(str)
    return g


def activar(sel, ex, g_ex):
    """Niveles (saltos) y distancia de red desde el sistema `sel` sobre la red existente."""
    if sel.empty:
        return {}, {}, vacio()
    union = sel.geometry.union_all()
    zona = union.buffer(SUPERPOSICION_M)

    toca = set(j for _, j in pares_cercanos(sel.geometry, ex, TOLERANCIA_M))
    hop, dist = {}, {}
    for j in toca:
        g = ex.geometry.iloc[j]
        solape = g.intersection(zona).length / g.length if g.length else 0
        hop[j] = 0 if solape >= SOLAPE_SISTEMA else 1
        dist[j] = 0.0

    # Saltos (BFS)
    cola = sorted(toca, key=lambda j: hop[j])
    frente = list(cola)
    while frente:
        nuevo = []
        for i in frente:
            for j in g_ex.neighbors(i):
                if j not in hop:
                    hop[j] = max(hop[i], 1) + (0 if hop[i] == 0 else 1)
                    nuevo.append(j)
        frente = nuevo

    # Distancia de red (Dijkstra; costo = largo del tramo que se recorre)
    km = ex["km_calc"].values
    heap = [(0.0, j) for j in toca]
    heapq.heapify(heap)
    while heap:
        d, i = heapq.heappop(heap)
        if d > dist.get(i, np.inf):
            continue
        paso = 0.0 if hop.get(i) == 0 else km[i]
        for j in g_ex.neighbors(i):
            nd = d + paso
            if nd < dist.get(j, np.inf):
                dist[j] = nd
                heapq.heappush(heap, (nd, j))

    # Efecto red: grafo existente + tramos del sistema
    g = g_ex.copy()
    sid = [("s", k) for k in range(len(sel))]
    g.add_nodes_from(sid)
    for k, j in pares_cercanos(sel.geometry, ex, TOLERANCIA_M):
        g.add_edge(("s", k), j)
    for a, b in pares_cercanos(sel.geometry, sel.reset_index(drop=True), TOLERANCIA_M):
        if a < b:
            g.add_edge(("s", a), ("s", b))
    comps_sis = [c for c in nx.connected_components(g) if any(isinstance(n, tuple) for n in c)]
    km_nuevos = sel.loc[~sel[CAMPO_TIPO].map(es_existente), "km_calc"].sum()
    frag, km_red, km_mayor = set(), 0.0, 0.0
    for c in comps_sis:
        ex_n = [n for n in c if not isinstance(n, tuple)]
        fr = set(ex.loc[ex_n, "comp"])
        frag |= fr
        km_red += ex.loc[ex_n, "km_calc"].sum()
        km_mayor = max([km_mayor] + [ex.loc[ex.comp == f, "km_calc"].sum() for f in fr])
    km_red += km_nuevos

    n1 = [j for j, h in hop.items() if h == 1]
    return hop, dist, {
        "km_sistema": round(sel.km_calc.sum(), 2),
        "km_nuevos": round(km_nuevos, 2),
        "km_existentes_sistema": round(sel.km_calc.sum() - km_nuevos, 2),
        "tramos_nivel1": len(n1),
        "km_nivel1": round(ex.loc[n1, "km_calc"].sum(), 2),
        "fragmentos_unidos": len(frag),
        "piezas_sistema": len(comps_sis),
        "km_red_conectada": round(km_red, 1),
        "km_mayor_previa": round(km_mayor, 1),
    }


def vacio():
    return {k: 0 for k in ["km_sistema", "km_nuevos", "km_existentes_sistema", "tramos_nivel1", "km_nivel1",
                           "fragmentos_unidos", "piezas_sistema", "km_red_conectada", "km_mayor_previa"]}


def calcular_brechas(sis, ex):
    """Extremos sueltos (sin otro tramo a <= tol) con un tramo a <= BRECHA_MAX_M."""
    todo = pd.concat([
        ex[["geometry", "comp"]].assign(capa="existente", nombre=ex.get("EJE_VIA", "")),
        sis[["geometry"]].assign(comp=-1, capa="sistema", nombre=sis[CAMPO_NOMBRE].fillna(
            sis[CAMPO_SISTEMA].astype(str) + " (" + sis[CAMPO_TIPO].astype(str) + ")")),
    ], ignore_index=True)
    todo = gpd.GeoDataFrame(todo, geometry="geometry", crs=ex.crs)
    zona = sis.geometry.union_all().buffer(RADIO_BRECHAS_M)
    sidx = todo.sindex
    filas, vistos = [], set()
    for i, geom in enumerate(todo.geometry):
        for linea in getattr(geom, "geoms", [geom]):
            for xy in (linea.coords[0], linea.coords[-1]):
                p = Point(xy)
                if not zona.contains(p):
                    continue
                cand = [j for j in sidx.query(p, predicate="dwithin", distance=BRECHA_MAX_M) if j != i]
                if not cand:
                    continue
                dists = [(todo.geometry.iloc[j].distance(p), j) for j in cand]
                if min(dists)[0] <= TOLERANCIA_M:
                    continue  # extremo conectado
                d, j = min(dists)
                par = tuple(sorted((i, j)))
                if par in vistos:
                    continue
                vistos.add(par)
                ci, cj = todo.comp.iloc[i], todo.comp.iloc[j]
                filas.append({
                    "largo_m": round(d),
                    "desde": f"{todo.capa.iloc[i]}: {todo.nombre.iloc[i]}",
                    "hacia": f"{todo.capa.iloc[j]}: {todo.nombre.iloc[j]}",
                    "une_fragmentos": bool(ci != cj or ci == -1),
                    "geometry": shortest_line(p, todo.geometry.iloc[j]),
                })
    return gpd.GeoDataFrame(filas, geometry="geometry", crs=ex.crs) if filas else \
        gpd.GeoDataFrame(columns=["largo_m", "geometry"], geometry="geometry", crs=ex.crs)


def a_geojson(gdf, decimales=6, simplificar=1.0):
    g = gdf.copy()
    g["geometry"] = g.geometry.simplify(simplificar)
    g = g.to_crs("EPSG:4326")
    fc = json.loads(g.to_json(na="null", drop_id=True))

    def redondear(c):
        return [round(c[0], decimales), round(c[1], decimales)] if isinstance(c[0], float) else [redondear(x) for x in c]

    for f in fc["features"]:
        if f["geometry"]:
            f["geometry"]["coordinates"] = redondear(f["geometry"]["coordinates"])
        for k, v in list(f["properties"].items()):
            if isinstance(v, float) and v.is_integer() and k.startswith("h_"):
                f["properties"][k] = int(v)
    return fc


if __name__ == "__main__":
    main()
