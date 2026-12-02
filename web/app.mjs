import { MAX_TRIP_AGE, arrivalClock, dayKey, fresh, relevantAlerts, upcoming } from './arrivals.mjs';
import { ALL_LINES, FAVORITES_KEY, MODE_NAMES, parseFavorites, queryKey, queryUrl, readQuery } from './queries.mjs';

const $ = id => document.getElementById(id);
const modes = [...document.querySelectorAll('[data-mode]')];
const line = $('line');
const stop = $('stop');
const direction = $('direction');
const lineSearch = $('line-search');
const stopSearch = $('stop-search');
const status = $('status');
const refresh = $('refresh');
const boards = new Map();
const snapshots = new Map();
const providers = { bizkaibus: 'CTB', euskotren: 'Euskotren', metro: 'Metro Bilbao / CTB' };
const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const normalized = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const currentTime = () => Math.floor(Date.now() / 1000);
let catalog;
let mode = 'tranvia';
let route;
let stopDirectory;
let records = [];
let partial = false;
let queryNotice = '';
let retryQuery;
let shownQuery = '';
let favorites = getFavorites();
const initialQuery = readQuery(location.href);
let selection = 0;
let loading = false;
let loadError = false;
let alertSignature = "";

function message(text) {
  if (status.textContent !== text) status.textContent = text;
}

function element(tag, text, className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

async function json(path, cache = 'default') {
  const response = await fetch('./data/' + path, { cache, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  if (path.endsWith(".gz")) {
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).json();
  }
  return response.json();
}

function choices(select, entries, placeholder, keep = '') {
  select.replaceChildren(new Option(placeholder, ''), ...entries.map(([value, name]) => new Option(name, value)));
  select.value = entries.some(([value]) => value === keep) ? keep : '';
  select.disabled = !entries.length;
}

function getFavorites() {
  try {
    return parseFavorites(localStorage.getItem(FAVORITES_KEY));
  } catch {
    return [];
  }
}

function renderFavorites() {
  $('favorites-panel').hidden = !favorites.length;
  $('favorites').replaceChildren(...favorites.map(item => {
    const row = element('li', '');
    const link = element('a', '');
    link.href = queryUrl(location.href, item);
    link.append(element('strong', item.name), element('span', [
      MODE_NAMES[item.mode], item.lineName, item.destination ? 'Hacia ' + item.destination : 'Todos los destinos',
    ].join(' · ')));
    const remove = element('button', '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Quitar favorito ' + link.textContent);
    remove.addEventListener('click', () => {
      if (saveFavorites(favorites.filter(favorite => queryKey(favorite) !== queryKey(item)), 'Favorito eliminado.')) {
        ($('favorites').querySelector('a') || $('favorite-toggle')).focus();
      }
    });
    row.append(link, remove);
    return row;
  }));
}

function saveFavorites(next, confirmation) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    $('query-feedback').textContent = 'Este navegador no permite guardar favoritos. Puedes copiar el enlace.';
    return false;
  }
  favorites = next;
  renderFavorites();
  renderQueryActions();
  $('query-feedback').textContent = confirmation;
  return true;
}

function currentQuery() {
  if (!records.length || !stop.value || loading) return null;
  return { mode, stop: stop.value, line: line.value, destination: direction.value,
    name: stopDirectory[stop.value][0], lineName: route?.short || 'Todas las líneas' };
}

function renderQueryActions() {
  const query = currentQuery();
  const key = query ? queryKey(query) : '';
  if (key !== shownQuery) {
    shownQuery = key;
    $('share-fallback').hidden = true;
    $('query-feedback').textContent = '';
  }
  $('query-actions').hidden = !query;
  if (!query) return;
  const saved = favorites.some(item => queryKey(item) === key);
  const button = $('favorite-toggle');
  button.setAttribute('aria-pressed', String(saved));
  button.textContent = saved ? '★ Guardado' : '☆ Guardar favorito';
}

function renderLines(requested) {
  const query = normalized(lineSearch.value);
  const entries = catalog.filter(r => r.mode === mode);
  const lines = entries
    .map(r => [r.id, r.short === r.name ? r.short : r.short + ' · ' + r.name])
    .filter(([, label]) => normalized(label).includes(query))
    .sort((a, b) => collator.compare(a[1], b[1]));
  const fallback = entries.find(r => r.preferred)?.id || (entries.length === 1 ? entries[0].id : ALL_LINES);
  if (!query && entries.length) lines.unshift([ALL_LINES, 'Todas las líneas']);
  choices(line, lines, lines.length ? 'Selecciona una línea' : 'Sin coincidencias', requested ?? (line.value || fallback));
  if (!line.value && lines.length === 1 && !requested) line.value = lines[0][0];
}

function renderStops(requested = stop.value) {
  const query = normalized(stopSearch.value);
  const stops = Object.entries(stopDirectory)
    .filter(([, [name, code]]) => normalized(name + ' ' + code).includes(query))
    .map(([id, [name, code]]) => [id, code ? name + ' · ' + code : name])
    .sort((a, b) => collator.compare(a[1], b[1]));
  choices(stop, stops, stops.length ? 'Selecciona una parada' : 'Sin coincidencias', requested);
  if (!stop.value && query && stops.length === 1) stop.value = stops[0][0];
}

async function cachedData(path) {
  if (!boards.has(path)) boards.set(path, json(path));
  try {
    return await boards.get(path);
  } catch (error) {
    boards.delete(path);
    throw error;
  }
}

async function loadStop(requestedDirection = '') {
  const request = ++selection;
  const stopId = stop.value;
  records = [];
  partial = false;
  loadError = false;
  loading = Boolean(stopId);
  choices(direction, [], 'Todos los destinos');
  render();
  if (!stopId) return;
  const serving = route ? [route] : stopDirectory[stopId][2]
    .map(id => catalog.find(entry => entry.mode === mode && entry.id === id)).filter(Boolean);
  const results = await Promise.allSettled(serving.map(async entry => ({
    route: entry, board: await cachedData(entry.file),
  })));
  if (request !== selection) return;
  records = results.flatMap(result => result.status === 'fulfilled' && Object.hasOwn(result.value.board.stops, stopId)
    ? [result.value] : []);
  partial = records.length < serving.length;
  loadError = !records.length;
  const destinations = [...new Set(records.flatMap(({ board }) =>
    board.stops[stopId][2].map(event => event[4])))].sort(collator.compare);
  choices(direction, destinations.map(value => [value, value]), 'Todos los destinos', requestedDirection);
  if (requestedDirection && !direction.value) {
    if (partial || loadError) retryQuery = { destination: requestedDirection };
    else queryNotice = 'El destino seleccionado ya no está disponible. Se muestran todos los destinos.';
    // Preserve the requested filter during a partial load instead of widening it.
    if (partial) {
      direction.append(new Option(requestedDirection, requestedDirection));
      direction.value = requestedDirection;
    }
  }
  loading = false;
  render();
  void loadLive();
}

async function loadRoute(query = null, defaultStop = false) {
  const request = ++selection;
  const modeAtStart = mode;
  const all = line.value === ALL_LINES;
  route = catalog.find(r => r.mode === mode && r.id === line.value);
  stopDirectory = undefined;
  records = [];
  partial = false;
  loadError = false;
  stopSearch.value = '';
  stopSearch.disabled = true;
  choices(stop, [], 'Selecciona una parada');
  choices(direction, [], 'Todos los destinos');
  loading = Boolean(route || all);
  render();
  if (!loading) return;
  try {
    const data = await cachedData(all ? 'stations/' + modeAtStart + '.json.gz' : route.file);
    if (request !== selection) return;
    stopDirectory = all ? data : data.stops;
    stopSearch.disabled = false;
    const preferred = defaultStop
      ? Object.entries(stopDirectory).find(([, [name]]) => name.toLowerCase() === 'abando')?.[0]
      : query?.stop;
    renderStops(preferred);
    if (query?.mode && !stop.value) queryNotice = 'La parada del enlace ya no está disponible para esta consulta.';
  } catch {
    if (request === selection) {
      loadError = true;
      retryQuery = query;
    }
  } finally {
    if (request === selection) {
      loading = false;
      if (loadError) render();
      else void loadStop(query?.destination);
    }
  }
}

async function loadLive() {
  if (!records.length || !stop.value || !navigator.onLine || document.hidden) return;
  const feed = records[0].route.feed;
  const now = currentTime();
  const entry = snapshots.get(feed) || {};
  if (entry.pending || now - (entry.requested ?? 0) < 30) return;
  entry.pending = true;
  entry.requested = now;
  snapshots.set(feed, entry);
  try {
    // All clients share the same CDN key for this 30-second window.
    const bucket = Math.floor(now / 30);
    const results = await Promise.allSettled(['trips', 'alerts'].map(
      kind => json(feed + '-' + kind + '.json?v=' + bucket)));
    for (const [i, kind] of ['trips', 'alerts'].entries()) {
      if (results[i].status === 'fulfilled') entry[kind] = results[i].value;
    }
  } finally {
    entry.pending = false;
    render();
  }
}

function render() {
  const context = $('context');
  const updated = $('updated');
  const list = $('arrivals');
  const alertBox = $('alerts');
  list.replaceChildren();
  updated.textContent = '';
  context.textContent = '';
  renderQueryActions();
  if (!records.length || !stop.value || loadError) {
    alertBox.replaceChildren();
    alertSignature = '';
  }
  if (loadError) return message('No se pudieron cargar los horarios. Usa el botón de actualizar para reintentar.');
  if (loading) return message('Cargando horarios oficiales…');
  if (!catalog) return message('Cargando datos oficiales…');
  if (!records.length || !stop.value) return message(queryNotice || 'Selecciona una línea y una parada para consultar las llegadas.');
  const now = currentTime();
  const first = records[0];
  const { feed } = first.route;
  const { trips, alerts, pending } = snapshots.get(feed) || {};
  const name = stopDirectory[stop.value][0];
  context.textContent = (route?.short || 'Todas las líneas') + ' · ' + name;
  const today = dayKey(now);
  const offline = !navigator.onLine;
  const live = !offline && fresh(trips, now, MAX_TRIP_AGE);
  const dates = [];
  if (first.board.modified) dates.push('GTFS ' + new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid',
    dateStyle: 'short', timeStyle: 'short' }).format(new Date(first.board.modified)));
  if (trips?.timestamp) {
    const age = Math.max(0, Math.floor((now - trips.timestamp) / 60));
    dates.push(providers[feed] + ' ' + arrivalClock(trips.timestamp, now, true) +
      (age < 1 ? ' · hace menos de 1 min' : ' · hace ' + age + ' min'));
  }
  updated.textContent = dates.join(' · ');
  const rows = [];
  const noticeMap = new Map();
  for (const { board, route: entry } of records) {
    const arrivals = upcoming(board, stop.value, direction.value, live ? trips : null, now);
    rows.push(...arrivals.map(row => ({ ...row, line: entry.short })));
    const notices = relevantAlerts(offline ? null : alerts, board.sourceRoute || entry.id,
      board, stop.value, direction.value, now, arrivals);
    for (const notice of notices) noticeMap.set(JSON.stringify(notice), notice);
  }
  rows.sort((a, b) => a.time - b.time);
  const notices = [...noticeMap.values()];
  const signature = JSON.stringify([mode, line.value, stop.value, direction.value, notices]);
  if (signature !== alertSignature) {
    alertSignature = signature;
    alertBox.replaceChildren(...notices.map(([title, description]) => {
      const notice = document.createElement('details');
      notice.className = 'notice';
      notice.append(element('summary', title || 'Incidencia del servicio'));
      if (description && description !== title) notice.append(element('p', description));
      return notice;
    }));
  }

  let label = 'Horario programado · Tiempo real no disponible.';
  if (offline) label = 'Sin conexión · Horario programado guardado en esta sesión.';
  else if (live) label = rows.slice(0, 6).some(row => row.kind !== 'scheduled')
    ? 'Estimaciones e incidencias según disponibilidad.' : 'Horario programado · Sin estimaciones para esta parada.';
  else if (pending && !trips) label = 'Consultando disponibilidad de tiempo real…';
  else if (trips?.timestamp) label = 'Tiempo real desactualizado · Horario programado.';
  if (!rows.length) {
    label += records.every(({ board }) => today < board.first || today > board.last)
      ? ' El calendario publicado no cubre hoy.'
      : ' No hay llegadas en las próximas 36 horas del calendario publicado.';
  }
  if (partial) label += ' Algunas líneas no se pudieron cargar. Usa actualizar para reintentar.';
  if (queryNotice) label += ' ' + queryNotice;
  message(label);

  for (const row of rows.slice(0, 6)) {
    const item = element('li', '', 'arrival');
    const info = element('div', '');
    info.append(element('strong', row.destination));
    if (!route) info.append(element('span', row.line, 'timing-detail'));
    const deviation = row.time - row.scheduled;
    const labels = {
      scheduled: 'Programada',
      live: 'Estimación oficial',
      adjusted: 'Ajustada por Badator',
      cancel: 'Cancelada en esta parada',
    };
    info.append(element('span', labels[row.kind], 'pill ' + row.kind));
    if (deviation) {
      const absolute = Math.abs(deviation);
      const duration = [Math.floor(absolute / 60) ? Math.floor(absolute / 60) + ' min' : '',
        absolute % 60 ? absolute % 60 + ' s' : ''].filter(Boolean).join(' ');
      info.append(element('p', (deviation > 0 ? 'Retraso de ' : 'Adelanto de ') + duration, 'timing-detail'));
    }
    const eta = element('div', '', 'eta');
    const minutes = Math.max(0, Math.ceil((row.time - now) / 60));
    const countdown = minutes >= 60 ? Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min' :
      minutes === 0 ? 'Ahora' : row.time - now < 60 ? '<1 min' : minutes + ' min';
    if (row.kind !== 'cancel') eta.append(element('strong', countdown));
    const time = element('time', arrivalClock(row.time, now, row.kind === 'live'));
    time.dateTime = new Date(row.time * 1000).toISOString();
    eta.append(time);
    if (deviation) eta.append(element('span', 'Horario ' +
      arrivalClock(row.scheduled, now, row.kind === 'live'), 'timing-detail'));
    item.append(info, eta);
    list.append(item);
  }
}

function changeMode(value, defaultStop = false, query = null) {
  mode = value;
  queryNotice = '';
  retryQuery = null;
  for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  lineSearch.value = '';
  line.value = '';
  if (!catalog) {
    void start();
    return;
  }
  renderLines(query?.line);
  if (query && !line.value) queryNotice = 'La línea del enlace ya no está disponible.';
  void loadRoute(query, defaultStop);
}

async function start(initial = false) {
  if (loading) return;
  loading = true;
  loadError = false;
  render();
  try {
    catalog = await json('catalog.json', 'no-cache');
    lineSearch.disabled = false;
    loading = false;
    const query = initialQuery;
    changeMode(query?.mode || mode, initial && mode === 'tranvia' && !query, query);
  } catch {
    loading = false;
    loadError = true;
    render();
  }
}

function selectLine() {
  queryNotice = '';
  retryQuery = null;
  void loadRoute(stop.value ? { stop: stop.value } : null);
}

function selectStop() {
  queryNotice = '';
  retryQuery = null;
  void loadStop();
}

for (const button of modes) button.addEventListener('click', () => changeMode(button.dataset.mode));
lineSearch.addEventListener('input', () => {
  const previous = line.value;
  renderLines();
  if (line.value !== previous) selectLine();
});
line.addEventListener('change', selectLine);
stopSearch.addEventListener('input', () => {
  const previous = stop.value;
  renderStops();
  if (stop.value !== previous) selectStop();
});
stop.addEventListener('change', selectStop);
direction.addEventListener('change', () => { queryNotice = ''; retryQuery = null; render(); });
refresh.addEventListener('click', () => {
  if (!catalog) void start();
  else if (loadError && !stopDirectory) void loadRoute(retryQuery);
  else if (loadError || partial) void loadStop(retryQuery?.destination || direction.value);
  else {
    void loadLive();
    render();
  }
});
$('favorite-toggle').addEventListener('click', () => {
  const query = currentQuery();
  if (!query) return;
  const key = queryKey(query);
  const others = favorites.filter(item => queryKey(item) !== key);
  const saved = others.length !== favorites.length;
  saveFavorites(saved ? others : [query, ...others], saved ? 'Favorito eliminado.' : 'Favorito guardado en este navegador.');
});
$('share-query').addEventListener('click', async () => {
  const query = currentQuery();
  if (!query) return;
  const url = queryUrl(location.href, query);
  try {
    await navigator.clipboard.writeText(url);
    if (shownQuery === queryKey(query)) $('query-feedback').textContent = 'Enlace copiado.';
  } catch {
    if (shownQuery !== queryKey(query)) return;
    $('share-fallback').hidden = false;
    const input = $('share-url');
    input.value = url;
    input.focus();
    input.select();
    $('query-feedback').textContent = 'Selecciona y copia el enlace.';
  }
});
window.addEventListener('storage', event => {
  if (event.key !== FAVORITES_KEY && event.key !== null) return;
  favorites = getFavorites();
  renderFavorites();
  renderQueryActions();
});
renderFavorites();
$('source-details').addEventListener('toggle', () => {
  if ($('source-details').open) $('source-details').scrollIntoView({ block: 'nearest' });
});
document.querySelector('.top-link').addEventListener('click', () => { $('source-details').open = true; });
for (const event of ['online', 'offline']) window.addEventListener(event, () => { render(); void loadLive(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); void loadLive(); } });
setInterval(() => { if (!document.hidden) { render(); void loadLive(); } }, 15000);
void start(true);
