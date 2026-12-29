# Treat Time

A self-hosted, ad-free, connect-style match-3 cat puzzle game. It runs as one small Docker container on your home server and installs on an iPhone as a full-screen web app.

- **No ads, no lives, no timers, no purchases.** Retries are always free.
- **Original work throughout:** the comic artwork is hand-written SVG and every sound is synthesised in the browser.
- **Savegames on your server:** progress is stored in SQLite, with a simple profile picker and no passwords.

## How it plays

Drag across three or more matching treats in any direction, diagonals included. Slide back to undo.

| Move | Reward |
| --- | --- |
| Close a loop with 4+ treats | **Super Loop:** clears every treat of that kind and leaves a bonus line booster |
| Chain 6–7 treats | **Line Swipe:** clears a row or column |
| Chain 8–9 treats | **Paw Bomb:** clears a 3×3 area |
| Chain 10+ treats | **Super Yarn:** joins any chain and gathers that treat from the whole board |

Tap a booster to set it off, or include it in a chain. Boosters trigger each other.

**Campaign.** 25 handmade levels in five chapters introduce crates, frost, yarn tangles, milk bowls and golden fish. After level 25 the campaign continues with generated levels: the level number is the seed, and each level is only used after a built-in bot has beaten it. Every fifth level is a villain stage against Sneaky Squirrel, Grumpy Hedgehog, Bandit Crow, Puddle Frog or Raccoon Chef.

**Zen.** No move limit. The board is saved after every move and resumes where you left it.

**Score Attack.** 30 moves, plus 5 more whenever you fill the Treat Fever meter.

Each profile has its own cat, with a name and one of five coats.

## Run it with Docker

Save this as `docker-compose.yml`, or use the copy in this repository:

```yaml
services:
  treat-time:
    image: ghcr.io/pat-e/treat-time:latest
    container_name: treat-time
    restart: unless-stopped
    ports:
      - "8080:8080"
    volumes:
      - treat-time-data:/data

volumes:
  treat-time-data:
```

```bash
docker compose up -d
```

Open `http://<your-server>:8080`. Images are built for `linux/amd64` and `linux/arm64`.

To update:

```bash
docker compose pull && docker compose up -d
```

| Variable | Default in the image | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | Port the server listens on |
| `DATA_DIR` | `/data` | Directory of the SQLite database `treat-time.db` |

The container runs as the unprivileged `node` user (UID 1000). If you use a bind mount instead of the named volume, make the directory writable for that user: `sudo chown 1000:1000 ./data`.

To back up your savegames, stop the container and copy its data directory:

```bash
docker compose stop
docker compose cp treat-time:/data ./treat-time-backup
docker compose start
```

> **Keep it on your home network.** Profiles have no passwords, so anyone who can open the page can play, edit or delete them. If you publish it on the internet, protect it with an access list in your reverse proxy.

## HTTPS with Nginx Proxy Manager

Offline support needs HTTPS. In Nginx Proxy Manager, add a **Proxy Host**:

1. **Details:** enter your domain, scheme `http`, the IP address of your Docker host and port `8080`. Leave **Cache Assets** off, because the app sets its own cache headers.
2. **SSL:** choose or request a Let's Encrypt certificate and turn on **Force SSL**.

No custom configuration is needed.

## Add it to your iPhone

1. Open your Treat Time address in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Start Treat Time from its icon. It opens full screen and remembers your profile.

If the connection drops, you can keep playing. Progress is kept on the phone and sent to the server once it is reachable again.

## Development

You need Node.js 20.19 or newer.

```bash
npm ci
npm run dev        # Vite on http://localhost:5173, API on port 8080
npm test           # engine, level, API and sync tests
npm run typecheck  # client and server
npm run build      # dist/client and dist/server
npm start          # serve the production build on port 8080
```

| Path | Contents |
| --- | --- |
| `src/engine/` | Game rules, levels and balancing bot, free of UI code |
| `src/components/`, `src/screens/` | React interface and SVG artwork |
| `src/audio/` | Web Audio synthesizer |
| `src/state/` | Turn animation, API client and save sync |
| `server/` | Express API, SQLite storage and the save format shared with the client |

`npm run calibrate` prints new move limits and star scores after you edit a handmade level. `npm run icons` redraws the app icons.

Every push to `main` and every `v*` tag is tested and then published to `ghcr.io/pat-e/treat-time` by GitHub Actions.

### API

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Server and database status |
| `GET /api/profiles` | List profiles with a progress summary |
| `POST /api/profiles` | Create a profile |
| `PATCH /api/profiles/:id` | Change name, cat name or coat |
| `DELETE /api/profiles/:id` | Delete a profile and its savegame |
| `GET /api/profiles/:id/save` | Load a savegame |
| `PUT /api/profiles/:id/save` | Merge a full or partial savegame into the stored one |

Saves are merged, never overwritten: best scores and unlocked levels only go up, so an outdated device cannot erase progress.

## License

Treat Time is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE). You may use, change and share it for any noncommercial purpose.
