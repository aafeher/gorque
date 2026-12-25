# gorque

English | [Magyar](README.hu.md)

[![Release](https://img.shields.io/github/v/release/aafeher/gorque)](https://github.com/aafeher/gorque/releases/latest)
[![License: MIT](https://img.shields.io/github/license/aafeher/gorque)](LICENSE)

A self-hosted web app for the car data that Torque Pro uploads while you drive.

## What is it?

Torque Pro is an Android app that reads a car's OBD-II data through an adapter, and it can send the readings to a web server while you drive. gorque is that server: it keeps the readings in InfluxDB, and shows each drive as a route, on a map and in charts.

- **Live upload:** routes arrive while you drive, and a vehicle is added with its first upload.
- **Routes:** a map coloured by speed, with a replay, and charts of any metric Torque uploads, sharing one cursor with the map.
- **Figures:** each route's distance, speeds and other figures, set against the drives before it; two to four routes side by side.
- **Vehicles:** each vehicle's Torque profile, and a GPX download of a route's track.
- **For phone and desktop,** in a light or dark theme, in English and Hungarian.

Built with Go (Gin), Vue 3, InfluxDB 2 and SQLite.

## Requirements

- A server with Docker and Docker Compose v2, on amd64 or arm64.
- An Android device that runs [Torque Pro](https://play.google.com/store/apps/details?id=org.prowl.torque), such as a phone, a tablet or a head unit, and an OBD-II adapter (Bluetooth or Wi-Fi) for the car.
- A server address that the device reaches while driving: a public address, or a VPN on the device. Use HTTPS, as each upload carries the account's email and the car's position.
- A browser that reaches `tiles.openfreemap.org`, where the map tiles come from.

## Installation

### With Docker Compose (published images)

```sh
mkdir gorque && cd gorque
curl -fsSLO https://raw.githubusercontent.com/aafeher/gorque/main/docker/docker-compose.yml
cat > .env <<EOF
JWT_SECRET_KEY=$(openssl rand -base64 32)
INFLUX_TOKEN=$(openssl rand -base64 32)
INFLUX_PASSWORD=$(openssl rand -hex 16)
EOF
docker compose up -d
```

The app is then at `http://<server>:8080`, and Torque uploads to `http://<server>:8080/upload`.

| Variable | |
|---|---|
| `JWT_SECRET_KEY` | Required. Signs the sign-in tokens: changing it signs everyone out. |
| `INFLUX_TOKEN`, `INFLUX_PASSWORD` | Required. InfluxDB's admin token and password (user `gorque`), set on the first start. |
| `GORQUE_PORT` | The port of the app and the uploads. Default: `8080`. |
| `GORQUE_VERSION` | The image tag. `0.2` (the default) gets the 0.2.x fixes, `0.2.2` stays on one release, `latest` follows `main`. |
| `CORS_ORIGINS` | Only for another site that calls the API: its origins, comma-separated. |

The data is kept in the `gorque_influxdb` and `gorque_sqlite` volumes. The images, for amd64 and arm64, are `ghcr.io/aafeher/gorque/backend` and `ghcr.io/aafeher/gorque/frontend`.

### Behind a reverse proxy

For HTTPS, put your own reverse proxy in front, and send every request to the app's port: the app passes `/api/` and `/upload` on to the backend. Torque then uploads to `https://<your-domain>/upload`, which is also what the settings page shows. If the proxy rate-limits `/api/`, give `GET /api/data` a looser limit. A vehicle's first `GET /api/session/stats` can take longer than a usual read timeout. More in the [0.2.0 upgrade notes](CHANGELOG.md#020---2026-12-24).

### From source (development)

```sh
git clone https://github.com/aafeher/gorque.git && cd gorque
cp docker/.env.example docker/.env
docker compose -f docker/docker-compose.dev.yml --env-file docker/.env up -d --build
```

The app runs at http://localhost:3000 and reloads when the code changes. The API is at http://localhost:8080, and InfluxDB at http://localhost:8086.

### Updating

Run `docker compose pull && docker compose up -d`. Read the [changelog](CHANGELOG.md) first: its Upgrading notes say what a release changes for a running system.

## Usage

### Connect Torque Pro

1. Open the app and create an account. Anyone who reaches the app can create one.
2. **Settings → Torque upload** shows the two values that Torque needs: the Webserver URL and the User Email address.
3. In Torque Pro, open **Settings → Data Logging & Upload**, turn on **Upload to webserver**, and enter the two values.
4. Drive with the adapter connected. The first upload adds the vehicle to the account, and its routes appear while you drive. A guide in the app takes a new account through these steps.

### In the app

- **Dashboard:** pick a vehicle and a route. The route shows on the map, with a replay, and in charts. Drag metrics between charts, open a chart's readings as a table, or download the track as GPX.
- **Compare:** two to four routes, with their figures, one map and overlaid charts.
- **Vehicles:** each vehicle's Torque profile, and its weight for the power worked out from acceleration.
- **Settings:** the account, the theme, the language and the Torque upload address.
- **Ctrl K / ⌘K** opens the command palette.

### API

The app uses a JSON API under `/api`. `POST /api/auth/login` with `{"email": "…", "password": "…"}` returns a token: send it as `Authorization: Bearer <token>`. The endpoints are listed in [backend/main.go](backend/main.go).

## License

[MIT](LICENSE)
