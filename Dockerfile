# Hearby: one container serves the landing page (/), the web app (/app/), the API (/v1) and the WebSocket (/rt).
# Build:  docker build -t hearby .            (or: docker compose up --build)
# Sub-path build for a reverse proxy, e.g. https://example.com/hearby/:  --build-arg HEARBY_BASE_PATH=/hearby

FROM node:22-bookworm-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY apps/app/package.json apps/app/
COPY apps/server/package.json apps/server/
COPY packages/shared/package.json packages/shared/
RUN npm ci --no-audit --no-fund
COPY . .
ARG HEARBY_BASE_PATH=""
ENV HEARBY_BASE_PATH=${HEARBY_BASE_PATH}
RUN npm run build

# Runtime: only the server, the shared package and their production dependencies.
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=47100 PGLITE_DIR=/data/pglite
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY packages/shared/package.json packages/shared/
RUN npm ci --omit=dev --no-audit --no-fund -w @hearby/server -w @hearby/shared && npm cache clean --force
COPY --from=build /src/packages/shared/dist packages/shared/dist
COPY --from=build /src/apps/server/dist apps/server/dist
COPY --from=build /src/apps/server/src/migrations apps/server/src/migrations
COPY --from=build /src/apps/server/public apps/server/public
COPY apps/server/register.js apps/server/
COPY docker/entrypoint.sh /usr/local/bin/hearby-entrypoint
RUN chmod +x /usr/local/bin/hearby-entrypoint && mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 47100
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||47100)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["hearby-entrypoint"]
