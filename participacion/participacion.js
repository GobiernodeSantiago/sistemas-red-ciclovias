// Modo participación: el equipo registra en el mapa, durante un taller o reunión, los aportes de municipios,
// organizaciones y otros actores (conflictos, oportunidades, propuestas, información del territorio).
// Registrar sólo funciona con el visor abierto desde abrir_visor.bat (servidor.py guarda cada instancia en
// Visor_capas\participacion\<id>.geojson). Sin servidor, el modo muestra lo ya registrado (data/participacion.js).
// Regla de datos: se registran organizaciones, no personas.
(() => {
  const H = { "X-Visor": "1" };
  const TIPOS = [["Conflicto", "#b45309"], ["Oportunidad", "#0f766e"], ["Propuesta", "#7c3aed"], ["Información del territorio", "#475569"]];
  const colTipo = t => (TIPOS.find(x => x[0] === t) || TIPOS[3])[1];
  const INSTANCIAS = ["Mesa técnica municipal", "Taller comunitario", "Reunión con actor", "Recorrido en terreno", "Otra"];
  const CATEGORIAS = ["Espacio vial y angostamiento", "Estacionamiento", "Carga y descarga / logística", "Transporte público",
    "Feria libre o comercio en vía", "Seguridad vial / cruces", "Seguridad pública", "Arbolado y áreas verdes", "Patrimonio",
    "Infraestructura y servicios (Metro, redes)", "Oposición o demanda vecinal", "Coordinación institucional",
    "Normativa y permisos", "Calidad de ciclovía existente", "Conectividad y destinos", "Otro"];
  const GRAV = ["Alta", "Media", "Baja", "No aplica"];
  const esc_ = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = id => document.getElementById(id);

  let servidor = false, activo = false, lista = (window.PARTICIPACION?.instancias || []).map(x => ({ ...x })), actual = null;
  let draw = null;   // { modo: "Point" | "LineString" | "Polygon", pts: [] }
  let editando = null;   // índice del aporte en edición (o -1 si es nuevo)

  // ---------- Estilos
  const css = document.createElement("style");
  css.textContent = `
  .btnMetodo.btnPart { margin-top: -8px; border-color: #c7e3dc; background: #f2faf7; }
  .btnMetodo.btnPart[aria-pressed="true"] { background: #0f766e; color: #fff; border-style: solid; }
  .btnMetodo.btnPart[aria-pressed="true"] small, .btnMetodo.btnPart[aria-pressed="true"] .n { color: #fff; background: transparent; }
  #vistaPart[hidden] { display: none; }
  #vistaPart label.campo { display: block; font-size: 11.5px; color: var(--ink-2); margin: 7px 0 2px; }
  #vistaPart input, #vistaPart select, #vistaPart textarea { width: 100%; font: inherit; font-size: 12.5px; padding: 5px 7px;
    border: 1px solid var(--line); border-radius: 6px; background: #fff; color: var(--ink); }
  #vistaPart textarea { min-height: 54px; resize: vertical; }
  #vistaPart .fila2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  #vistaPart .btns { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
  #vistaPart .btns button, #vistaPart .herr button { border: 1px solid var(--line); background: #fff; border-radius: 6px; font: inherit;
    font-size: 12px; padding: 5px 10px; cursor: pointer; }
  #vistaPart .btns button.prim { background: #0f766e; border-color: #0f766e; color: #fff; }
  #vistaPart .btns button.peligro { color: #b42318; }
  #vistaPart .herr { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 6px 0; }
  #vistaPart .herr button { padding: 8px 4px; display: flex; flex-direction: column; align-items: center; gap: 3px; }
  #vistaPart .herr button[aria-pressed="true"] { background: #e6f4f1; border-color: #0f766e; }
  #vistaPart .meta { font-size: 12px; color: var(--ink-2); line-height: 1.45; background: #fff; border: 1px solid var(--line);
    border-radius: 8px; padding: 8px 10px; }
  #vistaPart .meta b { color: var(--ink); font-size: 13px; }
  #vistaPart .msg { font-size: 11.5px; margin: 6px 0; color: var(--ink-2); }
  #vistaPart .msg.err { color: #b42318; }
  #vistaPart .aviso { background: #fff7cc; border-radius: 6px; padding: 7px 9px; font-size: 11.5px; margin: 0 0 10px; }
  #vistaPart .aporte { display: flex; gap: 7px; align-items: flex-start; width: 100%; border: 0; background: none; font: inherit;
    text-align: left; padding: 4px; border-radius: 5px; cursor: pointer; color: var(--ink); }
  #vistaPart .aporte:hover { background: #f0efec; }
  #vistaPart .aporte i { flex: none; width: 12px; height: 12px; border-radius: 50%; margin-top: 3px; }
  #vistaPart .aporte span { font-size: 12px; line-height: 1.3; }
  #vistaPart .aporte small { display: block; color: var(--muted); font-size: 11px; }
  #vistaPart .ley { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 11px; color: var(--ink-2); margin: 4px 0 8px; }
  #vistaPart .ley i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; vertical-align: -1px; }
  #map.dibujando canvas { cursor: crosshair !important; }
  `;
  document.head.appendChild(css);

  // ---------- Botón y panel
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "btnMetodo btnPart"; btn.id = "abrirPart"; btn.setAttribute("aria-pressed", "false");
  btn.title = "Registrar en el mapa los aportes de talleres y reuniones con actores";
  btn.innerHTML = `<span class="n">5</span><span><b>Participación</b></span><small>Registrar aportes</small>`;
  $("abrirMetodo").after(btn);
  const panel = document.createElement("div");
  panel.id = "vistaPart"; panel.hidden = true;
  $("vistaSis").after(panel);
  btn.onclick = () => activar(!activo);

  window.addEventListener("etapa", e => { if (e.detail !== 4 && activo) activar(false); });
  function activar(on) {
    if (on) window.dispatchEvent(new CustomEvent("etapa", { detail: 4 }));
    activo = on;
    btn.setAttribute("aria-pressed", on);
    panel.hidden = !on;
    $("vistaRed").hidden = on || vista !== "red";
    $("vistaSis").hidden = on || vista === "red";
    if (!on) { terminarDibujo(true); editando = null; }
    else render();
    actualizarMapa();
  }

  // ---------- Datos y servidor
  fetch("api/estado", { headers: H }).then(r => r.ok ? r.json() : null).then(j => {
    if (!j?.participacion) return;
    servidor = true;
    return fetch("api/participacion", { headers: H }).then(r => r.json()).then(j2 => {
      lista = j2.instancias || []; if (activo) render(); actualizarMapa();
    });
  }).catch(() => {});

  async function guardar() {
    if (!servidor || !actual) return;
    msg("Guardando…");
    try {
      const r = await fetch(`api/participacion/${encodeURIComponent(actual.id)}`, { method: "POST",
        headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ meta: actual.meta, features: actual.features }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.status);
      msg(`Guardado: ${j.aportes} aporte${j.aportes === 1 ? "" : "s"} en ${esc_(j.archivo)}`);
    } catch (e) { msg("No se pudo guardar: " + esc_(e.message), true); }
  }
  const msg = (t, err) => { const m = $("partMsg"); if (m) { m.innerHTML = t; m.classList.toggle("err", !!err); } };
  const slug = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

  // ---------- Tramo más cercano (para ubicar el aporte en el sistema)
  const KX = 111320 * Math.cos(33.45 * Math.PI / 180), KY = 110540;
  function distSeg(p, a, b) {
    const ax = (a[0] - p[0]) * KX, ay = (a[1] - p[1]) * KY, bx = (b[0] - p[0]) * KX, by = (b[1] - p[1]) * KY;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    return Math.hypot(ax + t * dx, ay + t * dy);
  }
  function tramoCercano(pts) {
    let mejor = null, dm = Infinity;
    for (const d of DETALLE.filter(x => !x.partes && x.tramos?.length)) for (const t of d.tramos) {
      const g = t.geometry, partes = g.type === "MultiLineString" ? g.coordinates : [g.coordinates];
      for (const c of partes) for (let i = 1; i < c.length; i++) for (const p of pts) {
        const dd = distSeg(p, c[i - 1], c[i]);
        if (dd < dm) { dm = dd; mejor = t.properties; }
      }
    }
    return mejor && dm <= 500 ? { sistema: mejor.sistema, tramo: [mejor.sistema, mejor.eje, mejor.tramo].filter(Boolean).join(" · "),
      distancia_m: Math.round(dm) } : { sistema: null, tramo: null, distancia_m: null };
  }

  // ---------- Panel
  const opciones = (vals, sel) => vals.map(v => `<option${v === sel ? " selected" : ""}>${esc_(v)}</option>`).join("");
  function render() {
    if (editando != null) return renderAporte();
    const sel = actual?.id || "";
    panel.innerHTML = `<h2>Modo participación</h2>
      ${servidor ? "" : `<p class="aviso">Para registrar aportes, abre el visor con <b>abrir_visor.bat</b>. Así sólo se puede ver lo ya registrado.</p>`}
      <label class="campo">Instancia</label>
      <select id="partInst"><option value="">${lista.length ? "Todas las instancias" : "Sin instancias registradas"}</option>
        ${lista.map(i => `<option value="${esc_(i.id)}"${i.id === sel ? " selected" : ""}>${esc_(i.meta.fecha || "")} · ${esc_(i.meta.nombre || i.id)}</option>`).join("")}
      </select>
      ${servidor ? `<div class="btns"><button id="partNueva">+ Nueva instancia</button>${actual ? `<button id="partEditMeta">Editar datos</button>` : ""}</div>` : ""}
      ${actual ? `<div class="meta"><b>${esc_(actual.meta.nombre)}</b><br>${esc_([actual.meta.tipo, actual.meta.fecha, actual.meta.comunas].filter(Boolean).join(" · "))}
        ${actual.meta.organizaciones ? `<br>Participan: ${esc_(actual.meta.organizaciones)}` : ""}</div>
        ${servidor ? `<div class="actH3" style="font-size:11.5px;font-weight:600;margin:12px 0 2px">Registrar un aporte</div>
        <div class="herr">
          <button data-m="Point" aria-pressed="${draw?.modo === "Point"}"><span>●</span>Punto</button>
          <button data-m="LineString" aria-pressed="${draw?.modo === "LineString"}"><span>╱</span>Línea</button>
          <button data-m="Polygon" aria-pressed="${draw?.modo === "Polygon"}"><span>▱</span>Zona</button>
        </div>
        <p class="msg">${draw ? (draw.modo === "Point" ? "Haz clic en el mapa." :
          `Clic para agregar puntos; doble clic o Enter para terminar (${draw.pts.length} puntos). Esc cancela.`) :
          "Elige cómo dibujarlo: un lugar, un tramo de calle o un sector."}</p>
        ${draw && draw.modo !== "Point" ? `<div class="btns"><button class="prim" id="partFin">Terminar dibujo</button><button id="partCancel">Cancelar</button></div>` : ""}` : ""}
        ` : `<p class="msg">${lista.length ? "Mostrando los aportes de todas las instancias." : ""}</p>`}
      <div class="ley">${TIPOS.map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join("")}</div>
      <div class="actH3" style="font-size:11.5px;font-weight:600;margin:8px 0 2px">Aportes (${aportes().length})</div>
      <div>${aportes().map(({ f, inst, i }) => `<button class="aporte" data-inst="${esc_(inst.id)}" data-i="${i}"><i style="background:${colTipo(f.properties.tipo)}"></i>
        <span>${esc_(f.properties.titulo || f.properties.tipo)}<small>${esc_([f.properties.tipo, f.properties.planteado_por, f.properties.tramo].filter(Boolean).join(" · "))}</small></span></button>`).join("")
        || `<p class="msg">Todavía no hay aportes.</p>`}</div>
      <div class="msg" id="partMsg"></div>
      <p class="nota">Se registran organizaciones, no personas. Cada instancia se guarda en Visor_capas\\participacion.</p>`;
    $("partInst").onchange = e => { actual = lista.find(i => i.id === e.target.value) || null; terminarDibujo(true); render(); actualizarMapa(); };
    $("partNueva")?.addEventListener("click", () => renderMeta(null));
    $("partEditMeta")?.addEventListener("click", () => renderMeta(actual));
    panel.querySelectorAll(".herr button").forEach(b => b.onclick = () => empezarDibujo(b.dataset.m));
    $("partFin")?.addEventListener("click", terminarDibujo);
    $("partCancel")?.addEventListener("click", () => terminarDibujo(true));
    panel.querySelectorAll(".aporte").forEach(b => b.onclick = () => {
      const inst = lista.find(i => i.id === b.dataset.inst), f = inst.features[+b.dataset.i];
      irAporte(f);
      if (servidor && actual === inst) { editando = +b.dataset.i; render(); }
      else mostrarPop(f, inst);
    });
  }
  const aportes = () => (actual ? [actual] : lista).flatMap(inst => inst.features.map((f, i) => ({ f, inst, i })));

  function renderMeta(inst) {
    const m = inst?.meta || { fecha: new Date().toISOString().slice(0, 10) };
    const sis = DETALLE.filter(d => !d.partes).map(d => d.nombre);
    panel.innerHTML = `<h2>${inst ? "Datos de la instancia" : "Nueva instancia"}</h2>
      <label class="campo">Nombre</label><input id="mNom" value="${esc_(m.nombre)}" placeholder="Ej.: Mesa técnica Municipalidad de San Miguel">
      <div class="fila2"><div><label class="campo">Fecha</label><input id="mFecha" type="date" value="${esc_(m.fecha)}"></div>
        <div><label class="campo">Tipo</label><select id="mTipo">${opciones(INSTANCIAS, m.tipo)}</select></div></div>
      <div class="fila2"><div><label class="campo">Sistema</label><select id="mSis"><option></option>${opciones(sis, m.sistema)}</select></div>
        <div><label class="campo">Comuna(s)</label><input id="mCom" value="${esc_(m.comunas)}"></div></div>
      <label class="campo">Organizaciones participantes (sin nombres de personas)</label>
      <textarea id="mOrg" placeholder="Ej.: Municipalidad de San Miguel (SECPLA, Tránsito); Junta de vecinos…">${esc_(m.organizaciones)}</textarea>
      <label class="campo">Facilitación (área del equipo)</label><input id="mFac" value="${esc_(m.facilitacion)}">
      <label class="campo">Notas generales y acuerdos</label><textarea id="mNotas">${esc_(m.notas)}</textarea>
      <div class="btns"><button class="prim" id="mOk">${inst ? "Guardar" : "Crear instancia"}</button><button id="mNo">Cancelar</button></div>
      <div class="msg" id="partMsg"></div>`;
    $("mNo").onclick = () => render();
    $("mOk").onclick = async () => {
      const meta = { nombre: $("mNom").value.trim(), fecha: $("mFecha").value, tipo: $("mTipo").value, sistema: $("mSis").value,
        comunas: $("mCom").value.trim(), organizaciones: $("mOrg").value.trim(), facilitacion: $("mFac").value.trim(), notas: $("mNotas").value.trim() };
      if (!meta.nombre || !meta.fecha) return msg("Falta el nombre o la fecha.", true);
      if (inst) inst.meta = meta;
      else {
        let id = slug(`${meta.fecha}-${meta.nombre}`), k = 2;
        while (lista.some(i => i.id === id)) id = slug(`${meta.fecha}-${meta.nombre}`) + "-" + k++;
        actual = { id, meta, features: [] }; lista.push(actual);
      }
      await guardar(); render(); actualizarMapa();
    };
  }

  function renderAporte() {
    const f = editando >= 0 ? actual.features[editando] : draw.pendiente, p = f.properties;
    const orgs = [...new Set([...(actual.meta.organizaciones || "").split(/[;\n]/).map(s => s.split("(")[0].trim()),
      ...(window.ACTORES?.actores || []).map(a => a.nombre)].filter(Boolean))];
    panel.innerHTML = `<h2>${editando >= 0 ? "Editar aporte" : "Nuevo aporte"}</h2>
      <p class="msg">${{ Point: "Punto", LineString: "Línea", Polygon: "Zona" }[f.geometry.type]}${p.tramo ? ` · tramo más cercano: ${esc_(p.tramo)} (${p.distancia_m} m)` : " · fuera de los sistemas"}</p>
      <div class="fila2"><div><label class="campo">Tipo de aporte</label><select id="aTipo">${opciones(TIPOS.map(t => t[0]), p.tipo)}</select></div>
        <div><label class="campo">Gravedad percibida</label><select id="aGrav">${opciones(GRAV, p.gravedad || "No aplica")}</select></div></div>
      <label class="campo">Categoría</label><select id="aCat"><option></option>${opciones(CATEGORIAS, p.categoria)}</select>
      <label class="campo">Título breve</label><input id="aTit" value="${esc_(p.titulo)}">
      <label class="campo">Qué se dijo</label><textarea id="aDesc">${esc_(p.descripcion)}</textarea>
      <label class="campo">Planteado por (organización)</label><input id="aOrg" list="aOrgs" value="${esc_(p.planteado_por)}">
      <datalist id="aOrgs">${orgs.map(o => `<option value="${esc_(o)}">`).join("")}</datalist>
      <label class="campo">Acuerdo o compromiso</label><textarea id="aAcu" style="min-height:38px">${esc_(p.acuerdo)}</textarea>
      <div class="btns"><button class="prim" id="aOk">Guardar aporte</button><button id="aNo">Cancelar</button>
        ${editando >= 0 ? `<button class="peligro" id="aDel">Borrar</button>` : ""}</div>
      <div class="msg" id="partMsg"></div>`;
    $("aTit").focus();
    $("aNo").onclick = () => { editando = null; if (draw) draw = null; pintarTmp(); render(); };
    $("aDel")?.addEventListener("click", async () => {
      actual.features.splice(editando, 1); editando = null; await guardar(); render(); actualizarMapa();
    });
    $("aOk").onclick = async () => {
      Object.assign(p, { tipo: $("aTipo").value, gravedad: $("aGrav").value, categoria: $("aCat").value, titulo: $("aTit").value.trim(),
        descripcion: $("aDesc").value.trim(), planteado_por: $("aOrg").value.trim(), acuerdo: $("aAcu").value.trim(),
        actualizado: new Date().toISOString().slice(0, 16).replace("T", " ") });
      if (!p.titulo) return msg("Escribe un título breve.", true);
      if (editando < 0) { actual.features.push(f); draw = null; pintarTmp(); }
      editando = null;
      await guardar(); render(); actualizarMapa();
    };
  }

  // ---------- Dibujo
  function empezarDibujo(modo) {
    draw = { modo, pts: [] };
    map.doubleClickZoom.disable();
    $("map").classList.add("dibujando");
    render(); pintarTmp();
  }
  function terminarDibujo(cancelar) {
    if (!draw) return;
    map.doubleClickZoom.enable();
    $("map").classList.remove("dibujando");
    if (cancelar === true || draw.pts.length < { Point: 1, LineString: 2, Polygon: 3 }[draw.modo]) {
      draw = null; pintarTmp(); if (activo) render(); return;
    }
    const pts = draw.pts.filter((p, i, a) => !i || Math.hypot((p[0] - a[i - 1][0]) * KX, (p[1] - a[i - 1][1]) * KY) > 0.5);
    if (pts.length < { Point: 1, LineString: 2, Polygon: 3 }[draw.modo]) return;
    const geometry = draw.modo === "Point" ? { type: "Point", coordinates: pts[0] } :
      draw.modo === "LineString" ? { type: "LineString", coordinates: pts } : { type: "Polygon", coordinates: [[...pts, pts[0]]] };
    draw.pendiente = { type: "Feature", geometry, properties: { tipo: "Conflicto", creado: new Date().toISOString().slice(0, 16).replace("T", " "),
      instancia: actual.id, ...tramoCercano(pts) } };
    editando = -1; pintarTmp(); render();
  }
  document.addEventListener("keydown", e => {
    if (!draw || editando != null) return;
    if (e.key === "Escape") terminarDibujo(true);
    if (e.key === "Enter") terminarDibujo();
  });
  map.on("dblclick", e => { if (draw && editando == null && draw.modo !== "Point") { e.preventDefault(); terminarDibujo(); } });
  function pintarTmp() {
    const src = map.getSource("part-tmp");
    if (!src) return;
    const fs = [];
    const pts = draw?.pendiente ? null : draw?.pts || [];
    if (draw?.pendiente) fs.push(draw.pendiente);
    else if (pts.length) {
      pts.forEach(p => fs.push({ type: "Feature", geometry: { type: "Point", coordinates: p }, properties: {} }));
      if (pts.length > 1) fs.push({ type: "Feature", properties: {}, geometry: { type: "LineString",
        coordinates: draw.modo === "Polygon" && pts.length > 2 ? [...pts, pts[0]] : pts } });
    }
    src.setData({ type: "FeatureCollection", features: fs });
  }

  // ---------- Mapa
  function crearCapas() {
    if (map.getSource("part")) return;
    map.addSource("part", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addSource("part-tmp", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const color = ["match", ["get", "tipo"], ...TIPOS.flat(), "#475569"];
    const oculto = { visibility: "none" };
    map.addLayer({ id: "part-zona", type: "fill", source: "part", filter: ["==", ["geometry-type"], "Polygon"], layout: oculto,
      paint: { "fill-color": color, "fill-opacity": 0.18 } });
    map.addLayer({ id: "part-zona-borde", type: "line", source: "part", filter: ["==", ["geometry-type"], "Polygon"], layout: oculto,
      paint: { "line-color": color, "line-width": 2, "line-dasharray": [2, 1] } });
    map.addLayer({ id: "part-lin", type: "line", source: "part", filter: ["==", ["geometry-type"], "LineString"],
      layout: { ...oculto, "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": 6, "line-opacity": 0.85 } });
    map.addLayer({ id: "part-pt", type: "circle", source: "part", filter: ["==", ["geometry-type"], "Point"], layout: oculto,
      paint: { "circle-color": color, "circle-radius": 8, "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
    map.addLayer({ id: "part-tmp-l", type: "line", source: "part-tmp", paint: { "line-color": "#0f766e", "line-width": 3, "line-dasharray": [2, 1] } });
    map.addLayer({ id: "part-tmp-f", type: "fill", source: "part-tmp", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#0f766e", "fill-opacity": 0.15 } });
    map.addLayer({ id: "part-tmp-p", type: "circle", source: "part-tmp", filter: ["==", ["geometry-type"], "Point"],
      paint: { "circle-color": "#fff", "circle-radius": 5, "circle-stroke-color": "#0f766e", "circle-stroke-width": 2.5 } });
    for (const id of ["part-pt", "part-lin", "part-zona"]) {
      map.on("mouseenter", id, () => { if (!draw) map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", id, () => { if (!draw) map.getCanvas().style.cursor = ""; });
    }
    actualizarMapa();
  }
  function actualizarMapa() {
    if (!map.getSource("part")) return;
    const fs = aportes().map(({ f, inst, i }) => ({ ...f, properties: { ...f.properties, _inst: inst.id, _i: i } }));
    map.getSource("part").setData({ type: "FeatureCollection", features: fs });
    ["part-zona", "part-zona-borde", "part-lin", "part-pt"].forEach(id => { vis(id, activo); map.moveLayer(id); });
    ["part-tmp-f", "part-tmp-l", "part-tmp-p"].forEach(id => map.moveLayer(id));
  }
  function irAporte(f) {
    const vs = []; (function w(c) { typeof c[0] === "number" ? vs.push(c) : c.forEach(w); })(f.geometry.coordinates);
    if (vs.length === 1) map.flyTo({ center: vs[0], zoom: Math.max(map.getZoom(), 16), duration: 600 });
    else map.fitBounds(bbox({ features: [f] }), { padding: 90, maxZoom: 17, duration: 600 });
  }
  function mostrarPop(f, inst, ll) {
    const p = f.properties;
    const vs = []; (function w(c) { typeof c[0] === "number" ? vs.push(c) : c.forEach(w); })(f.geometry.coordinates);
    new maplibregl.Popup({ maxWidth: "320px" }).setLngLat(ll || vs[Math.floor(vs.length / 2)])
      .setHTML(`<div class="pop"><b>${esc_(p.titulo || p.tipo)}</b>${tabla([["Tipo de aporte", p.tipo], ["Categoría", p.categoria],
        ["Gravedad percibida", p.gravedad], ["Qué se dijo", p.descripcion], ["Planteado por", p.planteado_por],
        ["Acuerdo", p.acuerdo], ["Tramo cercano", p.tramo ? `${p.tramo} (${p.distancia_m} m)` : ""],
        ["Instancia", `${inst.meta.nombre} (${inst.meta.fecha})`]])}</div>`).addTo(map);
  }

  // clics: mientras se dibuja, agregan puntos; si no, abren la ventana del aporte
  const _popup = popup;
  popup = function (e) {
    if (activo && draw && editando == null) {
      draw.pts.push([e.lngLat.lng, e.lngLat.lat]);
      if (draw.modo === "Point") return terminarDibujo();
      pintarTmp(); render(); return;
    }
    if (activo) {
      const capas = ["part-pt", "part-lin", "part-zona"].filter(id => map.getLayer(id));
      const f = map.queryRenderedFeatures([[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]], { layers: capas })[0];
      if (f) {
        const inst = lista.find(i => i.id === f.properties._inst), orig = inst.features[f.properties._i];
        if (servidor && actual === inst) { editando = f.properties._i; render(); }
        return mostrarPop(orig, inst, e.lngLat);
      }
    }
    return _popup(e);
  };
  // al cambiar de pestaña con el modo activo, el panel de participación sigue a la vista
  const _aplicarVista = aplicarVista;
  aplicarVista = function (encuadrar) {
    _aplicarVista(encuadrar);
    if (activo) { $("vistaRed").hidden = true; $("vistaSis").hidden = true; }
    actualizarMapa();
  };

  (function esperar() { if (map.getLayer("det-tramos")) crearCapas(); else setTimeout(esperar, 200); })();   // el mapa puede seguir cargando teselas aunque sus capas ya existan
})();
