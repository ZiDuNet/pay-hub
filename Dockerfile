# Single-image build: SPA + extension service in one container.
#
# Nginx then only has to proxy one upstream; there is no separate `dist`
# directory to copy around and no version skew between the frontend and API.

# ── Stage 1: build the SPA ────────────────────────────────────────────────
FROM oven/bun:1 AS frontend

WORKDIR /app

COPY package.json bun.lock ./
# 国内镜像源：构建时只打依赖，不影响运行时
RUN printf '%s\n' '[install]' 'registry = "https://registry.npmmirror.com"' > /root/.bunfig.toml
RUN bun install --frozen-lockfile

COPY . .
# Only the SPA matters here; pay-hub-api has its own dependency tree.
RUN bun run build

# ── Stage 2: build the extension service ──────────────────────────────────
FROM oven/bun:1 AS api

WORKDIR /app

COPY pay-hub-api/package.json pay-hub-api/bun.lock ./
# 国内镜像源：构建时只打依赖，不影响运行时
RUN printf '%s\n' '[install]' 'registry = "https://registry.npmmirror.com"' > /root/.bunfig.toml
RUN bun install --frozen-lockfile

COPY pay-hub-api/tsconfig.json ./
COPY pay-hub-api/src ./src
RUN bun run build

# Production dependencies only, so tsx/typescript never reach the image.
FROM oven/bun:1 AS api-deps

WORKDIR /app

COPY pay-hub-api/package.json pay-hub-api/bun.lock ./
# 国内镜像源：构建时只打依赖，不影响运行时
RUN printf '%s\n' '[install]' 'registry = "https://registry.npmmirror.com"' > /root/.bunfig.toml
RUN bun install --frozen-lockfile --production

# ── Stage 3: runtime ──────────────────────────────────────────────────────
# Node (not Bun): the service uses node:sqlite, which Bun does not provide.
FROM node:24-alpine

WORKDIR /app

ENV NODE_ENV=production \
    PORT=13002 \
    DATA_DIR=/data \
    PUBLIC_DIR=/app/public

COPY --from=api-deps /app/node_modules ./node_modules
COPY --from=api /app/package.json ./
COPY --from=api /app/dist ./dist
COPY --from=frontend /app/dist ./public

RUN mkdir -p /data && chown -R node:node /data
VOLUME ["/data"]

USER node
EXPOSE 13002

CMD ["node", "dist/index.js"]