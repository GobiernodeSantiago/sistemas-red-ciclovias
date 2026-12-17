// Actores clave y conflictos territoriales (visor interno).
// Lee window.ACTORES (data/actores.js, generado por procesamiento/procesar_actores.py desde la ficha Excel)
// y lo agrega a las pestañas de sistema: capas en el mapa, panel izquierdo, leyenda y fichas de tramo.
// Si data/actores.js no existe, el visor funciona igual que la versión pública.
(() => {
  const A = window.ACTORES;
  if (!A || !A.actores) return;

  // ---------- Colores (una sola codificación por concepto)
  const POSTURA = [["A favor", "#1a9850"], ["Condicionada", "#f2a541"], ["Neutral", "#8c8c8c"], ["En contra", "#d73027"],
    ["Desconocida", "#c9c9c9"]];
  // tonos café-naranjo: no se confunden con los colores de factibilidad (rojo = Baja, amarillo = Media)
  const GRAVEDAD = [["Alta", "#7f2704"], ["Media", "#d94801"], ["Baja", "#fdae6b"]];
  const ETAPA = "#3b3486", GRIS_TRAMO = "#a3a0ad";   // color de la etapa 3 y de los tramos en gris
  const SIN_CLASIF = "#9e9e9e", RESUELTO = "#cfcfcf";
  const RELACION = [["Alianza", "#1a9850"], ["Coordinación formal", "#52514e"],
    ["Dependencia (financia, aprueba, opera)", "#2a78d6"], ["Tensión o conflicto", "#d73027"]];
  const PROM = ["Definitivo", "Dominante", "Peligroso", "Dependiente", "Latente: dormido", "Latente: discrecional",
    "Latente: demandante", "No prioritario"];
  const colPostura = p => (POSTURA.find(x => x[0] === p) || POSTURA[4])[1];
  const rango = p => { const i = PROM.indexOf(p); return i < 0 ? PROM.length : i; };
  const LETRA = { "Municipio": "M", "Organismo regional o nacional": "E", "Operador de transporte": "T",
    "Concesionaria o empresa de servicios": "S", "Organización territorial": "V", "Organización funcional": "F",
    "Comercio o gremio": "C", "Feria libre": "L", "Equipamiento (educación, salud, culto, deporte)": "Q",
    "Organización ciclista o sociedad civil": "B", "Academia": "U" };
  const letra = t => LETRA[t] || "O";

  const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const actores = A.actores, conflictos = A.conflictos || [], relaciones = A.relaciones || [], prensa = A.prensa || [];
  const porId = Object.fromEntries(actores.map(a => [a.id, a]));
  const conUbic = x => x.lat != null && x.lon != null;
  const ll = x => [x.lon, x.lat];

  // ---------- Distancias en metros (aprox. plana, suficiente a escala urbana)
  const KX = 111320 * Math.cos(33.45 * Math.PI / 180), KY = 110540;
  const dist = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);
  const distSeg = (p, a, b) => {
    const ax = (a[0] - p[0]) * KX, ay = (a[1] - p[1]) * KY, bx = (b[0] - p[0]) * KX, by = (b[1] - p[1]) * KY;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    return Math.hypot(ax + t * dx, ay + t * dy);
  };
  const partes = g => g.type === "MultiLineString" ? g.coordinates : [g.coordinates];
  const distLinea = (pt, g) => Math.min(...partes(g).flatMap(c => c.slice(1).map((v, i) => distSeg(pt, c[i], v))));

  // ---------- Tramos por su etiqueta de la ficha («NS · SD · Franklin a Matta») y alcance lineal
  const etiqueta = p => [p.sistema, p.eje, p.tramo || p.name].filter(x => x && x !== "(sin nombre)").join(" · ");
  const porEtiqueta = {};
  DETALLE.filter(d => !d.partes && d.tramos?.length).forEach(d => d.tramos.forEach(t => porEtiqueta[norm(etiqueta(t.properties))] ??= t));
  const tramoEtq = e => e ? porEtiqueta[norm(e)] || null : null;
  const esLineal = c => /^(tramo|varios)/i.test(c.alcance || "") && !!tramoEtq(c.desde);
  const aprox = c => /^aprox/i.test(c.precision || "");
  for (const c of conflictos) {
    if (!esLineal(c)) continue;
    const d = DETALLE.find(s => s.cod === c.sistema), t0 = tramoEtq(c.desde), t1 = tramoEtq(c.hasta) || t0;
    const [k0, k1] = [t0.properties._k, t1.properties._k].sort((a, b) => a - b);
    c._tramos = d.orden.filter(t => t.properties._k >= k0 && t.properties._k <= k1);
    c._km = c._tramos.reduce((a, t) => a + (t.properties.km_geom || 0), 0);
  }

  // ---------- Conflictos puntuales de la ficha (los puntos de conflicto de la etapa 2 no se mezclan con estos)
  const nuevos = [];
  for (const c of conflictos) {
    if (c._tramos) continue;
    if (conUbic(c)) nuevos.push(c);
    else if (tramoEtq(c.desde)) {   // puntual sin coordenadas: en el medio de su tramo
      const vs = []; (function w(x) { typeof x[0] === "number" ? vs.push(x) : x.forEach(w); })(tramoEtq(c.desde).geometry.coordinates);
      [c.lon, c.lat] = vs[Math.floor(vs.length / 2)]; c._aprox = true; nuevos.push(c);
    }
  }
  // tramo de cada actor y conflicto: por eje y nombre del tramo; si no, el tramo más cercano a su ubicación
  function tramoDe(x) {
    const d = DETALLE.find(s => s.cod === x.sistema);
    if (!d || !d.tramos?.length) return null;
    const te = tramoEtq(x.desde);
    if (te) return te;
    if (x.tramo) {
      const t = d.tramos.find(f => norm(f.properties.tramo) === norm(x.tramo) && (!x.eje || norm(f.properties.eje) === norm(x.eje)));
      if (t) return t;
    }
    if (!conUbic(x)) return null;
    let mejor = null, dm = 150;
    for (const t of d.tramos) { const dd = distLinea(ll(x), t.geometry); if (dd < dm) { dm = dd; mejor = t; } }
    return mejor;
  }
  [...actores, ...conflictos].forEach(x => { const t = tramoDe(x); x._ti = t ? t.properties._i : null; x._tnom = t?.properties.tramo; });
  conflictos.forEach(c => c._tis = c._tramos ? c._tramos.map(t => t.properties._i) : c._ti != null ? [c._ti] : []);
  const conflictosDe = idA => conflictos.filter(c => (c.actores || []).includes(idA));
  const relacionesDe = idA => relaciones.filter(r => r.a === idA || r.b === idA);

  // ---------- Estilos
  const css = document.createElement("style");
  css.textContent = `
  .actSec h2 { margin-top: 22px; }
  .actEj { background: #fff7cc; border-radius: 6px; padding: 6px 8px; font-size: 11.5px; color: var(--ink); margin: 0 0 8px; }
  .actKpis { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .actKpis .kpi b { font-size: 17px; }
  .actH3 { font-size: 11.5px; font-weight: 600; margin: 12px 0 4px; color: var(--ink); }
  .actMatriz svg { width: 100%; height: auto; display: block; }
  .actMatriz .pt { cursor: pointer; }
  .actMatriz .pt:hover circle { stroke: #111; stroke-width: 2; }
  .actLista { display: flex; flex-direction: column; gap: 1px; }
  .actGrupo { font-size: 10.5px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); margin: 8px 0 2px; }
  .actFila { display: flex; align-items: flex-start; gap: 7px; border: 0; background: none; font: inherit; text-align: left;
    padding: 4px; margin: 0 -4px; border-radius: 5px; cursor: pointer; color: var(--ink); width: calc(100% + 8px); }
  .actFila:hover { background: #f0efec; }
  .actFila i { flex: none; width: 16px; height: 16px; border-radius: 50%; display: grid; place-items: center; font-style: normal;
    font-size: 9px; font-weight: 700; color: #fff; margin-top: 1px; box-shadow: 0 0 0 1.5px #fff; }
  .actFila span { font-size: 12px; line-height: 1.3; }
  .actFila small { display: block; color: var(--muted); font-size: 11px; }
  .actDet { font-size: 11.5px; color: var(--ink-2); padding: 0 0 6px 23px; }
  .actFiltros { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; }
  .actFiltros button { border: 1px solid var(--line); background: #fff; border-radius: 12px; font: inherit; font-size: 11px;
    padding: 2px 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
  .actFiltros button[aria-pressed="false"] { opacity: .45; }
  .actFiltros i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
  .pop .actFicha { max-height: 260px; overflow-y: auto; margin-top: 6px; border-top: 1px solid var(--line); padding-top: 6px; }
  .pop .actFicha h4 { margin: 6px 0 2px; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); }
  .pop .actFicha ul { margin: 0; padding-left: 16px; }
  .pop .actFicha li { margin: 1px 0; }
  .pop .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; vertical-align: 0; }
  #app.etapa3 #abrirMetodo { background: ${ETAPA}; border: 1px solid ${ETAPA}; color: #fff; }
  #app.etapa3 #abrirMetodo .n { background: #fff; color: ${ETAPA}; }
  #app.etapa3 #abrirMetodo small { color: #fff; }
  #abrirMetodo small { text-decoration: underline; }
  #app.etapa3 #vistas { background: #dcd9ec; }
  #app.etapa3 #vistas button[aria-pressed="true"] { box-shadow: inset 0 3px 0 ${ETAPA}; }
  #app.etapa3 #mapWrap { box-shadow: inset 0 0 0 4px ${ETAPA}; }
  #app.etapa3 #map { margin: 4px; }
  #app.etapa3 .pasos .paso:not(a) { cursor: pointer; background: #fff; }
  #app.etapa3 .pasos .paso:not(a) .n { background: #e9e8e3; color: var(--ink-2); }
  #app.etapa3 #panelDer .cab h2 { color: ${ETAPA}; }
  .actIr { display: flex; align-items: center; gap: 8px; width: 100%; margin: 14px 0 0; padding: 9px 10px; border-radius: 8px;
    border: 1px solid #cfcbe6; background: #f4f3fb; font: inherit; font-size: 12.5px; color: var(--ink); cursor: pointer; text-align: left; }
  .actIr:hover { background: #ebe9f7; }
  .actIr b { color: ${ETAPA}; }
  .actEtapa { font-size: 11.5px; color: var(--ink-2); margin: -4px 0 10px; }
  #leySis .actLey { border-top: 1px solid var(--line); margin-top: 8px; padding-top: 6px; }
  #leySis .actLey .fila { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--ink-2); padding: 1px 0 1px 22px; }
  #leySis .actLey .fila i { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex: none; }
  `;
  document.head.appendChild(css);

  // ---------- Estado de la vista
  let verAct = true, verRel = false, verLin = true, verPtoConf = true;
  let modo = false;   // etapa 3 activa: el mapa muestra sólo actores y conflictos (la factibilidad queda en gris)
  const posturasOn = new Set(POSTURA.map(p => p[0]));
  const codsVista = () => { const d = detActual(); return d ? subsDe(d).map(s => s.cod) : []; };
  const enVista = x => codsVista().includes(x.sistema);
  const hayDatos = d => d && (d.partes ? d.subs : [d]).some(s => actores.some(a => a.sistema === s.cod) ||
    conflictos.some(c => c.sistema === s.cod));

  // ---------- Capas del mapa
  const fc = features => ({ type: "FeatureCollection", features });
  function datosMapa() {
    const act = actores.filter(conUbic).map(a => ({ type: "Feature", geometry: { type: "Point", coordinates: ll(a) },
      properties: { id: a.id, sistema: a.sistema, postura: a.postura || "Desconocida", r: 11 - Math.min(rango(a.prominencia), 6),
        letra: letra(a.tipo) } }));
    const rel = relaciones.filter(r => porId[r.a] && porId[r.b] && conUbic(porId[r.a]) && conUbic(porId[r.b]) &&
      r.tipo !== "Sin relación conocida").map(r => ({ type: "Feature",
      geometry: { type: "LineString", coordinates: [ll(porId[r.a]), ll(porId[r.b])] },
      properties: { id: r.id, tipo: r.tipo, sistema: porId[r.a].sistema, w: r.intensidad === "Alto" ? 4 : r.intensidad === "Medio" ? 2.5 : 1.5 } }));
    const nue = nuevos.map(c => ({ type: "Feature", geometry: { type: "Point", coordinates: ll(c) },
      properties: { cid: c.id, sistema: c.sistema, _grav: c.gravedad || "", _est: c.estado || "" } }));
    const ocup = {};
    const lin = conflictos.filter(c => c._tramos).flatMap(c => {
      const slot = Math.max(0, ...c._tramos.map(t => ocup[t.properties.sistema + t.properties._i] || 0));
      c._tramos.forEach(t => ocup[t.properties.sistema + t.properties._i] = slot + 1);
      return c._tramos.map(t => ({ type: "Feature", geometry: t.geometry,
        properties: { cid: c.id, sistema: c.sistema, _grav: c.gravedad || "", _est: c.estado || "", off: 11 + slot * 7, aprox: aprox(c) } }));
    });
    return { act, rel, nue, lin };
  }
  const colorConf = ["case", ["==", ["get", "_est"], "Resuelto"], RESUELTO,
    ["match", ["get", "_grav"], ...GRAVEDAD.flat(), SIN_CLASIF]];
  function crearCapas() {
    if (map.getSource("act-actores")) return;
    const { act, rel, nue, lin } = datosMapa();
    map.addSource("act-lin", { type: "geojson", data: fc(lin) });
    map.addSource("act-actores", { type: "geojson", data: fc(act) });
    map.addSource("act-rel", { type: "geojson", data: fc(rel) });
    map.addSource("act-conf", { type: "geojson", data: fc(nue) });
    // velo de color sobre el mapa base en la etapa 3 (bajo las capas del sistema)
    map.addSource("act-velo", { type: "geojson", data: { type: "Feature", properties: {},
      geometry: { type: "Polygon", coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]] } } });
    map.addLayer({ id: "act-velo", type: "fill", source: "act-velo", layout: { visibility: "none" },
      paint: { "fill-color": ETAPA, "fill-opacity": 0.1 } }, ["det-emplaz-casing", "det-casing"].find(id => map.getLayer(id)));
    const oculto = { visibility: "none" };
    const texto = { "text-size": 10, "text-allow-overlap": true, "text-ignore-placement": true,
      "text-font": ["Montserrat Medium", "Open Sans Bold", "Noto Sans Regular"] };
    map.addLayer({ id: "act-rel", type: "line", source: "act-rel", layout: { ...oculto, "line-cap": "round" },
      paint: { "line-color": ["match", ["get", "tipo"], ...RELACION.flatMap(r => [r[0], r[1]]), "#888"],
        "line-width": ["get", "w"], "line-opacity": 0.85 } });
    const pintaLin = { "line-color": colorConf, "line-width": 5, "line-offset": ["get", "off"], "line-opacity": 0.9 };
    map.addLayer({ id: "act-lin", type: "line", source: "act-lin", filter: ["!", ["get", "aprox"]],
      layout: { ...oculto, "line-cap": "butt" }, paint: pintaLin });
    map.addLayer({ id: "act-lin-aprox", type: "line", source: "act-lin", filter: ["get", "aprox"],
      layout: { ...oculto, "line-cap": "butt" }, paint: { ...pintaLin, "line-dasharray": [1.2, 0.8] } });
    map.addLayer({ id: "act-conf", type: "circle", source: "act-conf", layout: oculto,
      paint: { "circle-color": colorConf, "circle-radius": 9, "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
    map.addLayer({ id: "act-conf-n", type: "symbol", source: "act-conf", layout: { ...oculto, ...texto, "text-field": "+" },
      paint: { "text-color": "#fff" } });
    map.addLayer({ id: "act-act", type: "circle", source: "act-actores", layout: oculto,
      paint: { "circle-color": ["match", ["get", "postura"], ...POSTURA.flat(), "#c9c9c9"], "circle-radius": ["get", "r"],
        "circle-stroke-color": "#111", "circle-stroke-width": 1.5 } });
    map.addLayer({ id: "act-act-n", type: "symbol", source: "act-actores", layout: { ...oculto, ...texto, "text-field": ["get", "letra"] },
      paint: { "text-color": "#fff" } });
    for (const id of ["act-act", "act-conf", "act-lin", "act-lin-aprox"]) {
      map.on("mouseenter", id, () => { if (!window.EDICION?.capa) map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", id, () => { if (!window.EDICION?.capa) map.getCanvas().style.cursor = ""; });
    }
    actualizarMapa();
  }
  let pinturaOrig = null;
  function pintura() {
    if (!map.getLayer("det-tramos")) return;
    pinturaOrig ??= { tramos: map.getPaintProperty("det-tramos", "line-color"),
      emplaz: map.getLayer("det-emplaz") && map.getPaintProperty("det-emplaz", "line-color") };
    map.setPaintProperty("det-tramos", "line-color", modo ? GRIS_TRAMO : pinturaOrig.tramos);
    map.setPaintProperty("det-tramos", "line-width", modo ? 4 : 5);
    if (pinturaOrig.emplaz) map.setPaintProperty("det-emplaz", "line-color", modo ? GRIS_TRAMO : pinturaOrig.emplaz);
    // la etapa 3 no muestra los puntos de conflicto ni los perfiles de la etapa 2
    if (detActual()) {
      ["det-perf", "det-perf-n"].forEach(id => vis(id, !modo && verPerf));
      ["det-conf", "det-conf-n"].forEach(id => vis(id, !modo && verConf));
    }
    map.getStyle().layers.filter(l => l.id.startsWith("base-")).forEach(l => {
      map.setPaintProperty(l.id, "raster-saturation", modo ? -0.85 : 0);
      map.setPaintProperty(l.id, "raster-contrast", modo ? -0.15 : 0);
    });
    if (map.getLayer("act-velo")) vis("act-velo", modo && !!detActual());
  }
  const _ponerBase = ponerBase;
  ponerBase = async function (base) { await _ponerBase(base); pintura(); };
  function actualizarMapa() {
    pintura();
    if (!map.getLayer("act-act")) return;
    const d = detActual(), on = modo && !!d && hayDatos(d), cods = codsVista();
    const filtro = ["in", ["get", "sistema"], ["literal", cods]];
    const filtroAct = ["all", filtro, ["in", ["get", "postura"], ["literal", [...posturasOn]]]];
    [["act-act", verAct, filtroAct], ["act-act-n", verAct, filtroAct], ["act-rel", verRel, filtro],
      ["act-lin", verLin, filtro], ["act-lin-aprox", verLin, filtro],
      ["act-conf", verPtoConf, filtro], ["act-conf-n", verPtoConf, filtro]]
      .forEach(([id, ver, f]) => {
        if (id.startsWith("act-lin")) f = ["all", f, id === "act-lin" ? ["!", ["get", "aprox"]] : ["get", "aprox"]];
        map.setFilter(id, f); vis(id, on && ver);
      });
    // actores y relaciones encima de los puntos del sistema
    ["act-lin", "act-lin-aprox", "act-rel", "act-conf", "act-conf-n", "act-act", "act-act-n"].forEach(id => map.moveLayer(id));
  }

  // ---------- Ventanas (popups)
  const fila = (k, v) => v ? `<tr><td>${k}</td><td>${v}</td></tr>` : "";
  const enlace = u => /^https?:\/\//.test(u || "") ? ` <a href="${esc(u)}" target="_blank" rel="noopener">ver ↗</a>` : "";
  const nomActor = id => porId[id] ? `<span class="dot" style="background:${colPostura(porId[id].postura)}"></span>${esc(porId[id].nombre)}` : esc(id);
  function htmlActor(a) {
    const rels = relacionesDe(a.id).filter(r => r.tipo !== "Sin relación conocida");
    const cfs = conflictosDe(a.id);
    return `<b>${esc(a.nombre)}</b><table>${fila("Tipo", esc(a.tipo))}${fila("Ámbito", esc(a.ambito))}${fila("Rol", esc(a.rol))}
      ${fila("Postura", a.postura ? `<span class="dot" style="background:${colPostura(a.postura)}"></span>${esc(a.postura)}` : "")}
      ${fila("Influencia / interés", [a.influencia, a.interes].filter(Boolean).map(esc).join(" / "))}
      ${fila("Cuadrante", esc(a.cuadrante))}${fila("Prominencia", esc(a.prominencia))}
      ${fila("Tramo", esc([a.eje, a._tnom || a.tramo].filter(Boolean).join(" · ")))}${fila("Comuna", esc(a.comuna))}
      ${fila("Temas", esc(a.temas))}${fila("Canal", esc(a.canal))}
      ${fila("Fuente", esc([a.fuente, a.fecha].filter(Boolean).join(", ")) + enlace(a.enlace))}</table>
      ${rels.length || cfs.length ? `<div class="actFicha">
        ${rels.length ? `<h4>Relaciones</h4><ul>${rels.map(r => `<li>${esc(r.tipo)} con ${nomActor(r.a === a.id ? r.b : r.a)}${
          r.descripcion ? `: ${esc(r.descripcion)}` : ""}</li>`).join("")}</ul>` : ""}
        ${cfs.length ? `<h4>Conflictos</h4><ul>${cfs.map(c => `<li>${esc(c.titulo)}${c.gravedad ? ` (${esc(c.gravedad)})` : ""}</li>`).join("")}</ul>` : ""}
      </div>` : ""}
      ${A.ejemplo ? `<p class="cmp-nota">Dato ficticio de ejemplo.</p>` : ""}`;
  }
  const fmtFecha = (a, b) => [a, b && b !== a ? `act. ${b}` : ""].filter(Boolean).join(", ");
  function htmlConflicto(c) {
    const ubic = c._tramos ? `${esc(c.desde)}${c.hasta && c.hasta !== c.desde ? ` → ${esc(c.hasta)}` : ""} (${fmt(c._km, 2)} km)` :
      esc(c.desde || c._tnom || "");
    return `<table>${fila("Categoría", esc(c.categoria))}
      ${fila("Gravedad", c.gravedad ? `<span class="dot" style="background:${(GRAVEDAD.find(g => g[0] === c.gravedad) || [])[1]}"></span>${esc(c.gravedad)}` : "")}
      ${fila("Estado", esc(c.estado))}${fila("Etapa", esc(c.etapa))}
      ${fila("Alcance", esc(c.alcance))}${fila("Ubicación", ubic)}${fila("Lado", esc(c.lado))}
      ${fila("Precisión", esc(c.precision) + (c._aprox ? " (dibujado en el medio del tramo)" : ""))}
      ${fila("Descripción", esc(c.descripcion))}${fila("Impacto en el diseño", esc(c.impacto))}
      ${fila("Actores", (c.actores || []).map(nomActor).join("<br>"))}${fila("Medida", esc(c.medida))}
      ${fila("Próximo paso", esc(c.proximo))}${fila("Responsable", esc(c.responsable))}
      ${fila("Fuente", esc([c.fuente, fmtFecha(c.fecha, c.actualizado)].filter(Boolean).join(", ")) + enlace(c.enlace))}</table>
      ${A.ejemplo ? `<p class="cmp-nota">Datos de ejemplo: gravedad, estado y actores son ficticios.</p>` : ""}`;
  }
  // Ficha de tramo: actores, conflictos, prensa y contexto (siniestros y ferias cercanas)
  function htmlTramo(p) {
    const d = DETALLE.find(s => s.cod === p.sistema), t = d?.tramos[p._i];
    if (!t) return "";
    const acts = actores.filter(a => a.sistema === p.sistema && a._ti === p._i).sort((a, b) => rango(a.prominencia) - rango(b.prominencia));
    const cfs = conflictos.filter(c => c.sistema === p.sistema && c._tis.includes(p._i));
    const notas = prensa.filter(n => n.sistema === p.sistema && (!n.eje || norm(t.properties.tramo).includes(norm(n.eje)) ||
      norm(n.eje).includes(norm(p.eje)) || acts.some(a => String(n.ids || "").includes(a.id))));
    const cerca = (lista, m) => (lista?.features || []).filter(f => f.geometry?.type === "Point" && distLinea(f.geometry.coordinates, t.geometry) <= m);
    const sin = cerca(REF.siniestros, 50), fer = cerca(REF.ferias, 100);
    const graves = sin.filter(f => (f.properties.fall || 0) + (f.properties.grav || 0) > 0).length;
    return `<div class="actFicha">
      <h4>Actores (${acts.length})</h4>${acts.length ? `<ul>${acts.map(a => `<li>${nomActor(a.id)}${a.prominencia ? ` · ${esc(a.prominencia)}` : ""}</li>`).join("")}</ul>` : "<p>Sin registros.</p>"}
      <h4>Conflictos de la ficha (${cfs.length})</h4>${cfs.length ? `<ul>${cfs.map(c => `<li>${esc(c.titulo)}${c.gravedad ? ` (${esc(c.gravedad)})` : ""}${c.estado ? `, ${esc(c.estado).toLowerCase()}` : ""}</li>`).join("")}</ul>` : "<p>Sin registros.</p>"}
      ${notas.length ? `<h4>Prensa (${notas.length})</h4><ul>${notas.map(n => `<li>${esc(n.titular)}${enlace(n.enlace)}</li>`).join("")}</ul>` : ""}
      <h4>Contexto territorial</h4><ul>
        <li>${sin.length} siniestros con ciclistas a ≤ 50 m${sin.length ? ` (${graves} con fallecidos o lesiones graves)` : ""}</li>
        <li>${fer.length ? `Ferias a ≤ 100 m: ${fer.map(f => esc(f.properties.nombre) + (f.properties.diasTexto ? ` (${esc(f.properties.diasTexto)})` : "")).join(", ")}` : "Sin ferias a ≤ 100 m"}</li>
      </ul></div>`;
  }
  const _htmlDet = htmlDet;
  htmlDet = function (id, p) {
    let h = _htmlDet(id, p);
    if (id === "det-tramos") h += htmlTramo(p);
    return h;
  };
  function abrirPop(lngLat, html) {
    return new maplibregl.Popup({ maxWidth: "320px" }).setLngLat(lngLat).setHTML(`<div class="pop">${html}</div>`).addTo(map);
  }
  const _popup = popup;
  popup = function (e) {
    const capas = ["act-act", "act-conf", "act-lin", "act-lin-aprox"].filter(id => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
    const caja = [[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]];
    const f = capas.length && map.queryRenderedFeatures(caja, { layers: capas })[0];
    if (!f) return _popup(e);
    if (f.layer.id === "act-act") return abrirPop(f.geometry.coordinates, htmlActor(porId[f.properties.id]));
    const c = conflictos.find(x => x.id === f.properties.cid);
    abrirPop(f.geometry.type === "Point" ? f.geometry.coordinates : e.lngLat, `<b>${esc(c.titulo)}</b>${htmlConflicto(c)}`);
  };
  function irActor(a) {
    if (!conUbic(a)) return;
    map.flyTo({ center: ll(a), zoom: Math.max(map.getZoom(), 16), duration: 700 });
    map.once("moveend", () => abrirPop(ll(a), htmlActor(a)));
  }

  // ---------- Panel izquierdo: indicadores, matriz poder–interés y lista por prominencia
  function htmlMatriz(lista) {
    const W = 300, H = 210, x0 = 44, y0 = 8, cw = (W - x0 - 6) / 3, ch = (H - y0 - 30) / 3;
    const niveles = ["Bajo", "Medio", "Alto"];
    const fondo = (ix, iy) => iy === 2 ? (ix === 0 ? "#f4f1ea" : "#fbe9e7") : (ix === 0 ? "#f7f7f5" : "#eef4fb");
    let s = "";
    for (let iy = 0; iy < 3; iy++) for (let ix = 0; ix < 3; ix++)
      s += `<rect x="${x0 + ix * cw}" y="${y0 + (2 - iy) * ch}" width="${cw - 2}" height="${ch - 2}" rx="4" fill="${fondo(ix, iy)}"/>`;
    const rot = [["Gestionar de cerca", x0 + cw * 2 - 1, y0 + 12], ["Mantener satisfecho", x0 + cw / 2 - 1, y0 + 12],
      ["Mantener informado", x0 + cw * 2 - 1, y0 + ch + 12], ["Monitorear", x0 + cw / 2 - 1, y0 + ch * 2 + 12]];
    s += rot.map(([t, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="8.5" fill="#898781">${t}</text>`).join("");
    niveles.forEach((n, i) => {
      s += `<text x="${x0 + i * cw + cw / 2}" y="${H - 16}" text-anchor="middle" font-size="9" fill="#52514e">${n}</text>`;
      s += `<text x="${x0 - 5}" y="${y0 + (2 - i) * ch + ch / 2 + 3}" text-anchor="end" font-size="9" fill="#52514e">${n}</text>`;
    });
    s += `<text x="${x0 + 1.5 * cw}" y="${H - 3}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#0b0b0b">Interés →</text>`;
    s += `<text transform="translate(10 ${y0 + 1.5 * ch}) rotate(-90)" text-anchor="middle" font-size="9.5" font-weight="600" fill="#0b0b0b">Influencia →</text>`;
    const celdas = {};
    lista.filter(a => niveles.includes(a.influencia) && niveles.includes(a.interes)).forEach(a => {
      const k = a.influencia + a.interes, i = (celdas[k] = (celdas[k] || 0) + 1) - 1;
      const ix = niveles.indexOf(a.interes), iy = niveles.indexOf(a.influencia);
      const cx = x0 + ix * cw + 14 + (i % 4) * 18, cy = y0 + (2 - iy) * ch + 26 + Math.floor(i / 4) * 17;
      s += `<g class="pt" data-id="${esc(a.id)}"><title>${esc(a.nombre)} · ${esc(a.postura || "")}</title>
        <circle cx="${cx}" cy="${cy}" r="7.5" fill="${colPostura(a.postura)}" stroke="#fff" stroke-width="1.5"/>
        <text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" pointer-events="none">${letra(a.tipo)}</text></g>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Matriz influencia e interés">${s}</svg>`;
  }
  function seccion(d) {
    const cods = subsDe(d).map(s => s.cod);
    const lista = actores.filter(a => cods.includes(a.sistema));
    const vis_ = lista.filter(a => posturasOn.has(a.postura || "Desconocida"));
    const cfs = conflictos.filter(c => cods.includes(c.sistema));
    const graves = cfs.filter(c => c.gravedad === "Alta" && c.estado !== "Resuelto").length;
    const clave = lista.filter(a => ["Definitivo", "Dominante"].includes(a.prominencia)).length;
    const contra = lista.filter(a => a.postura === "En contra").length;
    const tramosConf = new Map(); cfs.filter(c => c._tramos).forEach(c => c._tramos.forEach(t => tramosConf.set(t, t.properties.km_geom || 0)));
    const kmConf = [...tramosConf.values()].reduce((a, b) => a + b, 0);
    const grupos = PROM.concat(["Sin evaluar"]).map(g => [g, vis_.filter(a => (a.prominencia || "Sin evaluar") === g)
      .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""))]).filter(g => g[1].length);
    return `<div class="actSec"><h2>Actores y conflictos</h2>
      ${A.ejemplo ? `<p class="actEj">Datos ficticios de ejemplo para revisar el diseño (${esc(A.fuente)}).</p>` : ""}
      <div class="kpis actKpis">
        <div class="kpi"><b>${lista.length}</b><span>actores registrados</span></div>
        <div class="kpi"><b>${clave}</b><span>definitivos o dominantes</span></div>
        <div class="kpi"><b>${contra}</b><span>con postura en contra</span></div>
        <div class="kpi"><b>${graves}</b><span>conflictos graves abiertos</span></div>
        <div class="kpi wide"><b>${fmt(kmConf)} km</b><span>del sistema con algún conflicto lineal registrado</span></div>
      </div>
      <div class="actH3">Conflictos por gravedad</div>
      <div class="actLista">${[...GRAVEDAD.map(g => g[0]), ""].map(g => [g, cfs.filter(c => (c.gravedad || "") === g)
        .sort((a, b) => (b._km || 0) - (a._km || 0))]).filter(x => x[1].length).map(([g, cs]) =>
        `<div class="actGrupo">${g || "Sin clasificar"} (${cs.length})</div>` + cs.map(c => `<button class="actFila actConf" data-c="${esc(c.id)}">
          <i style="background:${c.estado === "Resuelto" ? RESUELTO : (GRAVEDAD.find(x => x[0] === c.gravedad) || [0, SIN_CLASIF])[1]};${c._tramos ? "border-radius:2px;height:6px;margin-top:6px" : ""}"></i>
          <span>${esc(c.titulo)}<small>${esc([c.categoria, c._tramos ? fmt(c._km, 2) + " km" : "puntual", c.estado].filter(Boolean).join(" · "))}</small></span></button>`).join("")).join("")}</div>
      <div class="actH3">Postura (clic para filtrar)</div>
      <div class="actFiltros">${POSTURA.map(([p, c]) => `<button data-p="${esc(p)}" aria-pressed="${posturasOn.has(p)}"><i style="background:${c}"></i>${esc(p)}</button>`).join("")}</div>
      <div class="actH3">Matriz influencia–interés</div>
      <div class="actMatriz">${htmlMatriz(vis_)}</div>
      <div class="actH3">Actores por prominencia</div>
      <div class="actLista">${grupos.map(([g, as]) => `<div class="actGrupo">${esc(g)}</div>` + as.map(a =>
        `<button class="actFila" data-id="${esc(a.id)}"><i style="background:${colPostura(a.postura)}">${letra(a.tipo)}</i>
          <span>${esc(a.nombre)}<small>${esc([a.tipo, a._tnom || a.tramo || (a.ambito && "Ámbito " + a.ambito.toLowerCase())].filter(Boolean).join(" · "))}${conUbic(a) ? "" : " · sin ubicación"}</small></span></button>
          <div class="actDet" data-det="${esc(a.id)}" hidden></div>`).join("")).join("") || `<p class="ayuda">Sin actores con esos filtros.</p>`}</div>
      <p class="nota">Letra = tipo de actor (M municipio, E organismo del Estado, T transporte, V organización territorial, C comercio, L feria, Q equipamiento, B organización ciclista, O otro). Color = postura. Fuente: ${esc(A.fuente)}, procesado el ${esc(A.generado)}. Metodología en el botón 4 de arriba.</p>
    </div>`;
  }
  const _renderSis = renderSis;
  renderSis = function (d) {
    _renderSis(d);
    const el = document.getElementById("vistaSis");
    if (!modo) {   // etapa 2 (factibilidad): sólo un acceso a la etapa 3
      if (hayDatos(d)) {
        el.insertAdjacentHTML("beforeend", `<button class="actIr" id="actIr"><span><b>Etapa 4 · Actores clave y conflictos</b><br>
          Ver los actores y conflictos de este sistema en un mapa aparte</span><span aria-hidden="true">→</span></button>`);
        document.getElementById("actIr").onclick = () => activarModo(true);
      }
      return;
    }
    document.getElementById("factLey").hidden = true;
    el.innerHTML = `<h2>${d.partes ? "" : "Sistema "}${esc(d.nombre)}</h2>
      <p class="actEtapa">Etapa 4: actores clave y conflictos. Los tramos se ven en gris; su factibilidad está en la etapa 2.</p>` +
      (hayDatos(d) ? seccion(d).replace('<h2>Actores y conflictos</h2>', "") : `<p class="ayuda">Este sistema todavía no tiene actores ni conflictos registrados.</p>`);
    const sec = el.querySelector(".actSec");
    if (!sec) return;
    sec.querySelectorAll(".actFiltros button").forEach(b => b.onclick = () => {
      const p = b.dataset.p; posturasOn.has(p) ? posturasOn.delete(p) : posturasOn.add(p);
      renderSis(d); actualizarMapa();
    });
    const elegir = id => {
      const a = porId[id];
      if (conUbic(a)) return irActor(a);
      const det = sec.querySelector(`[data-det="${CSS.escape(id)}"]`);
      if (det) { det.innerHTML = `<div class="pop">${htmlActor(a)}</div>`; det.hidden = !det.hidden; }
    };
    sec.querySelectorAll(".actFila:not(.actConf)").forEach(b => b.onclick = () => elegir(b.dataset.id));
    sec.querySelectorAll(".actConf").forEach(b => b.onclick = () => {
      const c = conflictos.find(x => x.id === b.dataset.c);
      const html = `<b>${esc(c.titulo)}</b>${htmlConflicto(c)}`;
      if (c._tramos) {
        map.fitBounds(bbox({ features: c._tramos }), { padding: 80, maxZoom: 17, duration: 700 });
        const t = c._tramos[Math.floor(c._tramos.length / 2)], vs = [];
        (function w(x) { typeof x[0] === "number" ? vs.push(x) : x.forEach(w); })(t.geometry.coordinates);
        map.once("moveend", () => abrirPop(vs[Math.floor(vs.length / 2)], html));
      } else if (conUbic(c)) { map.flyTo({ center: ll(c), zoom: Math.max(map.getZoom(), 16), duration: 700 });
        map.once("moveend", () => abrirPop(ll(c), html)); }
    });
    sec.querySelectorAll(".actMatriz .pt").forEach(g => g.onclick = () => elegir(g.dataset.id));
  };

  // ---------- Leyenda (panel derecho)
  const _leyendaSis = leyendaSis;
  leyendaSis = function (d) {
    _leyendaSis(d);
    if (!modo || !hayDatos(d)) return;
    document.getElementById("tituloLey").textContent = "Simbología: actores y conflictos";
    const ley = document.getElementById("leySis");
    ley.innerHTML = `<div class="ley"><svg width="34" height="12"><line x1="4" y1="6" x2="30" y2="6" stroke="${GRIS_TRAMO}"
      stroke-width="4" stroke-linecap="round"/></svg><div><b>Tramos del sistema</b><span class="def">En gris: la factibilidad se ve en la etapa 2</span></div></div>`;
    ley.insertAdjacentHTML("beforeend", `<div class="actLey" style="border-top:0;margin-top:0">
      <label class="ley"><input type="checkbox" id="cConf2" ${verPtoConf ? "checked" : ""}><div><b>Conflictos puntuales</b>
        <span class="def">Color según gravedad</span></div></label>
      ${GRAVEDAD.map(([g, c]) => `<div class="fila"><i style="background:${c}"></i>${g}</div>`).join("")}
      <div class="fila"><i style="background:${SIN_CLASIF}"></i>Sin clasificar</div>
      <div class="fila"><i style="background:${RESUELTO}"></i>Resuelto</div>
      <label class="ley"><input type="checkbox" id="cLin" ${verLin ? "checked" : ""}><div><b>Conflictos a lo largo de tramos</b>
        <span class="def">Franja junto a la ciclovía, mismo color de gravedad</span></div></label>
      <div class="fila"><i style="background:#52514e;border-radius:1px;height:5px;width:18px"></i>Ubicación por tramo o exacta</div>
      <div class="fila"><i style="background:repeating-linear-gradient(90deg,#52514e 0 5px,transparent 5px 8px);border-radius:0;height:5px;width:18px"></i>Ubicación aproximada</div>
      <label class="ley"><input type="checkbox" id="cAct" ${verAct ? "checked" : ""}><div><b>Actores clave</b>
        <span class="def">Color según postura; tamaño según prominencia</span></div></label>
      ${POSTURA.map(([p, c]) => `<div class="fila"><i style="background:${c};box-shadow:0 0 0 1.5px #111"></i>${p}</div>`).join("")}
      <p class="ayuda" style="margin:6px 0 2px 22px">Letra = tipo de actor</p>
      ${[...new Set(Object.values(LETRA)), "O"].map(l => `<div class="fila"><b style="width:12px;text-align:center;color:var(--ink)">${l}</b>${
        l === "O" ? "Otro" : esc(Object.keys(LETRA).find(k => LETRA[k] === l))}</div>`).join("")}
      <label class="ley"><input type="checkbox" id="cRel" ${verRel ? "checked" : ""}><div><b>Relaciones entre actores</b></div></label>
      ${RELACION.map(([r, c]) => `<div class="fila"><i style="background:${c};border-radius:2px;height:3px;width:14px"></i>${r}</div>`).join("")}
    </div>`);
    document.getElementById("cAct").onchange = e => { verAct = e.target.checked; actualizarMapa(); };
    document.getElementById("cConf2").onchange = e => { verPtoConf = e.target.checked; actualizarMapa(); };
    document.getElementById("cLin").onchange = e => { verLin = e.target.checked; actualizarMapa(); };
    document.getElementById("cRel").onchange = e => { verRel = e.target.checked; actualizarMapa(); };
  };

  const _aplicarVista = aplicarVista;
  aplicarVista = function (encuadrar) {
    if (modo && vista === "red") modo = false, marcarModo();   // la vista de red es de la etapa 2
    _aplicarVista(encuadrar); actualizarMapa();
  };

  // ---------- Etapa 3: botón, pasos y cambio de modo
  const btn3 = document.getElementById("abrirMetodo"), paso2 = document.querySelector(".pasos .paso:not(a)");
  btn3.title = "Etapa 4: actores clave y conflictos del sistema";
  btn3.querySelector("small").outerHTML = `<small id="verMetodo" role="button" tabindex="0" title="Ver la metodología">Metodología</small>`;
  const verMetodo = e => { e.stopPropagation(); document.getElementById("dlgMetodo").showModal(); };
  document.getElementById("verMetodo").onclick = verMetodo;
  document.getElementById("verMetodo").onkeydown = e => { if (e.key === "Enter") verMetodo(e); };
  btn3.onclick = () => activarModo(!modo);
  paso2.onclick = () => { if (modo) activarModo(false); };
  function marcarModo() {
    document.getElementById("app").classList.toggle("etapa3", modo);
    btn3.setAttribute("aria-pressed", modo);
    paso2.classList.toggle("actual", !modo);
    paso2.querySelector("small").textContent = modo ? "Volver" : "Este visor";
  }
  function activarModo(on) {
    if (on === modo) return;
    modo = on;
    if (on) window.dispatchEvent(new CustomEvent("etapa", { detail: 3 }));
    marcarModo();
    if (on && vista === "red") {   // la etapa 3 es por sistema: abre el primero que tenga datos
      const d = DETALLE.find(x => !x.partes && hayDatos(x));
      document.querySelector(`#vistas button[data-v="${d ? d.cod : DETALLE[0].cod}"]`).click();
      return;
    }
    if (on) factSel = null;
    aplicarVista(false);
  }
  window.addEventListener("etapa", e => { if (e.detail !== 3 && modo) activarModo(false); });

  (function esperar() { if (map.getLayer("det-conf")) crearCapas(); else setTimeout(esperar, 200); })();
  const d0 = detActual(); if (d0) { leyendaSis(d0); renderSis(d0); }
})();
