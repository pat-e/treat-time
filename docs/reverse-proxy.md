# Reverse Proxy & Home Screen

The game also runs over plain `http://` on your LAN. HTTPS is needed for one thing: browsers only allow the offline copy of the app on secure addresses.

## Nginx Proxy Manager (NPM)

Use a dedicated hostname, such as `treats.example.com`. Subpaths are not supported.

1. Add a **Proxy Host** with scheme `http`, the IP address of your Docker host, and port `8080` (or `http://treat-time:8080` if both containers share a Docker network).
2. Leave **Cache Assets** **OFF**. The app sets its own cache headers.
3. Under **SSL**, request or select a Let's Encrypt certificate and enable **Force SSL**.

No custom configuration is needed. NPM sends `X-Forwarded-Proto`, and the server then marks its device cookie `Secure`.

If your domain is reachable from the internet, add an **Access List**: players have no passwords (see [Household identity](configuration.md#household-identity)). To protect only the admin panel, set `ADMIN_PASSWORD`.

## Plain nginx

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## Add to Home Screen

### iPhone & iPad (Safari)

1. Open your Treat Time address in **Safari** (not inside another app's built-in browser).
2. Tap the **Share** button (the square with an upward arrow — bottom toolbar on iPhone, top-right next to the address bar on iPad; on newer iOS layouts, tap **`•••`** first if the Share icon is hidden).
3. **Scroll down** the Share menu, tap **Add to Home Screen**, and then tap **Add** in the top-right corner.
4. Launch **Treat Time** from the new Home Screen icon and tap your name.

iOS keeps Safari tabs and Home Screen apps in separate storage, so the installed icon may ask "Who's playing?" once even if Safari already remembered you. Your progress is synced right back as soon as you tap your name.

### Android (Chrome / Edge / Firefox / Samsung Internet)

1. Open your Treat Time address in your mobile browser.
2. Open the browser menu (**`⋮`** or **Settings**) and tap **Install app** / **Add to Home screen** (or **Install and create shortcut → Install**, depending on the browser).
3. Launch **Treat Time** from your Home Screen or app drawer.

**Swipes near the edge of the screen:** Android goes back when you swipe in from the left or right edge. Two things keep this from ending your game:

- **Settings → Edge-swipe safety margin** adds space on both sides of the board. It is on by default on Android, off everywhere else, and saved per device.
- During a puzzle, Back is ignored and a short message appears. Use the **←** button to leave. On the campaign map, Back leads to the home screen.

Swiping up from the bottom works as usual.

Choose the final address (such as your HTTPS domain) before you install: an icon added from `http://<your-server-ip>:8080` stays on that address.

## Health check

`GET /api/health` and its alias `GET /healthz` never require a password. They return `200 OK` while the database works and `503` otherwise. The Docker image uses the same check.
