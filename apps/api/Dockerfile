# Build from the repo root: docker build -f apps/api/Dockerfile .
FROM node:24-bookworm-slim AS build
# PDFs use the system Chromium from the runtime image, so Puppeteer skips its own download.
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH PUPPETEER_SKIP_DOWNLOAD=true
RUN npm install -g pnpm@9.12.0
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter "@otto/api..." \
 && pnpm --filter @otto/domain build \
 && pnpm --filter @otto/api build \
 && pnpm --filter @otto/api deploy --prod /out \
 && cp -r /app/apps/api/drizzle /out/drizzle

FROM node:24-bookworm-slim
# Debian's Chromium renders the PDFs (works on amd64 and arm64). Noto covers Malayalam, Bengali,
# Hindi and Tamil text on the papers.
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates chromium fonts-noto-core \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium PUPPETEER_SKIP_DOWNLOAD=true
WORKDIR /app
COPY --from=build /out /app
EXPOSE 4000
CMD ["sh", "-c", "node dist/db/migrate.js && node dist/main.js"]
