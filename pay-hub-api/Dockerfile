# Stage 1 — build. Bun matches the repo's package manager and its lockfile.
FROM oven/bun:1-alpine AS build

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src
RUN bun run build

# Stage 2 — production dependencies only (no tsx/typescript in the image).
FROM oven/bun:1-alpine AS prod-deps

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# Stage 3 — runtime. Node (not Bun) because the service uses node:sqlite.
FROM node:24-alpine

WORKDIR /app

ENV NODE_ENV=production \
    PORT=13002 \
    DATA_DIR=/data

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/dist ./dist

RUN mkdir -p /data && chown -R node:node /data
VOLUME ["/data"]

USER node
EXPOSE 13002

CMD ["node", "dist/index.js"]
