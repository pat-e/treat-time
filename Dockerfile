# syntax=docker/dockerfile:1

# The compiled app is plain JavaScript, so it is built once on the native platform of the builder.
FROM --platform=$BUILDPLATFORM node:20-alpine AS build
WORKDIR /src
COPY src/package.json src/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY src/ ./
RUN npm run build

# Production dependencies, including the native better-sqlite3 module for the target platform.
FROM node:20-alpine AS deps
WORKDIR /app
# Toolchain for the case that better-sqlite3 has no prebuilt binary for the platform.
RUN apk add --no-cache python3 make g++
COPY src/package.json src/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
  && node -e "new (require('better-sqlite3'))(':memory:').close()"

FROM node:20-alpine
RUN apk add --no-cache su-exec tini tzdata
WORKDIR /app
COPY LICENSE src/package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /src/dist ./dist
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data PUID=1000 PGID=1000 UMASK=002 TZ=UTC
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -qO /dev/null "http://127.0.0.1:${PORT:-8080}/api/health" || exit 1
ENTRYPOINT ["/sbin/tini", "--", "/usr/local/bin/docker-entrypoint.sh"]
