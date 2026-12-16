FROM node:22-alpine

WORKDIR /app
# Retry transient npm registry failures (seen in CI as "npm error network").
ENV npm_config_fetch_retries=5 \
    npm_config_fetch_retry_mintimeout=20000 \
    npm_config_fetch_retry_maxtimeout=120000
COPY package*.json ./
RUN npm ci --include=optional
RUN npm install --no-save @rollup/rollup-linux-x64-musl@4.68.3
COPY . .
RUN npm run build

EXPOSE 5173
CMD ["npm", "run", "dev"]

