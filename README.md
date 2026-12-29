# Treat Time

A self-hosted, ad-free, connect-style match-3 cat puzzle game. It ships as one small Docker container for your home server and installs on iPhone and iPad as a full-screen web app (PWA).

![Treat Time gameplay](docs/screenshot.webp)

```sh
docker pull ghcr.io/pat-e/treat-time:latest
```

## Highlights

- **Connect, loop, boom** — Swipe across 3+ matching treats in any direction, close a loop for a Super Loop, and earn boosters with long chains. Every fifth level is a villain stage.
- **Campaign & Endless** — 25 handmade levels followed by endless generated ones, plus a relaxed Zen board and a 30-move Score Attack.
- **No ads, lives, timers, or purchases** — Retries are always free, and all artwork and sounds are original and bundled inside.
- **One household, every device** — Tap your name once and iPhone, iPad, and desktop stay in sync. Manage players at `/admin`.
- **Ready for iPhone & iPad** — Add it to the Home Screen, play upright or sideways, and keep going when the connection drops.

## Quick start

Works out of the box with Docker Compose on any Linux host, Raspberry Pi, or NAS:

```sh
docker compose up -d
```

Then open:

- **Game:** `http://<your-server-ip>:8080`
- **Admin:** `http://<your-server-ip>:8080/admin`

**Install as an app:**
- **iPhone / iPad (Safari):** Tap **Share** (square with upward arrow) → scroll down → **Add to Home Screen → Add**.
- **Android:** Open the browser menu → **Install app** (or **Add to Home screen** / **Install and create shortcut → Install**).

See [Reverse proxy & Home Screen](docs/reverse-proxy.md#add-to-home-screen) for HTTPS and details.

Every setting has a default, so no `.env` file is required. To protect `/admin` with a password or change the port, copy `.env.example` to `.env`, edit it, and run `docker compose up -d` again. All savegames live in `./data`.

## Documentation

- [How to play](docs/gameplay.md) — Chains, loops, boosters, obstacles, villains, and game modes
- [Configuration & household](docs/configuration.md) — Environment variables, `./data`, device sync, resets, and `/admin`
- [Reverse proxy & Home Screen](docs/reverse-proxy.md) — HTTPS with Nginx Proxy Manager, installing on iPhone and iPad, and the health check
- [Android & iOS apps](docs/mobile-apps.md) — Optional standalone apps that play offline, with or without your server
- [Building & testing from source](docs/development.md) — Local Docker builds, the test suite in `src/`, and the API

## License

[PolyForm Noncommercial 1.0.0](LICENSE) — free to use, fork, modify, and self-host for noncommercial purposes; no commercial use or monetization.
