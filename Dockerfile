# Multi-stage production Dockerfile for Smart Return Ride Backend (Node.js + TypeScript + Express + WS)
# Build context from repo root: docker build -t smart-return-ride-backend .

FROM node:22-alpine AS builder

WORKDIR /app

# Install build dependencies if native modules are present
RUN apk add --no-cache python3 make g++

COPY backend/package*.json ./
RUN npm ci

COPY backend/tsconfig.json ./
COPY backend/src ./src

# Copy optional sibling modules if imported/bundled by backend
COPY google_maps /google_maps
COPY payment_integration /payment_integration
COPY notification_service /notification_service

RUN npm run build

# Prune devDependencies for minimal runtime image
RUN npm prune --omit=dev

# -----------------------------------------------------------------------------
# Production Stage
# -----------------------------------------------------------------------------
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /google_maps /google_maps
COPY --from=builder /payment_integration /payment_integration
COPY --from=builder /notification_service /notification_service

RUN mkdir -p /app/uploads /app/logs && chown -R appuser:appgroup /app

USER appuser

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/v1/health || exit 1

CMD ["node", "dist/backend/src/server.js"]
