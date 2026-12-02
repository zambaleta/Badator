# Badator

**Creado con inteligencia artificial.** Badator fue desarrollado con **Codex de OpenAI**, basado en el modelo **GPT-6**.

Badator reúne las próximas llegadas del **tranvía de Bilbao**, **Bizkaibus**, los servicios ferroviarios de **Euskotren en Bizkaia** y **Metro Bilbao (L1 y L2)**. Es una web gratuita, independiente y sin registro. Busca una línea y una parada, selecciona el destino y consulta las próximas seis llegadas.

- Hora local de Bizkaia y cuenta atrás en minutos.
- Distinción por llegada entre horario programado, estimación oficial, ajuste calculado por Badator y cancelación. Las llegadas con adelanto o retraso muestran la diferencia y su hora programada.
- Incidencias acotadas a la línea y parada cuando la fuente proporciona esos datos.
- Actualización automática, fecha de la muestra oficial y aviso al quedar obsoleta. Si se pierde la conexión, la consulta ya cargada conserva el horario en memoria.
- Interfaz adaptable con controles nativos, búsqueda sin tildes y navegación por teclado.

## Favoritos y enlaces

Selecciona el modo y la parada. Puedes elegir **Todas las líneas** o una línea concreta y dejar **Todos los destinos** o acotar la consulta a un destino. Badator combina las próximas llegadas de las líneas que sirven la parada y muestra a qué línea pertenece cada una.

Pulsa **Guardar favorito** para tener la consulta en la sección **Favoritos** de la portada. El navegador guarda la lista localmente y cada consulta abre los horarios vigentes. Pulsa **Copiar enlace** para abrir esa misma selección en otro navegador o guardarla como marcador. El enlace contiene los identificadores de la consulta seleccionada. Cada navegador mantiene su propia lista y borrar los datos del sitio elimina sus favoritos.

## Ejecución local

Requiere Python 3.11 o posterior con datos de zona horaria IANA, Node.js 20 o posterior para las pruebas y un navegador actual. La primera compilación descarga los GTFS oficiales y consulta los feeds dinámicos.

```sh
python3 scripts/build.py all
python3 -m http.server 3000 --directory dist
```

Abre <http://localhost:3000>. Para actualizar solo la web y las muestras dinámicas, ejecuta `python3 scripts/build.py site`.

```sh
python3 -m unittest discover -s tests
node --test tests/*.test.mjs
```

## Arquitectura

| Ruta | Función |
| --- | --- |
| `web/` | HTML, CSS y módulos JavaScript nativos. Los horarios se calculan en el navegador. |
| `scripts/build.py` | Descarga los datos, valida su cobertura, genera el catálogo y comprime un archivo por línea. |
| `scripts/realtime.py` | Lee los campos necesarios de los Protobuf GTFS-Realtime y conserva sus marcas de tiempo originales. |
| `tests/` | Verifica el calendario, excepciones, medianoche, cambios de hora, caducidad y coincidencia de actualizaciones y alertas. |
| `.github/workflows/pages.yml` | Ejecuta las pruebas, actualiza datos y publica el sitio. |

El navegador descarga el catálogo y el horario de la línea elegida. En la vista conjunta, usa un índice ligero de paradas para descargar solo los horarios de las líneas que sirven la parada elegida. Los horarios se conservan en caché durante la sesión. Las muestras dinámicas se revalidan como máximo una vez cada 30 segundos por operador mientras la pestaña está visible. El navegador usa la hora de creación de la fuente para decidir si la muestra es reciente.

GitHub Actions recupera los horarios de la caché diaria y publica las muestras dinámicas cada cinco minutos nominales. Si falla la actualización del GTFS, puede reutilizar la última compilación recuperable y deja constancia del fallo. Si una muestra dinámica falla, el sitio se publica en modo degradado y la ejecución emite un error. Los datos generados se publican como artefacto de Pages.

## Publicación en GitHub Pages

1. Si el repositorio sigue siendo privado, abre **Settings → General → Danger Zone → Change repository visibility** y selecciona **Make public**. GitHub Pages y los runners estándar de Actions pueden usarse sin coste en un repositorio público.
2. En **Settings → Pages → Build and deployment → Source**, selecciona **GitHub Actions**.
3. En **Actions → Pruebas y publicación → Run workflow**, selecciona `main` y ejecuta el workflow. Si Actions está deshabilitado, actívalo en la pestaña **Actions**.
4. Abre la URL que aparece en el paso de publicación o en **Settings → Pages**. Para este repositorio se espera `https://zambaleta.github.io/Badator/`.

El workflow vuelve a ejecutarse con cambios en `main` y admite ejecución manual para forzar una descarga de horarios. GitHub puede deshabilitar los workflows programados tras 60 días sin actividad en el repositorio público. La pestaña **Actions** permite reactivarlos.

## Límites

- Metro Bilbao incluye la vista conjunta de todas las circulaciones y filtros por los ramales de Plentzia (L1) y Kabiezes (L2). Los servicios que solo recorren el tramo compartido se consultan en la vista conjunta.
- El filtrado geográfico ferroviario incluye E1, E3, E3a, E4 y L3, con paradas en Bizkaia. Conserva el nombre oficial del destino aunque quede fuera del territorio.
- El horario depende del rango de vigencia publicado. Los días festivos se resuelven mediante las excepciones oficiales del GTFS.
- El navegador deja de usar estimaciones de más de cinco minutos. CORS impide consultar directamente los feeds comprobados y GitHub no garantiza la puntualidad de los trabajos ni la propagación inmediata de Pages. Por ello, es habitual ver horarios programados entre muestras recientes.
- La estimación oficial requiere una coincidencia de expedición, día y andén o secuencia. Si falta ese dato, Badator puede aplicar el desfase de la parada anterior confirmada a un tramo y un horizonte de hasta 15 minutos. Identifica el resultado como ajuste propio y respeta las marcas de falta de datos. Los viajes añadidos sin correspondencia en el GTFS quedan fuera del cálculo.
- El estado de la conexión del navegador y los fallos de descarga se muestran en la consulta. La apertura inicial de la web requiere conexión o caché HTTP disponible.

## Añadir un operador

1. Documenta el proveedor, condiciones de uso y URLs públicas. Comprueba CORS, cobertura, tamaño, fechas y correspondencia de identificadores con una muestra real.
2. Registra el GTFS en `STATIC` y añade el modo y sus filtros en `mode_for`. Si existen feeds compatibles, regístralos en `LIVE`.
3. Añade el botón de modo en `web/index.html` y actualiza las atribuciones del pie. Si el operador usa horarios por frecuencias, añade su tratamiento al importador antes de registrarlo.
4. Ejecuta las pruebas y comprueba la compilación real y la consulta desde la ruta de proyecto de Pages.

## Licencias

El código propio se distribuye bajo [MIT](LICENSE). Las condiciones de los datos se documentan en [Fuentes de datos](DATA_SOURCES.md), los recursos y herramientas de terceros en [Avisos](THIRD_PARTY_NOTICES.md) y las comprobaciones en [Investigación](RESEARCH.md).
