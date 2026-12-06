# Evaluación de los motores OMR

Mide la precisión de cada motor (copisteria 2m/28m, Clarity) sobre un conjunto de prueba propio. Lo que se mide es lo mismo que obtiene el usuario de la app: el mismo pipeline de conversión que el servidor. Es el experimento E4 de [docs/memoria/experimentos.md](../docs/memoria/experimentos.md) y la base de E5 (captura) y E6 (comparativa).

## Métricas
- **OMR-NED** ([musicdiff](https://github.com/gregchapman-dev/musicdiff), la métrica que publica copisteria):
  - Es la distancia de edición entre la partitura del motor y la de referencia, dividida entre el número de símbolos de las dos. 0 significa idénticas y 1, nada en común.
  - Se agrega sumando ediciones y símbolos de todas las páginas, como hace musicdiff, no con la media de las páginas.
  - Una página que el motor no pudo leer cuenta como partitura vacía.
  - También se desglosa por tipo de error: nota, figura, compás entero de más o de menos…
- **F1 de notas** ([metrics.py](metrics.py)):
  - Las notas de las dos partituras se ordenan por inicio y altura (juntando partes y voces) y se alinean con la subsecuencia común más larga. Así una barra de compás de más no descuadra el resto.
  - Se calcula con altura + duración y solo con altura.
- **Compases:** páginas con otro número de compases que la referencia.
- **Tiempo** por página: mediana, sin contar los fallos.

## Conjunto de prueba
```
eval/dataset/
├── manifest.csv        # una fila por página (va en git)
├── images/<id>.jpg|png|pdf   # la página tal como se sube a la app (fuera de git)
└── gt/<id>.musicxml|mxl      # su partitura de referencia (fuera de git)
```

Columnas de `manifest.csv`:

| Columna | Valores |
|---|---|
| `id` | identificador sin espacios (`dias-plana`, `dias-inclinada`…); es el nombre de la imagen y de la referencia |
| `source` | `foto` (cámara), `escaner` (escáner de documentos de la app), `pdf` |
| `condition` | `plana`, `inclinada`, `poca_luz`, `curvada` o `limpio` (PDF digital) |
| `piece` | obra (para agrupar las fotos de una misma página) |
| `notes` | observaciones (opcional) |

Cómo prepararlo (20–40 páginas):
1. **Una página por fila.** La referencia contiene solo los compases de esa página. Si se parte de la obra completa en MuseScore, se seleccionan esos compases y se exportan a MusicXML.
2. **La misma página en varias condiciones** (plana, inclinada, poca luz, curvada; con la cámara y con el escáner): cada foto es una fila con su `id`, y la referencia se copia con cada `id`.
3. **Referencias de una fuente independiente del OMR:** MuseScore.com o IMSLP (con licencia que lo permita) o una transcripción propia. Corregir en el editor la salida de un motor también sirve, pero la estructura (voces, barras de unión) se parecerá a la de ese motor y le favorecerá en OMR-NED. Si se hace, hay que anotarlo en `notes`.
4. Mezcla de material: escaneos/PDF limpios y fotos reales de partituras de papel de distintos tipos (una voz, piano, bandas).

## Uso
**1. Convertir las páginas con cada motor.** Se ejecuta dentro del contenedor del servidor, desde la raíz del repo y con los servicios de Docker levantados. Es resumible: las páginas ya convertidas se saltan.
```bash
docker compose run --rm -v ./eval:/eval -e OMR_COPISTERIA_DETECTOR=2m server python /eval/predict.py --name copisteria-2m --engine copisteria
docker compose run --rm -v ./eval:/eval -e OMR_COPISTERIA_DETECTOR=28m server python /eval/predict.py --name copisteria-28m --engine copisteria
docker compose run --rm -v ./eval:/eval server python /eval/predict.py --name clarity --engine clarity
```
Con GPU, añadir `-f docker-compose.yml -f docker-compose.gpu.yml` después de `docker compose`. Cada ejecución deja `eval/results/<nombre>/<id>.musicxml` y `run.json`, con el tiempo de cada página y los fallos.

**2. Puntuar** (en un entorno de Python aparte, porque musicdiff necesita music21 10 y el servidor usa la 9):
```bash
python -m venv eval/.venv
eval/.venv/Scripts/python -m pip install -r eval/requirements.txt   # Linux/WSL: eval/.venv/bin/python
eval/.venv/Scripts/python eval/evaluate.py            # todas las ejecuciones
eval/.venv/Scripts/python eval/evaluate.py clarity    # solo una
```
Escribe `eval/results/<nombre>/scores.csv` (una fila por página) y `eval/results/summary.md` (tablas por motor, por condición y por tipo de error, listas para la memoria).

**Pruebas** de las métricas: `eval/.venv/Scripts/python -m pytest eval`.
