# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:24-bookworm-slim
FROM ${NODE_IMAGE} AS base
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependencies
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

FROM base AS builder
ARG NODE_BUILD_MEMORY_MB=768
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
# These are deliberately unusable, non-secret build placeholders for Prisma and
# route collection. Real credentials are runtime-only; reminders stay disabled.
# No database migration, seed, cron route, or email is executed during the build.
RUN NODE_OPTIONS="--max-old-space-size=${NODE_BUILD_MEMORY_MB}" \
    DATABASE_URL='postgresql://build:build@127.0.0.1:5432/build?schema=public' \
    DIRECT_URL='postgresql://build:build@127.0.0.1:5432/build?schema=public' \
    JWT_SECRET='build-only-not-a-production-secret' \
    REMINDERS_ENABLED=false \
    npm run build

FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs --no-create-home nextjs
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# Prisma 5 uses a native engine. Keep the generated client and engine together,
# from the same Debian/OpenSSL base, regardless of Next's tracing heuristics.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --chown=nextjs:nodejs deploy/docker-entrypoint.cjs ./docker-entrypoint.cjs
RUN mkdir -p .next/cache && chown nextjs:nodejs .next/cache
USER nextjs
EXPOSE 3000
ENTRYPOINT ["node", "docker-entrypoint.cjs"]
