import { MAX_TRIP_AGE, arrivalClock, dayKey, fresh, relevantAlerts, upcoming } from './arrivals.mjs';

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
let board;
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

function renderLines() {
  const query = normalized(lineSearch.value);
  const lines = catalog.filter(r => r.mode === mode)
    .map(r => [r.id, r.short === r.name ? r.short : r.short + ' · ' + r.name])
    .filter(([, label]) => normalized(label).includes(query))
    .sort((a, b) => collator.compare(a[1], b[1]));
  choices(line, lines, lines.length ? 'Selecciona una línea' : 'Sin coincidencias', line.value);
  if (!line.value && lines.length === 1) line.value = lines[0][0];
  if (!line.value && !query) {
    line.value = catalog.find(r => r.mode === mode && r.preferred)?.id || '';
  }
}

function renderStops() {
  const query = normalized(stopSearch.value);
  const stops = Object.entries(board.stops)
    .filter(([, [name, code]]) => normalized(name + ' ' + code).includes(query))
    .map(([id, [name, code]]) => [id, code ? name + ' · ' + code : name])
    .sort((a, b) => collator.compare(a[1], b[1]));
  choices(stop, stops, stops.length ? 'Selecciona una parada' : 'Sin coincidencias', stop.value);
  if (!stop.value && query && stops.length === 1) stop.value = stops[0][0];
}

function renderDirections() {
  const events = board?.stops[stop.value]?.[2] || [];
  const destinations = [...new Set(events.map(event => event[4]))].sort(collator.compare);
  choices(direction, destinations.map(value => [value, value]), 'Todos los destinos', direction.value);
  render();
  if (stop.value) void loadLive();
}

async function loadRoute(defaultStop = false) {
  const request = ++selection;
  const next = catalog.find(r => r.mode === mode && r.id === line.value);
  if (next === route && board) return;
  route = next;
  board = undefined;
  loadError = false;
  stopSearch.value = '';
  stopSearch.disabled = true;
  choices(stop, [], 'Selecciona una parada');
  loading = Boolean(route);
  renderDirections();
  if (!next) return;
  try {
    let pending = boards.get(next.file);
    if (!pending) {
      pending = json(next.file);
      boards.set(next.file, pending);
    }
    const result = await pending;
    if (request !== selection) return;
    board = result;
    stopSearch.disabled = false;
    renderStops();
    if (defaultStop) {
      const preferred = Object.entries(board.stops).find(([, [name]]) => name.toLowerCase() === 'abando');
      if (preferred) stop.value = preferred[0];
    }
  } catch {
    boards.delete(next.file);
    if (request === selection) loadError = true;
  } finally {
    if (request === selection) {
      loading = false;
      renderDirections();
    }
  }
}

async function loadLive() {
  if (!route || !board || !stop.value || !navigator.onLine || document.hidden) return;
  const feed = route.feed;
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
  if (!board || !stop.value || loadError) {
    alertBox.replaceChildren();
    alertSignature = '';
  }
  if (loadError) return message('No se pudieron cargar los horarios. Usa el botón de actualizar para reintentar.');
  if (loading) return message('Cargando horarios oficiales…');
  if (!catalog) return message('Cargando datos oficiales…');
  if (!board || !stop.value) return message('Selecciona una línea y una parada para consultar las llegadas.');
  const now = currentTime();
  const { trips, alerts, pending } = snapshots.get(route.feed) || {};
  const name = board.stops[stop.value][0];
  context.textContent = route.short + ' · ' + name;
  const today = dayKey(now);
  const offline = !navigator.onLine;
  const live = !offline && fresh(trips, now, MAX_TRIP_AGE);
  const dates = [];
  if (board.modified) dates.push('GTFS ' + new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid',
    dateStyle: 'short', timeStyle: 'short' }).format(new Date(board.modified)));
  if (trips?.timestamp) {
    const age = Math.max(0, Math.floor((now - trips.timestamp) / 60));
    const operator = providers[route.feed];
    dates.push(operator + ' ' + arrivalClock(trips.timestamp, now, true) +
      (age < 1 ? ' · hace menos de 1 min' : ' · hace ' + age + ' min'));
  }
  updated.textContent = dates.join(' · ');
  const rows = upcoming(board, stop.value, direction.value, live ? trips : null, now);
  const notices = relevantAlerts(offline ? null : alerts, board.sourceRoute || route.id, board, stop.value, direction.value, now, rows);
  const signature = JSON.stringify([route.id, stop.value, direction.value, notices]);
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
    label += today < board.first || today > board.last
      ? ' El calendario publicado no cubre hoy.'
      : ' No hay llegadas en las próximas 36 horas del calendario publicado.';
  }
  message(label);

  for (const row of rows.slice(0, 6)) {
    const item = element('li', '', 'arrival');
    const info = element('div', '');
    info.append(element('strong', row.destination));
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

function changeMode(value, initial = false) {
  mode = value;
  for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  lineSearch.value = '';
  line.value = '';
  if (!catalog) {
    void start(initial);
    return;
  }
  renderLines();
  void loadRoute(initial);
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
    changeMode(mode, initial && mode === 'tranvia');
  } catch {
    loading = false;
    loadError = true;
    render();
  }
}

for (const button of modes) button.addEventListener('click', () => changeMode(button.dataset.mode));
lineSearch.addEventListener('input', () => { renderLines(); void loadRoute(); });
line.addEventListener('change', () => { void loadRoute(); });
stopSearch.addEventListener('input', () => { renderStops(); renderDirections(); });
stop.addEventListener('change', () => { direction.value = ''; renderDirections(); });
direction.addEventListener('change', render);
refresh.addEventListener('click', () => {
  if (!catalog) void start();
  else if (loadError) void loadRoute();
  else {
    void loadLive();
    render();
  }
});
$('source-details').addEventListener('toggle', () => {
  if ($('source-details').open) $('source-details').scrollIntoView({ block: 'nearest' });
});
document.querySelector('.top-link').addEventListener('click', () => { $('source-details').open = true; });
for (const event of ['online', 'offline']) window.addEventListener(event, () => { render(); void loadLive(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); void loadLive(); } });
setInterval(() => { if (!document.hidden) { render(); void loadLive(); } }, 15000);
void start(true);
