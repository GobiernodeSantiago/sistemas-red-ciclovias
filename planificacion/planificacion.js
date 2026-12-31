// Etapa 3: planificación comunal (antes de actores clave: revisión de escritorio que prepara el mapeo). Muestra, para el sistema abierto, el estado del PIIMEP y del PLADECO de cada
// comuna que cruza y las iniciativas de esos instrumentos que tocan sus tramos, con su relación con la ciclovía
// (coincide, complementa, compite). Datos: data/planificacion.js (lo genera procesamiento/procesar_planificacion.py
// desde planificacion_comunal.xlsx).
(() => {
  const P = window.PLANIFICACION;
  if (!P) return;
  const $ = id => document.getElementById(id);
  const esc_ = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const ETAPA5 = "#8a5a00", GRIS = "#a3a0ad";
  const RELACION = [["Coincide", "#1f4e9c", "Ciclovía o mejora ciclista en el mismo eje"],
    ["Complementa", "#2a9bb3", "Cruces, zonas 30, entornos o conexiones que apoyan la ciclovía"],
    ["Compite", "#d1495b", "Usa el mismo espacio con otro fin"],
    ["Sin relación directa", "#9aa0a6", ""], ["Por definir", "#c9c4b5", "Falta confirmar ubicación o efecto"]];
  const ORDEN_REL = { "Coincide": 4, "Compite": 3, "Complementa": 2, "Sin relación directa": 1, "Por definir": 0 };   // encima, lo más relevante
  const colRel = r => (RELACION.find(x => x[0] === r) || RELACION[4])[1];
  const ESTADO = [["Vigente", "#4d9078"], ["En consulta o elaboración", "#e0a526"], ["No encontrado", "#c4c4c4"]];
  const estadoDe = t => /^vigente/i.test(t || "") ? "Vigente" : /consulta|elabora|actualiza/i.test(t || "") ? "En consulta o elaboración" : "No encontrado";
  const colEstado = e => (ESTADO.find(x => x[0] === e) || ESTADO[2])[1];
  const enlace = (u, t = "ver ↗") => /^https:\/\//.test(u || "") ? `<a href="${esc_(u)}" target="_blank" rel="noopener">${t}</a>` : "";
  const conEnlaces = t => esc_(t).replace(/https:\/\/[^\s<"]+/g, u => `<a href="${u}" target="_blank" rel="noopener">documento ↗</a>`);

  const instr = P.instrumentos || [], inis = P.iniciativas || [], matriz = P.matriz || [];
  // Comunas urbanas (ámbito del Plan Maestro de Ciclovías): las 32 de la provincia de Santiago, San Bernardo y Puente Alto.
  // El resto de la región es rural. El filtro «Tipo de comuna» del panel de análisis se guarda en localStorage("planTipo").
  const URBANAS = new Set(["Cerrillos", "Cerro Navia", "Conchalí", "El Bosque", "Estación Central", "Huechuraba", "Independencia",
    "La Cisterna", "La Florida", "La Granja", "La Pintana", "La Reina", "Las Condes", "Lo Barnechea", "Lo Espejo", "Lo Prado", "Macul",
    "Maipú", "Ñuñoa", "Pedro Aguirre Cerda", "Peñalolén", "Providencia", "Pudahuel", "Quilicura", "Quinta Normal", "Recoleta", "Renca",
    "San Joaquín", "San Miguel", "San Ramón", "Santiago", "Vitacura", "San Bernardo", "Puente Alto"].map(norm));
  window.tipoComuna = c => URBANAS.has(norm(c)) ? "Urbana" : "Rural";
  const enTipo = c => { const t = localStorage.getItem("planTipo") || ""; return !t || window.tipoComuna(c) === t; };
  // Matriz de alineamiento: criterios (columnas) y colores de cada valor y nivel
  // (las menciones del eje del sistema no puntúan: los sistemas rara vez aparecen nombrados en los instrumentos)
  const CRIT = [["piimep_vigente", "PV", "PIIMEP vigente"], ["piimep_ciclovias", "PC", "PIIMEP contempla ciclovías"],
    ["pladeco_vigente", "LV", "PLADECO vigente"], ["pladeco_lineamiento", "LC", "PLADECO con lineamiento de ciclovías o movilidad activa"]];
  const VAL = { "Sí": "#4d9078", "Parcial": "#e0a526", "No": "#d1495b", "No encontrado": "#d1495b", "Sin información": "#e2e2e2" };
  const NIVEL = { "Alto": "#4d9078", "Medio": "#e0a526", "Bajo": "#d1495b", "Sin información suficiente": "#9e9e9e" };
  const ORDEN_NIV = { "Alto": 0, "Medio": 1, "Bajo": 2, "Sin información suficiente": 3 };
  const deSis = (x, cod) => String(x.sistemas || x.sistema || "").split(/[,;\s]+/).includes(cod);

  // ---------- Ubicación de cada iniciativa en los tramos (eje del sistema o rango desde–hasta)
  const etiqueta = p => [p.sistema, p.eje, p.tramo || p.name].filter(x => x && x !== "(sin nombre)").join(" · ");
  function tramosDe(i) {
    const d = DETALLE.find(s => s.cod === i.sistema);
    if (!d || d.partes) return [];
    const todos = [...(d.tramos || []), ...(d.emplaz || [])];
    if (i.desde) {
      const t0 = d.tramos.find(t => norm(etiqueta(t.properties)) === norm(i.desde));
      const t1 = d.tramos.find(t => norm(etiqueta(t.properties)) === norm(i.hasta)) || t0;
      if (t0) {
        const [a, b] = [t0.properties._k, t1.properties._k].sort((x, y) => x - y);
        return d.orden.slice(a, b + 1);
      }
    }
    if (i.eje) {
      const e = norm(i.eje);
      return todos.filter(t => norm(t.properties.eje) === e || norm(t.properties.name).startsWith(e));
    }
    return [];
  }
  // Recorta las líneas a la comuna de la iniciativa (un eje puede cruzar varias comunas)
  const anillosDe = g => g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  function dentro([x, y], poligonos) {
    return poligonos.some(an => an.reduce((ins, r, k) => {
      let c = false;
      for (let a = 0, b = r.length - 1; a < r.length; b = a++)
        if ((r[a][1] > y) !== (r[b][1] > y) && x < (r[b][0] - r[a][0]) * (y - r[a][1]) / (r[b][1] - r[a][1]) + r[a][0]) c = !c;
      return k === 0 ? c : ins && !c;   // dentro del exterior y fuera de los huecos
    }, false));
  }
  function recortar(f, poligonos) {
    const partes = f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry.coordinates];
    const tramos = [];
    for (const parte of partes) {
      let run = [];
      for (const v of parte) {
        if (dentro(v, poligonos)) run.push(v);
        else { if (run.length > 1) tramos.push(run); run = []; }
      }
      if (run.length > 1) tramos.push(run);
    }
    return tramos.length ? { ...f, geometry: { type: "MultiLineString", coordinates: tramos } } : null;
  }
  const poligonosComuna = c => (REF.comunas?.features || []).filter(f => norm(f.properties.COMUNA) === norm(c)).flatMap(f => anillosDe(f.geometry));
  inis.forEach(i => {
    const pol = i.comuna ? poligonosComuna(i.comuna) : [];
    i._tramos = tramosDe(i).map(f => pol.length ? recortar(f, pol) : f).filter(Boolean);
  });

  // ---------- Estilos, botón y panel
  const css = document.createElement("style");
  css.textContent = `
  .btnMetodo.btnPlan { margin-top: -6px; border-color: #ecd9b0; background: #fdf8ee; }
  .btnMetodo.btnPlan small { color: ${ETAPA5}; }
  .btnMetodo.btnPlan[aria-pressed="true"] { background: ${ETAPA5}; color: #fff; border-style: solid; border-color: ${ETAPA5}; }
  .btnMetodo.btnPlan[aria-pressed="true"] small, .btnMetodo.btnPlan[aria-pressed="true"] .n { color: #fff; background: transparent; }
  #app.etapa5 #mapWrap { box-shadow: inset 0 0 0 3px ${ETAPA5}; }
  .btnMetodo.btnPlan + .btnMetodo { margin-top: -8px; }
  #vistaPlan[hidden] { display: none; }
  #vistaPlan .aviso { background: #fff7cc; border-radius: 6px; padding: 7px 9px; font-size: 11.5px; margin: 0 0 10px; line-height: 1.4; }
  #vistaPlan .com { border: 1px solid var(--line); border-radius: 8px; background: #fff; padding: 7px 9px; margin: 0 0 6px; font-size: 12px; }
  #vistaPlan .com b { font-size: 13px; }
  #vistaPlan .com .est { display: grid; grid-template-columns: 62px 1fr; gap: 2px 6px; margin-top: 4px; color: var(--ink-2); }
  #vistaPlan .com .est i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; }
  #vistaPlan .com .px { color: var(--muted); font-size: 11px; margin-top: 4px; }
  #vistaPlan .ini { display: flex; gap: 7px; width: 100%; border: 0; background: none; font: inherit; text-align: left;
    padding: 4px; border-radius: 5px; cursor: pointer; color: var(--ink); }
  #vistaPlan .ini:hover { background: #f0efec; }
  #vistaPlan .ini i { flex: none; width: 16px; height: 6px; border-radius: 3px; margin-top: 6px; }
  #vistaPlan .ini span { font-size: 12px; line-height: 1.3; }
  #vistaPlan .ini small { display: block; color: var(--muted); font-size: 11px; }
  #vistaPlan .ini.sinUbic { cursor: default; }
  #vistaPlan .iniDet { font-size: 11.5px; color: var(--ink-2); margin: 0 4px 6px 27px; line-height: 1.4; }
  #vistaPlan .mtz { display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 18px) 76px; gap: 3px 4px; align-items: center;
    font-size: 11.5px; margin: 4px 0 2px; }
  #vistaPlan .mtz .cab { font-size: 9.5px; color: var(--muted); text-align: center; font-weight: 600; }
  #vistaPlan .mtz .cel { width: 18px; height: 14px; border-radius: 3px; }
  #vistaPlan .mtz .niv { font-size: 10.5px; color: #fff; border-radius: 9px; text-align: center; padding: 1px 4px; font-weight: 600;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #vistaPlan .mtz button.nom { border: 0; background: none; font: inherit; text-align: left; padding: 0; cursor: pointer;
    color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #vistaPlan .mtz button.nom:hover { text-decoration: underline; }
  #vistaPlan .mtzDet { grid-column: 1 / -1; font-size: 11.5px; color: var(--ink-2); background: #fff; border: 1px solid var(--line);
    border-radius: 6px; padding: 6px 8px; line-height: 1.4; margin-bottom: 4px; }
  #vistaPlan .mtzLey { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 10.5px; color: var(--ink-2); margin: 4px 0; }
  #vistaPlan .mtzLey i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 3px; vertical-align: -1px; }
  #vistaPlan h3 { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--ink-2); margin: 12px 0 4px; }
  .planLey .fila { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--ink-2); padding: 1px 0 1px 22px; }
  .planLey .fila i { width: 16px; height: 6px; border-radius: 3px; flex: none; }
  `;
  document.head.appendChild(css);
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "btnMetodo btnPlan"; btn.id = "abrirPlan"; btn.setAttribute("aria-pressed", "false");
  btn.title = "Iniciativas de PIIMEP y PLADECO comunales y su relación con los tramos del sistema";
  btn.innerHTML = `<span class="n">3</span><span><b>Análisis Planificación Comunal</b></span><small>PIIMEP · PLADECO</small>`;
  $("abrirMetodo").before(btn);
  const panel = document.createElement("div");
  panel.id = "vistaPlan"; panel.hidden = true;
  $("vistaSis").after(panel);

  let activo = false, verCom = true, verIni = true;
  btn.onclick = () => activar(!activo);
  window.addEventListener("etapa", e => { if (e.detail !== 5 && activo) activar(false); });
  function activar(on) {
    if (on === activo) return;
    activo = on;
    if (on) window.dispatchEvent(new CustomEvent("etapa", { detail: 5 }));
    btn.setAttribute("aria-pressed", on);
    $("app").classList.toggle("etapa5", on);
    if (on && vista === "red") {   // la etapa es por sistema: abre el primero con tramos
      const d = DETALLE.find(x => !x.partes && x.tramos?.length);
      document.querySelector(`#vistas button[data-v="${d ? d.cod : DETALLE[0].cod}"]`).click();
    } else aplicarVista(false);
  }

  // ---------- Mapa
  const fc = features => ({ type: "FeatureCollection", features });
  function datos() {
    const d = detActual(), cods = d ? subsDe(d).map(s => s.cod) : [];
    const est = {};
    const region = (localStorage.getItem("planAmbito") || "region") !== "sistema";   // modo Región: todas las comunas revisadas
    instr.filter(c => (region || cods.some(k => deSis(c, k))) && enTipo(c.comuna)).forEach(c => est[norm(c.comuna)] = estadoDe(c.piimep));
    const com = (REF.comunas?.features || []).filter(f => est[norm(f.properties.COMUNA)])
      .map(f => ({ ...f, properties: { comuna: f.properties.COMUNA, estado: est[norm(f.properties.COMUNA)] } }));
    const lin = inis.filter(i => cods.includes(i.sistema)).flatMap(i => i._tramos.map(t => ({ type: "Feature", geometry: t.geometry,
      properties: { id: i.id, relacion: i.relacion, orden: ORDEN_REL[i.relacion] ?? 0 } })));
    return { com, lin };
  }
  function crearCapas() {
    if (map.getSource("plan-com")) return;
    map.addSource("plan-com", { type: "geojson", data: fc([]) });
    map.addSource("plan-lin", { type: "geojson", data: fc([]) });
    const debajo = ["det-emplaz-casing", "det-casing"].find(id => map.getLayer(id));
    map.addLayer({ id: "plan-com", type: "fill", source: "plan-com", layout: { visibility: "none" },
      paint: { "fill-color": ["match", ["get", "estado"], ...ESTADO.flat(), "#c4c4c4"], "fill-opacity": 0.22 } }, debajo);
    map.addLayer({ id: "plan-com-borde", type: "line", source: "plan-com", layout: { visibility: "none" },
      paint: { "line-color": ["match", ["get", "estado"], ...ESTADO.flat(), "#c4c4c4"], "line-width": 1.5 } }, debajo);
    map.addLayer({ id: "plan-lin", type: "line", source: "plan-lin", layout: { visibility: "none", "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "orden"] },
      paint: { "line-color": ["match", ["get", "relacion"], ...RELACION.flatMap(r => [r[0], r[1]]), "#c9c4b5"],
        "line-width": 7, "line-offset": -9, "line-opacity": 0.95 } });
    map.on("mouseenter", "plan-lin", () => map.getCanvas().style.cursor = "pointer");
    map.on("mouseleave", "plan-lin", () => map.getCanvas().style.cursor = "");
    actualizarMapa();
  }
  let orig = null;
  window.addEventListener("planAmbito", () => actualizarMapa());
  function actualizarMapa() {
    if (!map.getLayer("plan-com")) return;
    const d = detActual(), on = activo && !!d;
    const { com, lin } = datos();
    map.getSource("plan-com").setData(fc(com));
    map.getSource("plan-lin").setData(fc(lin));
    vis("plan-com", on && verCom); vis("plan-com-borde", on && verCom); vis("plan-lin", on && verIni);
    if (on) {
      orig ??= { t: map.getPaintProperty("det-tramos", "line-color") };
      map.setPaintProperty("det-tramos", "line-color", GRIS);
      ["det-perf", "det-perf-n", "det-conf", "det-conf-n"].forEach(id => vis(id, false));
      map.moveLayer("plan-lin");
    } else if (orig && !$("app").classList.contains("etapa3")) {
      map.setPaintProperty("det-tramos", "line-color", orig.t);
    }
  }

  // ---------- Panel izquierdo
  function render(d) {
    const cods = subsDe(d).map(s => s.cod);
    const coms = instr.filter(c => cods.some(k => deSis(c, k)));
    const lista = inis.filter(i => cods.includes(i.sistema));
    const nVig = coms.filter(c => estadoDe(c.piimep) === "Vigente").length;
    const nCoin = lista.filter(i => i.relacion === "Coincide").length;
    panel.innerHTML = `<h2>${d.partes ? "" : "Sistema "}${esc_(d.nombre)}</h2>
      <p class="aviso">Etapa 3: análisis de planificación comunal. Iniciativas de PIIMEP y PLADECO que tocan el sistema. Lo marcado
        «Por verificar» se extrajo de documentos públicos y falta revisarlo en el original.</p>
      <div class="kpis">
        <div class="kpi"><b>${nVig} de ${coms.length}</b><span>comunas con PIIMEP vigente</span></div>
        <div class="kpi"><b>${lista.length}</b><span>iniciativas registradas (${nCoin} coinciden con la ciclovía)</span></div>
      </div>
      ${htmlMatriz(cods)}
      <h3>Iniciativas por relación con la ciclovía</h3>
      ${RELACION.map(([r, c]) => {
        const xs = lista.filter(i => i.relacion === r);
        return xs.length ? `<p class="ayuda" style="margin:8px 0 2px"><b>${r}</b> (${xs.length})</p>` + xs.map(i => `
          <button class="ini${i._tramos.length ? "" : " sinUbic"}" data-id="${esc_(i.id)}"><i style="background:${c}"></i><span>${esc_(i.nombre)}
          <small>${esc_([i.comuna, i.instrumento + (i.codigo ? " " + i.codigo : ""), i.estado, i._tramos.length ? "" : "sin ubicar en tramos"].filter(Boolean).join(" · "))}</small></span></button>
          <div class="iniDet" data-det="${esc_(i.id)}" hidden></div>`).join("") : "";
      }).join("") || `<p class="ayuda">Este sistema aún no tiene iniciativas registradas.</p>`}
      <h3>Instrumentos por comuna</h3>
      ${coms.map(c => `<div class="com"><b>${esc_(c.comuna)}</b>
        <div class="est"><span>PIIMEP</span><span><i style="background:${colEstado(estadoDe(c.piimep))}"></i>${esc_(c.piimep || "—")}
          ${c.piimep_decreto ? `<br><small>${conEnlaces(c.piimep_decreto)}</small>` : ""} ${enlace(c.piimep_enlace)}</span>
          <span>PLADECO</span><span>${esc_(c.pladeco || "—")} ${enlace(c.pladeco_enlace)}</span></div>
        ${c.proximo ? `<div class="px">Próximo paso: ${esc_(c.proximo)}</div>` : ""}</div>`).join("")}
      <p class="nota">Fuente: ${esc_(P.fuente)}, procesado el ${esc_(P.generado)}.</p>`;
    panel.querySelectorAll(".mtz button.nom").forEach(b => b.onclick = () => {
      const det = panel.querySelector(`.mtzDet[data-c="${CSS.escape(b.dataset.c)}"]`); det.hidden = !det.hidden;
    });
    panel.querySelectorAll(".ini").forEach(b => b.onclick = () => {
      const i = inis.find(x => x.id === b.dataset.id), det = panel.querySelector(`[data-det="${CSS.escape(i.id)}"]`);
      det.innerHTML = htmlIni(i); det.hidden = !det.hidden;
      if (i._tramos.length && !det.hidden) map.fitBounds(bbox(fc(i._tramos)), { padding: 80, maxZoom: 16.5, duration: 700 });
    });
  }
  // Matriz de alineamiento de las comunas del sistema (sin mapa): un cuadro por criterio y el nivel resultante
  function htmlMatriz(cods) {
    const filas = matriz.filter(m => cods.some(k => deSis(m, k)))
      .sort((a, b) => a.comuna.localeCompare(b.comuna, "es"));
    if (!filas.length) return "";
    const cuenta = n => filas.filter(m => m.alineamiento === n).length;
    return `<h3>Alineamiento de los instrumentos comunales</h3>
      <p class="ayuda" style="margin:0 0 4px">${cuenta("Alto")} alto · ${cuenta("Medio")} medio · ${cuenta("Bajo")} bajo ·
        ${cuenta("Sin información suficiente")} sin información suficiente. Clic en una comuna para ver la lectura y la gestión sugerida.</p>
      <div class="mtz"><span></span>${CRIT.map(([, a, t]) => `<span class="cab" title="${esc_(t)}">${a}</span>`).join("")}<span></span>
      ${filas.map(m => `<button class="nom" data-c="${esc_(m.comuna)}" title="${esc_(m.comuna)}">${esc_(m.comuna)}</button>
        ${CRIT.map(([k, , t]) => `<span class="cel" style="background:${VAL[m[k]] || "#e2e2e2"}" title="${esc_(t)}: ${esc_(m[k] || "Sin información")}"></span>`).join("")}
        <span class="niv" style="background:${NIVEL[m.alineamiento] || "#9e9e9e"}" title="${esc_(m.alineamiento)}${m.puntaje != null ? " (" + m.puntaje + " %)" : ""}">${
          esc_(m.alineamiento === "Sin información suficiente" ? "Sin info" : m.alineamiento)}${m.puntaje != null ? " " + m.puntaje + "%" : ""}</span>
        <div class="mtzDet" data-c="${esc_(m.comuna)}" hidden>${esc_(m.lectura)}${m.gestion ? `<br><b>Gestión sugerida:</b> ${esc_(m.gestion)}` : ""}</div>`).join("")}
      </div>
      <div class="mtzLey">${CRIT.map(([, a, t]) => `<span><b>${a}</b> ${esc_(t)}</span>`).join("")}</div>
      <div class="mtzLey"><span><i style="background:${VAL["Sí"]}"></i>Sí</span><span><i style="background:${VAL["Parcial"]}"></i>Parcial</span>
        <span><i style="background:${VAL["No"]}"></i>No o no encontrado</span><span><i style="background:${VAL["Sin información"]}"></i>Sin información</span></div>`;
  }
  const fila = (k, v) => v ? `<tr><td>${k}</td><td>${v}</td></tr>` : "";
  const htmlIni = i => `<table>${fila("Calle / tramo", esc_(i.calle))}${fila("Tipo", esc_(i.tipo))}
    ${fila("Instrumento", esc_([i.instrumento, i.codigo].filter(Boolean).join(" ")))}${fila("Estado", esc_(i.estado))}
    ${fila("Prioridad", esc_(i.prioridad))}${fila("Relación", `<span style="color:${colRel(i.relacion)};font-weight:600">${esc_(i.relacion)}</span>`)}
    ${fila("Qué dice el documento", esc_(i.segun_documento))}${fila("Observación", esc_(i.comentario))}${fila("Fuente", esc_(i.fuente) + " " + enlace(i.enlace))}${fila("Verificación", esc_(i.verificacion))}</table>`;

  // ---------- Leyenda (panel derecho)
  function leyenda() {
    $("tituloLey").textContent = "Simbología: planificación comunal";
    $("leySis").innerHTML = `<div class="ley"><svg width="34" height="12"><line x1="4" y1="6" x2="30" y2="6" stroke="${GRIS}"
      stroke-width="4" stroke-linecap="round"/></svg><div><b>Tramos del sistema</b><span class="def">En gris: la factibilidad se ve en la etapa 2</span></div></div>
      <div class="planLey">
      <label class="ley"><input type="checkbox" id="cPlanIni" ${verIni ? "checked" : ""}><div><b>Iniciativas comunales</b>
        <span class="def">Franja junto al tramo, color según relación con la ciclovía</span></div></label>
      ${RELACION.map(([r, c, t]) => `<div class="fila" title="${esc_(t)}"><i style="background:${c}"></i>${r}</div>`).join("")}
      <label class="ley"><input type="checkbox" id="cPlanCom" ${verCom ? "checked" : ""}><div><b>Comunas que cruza el sistema</b>
        <span class="def">Color según estado del PIIMEP</span></div></label>
      ${ESTADO.map(([e, c]) => `<div class="fila"><i style="background:${c};height:10px;width:12px;border-radius:2px;opacity:.7"></i>${e}</div>`).join("")}
      </div>`;
    $("cPlanIni").onchange = e => { verIni = e.target.checked; actualizarMapa(); };
    $("cPlanCom").onchange = e => { verCom = e.target.checked; actualizarMapa(); };
  }

  // ---------- Ventana al hacer clic en una iniciativa del mapa
  const _popup = popup;
  popup = function (e) {
    if (activo && map.getLayer("plan-lin")) {
      const f = map.queryRenderedFeatures([[e.point.x - 5, e.point.y - 5], [e.point.x + 5, e.point.y + 5]], { layers: ["plan-lin"] })[0];
      if (f) {
        const i = inis.find(x => x.id === f.properties.id);
        new maplibregl.Popup({ maxWidth: "320px" }).setLngLat(e.lngLat).setHTML(`<div class="pop"><b>${esc_(i.nombre)}</b>${htmlIni(i)}</div>`).addTo(map);
        return;
      }
    }
    _popup(e);
  };

  // ---------- Integración con las vistas
  const _aplicarVista = aplicarVista;
  aplicarVista = function (encuadrar) {
    if (activo && vista === "red") { activo = false; btn.setAttribute("aria-pressed", false); $("app").classList.remove("etapa5"); }
    _aplicarVista(encuadrar);
    const d = detActual();
    panel.hidden = !(activo && d);
    if (activo && d) {
      $("vistaSis").hidden = true; $("vistaRed").hidden = true; $("factLey").hidden = true;
      render(d); leyenda();
    }
    actualizarMapa();
  };
  const _ponerBase = ponerBase;
  ponerBase = async function (base) { await _ponerBase(base); actualizarMapa(); };

  (function esperar() { if (map.getLayer("det-tramos")) crearCapas(); else setTimeout(esperar, 200); })();   // el mapa puede seguir cargando teselas aunque sus capas ya existan
})();
