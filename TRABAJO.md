# Flujo de trabajo del visor

Hay dos repositorios, que **nunca se fusionan entre sí**:

| | Carpeta | Repositorio |
|---|---|---|
| **Visor (público)** | `C:\Plan_Maestro\visor_red_ciclovias` | https://github.com/GobiernodeSantiago/sistemas-red-ciclovias |
| **Datos (privado)** | `C:\Plan_Maestro\Visor_capas` | https://github.com/gcbastias/visor-ciclovias-datos |

En `Visor_capas`, git solo ve `planificacion\`, `actores\`, `participacion\`, `README.md` y `.gitignore`
(lo define `.git\info\exclude`); las capas del visor (`*.geojson`, `factibilidad_sistemas\`, etc.) quedan fuera.

## 1. Antes de empezar

En las dos carpetas:

```
git pull
```

## 2. Después de editar

- **Planilla de planificación** (`Visor_capas\planificacion\planificacion_comunal.xlsx`):

  ```
  python procesamiento\procesar_planificacion.py
  ```

- **Actores** (`Visor_capas\actores\ficha_actores_conflictos.xlsx`) **o participación** (`Visor_capas\participacion\`):

  ```
  python procesamiento\procesar_actores.py
  cifrar_datos.bat
  ```

  La clave del equipo se escribe a mano cuando `cifrar_datos.bat` la pide. **Nunca se guarda en un archivo.**

Si en el computador no hay Python instalado (el comando `python` abre la Microsoft Store), usar el de QGIS:
`"C:\Program Files\QGIS 3.44.6\apps\Python312\python.exe"` en lugar de `python`.

## 3. Probar

Abrir el visor con `abrir_visor.bat` (también necesita Python; ver la nota anterior).

## 4. Subir

1. **Datos privados**, en `C:\Plan_Maestro\Visor_capas`: commit y push de los `.xlsx` y `.geojson` de
   `planificacion\`, `actores\` y `participacion\`.
2. **Visor**, en `C:\Plan_Maestro\visor_red_ciclovias`: commit y push de `data\planificacion.js` y `data\cifrado.js`.

Antes de subir el visor, revisar siempre que **no** vayan `.xlsx`, `data\actores.js` ni `data\participacion.js`:

```
git ls-files | findstr /i ".xlsx data/actores.js data/participacion.js"
```

(no debe mostrar nada).
