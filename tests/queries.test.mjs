import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_LINES, parseFavorites, queryKey, queryUrl, readQuery } from '../web/queries.mjs';

const base = 'https://zambaleta.github.io/Badator/?anterior=1';
const broad = { mode: 'euskotren', stop: 'ES:Euskotren:StopPlace:2618:', line: ALL_LINES, destination: '' };
const specific = { ...broad, line: 'ES:Euskotren:Line:62:', destination: 'Matiko–Bilbao / estación' };

test('links preserve the project path and round-trip both scopes and Unicode', () => {
  for (const query of [broad, specific]) {
    const url = queryUrl(base, query);
    assert.equal(new URL(url).pathname, '/Badator/');
    assert.equal(new URL(url).hash, '#llegadas');
    assert.equal(new URL(url).searchParams.has('anterior'), false);
    assert.deepEqual(readQuery(url), query);
  }
  assert.equal(new URL(queryUrl(base, broad)).searchParams.has('linea'), false);
  assert.equal(readQuery(base + '&modo=constructor&parada=42'), null);
});

test('stored favorites discard invalid entries and distinguish filter scopes', () => {
  const favorites = [broad, broad, specific].map(query => ({ ...query, name: 'Durango', lineName: query.line }));
  assert.deepEqual(parseFavorites(JSON.stringify([null, {}, ...favorites])), favorites.slice(1));
  assert.deepEqual(parseFavorites('invalid'), []);
  assert.notEqual(queryKey(broad), queryKey(specific));
});
