# Changelog

All notable changes to gorque are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.2] - 2026-12-25

### Upgrading

- **`JWT_SECRET_KEY` is required.** The backend no longer starts without it, so set it before you upgrade. Changing it signs everyone out.
- **Torque can upload through the app's own port.** The frontend image now sends `/upload` to the backend, so a reverse proxy in front can send every request to the frontend. A proxy that already sends `/upload` to the backend keeps working as it is.

### Added

- `docker/docker-compose.yml` runs gorque from the published images, on one port for the app and the Torque uploads. Its secrets come from a `.env` file, and it does not start without them.
- A README in English and Hungarian: what gorque is, what it needs, how to install it and how to use it.
- `CORS_ORIGINS` takes a comma-separated list of origins.

### Changed

- The Torque hints in the first-run guide and on the settings page speak of the device that runs Torque Pro, not of a phone: it may be a tablet or a head unit too.

### Fixed

- The Torque upload address that the settings page shows works without a reverse proxy. Before, the frontend answered `/upload` with the app's page.
- The backend answers the browser's CORS preflight requests. Since 0.1.6 they got a 404, so a frontend on another origin, as in the development setup, could not call the API.
- Outside development, the backend starts with `CORS_ORIGINS` empty: the app calls the API from its own origin, which needs no CORS. Before, it stopped at start.
- A new volume for the backend's database is writable by the backend. Before, it belonged to root, and the backend could not create the database in it.
- The development backend image builds again: it installs a delve that works with its Go 1.24.

### Security

- The backend no longer starts with an empty `JWT_SECRET_KEY`. Before, it signed the sign-in tokens with an empty key, so anyone could make a valid one.

## [0.2.1] - 2026-12-24

### Changed

- The Docker images are published as `ghcr.io/aafeher/gorque/backend` and `ghcr.io/aafeher/gorque/frontend`, instead of `gorque-backend` and `gorque-frontend`. The tags are the same as before: `latest` from `main`, plus the version (`0.2.1`) and `0.2`.
  - To upgrade, pull the images from the new names.
  - The old names get no new images. Their `latest`, `0.2.0` and `0.2` tags stay as they are, at 0.2.0.

## [0.2.0] - 2026-12-24

This release brings a redesigned web app and the read-only API endpoints it uses.

The existing API keeps working as before, and existing data is used as it is.

### Upgrading

- **Database.** On start, the backend adds four columns that may be empty: `devices.profileWeight`, and `session_stats.figures`, `source_records` and `method`. Nothing is removed or converted, and 0.1.7 still runs against the migrated database.
- **The first `GET /api/session/stats` of a vehicle** works out the figures of all its routes from InfluxDB, and keeps them. With a long history, this one request can take longer than a reverse proxy's read timeout. The backend still finishes and keeps the figures, so the next request is fast.
- **More, smaller API requests.** A route is loaded in pieces: about 11 API requests when the dashboard opens, and up to 12 per field group for a long route. A strict rate limit on `/api/` in a reverse proxy may refuse some of them, so give `GET /api/data` a looser limit of its own.
- **Torque upload address.** The settings page and the first-run guide show `VITE_UPLOAD_URL` when it is set at build time. Otherwise they show `/upload` on the app's own site, so a reverse proxy in front of the app should send `/upload` to the backend.
- **Map tiles** now come from `tiles.openfreemap.org`, which the browser must be able to reach.
- **Docker images.** Images tagged with the version (`0.2.0` and `0.2`) let a server stay on a release; `latest` follows `main`.

### Added

- Web app:
  - **Look and layout:**
    - A design system with a light, dark or system theme.
    - Inter and JetBrains Mono served by the app, with numbers set in mono.
    - A 64 px icon rail on desktop, and a bottom tab bar on phones.
    - A command palette (Ctrl K / ⌘K).
    - Every page says what is loading, what failed, and when the session ends.
  - **Routes:**
    - A vehicle picker, and a searchable route list. Each row shows the distance, the average speed and the route's speed line.
    - A route header with summary tiles, each set against the drives before it.
    - A guide that takes a new account through connecting Torque Pro, up to its first route.
    - GPX download of a route's track.
  - **Map:**
    - Vector tiles in the theme's colours.
    - The route coloured by speed, with a legend.
    - Start and end markers, and an events layer with the top speed, the top revs and the stops.
    - A replay bar at 1×, 8× or 32× that can follow the car.
  - **Charts:**
    - One cursor shared with the map, and a stretch picked on a chart shown on the map.
    - Metrics dragged between charts, so they can share a chart or get one of their own. Every metric Torque uploads can be picked.
    - A table view of each chart's readings.
  - **Vehicles:** a page for each vehicle, with its Torque profile (labels, units, groups and weight).
  - **Compare:** two to four routes side by side, with their figures, one map and overlaid charts.
  - **Settings:** the account, the preferences and the Torque upload address on one page, which also shows the app's version.
  - **Languages:** English and Hungarian, with numbers and dates to match.
  - **Accessibility:** WCAG AA contrast, visible focus rings, and reduced motion when the system asks for it.
  - **Search engines and agents:** a description of the app, `robots.txt` and `llms.txt`.
- `GET /api/session/stats`: the summary figures of every route of a vehicle (distance, duration, speeds, RPM, fuel and a speed profile).
  - The backend keeps them in `session_stats`.
  - It works them out again when a route gets new uploads, or when the calculation changes.
- `GET /api/data/fields`: how many readings each field of a route has, and when the route's first and last readings are.
- `GET /api/data` takes optional `fields`, `from` and `to` parameters, so a route can be loaded piece by piece. Without them it answers as before.
- `GET /api/configuration` adds `metrics`: every metric Torque can upload.
- The vehicle profile keeps `profileWeight` from Torque.
- The Docker images are also built for a version tag, tagged with the version, and carry OCI labels.

### Changed

- The sign in, sign up and profile pages are rebuilt. The profile page is now part of the settings page, and `/profile` leads there.
- The CSS is built with the app instead of coming from the Tailwind CDN. The icons come from lucide.
- Pages, the map and the charts load only when they are needed. The dashboard's data is requested as the app starts.

### Fixed

- Metrics with a single-digit OBD PID are named the way Torque uploads them (`kd`, not `k0d`). Until now, "Speed (OBD)" and "Engine Load" always came out empty.
- Profile uploads for a vehicle that is already known work again. Since 0.1.7 they failed with `no such column: v`, and the upload endpoint answered 500.
- After an update, a browser no longer keeps the old `index.html`, which asked for the old build's files and left the app blank.

## [0.1.7] - 2025-06-29

### Changed

- The `v` column of devices and sessions is now `version`.

## [0.1.6] - 2025-06-29

### Changed

- The CORS middleware applies to the auth and API route groups only.

## [0.1.5] - 2025-06-29

### Added

- `curl` in the backend's production image, for its health check.

## [0.1.4] - 2025-06-29

### Added

- `GET /health` on the backend.

### Changed

- The upload endpoint answers with plain text (`OK!`) instead of JSON.

## [0.1.3] - 2025-06-28

### Changed

- The profile page calls `/api/profile/name` and `/api/profile/password` without the user's ID in the path.

## [0.1.2] - 2025-06-28

### Changed

- The Docker images are built for linux/amd64 and linux/arm64.

## [0.1.1] - 2025-06-28

### Added

- A GitHub Actions workflow that builds the Docker images and pushes them to ghcr.io.

### Fixed

- The backend creates the SQLite database's directory and file when they are missing. It creates its triggers only when they don't exist yet.

## [0.1.0] - 2025-06-27

The first version:
- Torque Pro uploads (`GET /upload`), with the readings stored in InfluxDB and the metadata in SQLite.
- Sign up and sign in with JWT.
- A web app with the vehicles, their routes, a map and charts, and a profile page.

[Unreleased]: https://github.com/aafeher/gorque/compare/v0.2.2...HEAD
[0.2.2]: https://github.com/aafeher/gorque/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/aafeher/gorque/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/aafeher/gorque/compare/v0.1.7...v0.2.0
[0.1.7]: https://github.com/aafeher/gorque/compare/v0.1.6...v0.1.7
[0.1.6]: https://github.com/aafeher/gorque/compare/v0.1.5...v0.1.6
[0.1.5]: https://github.com/aafeher/gorque/compare/v0.1.4...v0.1.5
[0.1.4]: https://github.com/aafeher/gorque/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/aafeher/gorque/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/aafeher/gorque/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/aafeher/gorque/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/aafeher/gorque/releases/tag/v0.1.0
