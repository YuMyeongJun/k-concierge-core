# syntax=docker/dockerfile:1
FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 DATABASE_URL="file:./build.db"
RUN npm run build

FROM node:22-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 DATABASE_URL="file:/data/kconcierge.db"
COPY --from=build /app ./
RUN rm -f build.db .env && mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME /data
EXPOSE 3000
# Applies pending migrations, then starts the server.
CMD ["sh", "-c", "npm run db:deploy && npm run start"]
