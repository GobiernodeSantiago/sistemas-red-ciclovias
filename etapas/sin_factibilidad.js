// Etapas 3 a 5 sin información de factibilidad.
// La factibilidad (colores Alta/Media/Baja, km por factibilidad, puntos de conflicto y pines de perfil de la etapa 2)
// sólo se muestra en la etapa 2. En planificación comunal, actores clave y participación los tramos se ven en gris,
// sin esos elementos, y sus fichas no muestran la factibilidad.
// Se carga después de planificacion.js, actores.js y participacion.js, así que sus ajustes quedan por encima.
(() => {
  const GRIS = "#a3a0ad";
  const BOTONES = ["abrirPlan", "abrirMetodo", "abrirPart"];
  const enEtapa = () => BOTONES.some(id => document.getElementById(id)?.getAttribute("aria-pressed") === "true");
  const css = document.createElement("style");
  css.textContent = `#app.sinFact #factLey { display: none !important; }`;
  document.head.appendChild(css);

  let orig = null, antes = false;
  const vis = (id, on) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  function aplicar() {
    const on = enEtapa();
    document.getElementById("app").classList.toggle("sinFact", on);
    if (!map.getLayer("det-tramos")) return;
    orig ??= { t: map.getPaintProperty("det-tramos", "line-color"),
      e: map.getLayer("det-emplaz") && map.getPaintProperty("det-emplaz", "line-color") };
    if (on) {
      map.setPaintProperty("det-tramos", "line-color", GRIS);
      if (orig.e) map.setPaintProperty("det-emplaz", "line-color", GRIS);
      ["det-perf", "det-perf-n", "det-conf", "det-conf-n", "ex-cruce", "ex-cruce-casing", "ex-redcon", "ex-redcon-casing"].forEach(id => vis(id, false));
      if (!document.getElementById("vistaPart")?.hidden) leyendaPart();
    } else if (antes) {
      // al volver a la etapa 2 se restablece todo con el render original
      map.setPaintProperty("det-tramos", "line-color", orig.t);
      if (orig.e) map.setPaintProperty("det-emplaz", "line-color", orig.e);
      antes = false;
      aplicarVista(false);
    }
    antes = on;
  }
  // La participación no tiene simbología propia en el panel derecho: se deja sólo el tramo en gris
  function leyendaPart() {
    const ley = document.getElementById("leySis"); if (!ley || !detActual()) return;
    document.getElementById("tituloLey").textContent = "Simbología: participación";
    ley.innerHTML = `<div class="ley"><svg width="34" height="12"><line x1="4" y1="6" x2="30" y2="6" stroke="${GRIS}"
      stroke-width="4" stroke-linecap="round"/></svg><div><b>Tramos del sistema</b><span class="def">En gris: la factibilidad se ve
      en la etapa 2. Los aportes del taller y su simbología están en el panel izquierdo.</span></div></div>`;
  }

  // Fichas de tramo sin la fila de factibilidad
  const _htmlDet = htmlDet;
  htmlDet = function (id, p) {
    const h = _htmlDet(id, p);
    return enEtapa() ? h.replace(/<tr><td>Factibilidad<\/td><td>.*?<\/td><\/tr>/g, "") : h;
  };

  // Se reaplica después de cada cambio de vista, de leyenda, de mapa base o de etapa
  const tras = nombre => { const f = window[nombre]; window[nombre] = function (...a) { const r = f.apply(this, a);
    Promise.resolve(r).then(() => setTimeout(aplicar, 0)); return r; }; };
  ["aplicarVista", "renderSis", "leyendaSis", "ponerBase"].forEach(tras);
  window.addEventListener("etapa", () => setTimeout(aplicar, 0));
  document.addEventListener("click", e => { if (e.target.closest("#" + BOTONES.join(",#"))) setTimeout(aplicar, 0); });
  (function esperar() { if (map.getLayer("det-tramos")) aplicar(); else setTimeout(esperar, 200); })();
})();
