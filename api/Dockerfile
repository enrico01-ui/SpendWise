FROM node:22-alpine

WORKDIR /app
# Retry transient npm registry failures (seen in CI as "npm error network").
ENV npm_config_fetch_retries=5 \
    npm_config_fetch_retry_mintimeout=20000 \
    npm_config_fetch_retry_maxtimeout=120000
COPY package*.json ./
RUN npm ci --include=optional
COPY tsconfig.json tsconfig.build.json vitest.config.ts ./
COPY prisma ./prisma
COPY src ./src
RUN npx prisma generate && npm run build

