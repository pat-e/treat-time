# Treat Time

A self-hosted, ad-free, connect-style match-3 cat puzzle game built as a mobile-friendly Progressive Web App (PWA) for Docker.

> **Status:** Initial repository setup — architecture and game design are being finalized before implementation.

## Concept & Goals

- **100% Ad-Free & Relaxing:** No forced commercials, no lives/energy timers, and no microtransactions.
- **Connect-Style Match-3 Gameplay:** Swipe to link 3 or more adjacent matching treats (horizontally, vertically, or diagonally) with backtracking, cascading gravity, special boosters/loops, blockers, and villain encounters.
- **Two Game Modes:**
  - **Campaign Map:** Handcrafted levels that gradually introduce mechanics, obstacles, boosters, and villain stages, followed by endless seeded progression so levels never run out.
  - **Endless / Free Play Mode:** Stress-free endless play for high scores and casual sessions.
- **Hand-Drawn Cat Comic Charm:** Original black-and-white ink + warm pastel comic aesthetic with expressive cat reactions and tactile sound/animation feedback.
- **iPhone & Mobile PWA Ready:** Designed to be served behind your reverse proxy (e.g., Nginx Proxy Manager with Let's Encrypt HTTPS) and added to the home screen for a full-screen, app-like touch experience.
- **Simple LAN Savegames:** Lightweight profile picker backed by a server-side **SQLite** database on a persistent Docker volume—no complex auth required for home network play.
- **One-Command Docker Updates:** Automated GitHub Actions builds published to GitHub Container Registry (`ghcr.io/pat-e/treat-time`) so updating is just `docker compose pull && docker compose up -d`.

## Planned Deployment

Once built, running Treat Time on your home Docker server will look like:

```yaml
services:
  treat-time:
    image: ghcr.io/pat-e/treat-time:latest
    restart: unless-stopped
    ports:
      - "8080:8080"
    volumes:
      - treat-time-data:/data

volumes:
  treat-time-data:
```
