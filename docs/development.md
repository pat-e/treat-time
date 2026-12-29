# Building & Testing from Source

All application code lives in [src/](../src): an Express API with SQLite and a React client, both in TypeScript. The multi-stage [Dockerfile](../Dockerfile) builds the image for `linux/amd64` and `linux/arm64`.

## Build the Docker image locally

From the repository root:

```sh
docker build -t treat-time .
```

To build through Docker Compose instead of pulling from GHCR, uncomment `build: .` in [docker-compose.yml](../docker-compose.yml) and run:

```sh
docker compose up -d --build
```

## Run and test

Requires Node.js 20.19 or newer:

```sh
cd src
npm ci
npm run dev        # game on http://localhost:5173, admin on /admin.html, API on port 8080
npm run typecheck  # client and server
npm test           # engine, levels, API, sessions, admin, and sync
npm run build      # dist/client and dist/server
npm start          # serve the production build on port 8080
```

`npm run calibrate` prints new move limits and star scores after you edit a handmade level. `npm run icons` redraws the app icons.

The optional [mobile apps](mobile-apps.md) wrap the same client with Capacitor:

```sh
npm run build:standalone        # offline client, replaces dist/client until the next npm run build
npm run mobile:prepare:android  # generates src/android with icons, version, and settings
npm run mobile:prepare:ios      # generates src/ios, needs a Mac with Xcode and CocoaPods to build
```

Both native projects are generated and ignored by Git. Change [mobile-prepare.mjs](../src/scripts/mobile-prepare.mjs) or [capacitor.config.ts](../src/capacitor.config.ts) instead of editing them.

| Path | Contents |
| --- | --- |
| `src/client/engine/` | Game rules, levels, and the balancing bot, free of UI code |
| `src/client/components/`, `screens/` | React interface and SVG artwork |
| `src/client/audio/` | Web Audio synthesizer |
| `src/client/state/` | Turn animation, API client, save sync, and the offline storage of the mobile apps |
| `src/client/admin/` | Household admin panel |
| `src/server/` | Express API, SQLite storage, and the save format shared with the client |
| `src/scripts/` | Icons, level balancing, and the setup of the native projects |
| `src/tests/` | Vitest suites |

Every push to `main` and every `v*` tag is tested and then published to `ghcr.io/pat-e/treat-time` by [GitHub Actions](../.github/workflows/publish.yml). A `v*` tag also builds the mobile apps and attaches them to a GitHub Release ([workflow](../.github/workflows/mobile-release.yml)).

## API

| Method and path | Purpose |
| --- | --- |
| `GET /api/health`, `GET /healthz` | Server and database status |
| `GET /api/session` | Player and savegame of this device, or the list of players |
| `POST /api/session/select` | Link this device to `{ profileId }` or `{ name, catName?, coat? }` |
| `POST /api/session/unlink` | Forget this device |
| `GET /api/profiles` | List players with a progress summary |
| `POST /api/profiles` | Create a player, or return the existing one with that name |
| `PATCH /api/profiles/:id` | Change name, cat name, or coat |
| `GET /api/profiles/:id/save` | Load a savegame |
| `PUT /api/profiles/:id/save` | Merge a full or partial savegame into the stored one |
| `POST /api/profiles/:id/reset` | Clear all progress and start a new `resetEpoch` |
| `GET /api/admin/profiles` | List players with records and linked devices |
| `DELETE /api/admin/profiles/:id` | Delete a player |
| `POST /api/admin/profiles/:id/reset` | Clear a player's progress |
| `POST /api/admin/profiles/:id/unlink` | Unlink all devices of a player |

Devices identify themselves with the `treat_time_device` cookie or the `X-Device-Token` header. A savegame whose `resetEpoch` is missing or older than the stored one cannot change progress.

The mobile apps call the API from `capacitor://localhost`, `ionic://localhost`, `http://localhost`, or `https://localhost`. Only these origins get CORS headers, without credentials, and they cannot use admin actions.
