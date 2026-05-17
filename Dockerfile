# ---- build stage: compile orchestrator + dashboard ----
FROM node:22-slim AS build
WORKDIR /app

# Install dependencies against the lockfile (cached unless manifests change).
COPY package.json package-lock.json tsconfig.base.json ./
COPY orchestrator/package.json orchestrator/
COPY dashboard/package.json dashboard/
RUN npm ci

# Build both workspaces.
COPY orchestrator orchestrator
COPY dashboard dashboard
RUN npm run build

# ---- runtime stage: orchestrator serving the built dashboard ----
FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Production dependencies only.
COPY package.json package-lock.json ./
COPY orchestrator/package.json orchestrator/
COPY dashboard/package.json dashboard/
RUN npm ci --omit=dev

# Compiled artifacts.
COPY --from=build /app/orchestrator/dist orchestrator/dist
COPY --from=build /app/dashboard/dist dashboard/dist

# Seed snapshot — loaded only when the data volume has no state yet, so a fresh
# `docker compose up` shows a populated dashboard.
COPY orchestrator/seed-state.json ./

EXPOSE 8787
CMD ["node", "orchestrator/dist/index.js"]
