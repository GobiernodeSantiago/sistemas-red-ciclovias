// Dashboard de las etapas 3 (planificación comunal), 4 (actores clave y conflictos) y 5 (participación).
// En esas etapas el análisis ocupa el centro de la pantalla y el mapa queda chico al costado (se puede agrandar).
// Lee window.PLANIFICACION, window.ACTORES y window.PARTICIPACION. Se carga después de los módulos de cada etapa.
(() => {
  const $ = id => document.getElementById(id);
  const e = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const P = window.PLANIFICACION || {}, AA = () => window.ACTORES || {}, PART = () => window.PARTICIPACION || {};
  const ETAPAS = [["abrirPlan", "plan", "#8a5a00"], ["abrirMetodo", "act", "#3b3486"], ["abrirPart", "part", "#0f766e"]];

  // ---------- Colores (los mismos de cada etapa)
  const VAL = { "Sí": "#4d9078", "Parcial": "#e0a526", "No": "#d1495b", "No encontrado": "#d1495b", "Sin información": "#e2e2e2" };
  const NIVEL = { "Alto": "#4d9078", "Medio": "#e0a526", "Bajo": "#d1495b", "Sin información suficiente": "#9e9e9e" };
  const ORDEN_NIV = { "Alto": 0, "Medio": 1, "Bajo": 2, "Sin información suficiente": 3 };
  const REL = { "Coincide": "#1f4e9c", "Complementa": "#2a9bb3", "Compite": "#d1495b", "Sin relación directa": "#9aa0a6", "Por definir": "#c9c4b5" };
  const POST = { "A favor": "#1a9850", "Condicionada": "#f2a541", "Neutral": "#8c8c8c", "En contra": "#d73027", "Desconocida": "#c9c9c9" };
  const GRAV = { "Alta": "#7f2704", "Media": "#d94801", "Baja": "#fdae6b" };
  const TIPO_AP = { "Conflicto": "#b45309", "Oportunidad": "#0f766e", "Propuesta": "#7c3aed", "Información del territorio": "#475569" };
  // Criterios del alineamiento (las menciones del eje del sistema se registran en la planilla pero no puntúan:
  // los sistemas rara vez aparecen nombrados en los instrumentos comunales)
  const CRIT = [["piimep_vigente", "PV", "PIIMEP vigente"], ["piimep_ciclovias", "PC", "PIIMEP contempla ciclovías"],
    ["pladeco_vigente", "LV", "PLADECO vigente"], ["pladeco_lineamiento", "LC", "PLADECO con lineamiento de ciclovías o movilidad activa"]];

  // ---------- Estructura: panel central + mapa chico
  const css = document.createElement("style");
  css.textContent = `
  #dash { display: none; }
  #app.dash #centro { display: grid; grid-template-columns: minmax(0, 1fr) var(--mapaDash, 380px);
    grid-template-rows: auto minmax(0, 1fr); }
  #app.dash #vistas { grid-column: 1 / -1; }
  #app.dash #dash { display: block; overflow-y: auto; padding: 18px 22px 40px; background: var(--plane); min-height: 0; }
  #app.dash #mapWrap { border-left: 1px solid var(--line); min-height: 0; flex-direction: column; }
  #app.dash #mapWrap::before { content: "Mapa"; font: 600 11px/1 system-ui; letter-spacing: .04em; text-transform: uppercase;
    color: var(--ink-2); padding: 10px 12px 6px; background: var(--surface); }
  #app.dash #panelDer { display: none; }
  #app.dash #factLey, #app.dash #cmpPanel { display: none !important; }
  #app.dash.mapaGrande { --mapaDash: 55% !important; }
  #dashMapaBtn { position: absolute; top: 4px; right: 8px; z-index: 5; font: inherit; font-size: 11px; border: 1px solid var(--line);
    background: #fff; border-radius: 6px; padding: 3px 8px; cursor: pointer; color: var(--ink-2); }
  #app:not(.dash) #dashMapaBtn { display: none; }
  #dashLeyPlan { display: none; position: absolute; left: 8px; bottom: 26px; z-index: 5; background: rgba(255,255,255,.95);
    border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; font-size: 11px; line-height: 1.5; max-width: 220px; box-shadow: 0 1px 6px rgba(0,0,0,.15); }
  #app.dash.etapa5 #dashLeyPlan { display: block; }
  #dashLeyPlan b { display: block; font-size: 11px; margin-top: 2px; }
  #dashLeyPlan b + div { margin-top: 2px; }
  #dashLeyPlan div { display: flex; align-items: center; gap: 6px; }
  #dashLeyPlan i { width: 14px; height: 10px; border-radius: 2px; flex: none; }
  #dashLeyPlan i.ln { height: 4px; border-radius: 2px; }
  #dashLeyPlan .nota { color: var(--ink-2); margin-top: 4px; display: block; }
  #dash h1 { font-size: 20px; margin: 0 0 2px; }
  #dash .sub { color: var(--ink-2); font-size: 13px; margin: 0 0 14px; }
  #dash .barra { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 14px; font-size: 12px; color: var(--ink-2); }
  #dash .barra select { font: inherit; font-size: 12px; padding: 4px 6px; border: 1px solid var(--line); border-radius: 6px; background: #fff; }
  #dash .tarjetas { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 16px; }
  #dash .tj { background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; }
  #dash .tj b { display: block; font-size: 24px; line-height: 1.1; }
  #dash .tj span { font-size: 12px; color: var(--ink-2); }
  #dash .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px; margin-bottom: 14px; }
  #dash .caja { background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; margin-bottom: 14px; min-width: 0; }
  #dash .caja h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .03em; color: var(--ink-2); margin: 0 0 10px; }
  #dash table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  #dash th { text-align: left; font-weight: 600; color: var(--ink-2); font-size: 11px; border-bottom: 1px solid var(--line); padding: 5px 6px; }
  #dash td { border-bottom: 1px solid #f0efea; padding: 6px; vertical-align: top; }
  #dash tr.clic { cursor: pointer; } #dash tr.clic:hover td { background: #faf9f5; } #dash tr.sel td { background: #f3f0e6; }
  #dash td small { display: block; color: var(--ink-2); font-size: 11px; }
  #dash .caja { overflow: auto; resize: vertical; }
  #dash td.cruza { min-width: 170px; max-width: 260px; }
  #dash .pmcesc { margin-bottom: 4px; } #dash .pmcesc > small { display: block; line-height: 1.3; }
  #dash .pmcesc .sisch { background: #fff; border: 1px solid; font-weight: 600; }
  #dash .sisch { display: inline-block; background: #efeadf; border-radius: 10px; padding: 1px 7px; margin: 0 3px 3px 0; font-size: 11px; white-space: nowrap; }
  #dash .sisch small { display: inline; color: var(--ink-2); }
  #dash .caja.alto { max-height: none; }
  #dash .ambito { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; margin: 0 0 12px; }
  #dash .ambito button { font: inherit; font-size: 12px; padding: 6px 12px; border: 0; background: #fff; cursor: pointer; color: var(--ink-2); }
  #dash .ambito button[aria-pressed="true"] { background: var(--c, #8a5a00); color: #fff; font-weight: 600; }
  #dash .mtz { min-width: 760px; }
  #dash .mtz th.grupo { text-align: center; color: var(--ink); font-size: 12px; border-bottom: 2px solid var(--c, #8a5a00); }
  #dash .mtz td.lect { width: 34%; font-size: 12px; }
  #dash .mtz td:nth-child(5), #dash .mtz th:nth-child(5) { border-right: 1px solid var(--line); }
  #dash .chip { display: inline-block; width: 22px; height: 14px; border-radius: 3px; vertical-align: middle; }
  #dash .niv { display: inline-block; color: #fff; border-radius: 10px; padding: 1px 8px; font-size: 11px; white-space: nowrap; }
  #dash .pt { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 5px; vertical-align: 0; }
  #dash .barras div { display: flex; align-items: center; gap: 8px; font-size: 12px; margin: 4px 0; }
  #dash .barras span:first-child { width: 150px; flex: none; }
  #dash .barras i { height: 12px; border-radius: 3px; display: inline-block; min-width: 2px; }
  #dash .ley { font-size: 11px; color: var(--ink-2); margin-top: 8px; display: flex; flex-wrap: wrap; gap: 4px 12px; }
  #dash .detalle { background: #faf9f5; border-radius: 8px; padding: 10px 12px; font-size: 12.5px; margin-top: 10px; }
  #dash .mpi { display: grid; grid-template-columns: 70px repeat(3, 1fr); grid-auto-rows: minmax(70px, auto); gap: 4px; font-size: 11px; }
  #dash .mpi .eje { display: flex; align-items: center; justify-content: center; color: var(--ink-2); text-align: center; }
  #dash .mpi .celda { background: #f7f6f2; border-radius: 6px; padding: 6px; }
  #dash .mpi .celda.k { background: #f1eef9; }
  #dash .mpi .act { display: inline-block; margin: 2px; padding: 2px 6px; border-radius: 10px; color: #fff; cursor: pointer; font-size: 11px; }
  #dash .vacio { color: var(--ink-2); font-size: 12.5px; }
  #dash a { color: var(--accent); }
  `;
  document.head.appendChild(css);
  const dash = document.createElement("section");
  dash.id = "dash"; dash.setAttribute("aria-label", "Panel de análisis");
  $("vistas").after(dash);
  const btnMapa = document.createElement("button");
  // Simbología del mapa chico en la etapa de planificación comunal
  const leyPlan = document.createElement("div");
  leyPlan.id = "dashLeyPlan";
  leyPlan.innerHTML = `<b>Comunas · estado del PIIMEP</b>
    ${[["Vigente", "#4d9078"], ["En consulta o elaboración", "#e0a526"], ["No encontrado", "#c4c4c4"]].map(([t, c]) =>
      `<div><i style="background:${c}33;border:1.5px solid ${c}"></i>${t}</div>`).join("")}
    <b>Iniciativas · relación con la ciclovía</b>
    ${[["Coincide", "#1f4e9c"], ["Complementa", "#2a9bb3"], ["Compite", "#d1495b"], ["Por definir", "#c9c4b5"]].map(([t, c]) =>
      `<div><i class="ln" style="background:${c}"></i>${t}</div>`).join("")}
    <div class="nota">Solo se pintan las comunas revisadas.</div>`;
  $("mapWrap").appendChild(leyPlan);
  btnMapa.id = "dashMapaBtn"; btnMapa.type = "button"; btnMapa.textContent = "Agrandar mapa";
  $("mapWrap").appendChild(btnMapa);
  btnMapa.onclick = () => {
    const g = $("app").classList.toggle("mapaGrande");
    btnMapa.textContent = g ? "Achicar mapa" : "Agrandar mapa";
    setTimeout(() => map.resize(), 50);
  };

  // ---------- Bordes arrastrables: ancho del mapa (borde izquierdo del mapa) y del panel de resumen (borde derecho)
  const css2 = document.createElement("style");
  css2.textContent = `
  .tirador { position: absolute; top: 0; bottom: 0; width: 10px; cursor: col-resize; z-index: 20; display: none;
    background: linear-gradient(to right, transparent 4px, #d8d5cc 4px, #d8d5cc 6px, transparent 6px); }
  .tirador::after { content: "⋮"; position: absolute; top: 50%; left: -3px; width: 16px; height: 44px; margin-top: -22px;
    border-radius: 8px; background: #8a8577; color: #fff; font: bold 14px/44px sans-serif; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,.25); }
  .tirador:hover::after, .tirador.activo::after { background: var(--c, #8a5a00); }
  #app.dash .tirador { display: block; }
  #app.dash #mapWrap { position: relative; }
  #app.dash #centro { position: relative; }
  #app.dash #panel { width: var(--panelDash, 360px); }
  body.arrastrando, body.arrastrando * { cursor: col-resize !important; user-select: none !important; }`;
  document.head.appendChild(css2);
  const guardado = JSON.parse(localStorage.getItem("dashAnchos") || "{}");
  if (guardado.mapa) $("app").style.setProperty("--mapaDash", guardado.mapa + "px");
  if (guardado.panel) $("app").style.setProperty("--panelDash", guardado.panel + "px");
  function tirador(contenedor, lado, aplicar) {
    const t = document.createElement("div");
    t.className = "tirador"; t.title = "Arrastra para cambiar el ancho · doble clic para volver al tamaño original";
    t.style[lado] = "-4px";
    contenedor.appendChild(t);
    t.addEventListener("pointerdown", ev => {
      ev.preventDefault(); t.setPointerCapture(ev.pointerId); t.classList.add("activo"); document.body.classList.add("arrastrando");
      const mover = m => { aplicar(m.clientX); map.resize(); };
      const soltar = () => {
        t.removeEventListener("pointermove", mover); t.classList.remove("activo"); document.body.classList.remove("arrastrando");
        localStorage.setItem("dashAnchos", JSON.stringify(guardado)); map.resize();
      };
      t.addEventListener("pointermove", mover);
      t.addEventListener("pointerup", soltar, { once: true });
    });
    t.addEventListener("dblclick", () => aplicar(null));
  }
  tirador($("mapWrap"), "left", x => {
    $("app").classList.remove("mapaGrande"); btnMapa.textContent = "Agrandar mapa";
    if (x == null) { delete guardado.mapa; $("app").style.removeProperty("--mapaDash"); }
    else {
      const w = Math.round(Math.min(Math.max(window.innerWidth - x, 220), window.innerWidth - $("panel").offsetWidth - 320));
      guardado.mapa = w; $("app").style.setProperty("--mapaDash", w + "px");
    }
    localStorage.setItem("dashAnchos", JSON.stringify(guardado)); setTimeout(() => map.resize(), 30);
  });
  tirador($("centro"), "left", x => {
    if (x == null) { delete guardado.panel; $("app").style.removeProperty("--panelDash"); }
    else { const w = Math.round(Math.min(Math.max(x - $("panel").getBoundingClientRect().left, 240), 640)); guardado.panel = w; $("app").style.setProperty("--panelDash", w + "px"); }
    localStorage.setItem("dashAnchos", JSON.stringify(guardado)); setTimeout(() => map.resize(), 30);
  });

  // ---------- Estado
  const etapa = () => (ETAPAS.find(([id]) => $(id)?.getAttribute("aria-pressed") === "true") || [])[1] || null;
  const filtro = { comuna: "", instr: "", rel: "", postura: "", sel: null };
  // Tipo de comuna (Urbana / Rural): se mantiene al cambiar de etapa o sistema; también filtra las comunas del mapa
  let tipo = localStorage.getItem("planTipo") || "";
  const deTipo = c => !tipo || (window.tipoComuna ? window.tipoComuna(c) : "Urbana") === tipo;
  let ambito = localStorage.getItem("planAmbito") || "region";   // "region": todas las comunas · "sistema": solo las del sistema
  let ultima = null;
  const sisCods = () => { const d = detActual(); return d ? subsDe(d).map(s => s.cod) : []; };
  const nomSis = () => { const d = detActual(); return d ? (d.partes ? d.nombre : "Sistema " + d.nombre) : ""; };
  const deSis = (x, cods) => String(x.sistemas || x.sistema || "").split(/[,;\s]+/).some(c => cods.includes(c));

  function actualizar() {
    const et = etapa(), on = !!et && !!detActual();
    const antes = $("app").classList.contains("dash");
    $("app").classList.toggle("dash", on);
    if (!on) { if (antes) setTimeout(() => map.resize(), 50); return; }
    const clave = et + "|" + vista;
    if (clave !== ultima) { filtro.comuna = filtro.instr = filtro.rel = filtro.postura = ""; filtro.sel = null; ultima = clave; dash.scrollTop = 0; }
    dash.style.setProperty("--c", (ETAPAS.find(x => x[1] === et) || [])[2]);
    if (et === "plan") renderPlan(); else if (et === "act") renderAct(); else renderPart();
    if (!antes) setTimeout(() => map.resize(), 50);
  }
  const selComunas = lista => `<label>Comuna <select data-f="comuna"><option value="">Todas</option>${
    [...new Set(lista)].sort((a, b) => a.localeCompare(b, "es")).map(c => `<option${c === filtro.comuna ? " selected" : ""}>${e(c)}</option>`).join("")}</select></label>`;
  const sel = (f, titulo, opciones) => `<label>${titulo} <select data-f="${f}"><option value="">Todas</option>${
    opciones.map(o => `<option${o === filtro[f] ? " selected" : ""}>${e(o)}</option>`).join("")}</select></label>`;
  function enlazarFiltros() {
    dash.querySelectorAll("select[data-f]").forEach(s => s.onchange = () => { filtro[s.dataset.f] = s.value; filtro.sel = null; actualizar(); });
  }
  const barras = (pares, colores, total) => `<div class="barras">${pares.map(([k, n]) => `<div><span>${e(k)}</span>
    <i style="width:${Math.max(2, n / (total || 1) * 100)}%;background:${colores[k] || "#9aa0a6"}"></i><b>${n}</b></div>`).join("")}</div>`;
  const contar = (xs, f) => { const m = new Map(); xs.forEach(x => { const k = f(x) || "Sin dato"; m.set(k, (m.get(k) || 0) + 1); }); return [...m]; };
  const enlace = u => /^https:\/\//.test(u || "") ? ` <a href="${e(u)}" target="_blank" rel="noopener">ver ↗</a>` : "";
  // Texto con direcciones https: las convierte en enlaces «documento ↗».
  const conEnlaces = t => e(t).replace(/https:\/\/[^\s<"]+/g, u => `<a href="${u}" target="_blank" rel="noopener">documento ↗</a>`);
  // Enlace al documento fuente de una iniciativa: su propio enlace o el del instrumento de la comuna.
  // Si es un PDF y la fuente indica la página («p. 326»), abre en esa página.
  function docDe(i) {
    const ins = (P.instrumentos || []).find(c => c.comuna === i.comuna) || {};
    const u = i.enlace || (i.instrumento === "PIIMEP" ? ins.piimep_enlace : ins.pladeco_enlace) || "";
    if (!/^https:\/\//.test(u)) return "";
    const ps = String(i.pagina || "").split(/[,;\s]+/).filter(x => /^\d+$/.test(x));
    if (!ps.length || !/\.pdf($|[?#])/i.test(u)) return ` <a href="${e(u)}" target="_blank" rel="noopener">abrir documento ↗</a>`;
    return " " + ps.map(n => `<a href="${e(u.replace(/#.*$/, ""))}#page=${n}" target="_blank" rel="noopener" title="Abre el PDF en la página ${n}">abrir en p. ${n} ↗</a>`).join(" · ");
  }

  // ---------- Etapa 3: planificación comunal
  const normC = c => String(c || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
  // Ejes del PMC que cruzan la comuna, por escala (calculado con las capas del visor) y ejes anotados en la planilla
  const ESC_PMC = [["Metropolitano", "#6a1b9a"], ["Intercomunal", "#1565c0"], ["Comunal", "#00897b"]];
  function cruzaHtml(comuna) {
    const ej = (P.ejes_pmc || {})[normC(comuna)] || [];
    const ejes = ((P.instrumentos || []).find(c => c.comuna === comuna) || {}).ejes;
    if (!ej.length && !ejes) return "—";
    const km = v => String(v).replace(".", ",");
    return ESC_PMC.map(([esc, col]) => {
      const xs = ej.filter(x => x.escala === esc);
      if (!xs.length) return "";
      const tot = xs.reduce((a, x) => a + x.km, 0);
      return `<div class="pmcesc"><span class="sisch" style="border-color:${col};color:${col}">${esc} <small>${xs.length} · ${km(tot.toFixed(1))} km</small></span>
        <small>${xs.map(x => `${e(x.eje)} (${km(x.km)})${x.estado ? " <i>" + e(x.estado.toLowerCase()) + "</i>" : ""}`).join(", ")}</small></div>`;
    }).join("") + (ejes ? `<small>Ejes anotados: ${e(ejes)}</small>` : "");
  }
  // Enlace al documento del instrumento, abierto en la página donde está lo citado (página del PDF, no la impresa)
  function pagLink(comuna, tipo, pags) {
    const u = ((P.instrumentos || []).find(c => c.comuna === comuna) || {})[tipo + "_enlace"];
    if (!/^https:\/\//.test(u || "")) return "";
    const ps = String(pags || "").split(/[,;\s]+/).filter(x => /^\d+$/.test(x));
    if (!ps.length || !/\.pdf($|[?#])/i.test(u)) return `<small><a href="${e(u)}" target="_blank" rel="noopener">abrir documento ↗</a></small>`;
    return `<small>${ps.map(n => `<a href="${e(u.replace(/#.*$/, ""))}#page=${n}" target="_blank" rel="noopener">p. ${n} ↗</a>`).join(" · ")}</small>`;
  }
  function renderPlan() {
    const cods = sisCods(), reg = ambito === "region";
    const mat = (P.matriz || []).filter(m => (reg || deSis(m, cods)) && deTipo(m.comuna));
    const instr = (P.instrumentos || []).filter(m => (reg || deSis(m, cods)) && deTipo(m.comuna));
    const inis = (P.iniciativas || []).filter(i => (reg || cods.includes(i.sistema)) && deTipo(i.comuna));
    const comunas = mat.map(m => m.comuna);
    const matF = mat.filter(m => !filtro.comuna || m.comuna === filtro.comuna)
      .sort((a, b) => a.comuna.localeCompare(b.comuna, "es"));
    const iniF = inis.filter(i => (!filtro.comuna || i.comuna === filtro.comuna) && (!filtro.rel || i.relacion === filtro.rel));
    const vigP = instr.filter(c => /vigente/i.test(c.piimep || "")).length;
    const vigL = mat.filter(m => m.pladeco_vigente === "Sí").length;
    const sinInfo = mat.filter(m => m.alineamiento === "Sin información suficiente").length;
    const m0 = filtro.sel && mat.find(m => m.comuna === filtro.sel);
    const i0 = m0 && instr.find(c => c.comuna === m0.comuna);
    dash.innerHTML = `<div class="ambito" role="group" aria-label="Ámbito del análisis">
        <button data-amb="region" aria-pressed="${reg}">Región Metropolitana</button>
        <button data-amb="sistema" aria-pressed="${!reg}">${e(nomSis())}</button></div>
      <h1>Análisis Planificación Comunal · ${reg ? "Región Metropolitana" : e(nomSis())}</h1>
      <p class="sub">${reg ? "Análisis transversal: todas las comunas revisadas, independiente del sistema. La columna «Ejes PMC que la cruzan» se calcula con las capas del Plan Maestro de Ciclovías del visor (metropolitanos, intercomunales y comunales)."
        : "Qué dicen los PIIMEP y PLADECO de las comunas que cruza el sistema, y cuánto se alinean con la ciclovía."}</p>
      <div class="barra">${selComunas(comunas)}<label title="El Plan Maestro de Ciclovías abarca solo las comunas urbanas: las 32 de la provincia de Santiago, San Bernardo y Puente Alto">Tipo de comuna <select data-tipo>
        <option value="">Todas</option><option value="Urbana"${tipo === "Urbana" ? " selected" : ""}>Urbanas (Plan Maestro de Ciclovías)</option>
        <option value="Rural"${tipo === "Rural" ? " selected" : ""}>Rurales</option></select></label></div>
      <div class="tarjetas">
        <div class="tj"><b>${mat.length}</b><span>${reg ? "comunas revisadas" : "comunas que cruza el sistema"}</span></div>
        <div class="tj"><b>${vigP} de ${instr.length}</b><span>con PIIMEP vigente</span></div>
        <div class="tj"><b>${vigL} de ${mat.length}</b><span>con PLADECO vigente revisado</span></div>
        <div class="tj"><b>${inis.filter(i => i.relacion === "Coincide").length}</b><span>iniciativas que coinciden con la ciclovía</span></div>
        <div class="tj"><b>${sinInfo}</b><span>comunas sin información suficiente</span></div>
      </div>
      <div class="caja"><h2>Matriz de alineamiento</h2>
        <table class="mtz"><thead>
          <tr><th></th><th></th><th colspan="3" class="grupo">PIIMEP</th><th colspan="3" class="grupo">PLADECO</th><th></th></tr>
          <tr><th>Comuna</th><th title="Calculado con las capas PMC del visor: ejes metropolitanos, intercomunales y comunales, con km aproximados dentro de la comuna">Ejes PMC que la cruzan</th>${CRIT.slice(0, 2).map(c => `<th title="${e(c[2])}">${c[1]}</th>`).join("")}<th>Qué dice el PIIMEP</th>
          ${CRIT.slice(2).map(c => `<th class="sep0" title="${e(c[2])}">${c[1]}</th>`).join("")}<th>Qué dice el PLADECO</th><th>Nivel</th></tr></thead><tbody>
        ${matF.map(m => { const chips = cs => cs.map((c, k) => `<td${k === 0 && cs === CRIT.slice(2) ? "" : ""}><span class="chip" title="${e(c[2])}: ${e(m[c[0]])}" style="background:${VAL[m[c[0]]] || "#e2e2e2"}"></span></td>`).join("");
          return `<tr class="clic${filtro.sel === m.comuna ? " sel" : ""}" data-c="${e(m.comuna)}"><td><b>${e(m.comuna)}</b>${!tipo && window.tipoComuna?.(m.comuna) === "Rural" ? "<small>rural</small>" : ""}</td><td class="cruza">${cruzaHtml(m.comuna)}</td>
          ${chips(CRIT.slice(0, 2))}<td class="lect">${e(m.lectura_piimep || "—")}${pagLink(m.comuna, "piimep", m.pagina_piimep)}</td>
          ${chips(CRIT.slice(2))}<td class="lect">${e(m.lectura_pladeco || (m.lectura_piimep ? "—" : m.lectura))}${pagLink(m.comuna, "pladeco", m.pagina_pladeco)}</td>
          <td><span class="niv" style="background:${NIVEL[m.alineamiento] || "#9e9e9e"}">${e(m.alineamiento)}${m.alineamiento !== "Sin información suficiente" && m.puntaje != null ? " " + m.puntaje + "%" : ""}</span></td></tr>`; }).join("")}</tbody></table>
        <div class="ley">${CRIT.map(c => `<span><b>${c[1]}</b> ${e(c[2])}</span>`).join("")}</div>
        <div class="ley">${Object.entries(VAL).filter(([k]) => k !== "No encontrado").map(([k, c]) => `<span><i class="chip" style="width:12px;height:10px;background:${c}"></i> ${k}</span>`).join("")}</div>
        ${m0 ? `<div class="detalle"><b>${e(m0.comuna)}</b><br><b>Gestión sugerida:</b> ${e(m0.gestion)}
          ${i0 ? `<br><b>PIIMEP:</b> ${e(i0.piimep)}${i0.piimep_decreto ? " · " + conEnlaces(i0.piimep_decreto) : ""}${enlace(i0.piimep_enlace)}
          <br><b>PLADECO:</b> ${e(i0.pladeco)}${enlace(i0.pladeco_enlace)}<br><b>Próximo paso:</b> ${e(i0.proximo)}` : ""}</div>` : ""}
      </div>
      ${reg ? (() => { const hechas = new Set(mat.map(m => normC(m.comuna)));
        const pend = Object.entries(P.cruces || {}).filter(([c, cr]) => cr.length && !hechas.has(c) && deTipo(c)).sort((a, b) => a[0].localeCompare(b[0]));
        return pend.length ? `<div class="caja"><h2>Comunas cruzadas por un sistema y aún sin revisar (${pend.length})</h2>
          <table><thead><tr><th>Comuna</th><th>Sistemas que la cruzan</th></tr></thead><tbody>
          ${pend.map(([c, cr]) => `<tr><td>${e(c.charAt(0) + c.slice(1).toLowerCase())}</td><td>${cr.map(x => `<span class="sisch">${e(x.sistema)} <small>${String(x.km).replace(".", ",")} km</small></span>`).join("")}</td></tr>`).join("")}</tbody></table></div>` : ""; })() : ""}
      <div class="grid2">
        <div class="caja"><h2>Iniciativas por relación con la ciclovía</h2>${barras(contar(iniF, i => i.relacion), REL, iniF.length)}</div>
        <div class="caja"><h2>Iniciativas por comuna</h2>${barras(contar(iniF, i => i.comuna).sort((a, b) => b[1] - a[1]), {}, iniF.length)}</div>
      </div>
      <div class="caja"><h2>Iniciativas (${iniF.length})</h2>
        <div class="barra">${sel("rel", "Relación con la ciclovía", Object.keys(REL))}</div>
        ${iniF.length ? `<table><thead><tr><th>Comuna</th>${reg ? "<th>Sistema</th>" : ""}<th>Iniciativa</th><th>Instrumento</th><th>Relación</th><th>Estado y prioridad</th><th>Qué dice el documento</th><th>Observación para la ciclovía</th></tr></thead><tbody>
        ${iniF.map(i => `<tr><td>${e(i.comuna)}</td>${reg ? `<td>${e(i.sistema || "Regional")}</td>` : ""}<td><b>${e(i.nombre)}</b><small>${e([i.tipo, i.calle].filter(Boolean).join(" · "))}</small></td>
          <td>${e(i.instrumento)}<small>${e(i.codigo || "")}</small></td>
          <td><span class="pt" style="background:${REL[i.relacion] || "#c9c4b5"}"></span>${e(i.relacion)}</td>
          <td>${e(i.estado)}<small>${e(i.prioridad && i.prioridad !== "—" ? i.prioridad : "")}</small></td>
          <td>${e(i.segun_documento || "—")}<small>${e(i.fuente || "")}${docDe(i)}</small></td><td>${e(i.comentario || "—")}</td></tr>`).join("")}</tbody></table>`
          : `<p class="vacio">No hay iniciativas con estos filtros.</p>`}</div>`;
    enlazarFiltros();
    const sTipo = dash.querySelector("select[data-tipo]");
    if (sTipo) sTipo.onchange = () => { tipo = sTipo.value; localStorage.setItem("planTipo", tipo); filtro.comuna = ""; filtro.sel = null;
      actualizar(); window.dispatchEvent(new Event("planAmbito")); };
    dash.querySelectorAll("button[data-amb]").forEach(b => b.onclick = () => {
      ambito = b.dataset.amb; localStorage.setItem("planAmbito", ambito); filtro.comuna = ""; filtro.sel = null; actualizar();
      window.dispatchEvent(new Event("planAmbito")); });
    dash.querySelectorAll("tr[data-c]").forEach(tr => tr.onclick = () => {
      filtro.sel = filtro.sel === tr.dataset.c ? null : tr.dataset.c; actualizar();
      const f = map.getSource("plan-com")?._data?.features?.filter(x => x.properties.comuna === filtro.sel);
      if (f?.length) map.fitBounds(bbox({ type: "FeatureCollection", features: f }), { padding: 20, duration: 500 });
    });
  }

  // ---------- Etapa 4: actores clave y conflictos
  function renderAct() {
    const cods = sisCods();
    const A = AA();
    const acts = (A.actores || []).filter(a => cods.includes(a.sistema));
    const confs = (A.conflictos || []).filter(c => cods.includes(c.sistema));
    const ids = new Set(acts.map(a => a.id));
    const rels = (A.relaciones || []).filter(r => ids.has(r.a) || ids.has(r.b));
    const prensa = (A.prensa || []).filter(n => cods.includes(n.sistema));
    const porId = Object.fromEntries((A.actores || []).map(a => [a.id, a]));
    const actF = acts.filter(a => (!filtro.comuna || a.comuna === filtro.comuna) && (!filtro.postura || a.postura === filtro.postura));
    const confF = confs.filter(c => !filtro.comuna || c.comuna === filtro.comuna);
    const NIV = ["Alto", "Medio", "Bajo"];
    const celda = (inf, int) => actF.filter(a => (a.influencia || "Bajo") === inf && (a.interes || "Bajo") === int);
    const abiertos = confF.filter(c => !/resuelto/i.test(c.estado || ""));
    const a0 = filtro.sel && porId[filtro.sel];
    dash.innerHTML = `<h1>Actores clave y conflictos · ${e(nomSis())}</h1>
      <p class="sub">Mapeo de actores (MAC), matriz poder-interés y prominencia, conflictos territoriales y prensa.${A.ejemplo ? " <b>Datos ficticios de ejemplo.</b>" : ""}</p>
      <div class="barra">${selComunas([...acts, ...confs].map(x => x.comuna).filter(Boolean))}${sel("postura", "Postura", Object.keys(POST))}</div>
      <div class="tarjetas">
        <div class="tj"><b>${actF.length}</b><span>actores registrados</span></div>
        <div class="tj"><b>${actF.filter(a => /Definitivo|Dominante/.test(a.prominencia || "")).length}</b><span>definitivos o dominantes</span></div>
        <div class="tj"><b>${actF.filter(a => a.postura === "En contra").length}</b><span>con postura en contra</span></div>
        <div class="tj"><b>${abiertos.length}</b><span>conflictos abiertos</span></div>
        <div class="tj"><b>${abiertos.filter(c => c.gravedad === "Alta").length}</b><span>conflictos graves abiertos</span></div>
      </div>
      <div class="grid2">
        <div class="caja"><h2>Matriz poder-interés</h2>
          <div class="mpi"><div></div>${NIV.slice().reverse().map(n => `<div class="eje">Interés ${n.toLowerCase()}</div>`).join("")}
          ${NIV.map(inf => `<div class="eje">Poder ${inf.toLowerCase()}</div>${NIV.slice().reverse().map(int => `<div class="celda${inf === "Alto" && int === "Alto" ? " k" : ""}">${
            celda(inf, int).map(a => `<span class="act" data-a="${e(a.id)}" title="${e(a.nombre)} · ${e(a.postura)}" style="background:${POST[a.postura] || "#c9c9c9"}">${e(a.nombre.split(/[–(]/)[0].trim())}</span>`).join("")}</div>`).join("")}`).join("")}
          </div>
          <div class="ley">${Object.entries(POST).map(([k, c]) => `<span><i class="pt" style="background:${c}"></i>${k}</span>`).join("")}</div>
          ${a0 ? `<div class="detalle"><b>${e(a0.nombre)}</b> · ${e(a0.tipo)}<br>Postura: ${e(a0.postura)} · Prominencia: ${e(a0.prominencia || "—")}
            <br>Temas: ${e(a0.temas || "—")}<br>Rol: ${e(a0.rol || "—")} · Canal: ${e(a0.canal || "—")}<br><small>Fuente: ${e(a0.fuente || "—")}${enlace(a0.enlace)}</small></div>` : ""}
        </div>
        <div class="caja"><h2>Actores por postura</h2>${barras(contar(actF, a => a.postura), POST, actF.length)}
          <h2 style="margin-top:16px">Actores por prominencia</h2>${barras(contar(actF, a => a.prominencia).sort((a, b) => b[1] - a[1]), {}, actF.length)}</div>
      </div>
      <div class="caja"><h2>Actores (${actF.length})</h2>
        ${actF.length ? `<table><thead><tr><th>Actor</th><th>Tipo</th><th>Postura</th><th>Poder / interés</th><th>Prominencia</th><th>Comuna y tramo</th></tr></thead><tbody>
        ${actF.map(a => `<tr class="clic${filtro.sel === a.id ? " sel" : ""}" data-a="${e(a.id)}"><td><b>${e(a.nombre)}</b><small>${e(a.temas || "")}</small></td><td>${e(a.tipo)}</td>
          <td><span class="pt" style="background:${POST[a.postura] || "#c9c9c9"}"></span>${e(a.postura)}</td><td>${e(a.influencia)} / ${e(a.interes)}</td>
          <td>${e(a.prominencia || "—")}</td><td>${e(a.comuna)}<small>${e(a.tramo || "")}</small></td></tr>`).join("")}</tbody></table>` : `<p class="vacio">Sin actores con estos filtros.</p>`}</div>
      <div class="grid2">
        <div class="caja"><h2>Conflictos por gravedad</h2>${barras(contar(confF, c => c.gravedad), GRAV, confF.length)}
          <h2 style="margin-top:16px">Conflictos por estado</h2>${barras(contar(confF, c => c.estado), {}, confF.length)}</div>
        <div class="caja"><h2>Relaciones entre actores (${rels.length})</h2>
          ${rels.length ? `<table><tbody>${rels.map(r => `<tr><td>${e(porId[r.a]?.nombre || r.a)} ↔ ${e(porId[r.b]?.nombre || r.b)}<small>${e(r.descripcion || "")}</small></td>
            <td>${e(r.tipo)}<small>${e(r.intensidad || "")}</small></td></tr>`).join("")}</tbody></table>` : `<p class="vacio">Sin relaciones registradas.</p>`}</div>
      </div>
      <div class="caja"><h2>Conflictos (${confF.length})</h2>
        ${confF.length ? `<table><thead><tr><th>Conflicto</th><th>Categoría</th><th>Gravedad</th><th>Estado</th><th>Ubicación</th><th>Actores</th><th>Medida</th></tr></thead><tbody>
        ${confF.map(c => `<tr><td><b>${e(c.titulo)}</b><small>${e(c.descripcion || "")}</small></td><td>${e(c.categoria)}</td>
          <td><span class="pt" style="background:${GRAV[c.gravedad] || "#9e9e9e"}"></span>${e(c.gravedad || "—")}</td><td>${e(c.estado || "—")}</td>
          <td>${e(c.comuna)}<small>${e([c.alcance, c.precision].filter(Boolean).join(" · "))}</small></td>
          <td>${e((c.actores || []).map(id => porId[id]?.nombre || id).join(", "))}</td><td>${e(c.medida || "—")}</td></tr>`).join("")}</tbody></table>` : `<p class="vacio">Sin conflictos con estos filtros.</p>`}</div>
      <div class="caja"><h2>Prensa (${prensa.length})</h2>
        ${prensa.length ? `<table><tbody>${prensa.map(n => `<tr><td>${e(n.fecha)}</td><td><b>${e(n.titular)}</b>${enlace(n.enlace)}<small>${e([n.medio, n.tema, n.organizaciones].filter(Boolean).join(" · "))}</small></td></tr>`).join("")}</tbody></table>`
          : `<p class="vacio">Sin notas de prensa registradas.</p>`}</div>`;
    enlazarFiltros();
    dash.querySelectorAll("[data-a]").forEach(x => x.onclick = () => {
      filtro.sel = filtro.sel === x.dataset.a ? null : x.dataset.a; actualizar();
      const a = porId[filtro.sel];
      if (a && a.lat != null) map.flyTo({ center: [a.lon, a.lat], zoom: Math.max(map.getZoom(), 15), duration: 600 });
    });
  }

  // ---------- Etapa 5: participación
  function renderPart() {
    const cods = sisCods();
    const inst = (PART().instancias || []).filter(i => !i.meta?.sistema || cods.some(c => String(i.meta.sistema).includes(c)));
    const aportes = inst.flatMap(i => (i.features || []).map(f => ({ ...f.properties, _inst: i })));
    dash.innerHTML = `<h1>Participación · ${e(nomSis())}</h1>
      <p class="sub">Talleres, mesas técnicas y reuniones con municipios y organizaciones, y lo que se planteó en cada una.
        Para registrar aportes se usa el panel de la izquierda, con el visor abierto desde <b>abrir_visor.bat</b>.</p>
      <div class="tarjetas">
        <div class="tj"><b>${inst.length}</b><span>instancias registradas</span></div>
        <div class="tj"><b>${aportes.length}</b><span>aportes</span></div>
        <div class="tj"><b>${aportes.filter(a => a.tipo === "Conflicto").length}</b><span>conflictos planteados</span></div>
        <div class="tj"><b>${aportes.filter(a => a.tipo === "Oportunidad" || a.tipo === "Propuesta").length}</b><span>oportunidades y propuestas</span></div>
      </div>
      <div class="grid2">
        <div class="caja"><h2>Aportes por tipo</h2>${aportes.length ? barras(contar(aportes, a => a.tipo), TIPO_AP, aportes.length) : `<p class="vacio">Todavía no hay aportes.</p>`}</div>
        <div class="caja"><h2>Instancias</h2>${inst.length ? `<table><thead><tr><th>Fecha</th><th>Instancia</th><th>Aportes</th></tr></thead><tbody>
          ${inst.slice().sort((a, b) => String(b.meta?.fecha).localeCompare(String(a.meta?.fecha))).map(i => `<tr><td>${e(i.meta?.fecha)}</td>
          <td><b>${e(i.meta?.nombre || i.id)}</b><small>${e([i.meta?.tipo, i.meta?.comunas, i.meta?.organizaciones].filter(Boolean).join(" · "))}</small></td>
          <td>${(i.features || []).length}</td></tr>`).join("")}</tbody></table>` : `<p class="vacio">Todavía no hay instancias registradas.</p>`}</div>
      </div>
      ${aportes.length ? `<div class="caja"><h2>Aportes (${aportes.length})</h2><table><thead><tr><th>Tipo</th><th>Aporte</th><th>Planteado por</th><th>Instancia</th></tr></thead><tbody>
        ${aportes.map(a => `<tr><td><span class="pt" style="background:${TIPO_AP[a.tipo] || "#475569"}"></span>${e(a.tipo)}</td>
        <td><b>${e(a.titulo || "")}</b><small>${e(a.descripcion || a.detalle || "")}</small></td><td>${e(a.planteado_por || "—")}</td>
        <td>${e(a._inst.meta?.nombre || "")}<small>${e(a._inst.meta?.fecha || "")}</small></td></tr>`).join("")}</tbody></table></div>` : ""}`;
  }

  // ---------- Se actualiza al cambiar de etapa, de sistema o de vista
  const tras = n => { const f = window[n]; window[n] = function (...a) { const r = f.apply(this, a); setTimeout(actualizar, 0); return r; }; };
  ["aplicarVista"].forEach(tras);
  window.addEventListener("etapa", () => setTimeout(actualizar, 0));
  document.addEventListener("click", ev => {
    if (ev.target.closest("#abrirPlan,#abrirMetodo,#abrirPart,#vistas button,.paso")) setTimeout(actualizar, 0);
  });
  actualizar();
})();
