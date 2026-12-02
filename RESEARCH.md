# Investigación de las fuentes

Comprobaciones realizadas el **2 de diciembre de 2026**. Las marcas de las muestras de este documento están en UTC. Los horarios de cara al público usan Europe/Madrid.

## Disponibilidad, formatos y acceso

| Fuente | Resultado de la comprobación |
| --- | --- |
| [Índice GTFS Moveuskadi](https://opendata.euskadi.eus/transport/moveuskadi/data-index-gtfs.json) | HTTP 200, JSON público. Publicaba para el día de la prueba una actualización a las 07:01 locales y entradas separadas de Euskotren y BizkaiBus. |
| [Índice GTFS-Realtime Moveuskadi](https://opendata.euskadi.eus/transport/moveuskadi/data-index-gtfs-rt.json) | HTTP 200, JSON público. Los enlaces a Protobuf devolvieron 301 y después 200 en el almacenamiento oficial. Se distinguieron viajes, posiciones y alertas. |
| [GTFS Bizkaibus Moveuskadi](https://opendata.euskadi.eus/transport/moveuskadi/bizkaibus/gtfs_bizkaibus.zip) | HTTP 200, ZIP real de unos 25 MiB. Versión 20261123 y calendario declarado del 22-11-2026 al 22-01-2027. SHA-256 idéntico al del ZIP CC BY 4.0 del [CTB](https://data.ctb.eus/dataset/horarios-lineas-bizkaibus), seleccionado para el despliegue. |
| [GTFS Euskotren Moveuskadi](https://opendata.euskadi.eus/transport/moveuskadi/euskotren/gtfs_euskotren.zip) | HTTP 200, ZIP real de unos 1,6 MiB. Versión 20261202043156 y calendario declarado del 02-12-2026 al 30-12-2026. Distingue tren, funicular y los tranvías de Bilbao y Gasteiz mediante agencia y modo. |
| [GTFS-RT Bizkaibus CTB](https://data.ctb.eus/dataset/bizkaibus-viajes-alertas-retrasos-online) | Ficha y Protobuf públicos. Los recursos de viajes, posiciones y alertas respondieron HTTP 200. La muestra de alertas tenía 38 entidades y una marca de las 13:45:01. Se elige el servidor directo del CTB porque en la misma ronda tenía actualizaciones de viaje más recientes que la copia de Moveuskadi. |
| [SIRI Bizkaibus Open Data Bizkaia](https://www.opendatabizkaia.eus/es/catalogo/bizkaibus/recurso/viajes-actualizaciones-siri) | HTTP 200 tanto para la ficha como para el XML. Las muestras cambiaron y presentaron `Last-Modified` de 2026, pero su `ResponseTimestamp` declaraba enero de 1970. El XML se excluye por la incoherencia de su marca de frescura y porque el GTFS-RT tiene correspondencia con el GTFS verificada. |
| [NAP Euskotren](https://nap.transportes.gob.es/ConjuntoDato/Detail/1062) | Ficha pública. La descarga GTFS pide iniciar sesión. La ficha enumera GTFS-RT y SIRI, y remite a la licencia del ministerio. Se utiliza Moveuskadi para acceso anónimo. |
| [CTB Euskotren GTFS](https://data.ctb.eus/dataset/horarios-servicios-euskotren) y [CTB Euskotren tiempo real](https://data.ctb.eus/dataset/datos-tiempo-real-euskotren) | Fichas públicas CC BY 4.0. Las dos descargas en `gtfs.euskotren.eus` redirigieron dos veces y acabaron en HTML con HTTP 200. |
| [Horarios oficiales Euskotren](https://www.euskotren.eus/es/tren/horarios) y [tranvía](https://www.euskotren.eus/es/tranvia/horarios) | Información pública de consulta. Los horarios GTFS abiertos ofrecen un calendario estructurado adecuado para el cálculo y la redistribución. |

[GTFS Schedule](https://gtfs.org/documentation/schedule/reference/) describe rutas, expediciones, horas por parada, calendarios semanales y excepciones como tablas CSV. [GTFS-Realtime](https://gtfs.org/documentation/realtime/reference/) publica actualizaciones de viaje y alertas sobre un horario base mediante Protobuf. [SIRI](https://www.transmodel-cen.eu/siri-standard/) es un estándar de intercambio de información operativa que los recursos estudiados publican como XML. Sus referencias y marcas temporales requieren comprobar el perfil concreto de cada publicador.

## Cadencia, correspondencia y calidad

| Fuente de viajes | Primera muestra | Segunda muestra | Coincidencia de la primera muestra |
| --- | --- | --- | --- |
| Bizkaibus CTB | 13:46:06, 261 viajes | 13:47:44, 257 viajes | 259/261 viajes por `trip_id` y 256/261 paradas por la combinación viaje, parada y secuencia. |
| Euskotren Moveuskadi | 13:46:01, 311 viajes | 13:48:01, 312 viajes | 311/311 viajes y 4.452/4.452 eventos por viaje, andén y secuencia. 46 viajes pertenecían a la línea del tranvía de Bilbao. |

En la segunda muestra, Bizkaibus dio 255/257 viajes y 252/257 eventos coincidentes. Euskotren dio 312/312 viajes y 4.450/4.450 eventos coincidentes. La línea se resolvió mediante `route_id` del viaje estático. El muestreo repetido a unos 22 segundos aún obtuvo varias respuestas idénticas. Las muestras separadas por minutos cambiaron tanto en el contenido como en la marca del productor. Esto verifica actividad dinámica y una cadencia observada de orden de minutos durante la prueba. El periodo exacto de publicación y la latencia tienen margen de variación.

Bizkaibus proporcionaba un evento por expedición en esas muestras. Euskotren proporcionaba varios puntos futuros, y sus feeds de alertas y posiciones estaban vacíos en la primera toma. Verificamos timestamps cambiantes, cruces exactos y presencia de llegadas que difieren del horario en la consulta del tranvía. La precisión sobre el terreno requeriría comparar las estimaciones con llegadas observadas en los andenes, que estas muestras no ofrecen. Los desfases se presentan solo donde la fuente da una hora o un retraso aplicable. La ausencia de una actualización conserva el horario oficial.

## CORS, privacidad y frecuencia de peticiones

Se hicieron GET sin credenciales enviando `Origin: https://zambaleta.github.io`. Ninguna de las respuestas muestreadas de índices, GTFS de Moveuskadi, Protobuf de CTB y Moveuskadi o XML SIRI de Bizkaibus incluyó `Access-Control-Allow-Origin`. Se inspeccionaron las cabeceras a ambos lados de las redirecciones. Leer estos recursos desde GitHub Pages directamente exigiría que el publicador habilitara CORS. Las peticiones sin modo CORS producirían respuestas opacas que el navegador no puede leer.

Las condiciones revisadas no publican un límite numérico de solicitudes. GitHub Actions concentra una descarga diaria de cada GTFS y una consulta por fichero dinámico cada cinco minutos nominales. Publica el artefacto con la web y los datos reducidos para servir todo desde el mismo origen. Las muestras de viajes caducan a los cinco minutos desde la emisión y las alertas a la hora. Los retrasos de planificación o caché de GitHub pueden hacer que la muestra llegue obsoleta. La web vuelve entonces al horario oficial. [Eventos programados de GitHub Actions](https://docs.github.com/actions/using-workflows/events-that-trigger-workflows#schedule)

## Repetir las comprobaciones

```sh
curl -fsSL -D headers.txt -H 'Origin: https://zambaleta.github.io' \
  https://baliabideak.bizkaia.eus/Bizkaibus/GTFSRealTime/FeedTripUpdates.pb \
  -o trip-updates.pb
PYTHONPATH=scripts python3 -c 'from pathlib import Path; from realtime import decode; p=decode(Path("trip-updates.pb").read_bytes()); print(p["timestamp"],len(p["trips"]))'
```

Repite la consulta pasados unos minutos y compara el timestamp Protobuf y el hash del contenido. Para contrastar identificadores, une `trip_id` de TripUpdates con `trips.txt` y comprueba el par `stop_id` y `stop_sequence` en `stop_times.txt`. Esas son las claves que usa Badator para evitar aplicar una predicción a otra parada o expedición. Para condiciones y atribuciones por cada recurso, consulta [DATA_SOURCES.md](DATA_SOURCES.md).

## Revisión de precisión del 2 de diciembre de 2026

Se descargaron los recursos SIRI de Euskotren y Bizkaibus del [índice oficial Moveuskadi](https://opendata.euskadi.eus/transport/moveuskadi/data-index-siri.json). Los seis respondieron con redirección y HTTP 200 final, sin cabecera CORS para GitHub Pages. Los tres archivos de Euskotren eran HTML. El XML de estimaciones de Bizkaibus repitió la anomalía de marca temporal detectada en Open Data Bizkaia. Se conservan las fuentes GTFS-Realtime ya atribuidas.

En Guggenheim hacia La Casilla, una muestra del GTFS-Realtime de Euskotren de las 15:58:01 (CET) ajustó el paso previsto de las 16:02 a las 16:04, con 103 segundos de desfase. Badator tenía disponible una muestra de las 15:50:01 y aplicaba el horario programado. La prueba mide la latencia de publicación. La precisión respecto al paso efectivo del tranvía y la correspondencia con los paneles de la parada requieren observación en el andén. No se identificó un feed público documentado específico para esos paneles.

Se redujo la cadencia nominal de Actions a cinco minutos, el mínimo documentado, y se concentró la preparación y el despliegue en un solo trabajo para reducir esperas entre runners. El navegador consulta Pages cada 30 segundos con la pestaña visible. En la revisión observamos una cabecera `Cache-Control: max-age=600` en los datos publicados. Las URLs dinámicas se versionan por intervalos de 30 segundos compartidos entre visitantes para limitar la reutilización de respuestas antiguas. Las muestras dinámicas caducan según la marca del productor, incluso cuando GitHub demora una ejecución. [Documentación de GitHub](https://docs.github.com/actions/using-workflows/events-that-trigger-workflows#schedule)

Badator conserva los segundos de las estimaciones oficiales. Para paradas posteriores sin predicción directa, aplica la propagación de desfase documentada en GTFS-Realtime solo cuando el GTFS permite verificar la parada anterior y el día de servicio. Limita el ajuste a 15 minutos de tramo y de horizonte, respeta la indicación `NO_DATA`, y diferencia el cálculo propio de una predicción oficial. [Reglas GTFS-Realtime](https://gtfs.org/documentation/realtime/feed-entities/trip-updates/)
