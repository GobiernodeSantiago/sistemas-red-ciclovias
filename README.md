# Visor interno: actores clave y conflictos territoriales

> **Uso interno del equipo de la Red Metropolitana de Ciclovías.**
> Es una copia del visor [GobiernodeSantiago/sistemas-red-ciclovias](https://github.com/GobiernodeSantiago/sistemas-red-ciclovias)
> más las etapas de planificación comunal, actores clave y conflictos, y participación. Los datos de actores y
> participación (posturas, prominencia, relaciones, aportes de talleres) sólo se publican **cifrados**: ver
> «Publicación con clave (etapas 4 y 5)». Nunca subir `data/actores.js`, `data/participacion.js` ni la planilla de planificación.

## Abrir el visor interno

Clonar o descargar el repositorio y abrirlo con `abrir_visor.bat` (o doble clic en `index.html`).

## Actualizar actores y conflictos

1. Completar la ficha `ficha_actores_conflictos.xlsx` (hojas Actores, Conflictos, Relaciones y Prensa) y guardarla en
   `C:\Plan_Maestro\Visor_capas\actores\` (o cambiar `FICHA` en el script).
2. Ejecutar en PowerShell:

   ```
   python procesamiento\procesar_actores.py
   ```

   Genera `data/actores.js`. Si la ficha no existe, usa `actores/ejemplo_ficha_NS.xlsx` si está en tu
   computador (datos **ficticios** de ejemplo; no se sube a GitHub). El script avisa si encuentra algo con forma de correo o teléfono: la ficha no debe tener datos de personas.
3. Cifrar con `cifrar_datos.bat` y subir sólo `data/cifrado.js` (ver «Publicación con clave»).

## Modo participación (botón 4)

Para registrar en el mapa, durante un taller, mesa técnica o reunión, lo que plantean municipios, organizaciones y
otros actores. Lo usa el equipo (no los participantes) con el visor abierto desde `abrir_visor.bat`.

1. Botón **5 Participación** → **Nueva instancia**: nombre, fecha, tipo, sistema, comunas y organizaciones participantes
   (sólo organizaciones, sin nombres de personas).
2. Elegir **Punto**, **Línea** (tramo de calle) o **Zona** y dibujar en el mapa (doble clic o Enter para terminar, Esc cancela).
3. Completar el aporte: tipo (conflicto, oportunidad, propuesta, información del territorio), categoría, qué se dijo,
   organización que lo plantea, gravedad percibida y acuerdo. El tramo más cercano del sistema se asigna solo.

Cada aporte se guarda al momento en `Visor_capas\participacion\<instancia>.geojson` (con respaldo en `respaldos`) y se
regenera `data/participacion.js`, que permite ver lo registrado sin servidor. Subir ese archivo al repositorio para
compartirlo con el equipo. Los archivos GeoJSON se pueden abrir en QGIS.

## Etapas

El visor separa las etapas del análisis: **2 Factibilidad** (vista original) y **3 Actores clave y conflictos**.
Al activar la etapa 4 (botón 4) el mapa cambia de tono, los tramos quedan en gris y sólo se ven actores, conflictos y
relaciones, con su propia simbología. «Metodología» (dentro del botón 4) abre la metodología. Para volver, clic en el
paso 2. El modo participación (botón 4) es otra etapa y apaga la 3.

## Qué muestra la etapa 4 (pestañas de sistema)

| Dónde | Qué |
|---|---|
| Mapa | Actores con ubicación (color = postura, tamaño = prominencia, letra = tipo de actor); puntos de conflicto coloreados por gravedad; relaciones entre actores (se prenden en la leyenda). |
| Panel izquierdo, «Actores y conflictos» | Indicadores, filtro por postura, matriz influencia–interés y lista de actores por prominencia. Clic en un actor lo muestra en el mapa. |
| Clic en un tramo | Ficha del tramo: actores, conflictos de la ficha, notas de prensa, siniestros a ≤ 50 m y ferias a ≤ 100 m. |
| Botón 4 «Metodología» | Metodología de identificación y priorización de actores. |

Código: `actores/actores.js` (se carga después del visor y no cambia nada si `data/actores.js` no existe).
Los conflictos de la ficha se unen a los puntos de conflicto del visor si están a ≤ 40 m y son del mismo sistema;
los que no coinciden se dibujan como puntos nuevos con «+».

---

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

En «S. Consolidados», las ciclovías existentes conectadas se miden sólo desde los sistemas de esa pestaña que estén prendidos
(NS, VM, Bonilla), con las reglas de `procesar_red.py` (tramos a ≤ 50 m, `tolerancia_m`, se consideran conectados). El recuadro
«km conectados» separa las que cruzan los sistemas de las que se conectan a través de ellas; cada grupo tiene su casilla en la
simbología. No se suman los tramos que van sobre el mismo eje (≥ 70 % de su largo a ≤ 30 m) ni los repetidos en el catastro. Se
calcula al abrir el visor (en `index.html`), sin volver a ejecutar el script.

## Pestaña «Alameda T3» (aporte del tramo 3)

Kilómetros de red ciclista continua a los que se accede desde el eje Alameda, antes y después del tramo 3
(`index.html#AT3`). Lo calcula `analisis_alameda_t3` en `procesar_red.py` (configuración en `ALAMEDA_T3`):

- Red continua = componente conexo del catastro de existentes (tramos a ≤ 50 m conectados, también al
  eje). Los km de red no incluyen el eje.
- La ciclovía actual de bajo estándar sobre el tramo 3 (`Av Libertador Bernardo O Higgins`, Estación Central) no
  cuenta como red.
- Pajaritos se completa con OpenStreetMap donde falta en el catastro (hueco entre Pajaritos 1 y 2, Maipú); como OSM
  dibuja un trazo por costado, sus km se ajustan al largo del hueco.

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
cuando cambia la geometría; el `KM` de las existentes (dato de catastro) sólo se completa en tramos nuevos.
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

- Sin corrección topológica: dos tramos están conectados si están a ≤ 50 m (antes 15 m; se subió para unir cortes de dibujo como los de Av. Matta).
- Nivel 0: existentes superpuestos al sistema (forman parte de él).
- Nivel 1: existentes que tocan el sistema (tributarias directas); nivel 2: los que tocan a los de nivel 1, etc.
- Km por la red: distancia recorrida por ciclovías existentes desde el sistema hasta el inicio de cada tramo.
- Fragmentos unidos: componentes conexas de la red existente que quedan conectadas a través del sistema.
- Brechas: extremos sueltos a entre 50 y 300 m de otro tramo (a ≤ 3 km de algún sistema).

## Etapa 3: planificación comunal (PIIMEP y PLADECO)

El botón **3 Planificación comunal** (va antes de actores clave: es la revisión de escritorio que prepara el mapeo) muestra, para el sistema abierto, el estado del PIIMEP y del PLADECO de cada
comuna que cruza (color de la comuna) y las iniciativas de esos instrumentos que tocan sus tramos, con su relación
con la ciclovía: coincide, complementa o compite.

1. Llenar `C:\Plan_Maestro\Visor_capas\planificacion\planificacion_comunal.xlsx` (no se sube a GitHub; si se pone una copia en `planificacion/`, el script la usa como respaldo).
2. Ejecutar `python procesamiento\procesar_planificacion.py`, que genera `data/planificacion.js`.

Cada iniciativa se ubica con «Eje del sistema (visor)» (todos los tramos de ese eje) o con «Desde/Hasta tramo»
(mismo formato que la ficha de actores). Sin ubicación, aparece solo en la lista del panel.

## Publicación con clave (etapas 4 y 5)

El visor se puede publicar en GitHub Pages. La factibilidad y la etapa 3 (Análisis Planificación Comunal) quedan abiertas:
`data/planificacion.js` se publica sin cifrar. Las etapas 4 (actores clave y conflictos) y 5 (participación) piden la clave del equipo.

- Lo único que se publica de esas etapas es `data/cifrado.js`: los datos cifrados con AES-GCM de 256 bits
  (llave derivada de la clave con PBKDF2-SHA256, 600.000 iteraciones). El navegador los descifra con la clave.
- `planificacion/planificacion_comunal.xlsx`, `data/actores.js` y `data/participacion.js` (sin cifrar) **no se suben** (están en `.gitignore`). Sólo existen en el
  computador de quien procesa la ficha o registra talleres. Si existen, el visor local abre las etapas sin pedir clave.
- Es una clave compartida: si se filtra, hay que elegir otra y volver a cifrar. Quien guardó una copia antigua de
  `data/cifrado.js` podría seguir intentando adivinar la clave anterior, así que usa una clave larga (4 palabras o más).
- Más adelante, para acceso por persona (correo) y registro de entradas: Cloudflare Pages + Cloudflare Access.

### Flujo para actualizar los datos publicados

1. Planificación: actualizar `C:\Plan_Maestro\Visor_capas\planificacion\planificacion_comunal.xlsx` y ejecutar
   `python procesamiento/procesar_planificacion.py` (se sube `data/planificacion.js` tal cual, sin cifrar). Actores: actualizar la ficha (`C:\Plan_Maestro\Visor_capas\actores\...`) y ejecutar `python procesamiento/procesar_actores.py`.
   Los aportes de talleres se guardan solos en `data/participacion.js` al usar `abrir_visor.bat`.
2. Doble clic en `cifrar_datos.bat` (o `python procesamiento/cifrar_datos.py`) e ingresar la clave del equipo.
   La primera vez: `pip install cryptography`.
3. En GitHub Desktop, revisar que el cambio sea sólo `data/cifrado.js` y/o `data/planificacion.js` (nunca `data/actores.js`), Commit y Push.

## Dashboard de las etapas 3 a 5

Al abrir las etapas 3, 4 o 5 el centro de la pantalla muestra un panel de análisis (`dashboard/dashboard.js`) y el mapa
queda chico al costado (botón «Agrandar mapa»). Cada iniciativa enlaza a su documento fuente: la columna «Enlace» de la
hoja Iniciativas o, si está vacía, el enlace del PLADECO o PIIMEP de la comuna (hoja Instrumentos). Si el enlace es un
PDF y la fuente indica la página («p. 326»), se abre en esa página.

## Pestaña «Contexto territorial» (etapas 3 a 5)

La pestaña **Contexto territorial** abre, sobre los sistemas consolidados, el análisis de planificación comunal (etapa 3,
abierta), actores clave y conflictos (etapa 4) y participación (etapa 5). Las etapas 4 y 5 piden la clave del equipo: sus
datos se publican solo cifrados en `data/cifrado.js` (`procesamiento/cifrar_datos.py`). Nunca subir `data/actores.js`,
`data/participacion.js` ni las planillas `.xlsx` (están en `.gitignore`). Enlace directo: `#CT`.
