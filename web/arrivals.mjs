const localDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
});
const offset = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid', timeZoneName: 'longOffset',
});
export const clock = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const preciseClock = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const datedClock = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function dayKey(epoch) {
  return localDate.format(epoch * 1000).replaceAll('-', '');
}

export function arrivalClock(epoch, now, seconds = false) {
  const format = dayKey(epoch) !== dayKey(now) ? datedClock : seconds ? preciseClock : clock;
  return format.format(epoch * 1000);
}

function serviceDays(now, maxTime) {
  const local = localDate.format(now * 1000);
  const noon = Date.parse(local + 'T12:00:00Z');
  const days = [];
  for (let d = -Math.ceil(maxTime / 86400); d <= 2; d++) {
    const date = new Date(noon + d * 86400000);
    const zone = offset.formatToParts(date).find(part => part.type === 'timeZoneName').value;
    const origin = Date.parse(date.toISOString().slice(0, 10) + 'T12:00:00' + zone.replace('GMT', '')) / 1000 - 43200;
    days.push({ key: date.toISOString().slice(0, 10).replaceAll('-', ''),
      weekday: (date.getUTCDay() + 6) % 7, origin });
  }
  return days;
}

export function runs(service, day) {
  const [start, end, weekdays, exceptions] = service;
  const exception = exceptions[day.key];
  if (exception !== undefined) return exception === 1;
  return day.key >= start && day.key <= end && weekdays[day.weekday] === 1;
}

export function fresh(feed, now, maxAge) {
  return Boolean(feed?.timestamp && feed.timestamp <= now + 60 && now - feed.timestamp <= maxAge);
}

export const MAX_TRIP_AGE = 300;
const MAX_INFERRED_HORIZON = 15 * 60;
const MAX_DATE_MATCH = 3 * 3600;
const routeEvents = new WeakMap();

function eventsByTrip(board) {
  if (routeEvents.has(board)) return routeEvents.get(board);
  const trips = new Map();
  for (const [, , events] of Object.values(board.stops)) {
    for (const [trip, platform, sequence, seconds] of events) {
      if (!trips.has(trip)) trips.set(trip, []);
      trips.get(trip).push({ platform, sequence, seconds });
    }
  }
  routeEvents.set(board, trips);
  return trips;
}

function timingAt(target, timeline, stops) {
  const match = ([id, seq], stop) => (id || seq != null) &&
    (!id || id === stop.platform) && (seq == null || seq === stop.sequence);
  const direct = stops.find(event => match(event, target) &&
    (event[1] != null || timeline.filter(stop => match(event, stop)).length === 1));
  if (direct) {
    const [, , relationship, time, delay] = direct;
    if (relationship === 1) return { kind: 'cancel', anchor: target, time };
    if (relationship === 0 && (time != null || delay != null)) {
      return { kind: 'live', anchor: target, time, delay };
    }
    return null;
  }

  let previous;
  for (const event of stops) {
    const [, seq] = event;
    const matches = timeline.filter(stop => match(event, stop));
    // With only a stop ID, loops must resolve to one occurrence.
    const anchor = matches.length === 1 ? matches[0] : null;
    const position = anchor?.sequence ?? seq;
    if (position == null || position === target.sequence) return null;
    if (position > target.sequence || (previous && previous.position >= position)) continue;
    // SKIPPED does not end an existing delay. NO_DATA or an unmatched stop does.
    if (anchor && event[2] === 1) continue;
    previous = { position, anchor, event };
  }
  if (!previous?.anchor) return null;
  const { anchor, event: [, , relationship, time, delay] } = previous;
  const gap = target.seconds - anchor.seconds;
  if (relationship !== 0 || (time == null && delay == null) || gap < 0 || gap > MAX_INFERRED_HORIZON) return null;
  return { kind: 'adjusted', anchor, time, delay };
}

function serviceDay(days, stated, timing, observed) {
  if (stated) return days.find(day => day.key === stated);
  const reference = timing.time ?? observed;
  const candidates = days.filter(day => Math.abs(day.origin + timing.anchor.seconds - reference) <= MAX_DATE_MATCH);
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function upcoming(board, stopId, direction, live, now) {
  const dates = serviceDays(now, board.maxTime).filter(day => day.key >= board.first && day.key <= board.last);
  const updates = new Map();
  if (fresh(live, now, MAX_TRIP_AGE)) {
    for (const update of live.items) {
      if (!updates.has(update[0])) updates.set(update[0], []);
      updates.get(update[0]).push(update);
    }
  }
  const routeTrips = updates.size ? eventsByTrip(board) : null;
  const results = [];
  for (const [tripId, platform, sequence, seconds, destination] of board.stops[stopId][2]) {
    if (direction && direction !== destination) continue;
    const [service] = board.trips[tripId];
    const validDays = dates.filter(day => runs(board.services[service], day));
    const overrides = new Map();
    const target = { platform, sequence, seconds };
    for (const [, startDate, relation, timestamp, stops] of updates.get(tripId) || []) {
      const observed = timestamp || live.timestamp;
      if (!fresh({ timestamp: observed }, now, MAX_TRIP_AGE)) continue;
      const timing = relation === 3 || relation === 7 ? { kind: 'cancel', anchor: target } :
        relation === 0 ? timingAt(target, routeTrips.get(tripId), stops) : null;
      if (!timing) continue;
      const day = serviceDay(validDays, startDate, timing, observed);
      if (!day || (overrides.get(day.key)?.timestamp ?? 0) >= observed) continue;
      const scheduled = day.origin + seconds;
      const delay = timing.time != null
        ? timing.time - (day.origin + timing.anchor.seconds)
        : timing.delay;
      const predicted = scheduled + (delay ?? 0);
      if (timing.kind === 'adjusted' && (delay === 0 || Math.abs(delay) > MAX_DATE_MATCH ||
          predicted > now + MAX_INFERRED_HORIZON)) continue;
      overrides.set(day.key, { kind: timing.kind, time: timing.kind === 'cancel' ? scheduled : predicted,
        timestamp: observed });
    }
    for (const day of validDays) {
      const scheduled = day.origin + seconds;
      const update = overrides.get(day.key);
      const time = update?.time ?? scheduled;
      if (time < now - 15 || time > now + 36 * 3600) continue;
      results.push({ time, scheduled, destination, kind: update?.kind ?? 'scheduled',
        timestamp: update?.timestamp, tripId, platform, serviceDate: day.key });
    }
  }
  return results.sort((a, b) => a.time - b.time);
}

export function relevantAlerts(feed, routeId, board, stopId, direction, now, arrivals) {
  if (!fresh(feed, now, 3600)) return [];
  const events = board.stops[stopId][2].filter(event => !direction || event[4] === direction);
  return feed.items.filter(([title, description, selectors, periods]) =>
    (title || description) &&
    (!periods.length || periods.some(([start, end]) => (start == null || start <= now) && (end == null || now < end))) &&
    selectors.some(([agency, route, stop, trip, type, dir, date]) =>
      (!agency || agency === board.agency) && (!route || route === routeId) &&
      (type == null || type === board.type) &&
      events.some(([tripId, platform]) =>
        (!stop || stop === stopId || stop === platform) && (!trip || trip === tripId) &&
        (dir == null || String(dir) === board.trips[tripId][1]) &&
        (!date || arrivals.some(row => row.tripId === tripId && row.serviceDate === date)))));
}
