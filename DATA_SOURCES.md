# Fuentes de datos y licencias

El código propio de Badator es MIT. Los datos originales y los datos derivados de cada fuente conservan sus condiciones de reutilización. La web muestra el origen, las transformaciones y el momento de publicación de los horarios y de las muestras dinámicas. Badator es independiente de las administraciones y operadores.

## Bizkaibus · horarios

**Diputación Foral de Bizkaia / Bizkaibus / Lantik**, distribuido por el **Consorcio de Transportes de Bizkaia (CTB)** bajo **CC BY 4.0**. El ZIP de horarios comprobado coincide byte a byte con la distribución paralela de Gobierno Vasco / Open Data Euskadi / Moveuskadi. El tratamiento mantiene los nombres y los horarios oficiales, particiona el GTFS por línea y conserva calendarios y excepciones. [GTFS usado](https://ctb-gtfs.s3.eu-south-2.amazonaws.com/bizkaibus.zip) · [Copia Moveuskadi](https://opendata.euskadi.eus/transport/moveuskadi/bizkaibus/gtfs_bizkaibus.zip) · [Ficha CTB](https://data.ctb.eus/dataset/horarios-lineas-bizkaibus) · [CC BY 4.0, texto legal](https://creativecommons.org/licenses/by/4.0/legalcode.es)

## Bizkaibus · estimaciones e incidencias

**Consorcio de Transportes de Bizkaia / Diputación Foral de Bizkaia / Bizkaibus**, con licencia **CC BY 4.0** según la ficha del CTB. Se extraen marcas de tiempo, actualizaciones de viaje y alertas a JSON. Se cruzan con la línea, parada y viaje de la consulta. Se conserva el contenido de los avisos y se prioriza el castellano cuando existe traducción. [Ficha CTB](https://data.ctb.eus/dataset/bizkaibus-viajes-alertas-retrasos-online) · [Viajes](https://baliabideak.bizkaia.eus/Bizkaibus/GTFSRealTime/FeedTripUpdates.pb) · [Alertas](https://baliabideak.bizkaia.eus/Bizkaibus/GTFSRealTime/FeedAlerts.pb) · [CC BY 4.0, texto legal](https://creativecommons.org/licenses/by/4.0/legalcode.es)

## Euskotren y tranvía de Bilbao · horarios

**Euskotren (Eusko Trenbideak) / Gobierno Vasco / Open Data Euskadi / Moveuskadi**. La ficha de Moveuskadi enlaza el aviso legal general en su campo de licencia y describe explícitamente el uso en aplicaciones de terceros. La política de reutilización de Open Data Euskadi contempla redistribución, reutilización y servicios derivados. Se aplican las condiciones de reutilización pública del portal, preservando el sentido, atribuyendo el origen y mostrando la fecha de actualización. La ficha consultada carece de una asignación individual explícita de CC BY 4.0 para este ZIP. Se seleccionan los modos y paradas cubiertos, se agrupan andenes por estación y se codifican los horarios y calendarios en JSON gzip. [Archivo GTFS](https://opendata.euskadi.eus/transport/moveuskadi/euskotren/gtfs_euskotren.zip) · [Ficha Moveuskadi](https://opendata.euskadi.eus/catalogo/-/moveuskadi-datos-de-la-red-de-transporte-publico-de-euskadi-operadores-horarios-paradas-calendario-tarifas-etc/) · [Política de reutilización](https://opendata.euskadi.eus/como-reutilizar/-/reutilizar-datos-abiertos/) · [Aviso legal de Open Data Euskadi](https://opendata.euskadi.eus/general/-/informacion-legal-opendata/) · [Aviso enlazado desde la ficha](https://www.euskadi.eus/informacion/-/informacion-legal/)

## Euskotren y tranvía de Bilbao · estimaciones e incidencias

**Euskotren (Eusko Trenbideak) / Gobierno Vasco / Open Data Euskadi / Moveuskadi**. La misma ficha documenta de forma expresa la inclusión de información en tiempo real para aplicaciones de terceros y enumera el índice GTFS-Realtime. Se aplican las condiciones de reutilización del portal a este recurso. Se extraen los campos necesarios a JSON y se cruzan los identificadores con el GTFS. Se muestran las fechas de origen y se conservan los instantes de llegada proporcionados por el operador. [Índice GTFS-RT](https://opendata.euskadi.eus/transport/moveuskadi/data-index-gtfs-rt.json) · [Viajes](https://opendata.euskadi.eus/transport/moveuskadi/euskotren/gtfsrt_euskotren_trip_updates.pb) · [Alertas](https://opendata.euskadi.eus/transport/moveuskadi/euskotren/gtfsrt_euskotren_alerts.pb) · [Política de reutilización](https://opendata.euskadi.eus/como-reutilizar/-/reutilizar-datos-abiertos/) · [Aviso legal](https://opendata.euskadi.eus/general/-/informacion-legal-opendata/)

## Metro Bilbao · horarios

**Metro Bilbao / Consorcio de Transportes de Bizkaia (CTB)**, licencia **CC BY 4.0**. El GTFS publica L1 y L2 con un único identificador de ruta. Se conserva esa ruta en la vista conjunta, se agrupan andenes por estación y se añaden filtros por las estaciones de los ramales de Plentzia y Kabiezes. Las fechas de cobertura se leen del calendario y sus excepciones. El ZIP de Moveuskadi cotejado era idéntico al del CTB. [Ficha CTB](https://data.ctb.eus/dataset/horario-metro-bilbao) · [GTFS usado](https://ctb-gtfs.s3.eu-south-2.amazonaws.com/metrobilbao.zip) · [CC BY 4.0, texto legal](https://creativecommons.org/licenses/by/4.0/legalcode.es)

## Metro Bilbao · estimaciones e incidencias

**Metro Bilbao / Consorcio de Transportes de Bizkaia (CTB)**, licencia **CC BY 4.0**. Badator consulta los recursos públicos GTFS-Realtime de viajes y alertas, extrae marcas de tiempo y campos necesarios a JSON y cruza los datos con el GTFS. Mantiene el identificador de ruta original para las alertas de las vistas por ramal. Las actualizaciones de viaje se cruzan por expedición y parada, que debe ser única dentro de la expedición cuando la fuente omite la secuencia. [Ficha CTB](https://data.ctb.eus/dataset/metro-bilbao-online) · [Viajes](https://ctb-gtfs-rt.s3.eu-south-2.amazonaws.com/metro-bilbao-trip-updates.pb) · [Alertas](https://ctb-gtfs-rt.s3.eu-south-2.amazonaws.com/metro-bilbao-service-alerts.pb) · [CC BY 4.0, texto legal](https://creativecommons.org/licenses/by/4.0/legalcode.es)

## Ajustes calculados por Badator

Cuando el GTFS-Realtime carece de una estimación para la parada consultada, Badator puede reutilizar el desfase comunicado en una parada anterior con identificadores compatibles. La aplicación etiqueta ese resultado como **Ajustada por Badator** y presenta la hora programada junto a él. El ajuste conserva la atribución a la fuente de origen y se calcula en el navegador. Las horas estimadas directamente por el operador se conservan. [Reglas de propagación GTFS-Realtime](https://gtfs.org/documentation/realtime/feed-entities/trip-updates/)

## Otras fuentes examinadas

- **Diputación Foral de Bizkaia / Open Data Bizkaia / CTB**, actualizaciones SIRI de Bizkaibus, **CC BY 4.0** según la ficha del recurso. Contrastadas durante la investigación. El sitio usa el GTFS-Realtime del CTB para cruzar por identificadores nativos de GTFS. [Ficha SIRI](https://www.opendatabizkaia.eus/es/catalogo/bizkaibus/recurso/viajes-actualizaciones-siri)
- **MITRAMS / NAP**, GTFS de Euskotren. La ficha remite a la licencia de datos abiertos del ministerio, que mantiene las restricciones de la fuente original. La descarga requiere iniciar sesión. Badator utiliza la distribución pública de Moveuskadi. [Ficha NAP](https://nap.transportes.gob.es/ConjuntoDato/Detail/1062) · [Licencia NAP](https://nap.transportes.gob.es/licencia-datos)
- **CTB / Euskotren**, fichas alternativas con CC BY 4.0. Los enlaces a Euskotren devolvieron HTML tras redirigir las descargas, por lo que quedan fuera de la integración. [Horarios](https://data.ctb.eus/dataset/horarios-servicios-euskotren) · [Tiempo real](https://data.ctb.eus/dataset/datos-tiempo-real-euskotren)

No se encontró una cuota numérica, autorización previa o prohibición de almacenamiento para las distribuciones usadas en las fichas y condiciones revisadas. Las peticiones se centralizan en Actions. Las distribuciones analizadas quedan identificadas individualmente para poder revisar sus condiciones si cambian.
