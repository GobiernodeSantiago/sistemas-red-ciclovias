// Candado de las etapas 3 (planificación comunal), 4 (actores clave y conflictos) y 5 (participación).
// En el sitio publicado esos datos sólo existen cifrados (data/cifrado.js, AES-GCM 256 con clave derivada por
// PBKDF2-SHA256). El visor pide la clave, descifra en el navegador y recién ahí carga las dos etapas.
// En el computador del equipo, si existen data/actores.js, data/participacion.js y data/planificacion.js sin cifrar (no se suben a GitHub),
// las etapas se cargan directo, sin pedir clave.
(() => {
  const $ = id => document.getElementById(id);
  const cargar = src => new Promise((ok, mal) => {
    const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = mal; document.body.appendChild(s);
  });
  const cargarEtapas = async () => {
    await cargar("actores/actores.js"); await cargar("participacion/participacion.js"); await cargar("planificacion/planificacion.js");
    await cargar("etapas/sin_factibilidad.js");
    await cargar("dashboard/dashboard.js");   // etapas 3 a 5 como panel de análisis, con el mapa chico al costado   // etapas 3 a 5 sin colores ni datos de factibilidad
  };

  const D = window.DATOS_CIFRADOS;
  if (window.ACTORES || !D) { cargarEtapas(); return; }

  // ---------- Estado bloqueado: botón 4 con candado y botón 5 provisional
  const css = document.createElement("style");
  css.textContent = `
  .btnMetodo .candado { margin-left: 4px; font-size: 12px; }
  #dlgClave { border: 0; border-radius: 10px; padding: 20px 22px; width: min(380px, 92vw); box-shadow: 0 10px 40px #0004; font: inherit; }
  #dlgClave::backdrop { background: #0005; }
  #dlgClave h3 { margin: 0 0 6px; font-size: 16px; }
  #dlgClave p { margin: 0 0 12px; font-size: 13px; color: #555; }
  #dlgClave input[type=password] { width: 100%; box-sizing: border-box; padding: 8px 10px; font-size: 14px; border: 1px solid #bbb; border-radius: 6px; }
  #dlgClave label.rec { display: block; margin: 8px 0 0; font-size: 12px; color: #555; }
  #dlgClave .err { color: #b3261e; font-size: 12px; min-height: 16px; margin: 6px 0 0; }
  #dlgClave .bts { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
  #dlgClave button { padding: 7px 14px; border-radius: 6px; border: 1px solid #3b3486; background: #fff; color: #3b3486; cursor: pointer; font: inherit; }
  #dlgClave button[type=submit] { background: #3b3486; color: #fff; }
  #dlgClave a { font-size: 12px; }
  `;
  document.head.appendChild(css);

  const b4 = $("abrirMetodo");
  b4.querySelector("b").insertAdjacentHTML("afterend", `<span class="candado" title="Requiere clave">🔒</span>`);
  b4.title = "Etapa 4: requiere la clave del equipo";
  const b3 = document.createElement("button");
  b3.type = "button"; b3.className = "btnMetodo btnPlan"; b3.id = "abrirPlanBloq";
  b3.title = "Etapa 3: requiere la clave del equipo";
  b3.innerHTML = `<span class="n">3</span><span><b>Planificación comunal</b><span class="candado">🔒</span></span><small>Requiere clave</small>`;
  b4.before(b3);
  const b5 = document.createElement("button");
  b5.type = "button"; b5.className = "btnMetodo btnPart"; b5.id = "abrirPartBloq";
  b5.title = "Etapa 5: requiere la clave del equipo";
  b5.innerHTML = `<span class="n">5</span><span><b>Participación</b><span class="candado">🔒</span></span><small>Requiere clave</small>`;
  b4.after(b5);

  document.body.insertAdjacentHTML("beforeend", `
  <dialog id="dlgClave" aria-labelledby="dlgClaveT">
    <form method="dialog" id="frmClave">
      <h3 id="dlgClaveT">Etapas de uso interno</h3>
      <p>Planificación comunal, actores clave, conflictos y participación son de uso interno del equipo de la Red Metropolitana de Ciclovías. Ingresa la clave del equipo.</p>
      <input type="password" id="inClave" autocomplete="current-password" aria-label="Clave del equipo" required>
      <label class="rec"><input type="checkbox" id="recClave" checked> Recordar mientras esta pestaña esté abierta</label>
      <div class="err" id="errClave" role="alert"></div>
      <div class="bts"><a href="#" id="verMetodoBloq">Ver metodología</a><span style="flex:1"></span>
        <button type="button" id="cancClave">Cancelar</button><button type="submit">Abrir</button></div>
    </form>
  </dialog>`);
  const dlg = $("dlgClave");

  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function descifrar(clave) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), "PBKDF2", false, ["deriveKey"]);
    const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(D.sal), iterations: D.iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const txt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(D.iv) }, k, b64(D.datos));
    return JSON.parse(new TextDecoder().decode(txt));
  }

  let destino = null, abierto = false;
  async function abrir(clave) {
    const d = await descifrar(clave);           // lanza error si la clave no es correcta
    window.ACTORES = d.actores;
    window.PARTICIPACION = d.participacion || { generado: null, instancias: [] };
    if (d.planificacion) window.PLANIFICACION = d.planificacion;
    abierto = true;
    b4.onclick = null; b4.querySelector(".candado")?.remove(); b4.title = "";
    b5.remove(); b3.remove();
    await cargarEtapas();
  }
  function pedir(cual) {
    if (!crypto?.subtle) { alert("Este navegador no permite descifrar los datos. Abre el visor con https o desde localhost."); return; }
    destino = cual; $("errClave").textContent = ""; $("inClave").value = ""; dlg.showModal(); $("inClave").focus();
  }
  b4.onclick = () => pedir("abrirMetodo");
  b5.onclick = () => pedir("abrirPart");
  b3.onclick = () => pedir("abrirPlan");
  $("cancClave").onclick = () => dlg.close();
  $("verMetodoBloq").onclick = e => { e.preventDefault(); dlg.close(); $("dlgMetodo").showModal(); };
  $("frmClave").addEventListener("submit", async e => {
    e.preventDefault();
    const clave = $("inClave").value;
    $("errClave").textContent = "Descifrando…";
    try {
      await abrir(clave);
      if ($("recClave").checked) sessionStorage.setItem("visorClave", clave);
      dlg.close();
      $(destino)?.click();
    } catch (err) {
      $("errClave").textContent = abierto ? "Los datos se abrieron, pero una etapa no cargó: " + err : "Clave incorrecta.";
    }
  });

  // Si la clave ya se ingresó en esta pestaña, abre sin volver a pedirla
  const guardada = sessionStorage.getItem("visorClave");
  if (guardada) abrir(guardada).catch(() => sessionStorage.removeItem("visorClave"));
})();
