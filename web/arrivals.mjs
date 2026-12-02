const localDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
});
const offset = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid', timeZoneName: 'longOffset',
});
export const clock = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const datedClock = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function dayKey(epoch) {
  return localDate.format(epoch * 1000).replaceAll('-', '');
}

export function arrivalClock(epoch, now) {
  return (dayKey(epoch) === dayKey(now) ? clock : datedClock).format(epoch * 1000);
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

export function upcoming(board, stopId, direction, live, now) {
  const dates = serviceDays(now, board.maxTime).filter(day => day.key >= board.first && day.key <= board.last);
  const updates = new Map();
  if (fresh(live, now, 300)) {
    for (const update of live.items) {
      if (!updates.has(update[0])) updates.set(update[0], []);
      updates.get(update[0]).push(update);
    }
  }
  const results = [];
  for (const [tripId, platform, sequence, seconds, destination] of board.stops[stopId][2]) {
    if (direction && direction !== destination) continue;
    const [service] = board.trips[tripId];
    const validDays = dates.filter(day => runs(board.services[service], day));
    const overrides = new Map();
    for (const [, startDate, relation, timestamp, stops] of updates.get(tripId) || []) {
      if (timestamp && !fresh({ timestamp }, now, 300)) continue;
      if (![0, 3, 7].includes(relation)) continue;
      const event = stops.find(([id, seq]) => (id || seq != null) &&
        (!id || id === platform) && (seq == null || seq === sequence));
      const cancelled = relation === 3 || relation === 7 || event?.[2] === 1;
      const time = event?.[3];
      const delay = event?.[4];
      if (!cancelled && (event?.[2] !== 0 || (time == null && delay == null))) continue;
      let day = validDays.find(candidate => candidate.key === startDate);
      if (!startDate && time != null) {
        const nearby = validDays.filter(candidate => Math.abs(candidate.origin + seconds - time) <= 10800);
        if (nearby.length === 1) [day] = nearby;
      }
      if (!startDate && time == null) {
        day = validDays.find(candidate => candidate.key === dayKey(timestamp || live.timestamp) &&
          Math.abs(candidate.origin + seconds - (timestamp || live.timestamp)) <= 10800);
      }
      if (day && (!overrides.has(day.key) || (timestamp || live.timestamp) > overrides.get(day.key).timestamp)) {
        overrides.set(day.key, { cancelled, time, delay, timestamp: timestamp || live.timestamp });
      }
    }
    for (const day of validDays) {
      const scheduled = day.origin + seconds;
      const update = overrides.get(day.key);
      const time = update && !update.cancelled ? update.time ?? scheduled + update.delay : scheduled;
      if (time < now - 15 || time > now + 36 * 3600) continue;
      const kind = update?.cancelled ? 'cancel' : update ? 'live' : 'scheduled';
      results.push({ time, scheduled, destination, kind, tripId, platform, serviceDate: day.key });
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
