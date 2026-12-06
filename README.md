<p align="center">
  <img src="icon-512.png" width="120" height="120" alt="Logo">
</p>

<h1 align="center">Tratal</h1>

<p align="center">
  <strong>All you need, where it should be.</strong>
</p>

<p align="center">
  A PWA designed to monitor transit timetables, weather and travel alerts in a single interface.
</p>

<p align="center">
  <a href="https://generalizedabstractnonsense.github.io/Tratal/">Website</a> ·
  <a href="#">Latest release</a> ·
  <a href="#">Issues</a>
</p>
<div align="center">
    <img alt="GitHub Release" src="https://img.shields.io/github/v/release/GeneralizedAbstractNonsense/Tratal?display_name=release">
    <img alt="License" src="https://img.shields.io/github/license/GeneralizedAbstractNonsense/Tratal">
    <img alt="Platforms" src="https://img.shields.io/badge/platform-Android%20%7C%20iOS%20%7C%20macOS%20%7C%20Windows%20%7C%20Linux-2ea44f">
</div>


## Purpose
Commuting across Rome and its province requires constantly checking multiple fragmented transit services, each with its own separate website or application. **Tratal** (whose name is a blend of **Tr**enitalia, **AT**AC and Cotr**al**) was created to fix this **personal** problem, indeed the application is designed only to be used by me. 

Beyond route timetables, the dashboard aggregates transit alerts (such as strikes and line disruptions) and real-time weather forecasts to provide a complete overview of the daily commute at a glance.

## Why I decided to create a Web App?
* **Simplicity and Lightweight Architecture:** Built using standard HTML, CSS and vanilla JavaScript without heavy frameworks in order to be easy to mantain.
* **Cross-Platform Portability:** Runs seamlessly on any operating system (iOS, Android, Windows, macOS, Linux) through any modern web browser.
* **PWA Ready:** Configured with a Service Worker and Web App Manifest, allowing it to be installed directly on mobile home screens as a progressive web app.

## How was this application developed?
Gemini free plan was used to generate an initial draft, which I then reviewed, edited and refined as needed.

## Using This Repository

This repository contains the Tratal PWA and its route data. The published site is served from the `main` branch at the repository root with GitHub Pages. To use your own copy, fork or clone the repository, enable GitHub Pages for `main` / `/(root)`, and open the published site. No build step or package installation is required.

For local development, clone the repository and serve its root over HTTP (for example, run `python3 -m http.server 8000` from the repository folder), then open `http://localhost:8000/`. Serving over HTTP is needed for the service worker and local JSON fetches.

### Create, Import, and Publish Routes

1. Open **Create / edit routes** from the app, or go directly to [`route-builder.html`](./route-builder.html).
2. Edit the example routes, choose **Start fresh**, or import an existing `routes.json`.
3. Add routes, travel options, and transport steps. The editor shows the fields needed for ATAC, Cotral, and Trenitalia and lets you reorder steps.
4. Choose **Export JSON** to download a validated `routes.json`.
5. To use the file only on one device, open the PWA and choose **Import routes JSON**; the imported routes replace the defaults in that browser.
6. To publish routes as the repository defaults, replace the repository-root `routes.json` with the exported file and commit/push the change to `main`. Every device using the site will then load the new defaults unless it has its own locally imported routes. Choose **Restore default routes** in the PWA to remove a local override.

Keep route IDs unique and use only the step types `atac`, `cotral`, and `trenitalia`. For Cotral steps, provide the complete timetable URL; for ATAC steps, provide the exact line codes; for train steps, provide a ViaggiaTreno station code, optional comma-separated destination filters, and (optionally) the RFI monitor URL. The route builder also lets you configure weather locations by name and coordinates (with an optional forecast link); these are exported in `weatherLocations` alongside `routes`. Existing route-only JSON arrays remain importable and use the default weather locations.

### Trenitalia Departures and Stop Details

The browser cannot directly read ViaggiaTreno because its API does not allow cross-origin browser requests. Instead, [`.github/workflows/refresh-trenitalia.yml`](./.github/workflows/refresh-trenitalia.yml) scrapes departures and the official `andamentoTreno` stop list every two hours, except from 23:30 to 03:30 Europe/Rome, then publishes same-origin JSON files under `data/train-departures/`. The Trenitalia widget’s **Refresh** button reloads the latest published snapshot; it does not start a new scrape. A snapshot commit is made only when the data changes. The workflow needs the repository’s default Actions token to have **Read and write permissions** under **Settings → Actions → General → Workflow permissions**, and Actions must be enabled.

Train rows expand when tapped to show their stops, scheduled/observed times, platforms, and any reported delay. The stop details are refreshed with the departures feed; the editor does not need API credentials. The feed collects stop lists for up to the first eight trains matching each configured train step’s filter. If you add a train station, update and publish `routes.json`; the workflow discovers station codes and filters from that file. A route imported only into one browser does not change the repository feed, so add its station/filter to the repository file as well if you need stop details for it on the published site.

The existing **RFI Monitor** links remain route data (`rfiUrl`) and are shown as direct links beside the departures; editing the routes does not rewrite them. Snapshot timestamps appear in the timetable, and the latest saved snapshot can also be used offline.

The route editor uses responsive, touch-friendly controls, clear form labels, visible keyboard focus, system light/dark appearance, and reduced-motion preferences, following the general accessibility and interaction principles in [Apple’s Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/).

## Technical Notes

### ATAC Timetable Integration and Route Code Extraction
The application retrieves live weather for the configured locations from Open-Meteo, including current conditions and the day's high and low temperatures. The compact high/low values share the existing weather-details area so the cards retain their previous layout.

The application retrieves live timetables for Rome's transit network (ATAC) by querying ATAC's public proxy endpoint (`proxy.ashx`). The frontend script parses server responses and dynamically renders line schedules into containers specified by custom data attributes like `data-atac-lines`.

To identify the specific route codes (`pathCode`) used by ATAC's backend (such as `METROB1R`, `163R`, or `492A`), the following reverse-engineering process was performed using **Waterfox Developer Tools**:
1. Opened the official ATAC / ViaggaConATAC timetable portal in Waterfox and launched Developer Tools (`F12`).
2. Navigated to the **Network** tab and filtered traffic by **XHR / Fetch**.
3. Selected and interacted with specific transit lines on the website.
4. Located outgoing `GET` requests targeting `proxy.ashx` formatted as:
   `https://viaggiacon.atac.roma.it/proxy/proxy.ashx?url=url.tpPortalPathTimetable/pathCode=CODE&daysFromNow=0`
5. Extracted the exact `pathCode` values and embedded them directly into HTML attributes (e.g., `data-atac-lines="492A, 163R, 545R, 71A, MEBA, METROB1R, ..."`).

### Weather Data Integration and Local Accuracy
* **Forecast Accuracy and ilMeteo:** *ilMeteo.it* was chosen as the primary weather reference for external links because it consistently delivers the most precise local forecasts according to my experience.
* **Real-time Processing and Severity Alerts:** Meteorological data (current temperature, WMO weather condition codes, wind speed and maximum precipitation probability) is fetched dynamically via the Open-Meteo API for both location coordinates. The client-side script parses these metrics to generate contextual alert badges directly within the weather cards flagging severe weather conditions (e.g., rain probability > 50% or winds > 30 km/h) that could disrupt extraurban Cotral buses and road traffic.

### Live Transit Alerts and News Aggregation
* **RSS Feed Processing:** Real-time mobility news and service disruptions are asynchronously retrieved from regional transportation feeds (such as *Astral Mobilità*) using a client-side proxy.
* **Sanitization and Categorization:** Raw feed items are parsed through a browser `DOMParser` instance to strip HTML tags and decode HTML entities cleanly. The script applies keyword-matching regex patterns (detecting terms like *sciopero*, *FL2*, *Cotral*, *ATAC*) to classify items, apply visual priority tags, and sort advisories hierarchically (placing strikes and critical alerts at the top).


## Incomplete To-Do List
- [ ] **Cotral Live Route Alerts:** Scrape and parse Cotral advisories for specific extraurban routes.
- [ ] **Targeted Push Notifications:** Add visual indicators and alert banners dedicated strictly to saved personal routes.
- [ ] **Redesign:** Replace functional AI-made design with a self-made one.
