# Build from the repo root: docker build -f apps/api/Dockerfile .
FROM node:24-bookworm-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH PUPPETEER_CACHE_DIR=/app/.cache/puppeteer
RUN npm install -g pnpm@9.12.0
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter "@otto/api..." \
 && pnpm --filter @otto/domain build \
 && pnpm --filter @otto/api build \
 && pnpm --filter @otto/api deploy --prod /out \
 && cp -r /app/.cache /out/.cache \
 && cp -r /app/apps/api/drizzle /out/drizzle

FROM node:24-bookworm-slim
# Chromium needs these to render PDFs.
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates fonts-noto-core libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 libpango-1.0-0 libcairo2 \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PUPPETEER_CACHE_DIR=/app/.cache/puppeteer
WORKDIR /app
COPY --from=build /out /app
EXPOSE 4000
CMD ["sh", "-c", "node dist/db/migrate.js && node dist/main.js"]
