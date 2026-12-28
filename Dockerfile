# Multi-stage production Dockerfile for Smart Return Ride Monorepo (Backend + Sibling Modules)
FROM node:22-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy entire repository root into /app so tsconfig.json rootDir ".." resolves correctly
COPY . .

# Build backend
WORKDIR /app/backend
RUN npm ci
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

COPY --from=builder /app/backend/package*.json ./
COPY --from=builder /app/backend/node_modules ./node_modules
COPY --from=builder /app/backend/dist ./dist
COPY --from=builder /app/google_maps ./google_maps
COPY --from=builder /app/payment_integration ./payment_integration
COPY --from=builder /app/notification_service ./notification_service

RUN mkdir -p /app/uploads /app/logs && chown -R appuser:appgroup /app

USER appuser

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/v1/health || exit 1

CMD ["node", "dist/backend/src/server.js"]
