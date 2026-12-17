// Pestaña «Contexto territorial»: abre las etapas 3 a 5 (planificación comunal, actores clave y conflictos,
// participación) sobre los sistemas consolidados, separadas de la factibilidad (etapas 1 y 2).
(function () {
  const nav = document.getElementById("vistas");
  const plan = document.getElementById("abrirPlan");
  const base = DETALLE.find(d => d.cod === "NSVM") || DETALLE.find(d => d.partes) || DETALLE[0];
  if (!nav || !plan || !base) return;
  const tab = document.createElement("button");
  tab.dataset.v = "CT"; tab.setAttribute("role", "tab"); tab.textContent = "Contexto territorial";
  tab.title = "Etapas 3 a 5: planificación comunal, actores clave y conflictos, participación";
  nav.appendChild(tab);
  const enEtapa = () => !!document.querySelector('#abrirPlan[aria-pressed="true"], #abrirMetodo[aria-pressed="true"], #abrirPart[aria-pressed="true"]');
  function marcar() {
    const ct = enEtapa() && vista === base.cod;
    tab.setAttribute("aria-pressed", ct);
    if (ct) nav.querySelector(`button[data-v="${base.cod}"]`)?.setAttribute("aria-pressed", "false");
    if (ct && location.hash !== "#CT") history.replaceState(null, "", "#CT");
    else if (!ct && location.hash === "#CT") history.replaceState(null, "", "#" + vista);
  }
  // Las otras pestañas vuelven a la factibilidad: cierran la etapa 3, 4 o 5 que esté abierta
  nav.querySelectorAll("button:not([data-v='CT'])").forEach(b => b.addEventListener("click", () => {
    if (enEtapa()) window.dispatchEvent(new CustomEvent("etapa", { detail: 2 }));
    setTimeout(marcar, 0);
  }, true));
  tab.onclick = () => {
    if (vista !== base.cod) { vista = base.cod; factSel = null; aplicarVista(true); }
    if (!enEtapa()) plan.click();
    setTimeout(marcar, 0);
  };
  new MutationObserver(marcar).observe(document.getElementById("app"), { attributes: true, attributeFilter: ["class"] });
  ["abrirPlan", "abrirMetodo", "abrirPart"].forEach(id => document.getElementById(id) &&
    new MutationObserver(marcar).observe(document.getElementById(id), { attributes: true, attributeFilter: ["aria-pressed"] }));
  document.addEventListener("etapasPrivadas", () => { const p = document.getElementById("abrirPart");
    p && new MutationObserver(marcar).observe(p, { attributes: true, attributeFilter: ["aria-pressed"] }); });
  // Enlace con #CT: abre la pestaña cuando el mapa ya tiene las capas de la etapa 3
  if (location.hash === "#CT") (function esperar() { map.getLayer("plan-com") ? tab.click() : setTimeout(esperar, 200); })();
  else marcar();
})();
