# Red de ciclovías por Sistema

Visor web (MapLibre GL JS) que muestra cómo cada Sistema de ciclovías activa la red
de ciclovías existentes: tributarias directas, red alcanzable por km o por saltos,
fragmentos de red que se unen y brechas de conexión.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | El visor. Se abre con doble clic o se publica en GitHub Pages. |
| `editor.js` | Herramientas de edición de capas (sólo se activan con `servidor.py`). |
| `servidor.py` | Servidor local que usa `abrir_visor.bat`: sirve el visor y guarda las ediciones. |
| `config.js` | Configuración pública (mapa base inicial, Google). Se publica. |
| `config.local.js` | Claves privadas (token de Mapbox). Sólo local: está en `.gitignore` y no se sube. |
| `data/datos.js` | Datos del análisis de red (lo genera el script; no editar a mano). |
| `data/capas.js` | Capas de referencia del panel derecho (lo genera el script). |
| `procesamiento/procesar_red.py` | Script que calcula la activación de red y genera `data/datos.js`. |

## Actualizar los datos

1. Reemplazar el GeoJSON en `C:\Plan_Maestro\Visor_capas\` (o cambiar la ruta en la
   sección CONFIGURACIÓN del script).
2. Ejecutar en PowerShell:

   ```
   python C:\Plan_Maestro\visor_red_ciclovias\procesamiento\procesar_red.py
   ```

3. Abrir `index.html` para revisar y volver a subir `data/datos.js` a GitHub.

Capas de referencia (PMC, factibilidad EVA, ciclovías proyectadas, La Chimba, Alameda T3, Mapocho
Pedaleable y sus accesos, ferias, pasos a desnivel, paraderos, siniestros): se definen en `CAPAS_REFERENCIA` del
script (ruta y campos a exportar) y su estilo/popup en `CAPAS_REF` de `index.html`.

## Análisis de factibilidad por sistema (pestañas sobre el mapa)

Las pestañas «Sistema Norte Sur», «Sistema Vicuña Mackenna», etc. muestran la factibilidad por tramo, los puntos de
conflicto y los pines de perfiles (enlaces a Streetmix). Los datos están en
`Visor_capas\factibilidad_sistemas\<COD>\` (una subcarpeta por sistema, ej. `NS`, `VM`):

| Archivo | Campos |
|---|---|
| `factibilidad_tramos_<COD>.geojson` | `name` = `<COD>_<eje>_<tramo>` (ej. `NS_SD_Matta a Copiapo`), `factibilidad` (Existente, En diseño, Alta, Media, Baja, Par vial). También sirve `<EJE>_<tramo>` (ej. Bonilla: `GOB_Serrano a La Estrella`). Si `name` no trae prefijo (ej. VM exportado de KMZ), el eje se toma de la última carpeta de `folders` («Vicuna Mackenna; Pio Nono» → Pio Nono) |
| `puntos_conflictos*.geojson` o `puntos_conflictivos_*.geojson` | `descripcion` |
| `pines_perfiles_<COD>.geojson` | `name` (n° de pin), `perfil_existente`, `perfil_proy_A`, `perfil_proy_B` (enlaces https) |
| `emplazamiento_VM.geojson` (sólo VM) | Trazado completo del sistema (KMZ): `name`, `folders`, `factibilidadt`. Otra geometría del mismo sistema: se pinta con los colores de factibilidad, sólo en la pestaña Vicuña Mackenna; en la leyenda se prenden y apagan por separado el emplazamiento y los tramos del sistema |

Después de editarlos en QGIS, ejecutar `procesar_red.py`. Las pestañas y los colores se definen en `DETALLE` y `FACT`
de `index.html`. Se puede abrir directo una pestaña con `index.html#NS`.

## Pestaña «Alameda T3» (aporte del tramo 3)

Kilómetros de red ciclista continua a los que se accede desde el eje Alameda, antes y después del tramo 3
(`index.html#AT3`). Lo calcula `analisis_alameda_t3` en `procesar_red.py` (configuración en `ALAMEDA_T3`):

- Red continua = componente conexo de las ciclovías existentes de OSM (tramos a ≤ 50 m conectados, también al
  eje). Los km de red no incluyen el eje; los largos del eje son los de la ficha (`km_oficial`).
- Tramos 1 y 2: trazado `Alameda` (Santiago) del catastro; los tramos de OSM que van a ≤ 25 m de él son el eje.
- La ciclovía actual de bajo estándar sobre el tramo 3 (`Ciclovía Libertador Bernardo O'Higgins` en OSM) no
  cuenta como red.

Se recalcula solo al ejecutar el script (por ejemplo, después de editar `Alameda_tramo3.geojson` o las existentes).

Campos requeridos en la capa de sistemas: `Sistema`, `tipo`, `name`.
Las categorías se colorean según el texto de `tipo` ("Plan Maestro", "Extra",
"Existente", "Alternativa", "Planificado"); los tramos cuyo tipo contiene
"Alternativa" se muestran sólo con el trazado "Con alternativas".

## Editar sistemas y ciclovías existentes desde el visor

1. Abrir el visor con `abrir_visor.bat` (no con doble clic en `index.html`). Si ya hay otra ventana
   negra del visor abierta, cerrarla antes.
2. Botón del lápiz (arriba a la izquierda) → elegir **Sistemas** o **Ciclovías existentes**.
3. Herramientas: seleccionar (clic; Mayús + clic para varios), **Vértices** (arrastrar para mover,
   arrastrar un punto medio naranjo para agregar, Supr para borrar), **Nuevo tramo** (doble clic o Enter
   para terminar), **Cortar** (clic sobre un tramo lo divide en dos; ambas partes conservan los atributos
   y su largo se recalcula), **Borrar**, **Deshacer** (Ctrl+Z). Para borrar un tramo intermedio de una
   ciclovía: cortar en sus dos extremos, «Seleccionar», clic en la parte del medio y «Borrar». El dibujo se ajusta a vértices y bordes cercanos de
   ambas capas (mantener Alt para no ajustar). Los atributos se editan en el formulario del panel.
4. **Guardar** escribe el GeoJSON de `Visor_capas` (deja una copia del archivo anterior en
   `Visor_capas\respaldos`) y vuelve a ejecutar el análisis de red; el visor se recarga con los datos nuevos.

En la capa de sistemas, `Sistema` y `tipo` son obligatorios. El campo `km` de los sistemas se recalcula
cuando cambia la geometría; la capa de existentes que se edita es la de OSM (`EXISTENTES`).
La edición sólo existe con el servidor local (`servidor.py`); la versión publicada en GitHub Pages no la muestra.

## Publicar en GitHub Pages (sin instalar nada)

1. Crear una cuenta en https://github.com (si no tienes).
2. Botón **New repository** → nombre `visor-red-ciclovias` → **Public** → **Create repository**.
3. En el repositorio vacío: enlace **uploading an existing file** → arrastrar
   `index.html`, `config.js`, `README.md` y las carpetas `data` y `procesamiento` → **Commit changes**.
4. **Settings → Pages** → *Source*: **Deploy from a branch** → *Branch*: `main` / `(root)` → **Save**.
5. Esperar 1–2 minutos. La dirección queda en
   `https://<tu-usuario>.github.io/visor-red-ciclovias/`.

Para actualizar: en el repositorio, entrar a la carpeta `data` → **Add file → Upload files** →
arrastrar el nuevo `datos.js` → **Commit changes**. La página se actualiza sola en 1–2 minutos.

> Ojo: un repositorio público en GitHub Pages es visible para cualquiera que tenga el enlace.

## Mapas de Mapbox

Pegar un token público (`pk.…`) en `config.js` → `mapboxToken`. Se usa la Static Tiles API
(uso oficial; 200.000 teselas/mes gratis). En https://account.mapbox.com/access-tokens/ restringir
el token por URL a `https://<tu-usuario>.github.io` (y `http://localhost:8765` para pruebas locales).

## Mapas de Google sin clave (acceso no oficial)

`config.js` → `googleNoOficial: true` agrega Google mapa/satélite/híbrido/terreno usando las URLs
directas `mt0-3.google.com/vt/lyrs=...` (las mismas que usan complementos de QGIS o GeoLibre).
Google no autoriza ese uso en sus términos de servicio; para quitarlos basta cambiar a `false`
y volver a subir `config.js`. Si se completa `googleApiKey`, se usa la API oficial.

## Clave de Google (Street View y mapas base de Google)

Se pega en `config.js` (`googleApiKey`). Sin clave el visor funciona igual: Street View se abre en
una pestaña de Google Maps y los mapas base de Google aparecen deshabilitados.

En Google Cloud Console (APIs y servicios):
1. Habilitar **Maps Embed API** (Street View dentro del visor, sin costo) y **Map Tiles API** (mapas base de Google).
2. En **Credenciales → tu clave → Restricciones**:
   - Restricción de aplicación: **Sitios web (HTTP referrers)** → `https://<tu-usuario>.github.io/*`
   - Restricción de API: sólo las dos APIs anteriores.

La clave queda visible en el código de la página publicada; las restricciones son las que impiden
que otros la usen en otros sitios. Con la restricción por sitio web, la clave no funciona al abrir
`index.html` con doble clic (archivo local); para probar en local se puede usar una clave sin
restricción de sitio, y no subirla a GitHub.

## Método

- Base de ciclovías existentes: OpenStreetMap (`Visor_capas/ciclovias_OSM.geojson`), sin pistas compartidas con
  autos, cruces, obras en construcción ni Mapocho Expreso (va por el lecho del río, sin conexión directa). El catastro PMC (`ciclovias_existentes_nov26_PMC.geojson`) queda como
  capa de referencia en el panel derecho.
- OSM dibuja a veces una línea por costado o sentido: donde dos trazos corren paralelos a < 25 m, cada uno cuenta
  la mitad (los km son por eje). Las distancias por la red usan el largo real del trazo.
- Sin corrección topológica: dos tramos están conectados si están a ≤ 50 m (antes 15 m; se subió para unir cortes de dibujo como los de Av. Matta).
- Nivel 0: existentes superpuestos al sistema (forman parte de él).
- Nivel 1: existentes que tocan el sistema (tributarias directas); nivel 2: los que tocan a los de nivel 1, etc.
- Km por la red: distancia recorrida por ciclovías existentes desde el sistema hasta el inicio de cada tramo.
- Fragmentos unidos: componentes conexas de la red existente que quedan conectadas a través del sistema.
- Brechas: extremos sueltos a entre 50 y 300 m de otro tramo (a ≤ 3 km de algún sistema).
