import assert from 'node:assert/strict';
import test from 'node:test';
import { dayKey, fresh, relevantAlerts, upcoming } from '../web/arrivals.mjs';

const stamp = date => Date.parse(date) / 1000;
const days = [1, 1, 1, 1, 1, 1, 1];

function schedule(seconds, exceptions = {}) {
  return {
    first: '20260101', last: '20261231', maxTime: seconds,
    stops: { station: ['Parada', '', [['trip', 'quay', 2, seconds, 'Destino']]] },
    trips: { trip: ['service', '0'] },
    services: { service: ['20260101', '20261231', days, exceptions] },
    agency: 'operator', type: 0,
  };
}

test('night service belongs to the previous service day and uses its exceptions', () => {
  const now = stamp('2026-12-01T23:29:00Z');
  const board = schedule(24 * 3600 + 1800, { '20261202': 2 });
  const result = upcoming(board, 'station', '', null, now);
  assert.equal(dayKey(now), '20261202');
  assert.equal(result[0].serviceDate, '20261201');
  assert.equal(result[0].time - now, 60);
  assert.ok(result.every(row => row.serviceDate !== '20261202'));
});

test('GTFS origin follows Madrid noon minus twelve hours on DST transition', () => {
  const now = stamp('2026-03-29T01:00:00Z');
  assert.equal(upcoming(schedule(3 * 3600 + 900), 'station', '', null, now)[0].time - now, 900);
  const autumn = stamp('2026-10-25T02:00:00Z');
  assert.equal(upcoming(schedule(3 * 3600 + 900), 'station', '', null, autumn)[0].time - autumn, 900);
});

test('an active date exception can add a trip outside its weekly calendar', () => {
  const board = schedule(15 * 3600, { '20261202': 1 });
  board.services.service[2] = Array(7).fill(0);
  assert.equal(upcoming(board, 'station', '', null, stamp('2026-12-02T13:50:00Z')).length, 1);
});

test('exact platform and sequence, stale feeds, delay and cancellations', () => {
  const now = stamp('2026-12-02T13:58:00Z');
  const board = schedule(15 * 3600);
  const live = { timestamp: now - 20, items: [['trip', '', 0, now - 25,
    [['wrong-quay', 2, 0, now + 200, null]]]] };
  const lookup = () => upcoming(board, 'station', 'Destino', live, now)[0];
  assert.equal(lookup().kind, 'scheduled');
  live.items[0][4][0] = ['quay', 2, 0, now + 200, null];
  assert.equal(lookup().time, now + 200);
  live.items[0][1] = '20261202';
  live.items[0][4][0] = ['', 2, 0, null, 60];
  assert.equal(lookup().time, now + 180);
  live.items[0][2] = 3;
  live.items[0][4] = [];
  assert.equal(lookup().kind, 'cancel');
  live.timestamp = now - 301;
  assert.equal(lookup().kind, 'scheduled');
  assert.equal(fresh({ timestamp: now + 61 }, now, 300), false);
});

test('alerts respect line, platform, direction and active period', () => {
  const board = schedule(15 * 3600);
  const feed = { timestamp: 100, items: [
    ['Aviso', '', [['operator', 'route', 'quay', '', 0, 0]], [[50, 200]]],
    ['Otra dirección', '', [['', 'route', '', '', null, 1]], []],
    ['Expirado', '', [['', 'route', '', '']], [[0, 100]]],
    ['Otra línea', '', [['', 'other', '', '']], []],
  ] };
  assert.deepEqual(relevantAlerts(feed, 'route', board, 'station', '', 100, []).map(a => a[0]), ['Aviso']);
});

test('propagates a confirmed upstream delay with explicit origin and bounded horizon', () => {
  const now = stamp('2026-12-02T13:58:00Z');
  const board = schedule(15 * 3600 + 300);
  board.stops.prior = ['Anterior', '', [['trip', 'prev', 1, 15 * 3600, 'Destino']]];
  const first = ['prev', 1, 0, now + 240, null];
  const direct = ['quay', 2, 0, now + 540, null];
  const live = { timestamp: now - 20, items: [['trip', '', 0, now - 25, [first]]] };
  const lookup = () => upcoming(board, 'station', '', live, now)[0];
  assert.equal(lookup().kind, 'adjusted');
  assert.equal(lookup().time, now + 540);
  assert.equal(lookup().timestamp, now - 25);
  live.items[0][4] = [first, direct];
  assert.equal(lookup().kind, 'live');
  live.items[0][4] = [first, ['quay', 2, 2, null, null]];
  assert.equal(lookup().kind, 'scheduled');
  live.items[0][4] = [first, ['quay', 2, 1, null, null]];
  assert.equal(lookup().kind, 'cancel');
  live.items[0][4] = [['prev', 1, 0, now + 700, null]];
  assert.equal(lookup().kind, 'scheduled');
});

test('a later NO_DATA or mismatched stop blocks upstream delay propagation', () => {
  const now = stamp('2026-12-02T13:58:00Z');
  const board = schedule(15 * 3600 + 300);
  board.stops.station[2][0][2] = 3;
  board.stops.prior = ['Anterior', '', [['trip', 'prev', 1, 15 * 3600, 'Destino']]];
  board.stops.middle = ['Intermedia', '', [['trip', 'mid', 2, 15 * 3600 + 180, 'Destino']]];
  const first = ['prev', 1, 0, now + 240, null];
  const stops = [first, ['mid', 2, 2, null, null]];
  const live = { timestamp: now - 20, items: [['trip', '20261202', 0, now - 25, stops]] };
  assert.equal(upcoming(board, 'station', '', live, now)[0].kind, 'scheduled');
  stops[1] = ['foreign', 2, 0, now + 500, null];
  assert.equal(upcoming(board, 'station', '', live, now)[0].kind, 'scheduled');
  stops[1] = ['mid', 2, 1, null, null];
  assert.equal(upcoming(board, 'station', '', live, now)[0].kind, 'adjusted');
});

test('Metro predictions without sequence require a unique platform in the trip', () => {
  const now = stamp('2026-12-02T13:58:00Z');
  const board = schedule(15 * 3600);
  const live = { timestamp: now - 20, items: [['trip', '', 0, now - 25,
    [['quay', null, 0, now + 240, null]]]] };
  assert.equal(upcoming(board, 'station', '', live, now)[0].kind, 'live');
  const loop = schedule(15 * 3600);
  loop.stops.station[2].push(['trip', 'quay', 7, 15 * 3600 + 300, 'Destino']);
  assert.ok(upcoming(loop, 'station', '', live, now).every(row => row.kind === 'scheduled'));
});
