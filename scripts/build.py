"""Generate compact, route-partitioned data for the static site."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
from email.utils import parsedate_to_datetime
import gzip
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from io import BytesIO, TextIOWrapper
import json
from pathlib import Path
import shutil
from urllib.request import Request, urlopen
from zipfile import ZipFile
from zoneinfo import ZoneInfo

from realtime import decode

BASE = "https://opendata.euskadi.eus/transport/moveuskadi"
CTB = "https://baliabideak.bizkaia.eus/Bizkaibus/GTFSRealTime"
STATIC = {
    "bizkaibus": "https://ctb-gtfs.s3.eu-south-2.amazonaws.com/bizkaibus.zip",
    "euskotren": f"{BASE}/euskotren/gtfs_euskotren.zip",
}
LIVE = {
    "bizkaibus": (f"{CTB}/FeedTripUpdates.pb", f"{CTB}/FeedAlerts.pb"),
    "euskotren": (f"{BASE}/euskotren/gtfsrt_euskotren_trip_updates.pb",
                  f"{BASE}/euskotren/gtfsrt_euskotren_alerts.pb"),
}
RAIL_LINES = {"E1", "E3", "E3a", "E4", "L3"}
RAIL_ZONES = {"2", "3", "4", "6", "7", "8", "18"}
ERMUA = {"ES:Euskotren:StopPlace:" + n + ":" for n in ("2602", "2627", "2666")}
WEEK = "monday tuesday wednesday thursday friday saturday sunday".split()
MADRID = ZoneInfo("Europe/Madrid")


def fetch(url, limit):
    with urlopen(Request(url, headers={"User-Agent": "Badator public transport data"}), timeout=30) as response:
        payload = response.read(limit + 1)
        if len(payload) > limit:
            raise ValueError(f"Oversized response from {url}")
        modified = response.headers.get("Last-Modified")
        return payload, parsedate_to_datetime(modified).isoformat() if modified else None


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()
    path.write_bytes(gzip.compress(payload, compresslevel=5, mtime=0) if path.suffix == ".gz" else payload)


def rows(archive, name, optional=False):
    if optional and f"{name}.txt" not in archive.namelist():
        return
    with TextIOWrapper(archive.open(f"{name}.txt"), encoding="utf-8-sig", newline="") as source:
        yield from csv.DictReader(source)


def seconds(value):
    hour, minute, second = map(int, value.split(":"))
    return hour * 3600 + minute * 60 + second


def mode_for(feed, route):
    if feed == "bizkaibus":
        return feed if route["route_type"] == "3" else None
    if route["agency_id"] == "ES:Euskotren:Operator:EUS_TrBi:" and route["route_type"] == "0":
        return "tranvia"
    if route["route_short_name"] in RAIL_LINES and route["route_type"] == "2":
        return "euskotren"
    return None


def compile_feed(feed, payload, modified, output, today):
    version = sha256(payload).hexdigest()[:16]
    with ZipFile(BytesIO(payload)) as archive:
        if sum(item.file_size for item in archive.infolist()) > 300_000_000:
            raise ValueError("Oversized GTFS ZIP")
        if "frequencies.txt" in archive.namelist():
            raise ValueError("This importer requires explicit GTFS trips")
        info = next(rows(archive, "feed_info", True), {})
        first, last = info.get("feed_start_date"), info.get("feed_end_date")
        if not first or not last or last <= today:
            raise ValueError(f"Check feed coverage {first}–{last}")
        routes = {r["route_id"]: r for r in rows(archive, "routes") if mode_for(feed, r)}
        trips = {t["trip_id"]: t for t in rows(archive, "trips") if t["route_id"] in routes}
        stops = {s["stop_id"]: s for s in rows(archive, "stops")}
        calendar = {r["service_id"]: [r["start_date"], r["end_date"], [int(r[d]) for d in WEEK], {}]
                    for r in rows(archive, "calendar", True)}
        for exception in rows(archive, "calendar_dates", True):
            service = calendar.setdefault(exception["service_id"], ["", "", [0]*7, {}])
            service[3][exception["date"]] = int(exception["exception_type"])
        boards = {route: {} for route in routes}
        used_trips = {route: {} for route in routes}
        for event in rows(archive, "stop_times"):
            trip_id = event["trip_id"]
            trip = trips.get(trip_id)
            arrival = event["arrival_time"]
            if not trip or not arrival or event.get("pickup_type") == "1":
                continue
            route_id = trip["route_id"]
            stop_id = event["stop_id"]
            stop = stops[stop_id]
            station_id = stop.get("parent_station") or stop_id
            station = stops[station_id]
            zone = station["zone_id"].split(":")[-2] if station["zone_id"].endswith(":") else ""
            if mode_for(feed, routes[route_id]) == "euskotren" and zone not in RAIL_ZONES and station_id not in ERMUA:
                continue
            destination = event.get("stop_headsign") or trip["trip_headsign"]
            if not destination:
                raise ValueError(f"Missing destination for {trip_id}")
            boards[route_id].setdefault(station_id, [
                station["stop_name"], station.get("stop_code") or "", []
            ])[2].append([trip_id, stop_id, int(event["stop_sequence"]), seconds(arrival), destination])
            used_trips[route_id][trip_id] = [trip["service_id"], trip["direction_id"]]
        catalog = []
        all_names = {r["route_id"]: r["route_short_name"] or r["route_long_name"]
                     for r in rows(archive, "routes")}
        for route_id, board in boards.items():
            if not board:
                continue
            route = routes[route_id]
            route_trips = used_trips[route_id]
            services = {service: calendar[service] for service, _ in route_trips.values()}
            max_time = max(event[3] for station in board.values() for event in station[2])
            filename = f"routes/{feed}-{version}/{sha256(route_id.encode()).hexdigest()[:16]}.json.gz"
            write_json(output / filename, {
                "stops": board, "trips": route_trips, "services": services, "maxTime": max_time,
                "first": first, "last": last, "modified": modified, "agency": route["agency_id"],
                "type": int(route["route_type"]),
            })
            catalog.append({"id": route_id, "mode": mode_for(feed, route),
                            "short": all_names[route_id], "name": route["route_long_name"],
                            "file": filename, "feed": feed})
    if not catalog or (feed == "euskotren" and {r["mode"] for r in catalog} != {"euskotren", "tranvia"}):
        raise ValueError(f"Missing operator or mode for {feed}")
    print(f"{feed}: {len(catalog)} routes, GTFS {first}–{last}, version {info.get('feed_version')}", flush=True)
    return catalog


def refresh_static(output, samples):
    today = datetime.now(MADRID).strftime("%Y%m%d")
    catalog = []
    for feed, url in STATIC.items():
        if samples:
            path = samples / f"gtfs_{feed}.zip"
            data, modified = path.read_bytes(), datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat()
        else:
            data, modified = fetch(url, 60_000_000)
        catalog.extend(compile_feed(feed, data, modified, output, today))
    write_json(output / "catalog.json", catalog)


def snapshot(output):
    def collect(job):
        feed, kind, url = job
        try:
            decoded = decode(fetch(url, 6_000_000)[0])
            timestamp = decoded["timestamp"]
            age = datetime.now(timezone.utc).timestamp() - timestamp
            if age < -60 or age > (600 if kind == "trips" else 3600):
                raise ValueError(f"Source timestamp is {age:.0f} seconds old")
            write_json(output / f"{feed}-{kind}.json",
                       {"timestamp": timestamp, "items": decoded[kind]})
            print(f"{feed}/{kind}: {len(decoded[kind])} entities at "
                  f"{datetime.fromtimestamp(timestamp, timezone.utc).isoformat()}", flush=True)
            return True
        except (OSError, ValueError, TypeError, IndexError) as error:
            print(f"::warning::{feed}/{kind}: {error}", flush=True)
            write_json(output / f"{feed}-{kind}.json", {"unavailable": True})
            return False

    jobs = [(feed, kind, url) for feed, urls in LIVE.items()
            for kind, url in zip(("trips", "alerts"), urls)]
    with ThreadPoolExecutor(max_workers=4) as pool:
        return all(list(pool.map(collect, jobs)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=("all", "static", "site"))
    parser.add_argument("--static-dir", type=Path, default=Path(".static-data"))
    parser.add_argument("--output", type=Path, default=Path("dist"))
    parser.add_argument("--samples", type=Path, help="Local official GTFS ZIPs for repeatable builds")
    parser.add_argument("--require-live", action="store_true", help="Exit with error if any snapshot is unavailable")
    args = parser.parse_args()
    if args.stage in ("all", "static"):
        staging = args.static_dir.with_name(args.static_dir.name + ".next")
        if staging.exists():
            shutil.rmtree(staging)
        refresh_static(staging, args.samples)
        if args.static_dir.exists():
            shutil.rmtree(args.static_dir)
        staging.rename(args.static_dir)
    if args.stage in ("all", "site"):
        if args.output.exists():
            shutil.rmtree(args.output)
        shutil.copytree(Path(__file__).resolve().parents[1] / "web", args.output)
        shutil.copytree(args.static_dir, args.output / "data")
        healthy = snapshot(args.output / "data")
        if not healthy and args.require_live:
            raise SystemExit(2)


if __name__ == "__main__":
    main()
