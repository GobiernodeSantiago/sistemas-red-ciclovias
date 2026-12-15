"""
Cifra los datos de las etapas 3 (planificación comunal), 4 (actores clave y conflictos) y 5 (participación).

Lee data/planificacion.js, data/actores.js y data/participacion.js (sin cifrar, sólo en el computador del equipo; no se suben a GitHub)
y escribe data/cifrado.js, que es lo único que se publica. El visor pide la clave y descifra en el navegador.

Cifrado: AES-GCM de 256 bits; la llave se deriva de la clave con PBKDF2-SHA256 (600.000 iteraciones, sal aleatoria).

Uso (desde la carpeta del visor):
    python procesamiento/cifrar_datos.py
La clave se pide por teclado (o en la variable de entorno VISOR_CLAVE). Mínimo 8 caracteres; con datos reales, 12 o más.
Requiere:  pip install cryptography
"""
import base64
import getpass
import json
import os
import sys
from datetime import date
from pathlib import Path

try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
    from cryptography.hazmat.primitives import hashes
except ImportError:
    sys.exit("Falta la librería: ejecuta  pip install cryptography  y vuelve a intentar.")

RAIZ = Path(__file__).resolve().parent.parent
ACTORES = RAIZ / "data" / "actores.js"
PART = RAIZ / "data" / "participacion.js"
PLAN = RAIZ / "data" / "planificacion.js"
SALIDA = RAIZ / "data" / "cifrado.js"
ITER = 600_000


def leer_js(ruta, nombre):
    if not ruta.exists():
        return None
    s = ruta.read_text(encoding="utf-8").strip()
    pref = f"window.{nombre} ="
    if not s.startswith(pref):
        sys.exit(f"{ruta} no tiene el formato esperado ({pref} ...)")
    return json.loads(s[len(pref):].strip().rstrip(";"))


def main():
    actores = leer_js(ACTORES, "ACTORES")
    if actores is None:
        sys.exit(f"No existe {ACTORES}. Primero ejecuta procesamiento/procesar_actores.py.")
    part = leer_js(PART, "PARTICIPACION") or {"generado": None, "instancias": []}
    plan = leer_js(PLAN, "PLANIFICACION")
    if plan is None:
        sys.exit(f"No existe {PLAN}. Primero ejecuta procesamiento/procesar_planificacion.py.")

    clave = os.environ.get("VISOR_CLAVE")
    if not clave:
        clave = getpass.getpass("Clave del equipo: ")
        if getpass.getpass("Repite la clave: ") != clave:
            sys.exit("Las claves no coinciden.")
    if len(clave) < 8:
        sys.exit("La clave debe tener al menos 8 caracteres.")
    if len(clave) < 12:
        print("Aviso: una clave de menos de 12 caracteres se puede adivinar con tiempo. Úsala sólo con datos de prueba.")

    sal, iv = os.urandom(16), os.urandom(12)
    llave = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sal, iterations=ITER).derive(clave.encode("utf-8"))
    datos = json.dumps({"actores": actores, "participacion": part, "planificacion": plan}, ensure_ascii=False).encode("utf-8")
    cifrado = AESGCM(llave).encrypt(iv, datos, None)
    b = lambda x: base64.b64encode(x).decode("ascii")
    salida = {"v": 1, "generado": date.today().isoformat(), "kdf": "PBKDF2-SHA256", "iter": ITER,
              "sal": b(sal), "iv": b(iv), "datos": b(cifrado)}
    SALIDA.write_text("// Datos cifrados de las etapas 3, 4 y 5 (los genera procesamiento/cifrar_datos.py)\n"
                      "window.DATOS_CIFRADOS = " + json.dumps(salida) + ";\n", encoding="utf-8")
    print(f"Escrito {SALIDA} ({len(actores.get('actores', []))} actores, "
          f"{len(part.get('instancias', []))} instancias de participación, "
          f"{len(plan.get('iniciativas', []))} iniciativas de planificación)")


if __name__ == "__main__":
    main()
