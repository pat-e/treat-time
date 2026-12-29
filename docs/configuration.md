# Configuration

Every option has a sensible default, so `docker compose up -d` works even without a `.env` file. To customize your instance, copy [.env.example](../.env.example) to `.env` next to [docker-compose.yml](../docker-compose.yml), edit what you need, and run `docker compose up -d` again.

In `.env`, wrap values containing `$`, `#`, or spaces in single quotes.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | Port on your server. With Compose this changes the host side only; the container keeps listening on `8080`. |
| `ADMIN_USER` | `admin` | Username for HTTP Basic auth on `/admin` when `ADMIN_PASSWORD` is set. |
| `ADMIN_PASSWORD` | empty | Password for `/admin`. Leave empty so anyone on your home network can open it. |
| `PUID` / `PGID` | `1000` / `1000` | Linux UID and GID that own the files inside `/data`. Run `id` on your host to check yours. |
| `UMASK` | `002` | Permission mask for newly created files. |
| `TZ` | `UTC` | Container timezone (for example, `Europe/Berlin`). Dates on `/admin` always use the timezone of your browser. |

For standalone `docker run` or running from source, you can also set `HOST` (default `0.0.0.0`) and `DATA_DIR` (default `/data` in the image, `./data` from source). `PORT` is then the port the server itself listens on.

## Persistent data (`./data`)

All state lives in a single volume mounted at `/data`:

| Path | Contents |
| --- | --- |
| `./data/treat-time.db` | SQLite database with players, savegames, and linked devices. |
| `./data/treat-time.db-wal`, `-shm` | Recent changes that SQLite has not merged yet. They belong to the database. |

To back up, stop the container and copy the whole folder:

```sh
docker compose stop
cp -a data data-backup
docker compose start
```

## Household identity

There are no accounts and no passwords. The first visit on a device asks who is playing: tap your name, or add a new player. From then on the device is recognized, also after a reboot.

- **How devices are remembered.** Each device gets a random token, kept in a one-year `HttpOnly` cookie that is renewed on every visit. A second copy in the browser's local storage takes over if the cookie is lost.
- **Names are unique.** Upper and lower case do not matter: entering `anna` when Anna already plays continues that game instead of creating a second player.
- **Always in sync.** Wins and endless moves are saved right away, and the latest state is fetched whenever you return to the app. Savegames are merged, so best scores, stars, and unlocked levels never go down. For the Zen board, the latest move wins.
- **Offline.** Progress is kept on the device and sent once the server is reachable again.
- **Switch Player** (in Settings) unlinks only the device in your hand.

> **Keep it on your home network.** Anyone who can open the page can pick any player. `ADMIN_PASSWORD` protects `/admin` only. If you publish the game on the internet, put an access list in front of it.

### Reset My Progress

**Settings → Danger Zone** clears campaign levels, stars, endless records, and the saved Zen board after two confirmations. Name and cat stay. Every reset is numbered, so another device that still holds the old progress adopts the fresh start instead of bringing it back, even if it was offline at the time.

## Household admin (`/admin`)

The panel is not linked anywhere in the game. Open `http://<your-server-ip>:8080/admin` directly.

![Household admin panel](admin.webp)

It shows level, stars, endless records, linked devices, and the last activity of each player. All actions ask for confirmation:

| Action | Effect |
| --- | --- |
| **Unlink Devices** | The player's devices ask "Who's playing?" on the next visit. No progress is lost. |
| **Reset Progress** | Same as *Reset My Progress* in the game. |
| **Delete Account** | Removes the player, the savegame, and all linked devices for good. |
