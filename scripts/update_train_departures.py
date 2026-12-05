#!/usr/bin/env python3
"""Refresh the static same-origin snapshots used by the Trenitalia widgets."""

from datetime import datetime, timezone
import json
from pathlib import Path
import re
import time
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
)


def get_station_ids():
    routes = json.loads(ROUTES_FILE.read_text(encoding="utf-8"))
    station_ids = set()
    for route in routes:
        for option in route.get("options", []):
            for step in option.get("steps", []):
                if step.get("type") != "trenitalia":
                    continue
                station_id = step.get("station")
                if not isinstance(station_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", station_id):
                    raise ValueError(f"Invalid Trenitalia station code: {station_id!r}")
                station_ids.add(station_id)
    if not station_ids:
        raise ValueError("No Trenitalia stations are configured in routes.json")
    return sorted(station_ids)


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


def main():
    station_departures = {
        station_id: fetch_station_departures(station_id)
        for station_id in get_station_ids()
    }
    for station_id, departures in station_departures.items():
        write_snapshot(station_id, departures)


if __name__ == "__main__":
    main()
