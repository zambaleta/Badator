export const ALL_LINES = '*';
export const MODE_NAMES = {
  tranvia: 'Tranvía', bizkaibus: 'Bizkaibus', euskotren: 'Euskotren', metro: 'Metro Bilbao',
};

export function readQuery(url) {
  const params = new URL(url).searchParams;
  const mode = params.get('modo');
  const stop = params.get('parada');
  if (!Object.hasOwn(MODE_NAMES, mode) || !stop) return null;
  return { mode, stop, line: params.get('linea') || ALL_LINES, destination: params.get('destino') || '' };
}

export function queryUrl(base, { mode, stop, line, destination }) {
  const url = new URL(base);
  url.search = '';
  url.searchParams.set('modo', mode);
  url.searchParams.set('parada', stop);
  if (line !== ALL_LINES) url.searchParams.set('linea', line);
  if (destination) url.searchParams.set('destino', destination);
  url.hash = 'llegadas';
  return url.href;
}

export function queryKey({ mode, stop, line, destination }) {
  return JSON.stringify([mode, stop, line, destination]);
}

export const FAVORITES_KEY = 'badator.favorites.v1';

export function parseFavorites(raw) {
  try {
    const values = JSON.parse(raw);
    if (!Array.isArray(values)) return [];
    const unique = new Map();
    for (const item of values) {
      if (!item || !Object.hasOwn(MODE_NAMES, item.mode) || !item.stop || !item.line ||
          !['stop', 'line', 'destination', 'name', 'lineName'].every(key => typeof item[key] === 'string')) continue;
      unique.set(queryKey(item), item);
    }
    return [...unique.values()];
  } catch {
    return [];
  }
}
