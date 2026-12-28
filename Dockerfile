FROM node:22-bookworm AS web-builder
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/tsconfig.json web/vite.config.ts web/index.html ./
COPY web/public public
COPY web/src src
COPY resources/default-template.md /app/resources/default-template.md
RUN npm run build

# Keep the compiler for better-sqlite3 out of the runtime image.
FROM node:22-bookworm AS dependencies
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package*.json tsconfig.json ./
COPY src src
COPY scripts scripts
COPY migrations migrations
COPY resources resources
COPY --from=web-builder /app/web/dist ./web/dist

ENV NODE_ENV=production NODE_OPTIONS=--max-old-space-size=768 \
    HOST=0.0.0.0 PORT=8787 DB_PATH=/data/qrai.sqlite LOCAL_STORAGE_PATH=/data/files
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then(async r => { if (!r.ok || !(await r.json()).ok) process.exit(1) }).catch(() => process.exit(1))"
CMD ["sh", "-c", "node scripts/run-migrations.js && exec node --import tsx src/server.ts"]
