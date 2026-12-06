#!/usr/bin/env python3
"""Refresh the static same-origin snapshots used by the Trenitalia widgets."""

from datetime import datetime, time as datetime_time, timezone
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
from pathlib import Path
import time
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo


ROOT = Path(__file__).resolve().parents[1]
ROUTES_FILE = ROOT / "routes.json"
OUTPUT_DIR = ROOT / "data" / "train-departures"
DEPARTURE_FIELDS = (
    "compOrarioPartenza",
    "destinazione",
    "ritardo",
    "binarioEffettivoPartenzaDescrizione",
    "binarioProgrammatoPartenzaDescrizione",
    "compTipologiaTreno",
    "numeroTreno",
    "codOrigine",
    "dataPartenzaTreno",
)


def get_station_filters():
    routes = json.loads(ROUTES_FILE.read_text(encoding="utf-8"))
    station_filters = {}
    for route in routes:
        for option in route.get("options", []):
            for step in option.get("steps", []):
                if step.get("type") == "trenitalia":
                    station_filters.setdefault(step["station"], set()).add(
                        tuple(
                            value.strip().casefold()
                            for value in step.get("filter", "").split(",")
                            if value.strip()
                        )
                    )
    return station_filters


def train_matches_filter(train, destinations):
    normalize = lambda value: "".join(
        character
        for character in unicodedata.normalize("NFD", value.casefold())
        if unicodedata.category(character) != "Mn"
    )
    destination = normalize(str(train.get("destinazione") or ""))
    return not destinations or any(normalize(value) in destination for value in destinations)


def select_trains_for_details(departures, filters):
    selected = {}
    for destinations in filters or {()}:
        matching = [
            train for train in departures
            if train_matches_filter(train, destinations)
        ]
        matching.sort(key=lambda train: str(train.get("compOrarioPartenza") or ""))
        for train in matching[:8]:
            key = (
                train.get("codOrigine"),
                train.get("numeroTreno"),
                train.get("dataPartenzaTreno"),
            )
            if all(key):
                selected[key] = train
    return selected


def fetch_train_stops(train_key):
    origin, train_number, departure_date = train_key
    url = (
        "https://www.viaggiatreno.it/infomobilita/resteasy/viaggiatreno/"
        f"andamentoTreno/{quote(str(origin), safe='')}/"
        f"{quote(str(train_number), safe='')}/{quote(str(departure_date), safe='')}"
    )
    request = Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "Tratal live departures updater",
        },
    )

    for attempt in range(2):
        try:
            with urlopen(request, timeout=15) as response:
                body = response.read()
            if not body:
                return []
            details = json.loads(body)
            if not isinstance(details, dict) or not isinstance(details.get("fermate"), list):
                return []

            cancelled = {
                str(stop.get("id") if isinstance(stop, dict) else stop)
                for stop in details.get("fermateSoppresse", [])
            }
            return [
                {
                    "station": stop.get("stazione"),
                    "scheduledArrival": stop.get("arrivo_teorico"),
                    "scheduledDeparture": stop.get("partenza_teorica"),
                    "actualArrival": stop.get("arrivoReale"),
                    "actualDeparture": stop.get("partenzaReale"),
                    "arrivalDelay": stop.get("ritardoArrivo"),
                    "departureDelay": stop.get("ritardoPartenza"),
                    "arrivalPlatform": (
                        stop.get("binarioEffettivoArrivoDescrizione")
                        or stop.get("binarioProgrammatoArrivoDescrizione")
                    ),
                    "departurePlatform": (
                        stop.get("binarioEffettivoPartenzaDescrizione")
                        or stop.get("binarioProgrammatoPartenzaDescrizione")
                    ),
                    "cancelled": str(stop.get("id")) in cancelled,
                }
                for stop in details["fermate"]
                if isinstance(stop, dict) and stop.get("stazione")
            ]
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as error:
            if attempt == 1:
                print(f"Warning: stop details unavailable for train {train_number}: {error}")
                return []
            time.sleep(1)
    return []


def fetch_station_departures(station_id):
    rome_now = datetime.now(ZoneInfo("Europe/Rome"))
    request_date = quote(rome_now.strftime("%a %b %d %Y %H:%M:%S GMT%z"), safe="")
    url = (
        "https://www.viaggiatreno.it/infomobilita/resteasy/viaggiatreno/"
        f"partenze/{quote(station_id, safe='')}/{request_date}"
    )
    request = Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "Tratal live departures updater",
        },
    )

    for attempt in range(3):
        try:
            with urlopen(request, timeout=15) as response:
                data = json.load(response)
            if not isinstance(data, list) or not all(isinstance(train, dict) for train in data):
                raise ValueError(f"Invalid ViaggiaTreno response for station {station_id}")
            return [
                {field: train.get(field) for field in DEPARTURE_FIELDS}
                for train in data
            ]
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as error:
            if attempt == 2:
                raise RuntimeError(f"Could not fetch station {station_id}: {error}") from error
            time.sleep(2**attempt)


def write_snapshot(station_id, departures):
    output_path = OUTPUT_DIR / f"{station_id}.json"
    if output_path.exists():
        existing = json.loads(output_path.read_text(encoding="utf-8"))
        if existing.get("departures") == departures:
            print(f"{station_id}: no departure changes")
            return

    snapshot = {
        "station": station_id,
        "updatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "departures": departures,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"{station_id}: saved {len(departures)} departures")


def is_within_quiet_hours(current_time):
    return current_time >= datetime_time(23, 30) or current_time < datetime_time(3, 30)


def main():
    rome_now = datetime.now(ZoneInfo("Europe/Rome"))
    if is_within_quiet_hours(rome_now.time()):
        print(f"Skipping Trenitalia refresh during quiet hours ({rome_now:%H:%M} Europe/Rome).")
        return

    station_filters = get_station_filters()
    station_departures = {
        station_id: fetch_station_departures(station_id)
        for station_id in sorted(station_filters)
    }
    trains_by_key = {}
    for station_id, departures in station_departures.items():
        trains_by_key.update(
            select_trains_for_details(departures, station_filters[station_id])
        )

    with ThreadPoolExecutor(max_workers=6) as executor:
        details_requests = {
            executor.submit(fetch_train_stops, key): key
            for key in trains_by_key
        }
        for future in as_completed(details_requests):
            key = details_requests[future]
            trains_by_key[key]["fermate"] = future.result()

    for station_id, departures in station_departures.items():
        write_snapshot(station_id, departures)


if __name__ == "__main__":
    main()
