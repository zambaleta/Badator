"""Read the subset of GTFS-Realtime needed for arrivals and service alerts."""
from collections import defaultdict


def varint(data, pos):
    value = 0
    for shift in range(0, 70, 7):
        byte = data[pos]
        pos += 1
        value |= (byte & 127) << shift
        if byte < 128:
            return value, pos
    raise ValueError("Invalid protobuf varint")


def fields(data):
    result = defaultdict(list)
    pos = 0
    while pos < len(data):
        tag, pos = varint(data, pos)
        number, wire = divmod(tag, 8)
        if wire == 0:
            value, pos = varint(data, pos)
        else:
            if wire == 2:
                size, pos = varint(data, pos)
            elif wire in (1, 5):
                size = 8 if wire == 1 else 4
            else:
                raise ValueError(f"Unknown wire type {wire}")
            end = pos + size
            if end > len(data):
                raise ValueError("Truncated protobuf field")
            value, pos = data[pos:end], end
        result[number].append(value)
    return result


def first(message, key, default=None):
    return message[key][0] if message[key] else default


def string(message, key):
    return first(message, key, b"").decode()


def signed32(value):
    return (value + 2**31) % 2**32 - 2**31 if value is not None else None


def translated(data):
    options = [(string(t, 2), string(t, 1)) for t in map(fields, fields(data)[1])]
    return next((value for lang, value in options if lang.lower().startswith("es")),
                options[0][1] if options else "")


def decode(payload):
    message = fields(payload)
    header = fields(first(message, 1, b""))
    timestamp = first(header, 3)
    if not timestamp or not string(header, 1) or first(header, 2, 0) != 0:
        raise ValueError("Missing timestamp or unsupported GTFS-RT header")
    trips, alerts = [], []
    for entity in map(fields, message[2]):
        if first(entity, 2, 0):
            continue
        if entity[3]:
            update = fields(entity[3][0])
            trip = fields(first(update, 1, b""))
            stops = []
            for stop in map(fields, update[2]):
                event = fields(first(stop, 2, b""))
                stops.append([string(stop, 4), first(stop, 1), first(stop, 5, 0),
                              first(event, 2), signed32(first(event, 1))])
            trips.append([string(trip, 1), string(trip, 3), first(trip, 4, 0),
                          first(update, 4), stops])
        if entity[5]:
            alert = fields(entity[5][0])
            selectors = []
            for selector in map(fields, alert[5]):
                trip = fields(first(selector, 4, b""))
                selectors.append([string(selector, 1), string(selector, 2), string(selector, 5),
                                  string(trip, 1), first(selector, 3), first(selector, 6), string(trip, 3)])
            periods = [[first(p, 1), first(p, 2)] for p in map(fields, alert[1])]
            alerts.append([translated(first(alert, 10, b"")), translated(first(alert, 11, b"")),
                           selectors, periods])
    return {"timestamp": timestamp, "trips": trips, "alerts": alerts}
