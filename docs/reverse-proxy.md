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

## Add to Home Screen (iPhone & iPad)

1. Open your Treat Time address in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Start the game from its new icon and tap your name.

iOS may keep Safari and the Home Screen app apart, so the app can ask "Who's playing?" once more even if Safari already knew you. Your progress is there as soon as you tap your name.

Choose the final address before you install: an icon added from `http://<your-server-ip>:8080` stays on that address.

## Health check

`GET /api/health` and its alias `GET /healthz` never require a password. They return `200 OK` while the database works and `503` otherwise. The Docker image uses the same check.
