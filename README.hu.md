# gorque

[English](README.md) | Magyar

[![Release](https://img.shields.io/github/v/release/aafeher/gorque)](https://github.com/aafeher/gorque/releases/latest)
[![License: MIT](https://img.shields.io/github/license/aafeher/gorque)](LICENSE)

Saját szerveren futó webapp az autó adataihoz, amelyeket a Torque Pro vezetés közben feltölt.

## Mi ez?

A Torque Pro egy Android-alkalmazás, amely egy adapteren át olvassa az autó OBD-II adatait, és a méréseket vezetés közben egy webszerverre is el tudja küldeni. A gorque ez a szerver: InfluxDB-ben tárolja a méréseket, és minden utat térképen és grafikonokon mutat meg.

- **Élő feltöltés:** az utak vezetés közben érkeznek, a jármű pedig az első feltöltéssel kerül a fiókba.
- **Utak:** sebesség szerint színezett térkép visszajátszással, és bármely mért érték grafikonja, közös kurzorral a térképpel.
- **Mutatók:** minden út távolsága, sebességei és további mutatói, a korábbi utakhoz mérve; két-négy út egymás mellett.
- **Járművek:** minden jármű Torque-profilja, és az út nyomvonala GPX-ben letölthető.
- **Telefonon és asztali gépen,** világos vagy sötét témában, angolul és magyarul.

Go (Gin), Vue 3, InfluxDB 2 és SQLite alapokon.

## Előfeltételek

- Szerver Dockerrel és Docker Compose v2-vel, amd64 vagy arm64 architektúrán.
- Androidos eszköz, amelyen fut a [Torque Pro](https://play.google.com/store/apps/details?id=org.prowl.torque), például telefon, tablet vagy fejegység, és egy OBD-II adapter (Bluetooth vagy Wi-Fi) az autóba.
- Olyan szervercím, amelyet az eszköz vezetés közben is elér: nyilvános cím vagy VPN az eszközön. Használj HTTPS-t, mert minden feltöltés tartalmazza a fiók email-címét és az autó helyzetét.
- Böngésző, amely eléri a `tiles.openfreemap.org`-ot, ahonnan a térkép csempéi jönnek.

## Telepítés

### Docker Compose-zal (kiadott image-ek)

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

Az app ezután a `http://<szerver>:8080` címen érhető el, a Torque pedig a `http://<szerver>:8080/upload` címre tölt fel.

| Változó | |
|---|---|
| `JWT_SECRET_KEY` | Kötelező. Ezzel íródnak alá a bejelentkezési tokenek: ha megváltozik, mindenki kijelentkezik. |
| `INFLUX_TOKEN`, `INFLUX_PASSWORD` | Kötelező. Az InfluxDB admin tokenje és jelszava (felhasználó: `gorque`), az első induláskor állítódnak be. |
| `GORQUE_PORT` | Az app és a feltöltések portja. Alapértelmezés: `8080`. |
| `GORQUE_VERSION` | Az image tagje. A `0.2` (az alapértelmezés) megkapja a 0.2.x javításokat, a `0.2.2` egy kiadásnál marad, a `latest` a `main`-t követi. |
| `CORS_ORIGINS` | Csak akkor kell, ha egy másik oldal hívja az API-t: annak originjei, vesszővel elválasztva. |

Az adatok a `gorque_influxdb` és a `gorque_sqlite` volume-ban vannak. Az image-ek, amd64-re és arm64-re: `ghcr.io/aafeher/gorque/backend` és `ghcr.io/aafeher/gorque/frontend`.

### Reverse proxy mögött

HTTPS-hez tegyél elé saját reverse proxyt, és minden kérést küldj az app portjára: az `/api/`-t és az `/upload`-ot az app adja tovább a backendnek. A Torque ekkor a `https://<domain>/upload` címre tölt fel, és a Beállítások oldal is ezt mutatja. Ha a proxy korlátozza az `/api/` kérések számát, a `GET /api/data` kapjon lazább limitet. Egy jármű első `GET /api/session/stats` kérése tovább tarthat a szokásos olvasási időkorlátnál. Részletek a [0.2.0 frissítési megjegyzéseiben](CHANGELOG.md#020---2026-12-24) (angolul).

### Forrásból (fejlesztéshez)

```sh
git clone https://github.com/aafeher/gorque.git && cd gorque
cp docker/.env.example docker/.env
docker compose -f docker/docker-compose.dev.yml --env-file docker/.env up -d --build
```

Az app a http://localhost:3000 címen fut, és a kód változásakor újratöltődik. Az API a http://localhost:8080, az InfluxDB a http://localhost:8086 címen érhető el.

### Frissítés

Futtasd a `docker compose pull && docker compose up -d` parancsot. Előtte olvasd el a [változásnaplót](CHANGELOG.md) (angolul): az Upgrading részek leírják, mit változtat egy kiadás egy futó rendszeren.

## Használat

### A Torque Pro bekötése

1. Nyisd meg az appot, és hozz létre egy fiókot. Fiókot bárki létrehozhat, aki eléri az appot.
2. A **Beállítások → Torque-feltöltés** rész mutatja a két értéket, amely a Torque-nak kell: a Webserver URL-t és a User Email address-t.
3. A Torque Pro-ban nyisd meg a **Settings → Data Logging & Upload** menüt, kapcsold be az **Upload to webserver** opciót, és add meg a két értéket.
4. Vezess csatlakoztatott adapterrel. Az első feltöltés felveszi a járművet a fiókba, az utak pedig vezetés közben megjelennek. Az app egy útmutatóval végigvezeti ezeken a lépéseken az új fiókot.

### Az appban

- **Áttekintés:** válassz járművet és utat. Az út megjelenik a térképen, visszajátszással, és a grafikonokon. Az értékeket grafikonok között húzhatod, egy grafikon méréseit táblázatként is megnyithatod, a nyomvonalat pedig GPX-ben letöltheted.
- **Összevetés:** két-négy út a mutatóikkal, egy térképen és egymásra rajzolt grafikonokon.
- **Járművek:** minden jármű Torque-profilja, és a tömege a gyorsulásból számolt teljesítményhez.
- **Beállítások:** a fiók, a téma, a nyelv és a Torque-feltöltés címe.
- A **Ctrl K / ⌘K** a parancspalettát nyitja meg.

### API

Az app egy JSON API-t használ az `/api` alatt. A `POST /api/auth/login` a `{"email": "…", "password": "…"}` törzsre tokent ad vissza: ezt `Authorization: Bearer <token>` fejlécben küldd. A végpontok a [backend/main.go](backend/main.go) fájlban vannak felsorolva.

## Licenc

[MIT](LICENSE)
