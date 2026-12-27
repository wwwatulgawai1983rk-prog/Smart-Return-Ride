# Smart Return Ride — Cloud Deployment Guide

This guide covers deploying **Smart Return Ride** (Node.js/TypeScript Backend + WebSocket server, React Admin C Panel, PostgreSQL + PostGIS, and Redis) across Docker/VPS, **Railway**, **Render**, **AWS**, and **GCP Cloud Run**.

---

## 1. Prerequisites & Managed Services Matrix

| Component | Recommended Managed Service (AWS / GCP / PaaS) | Notes |
|---|---|---|
| **PostgreSQL 16 + PostGIS 3.4** | AWS RDS PostgreSQL (PostGIS enabled), GCP Cloud SQL PostgreSQL, Supabase, Neon, or Railway Postgres | Must run `CREATE EXTENSION IF NOT EXISTS postgis;` and apply `database/migrations/001_init_schema.sql` |
| **Redis 7** | Upstash Redis, AWS ElastiCache, GCP Memorystore, or Railway Redis | Used for OTP rate-limiting, WebSocket pub/sub, and short-lived seat locks |
| **Backend API + WS** | GCP Cloud Run, AWS ECS Fargate, Railway, Render Web Service, or Docker Compose VPS | Requires sticky/long-lived HTTP/1.1 Upgrade support for `/ws` |
| **Admin C Panel** | Cloudflare Pages, Vercel, Netlify, S3+CloudFront, or Nginx Docker container | Static SPA built with `VITE_API_BASE_URL` and `VITE_WS_URL` |
| **Object Storage (KYC & Goods Photos)** | AWS S3 / Cloudflare R2 / GCS | Replace local `/app/uploads` volume in multi-instance setups |

---

## 2. Single-VM / VPS Production Deployment (Docker Compose + Let's Encrypt)

1. Provision an Ubuntu 24.04 LTS VM (minimum 2 vCPU, 4 GB RAM) with ports **80** and **443** open.
2. Point DNS `A` records for `admin.yourdomain.com` and `api.yourdomain.com` to the VM's public IP.
3. Configure environment variables:
   ```bash
   cp deployment/.env.production.example deployment/.env
   # Edit deployment/.env with strong generated secrets:
   # openssl rand -hex 32
   ```
4. Replace `admin.yourdomain.com` in `deployment/nginx/conf.d/admin.yourdomain.com.conf` with your actual domain.
5. Obtain initial TLS certificates using Certbot standalone before starting Nginx:
   ```bash
   sudo certbot certonly --standalone -d admin.yourdomain.com -d api.yourdomain.com
   ```
6. Start the full stack:
   ```bash
   cd deployment
   docker compose --env-file .env up -d --build
   ```
7. Verify health:
   ```bash
   curl -fsS https://admin.yourdomain.com/api/v1/health
   ```
8. Schedule automated certificate renewal + daily DB backups via `cron`:
   ```cron
   0 2 * * * /opt/smart-return-ride/deployment/scripts/backup-db.sh >> /var/log/srr-backup.log 2>&1
   15 3 * * * certbot renew --quiet && docker exec srr-nginx nginx -s reload
   ```

---

## 3. Railway Deployment

1. Create a Railway Project and add **PostgreSQL** (enable PostGIS via `CREATE EXTENSION postgis;`) and **Redis**.
2. Add **Backend Service**:
   - Root directory: `/` (use Dockerfile path `deployment/Dockerfile.backend`).
   - Set environment variables: `NODE_ENV=production`, `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `REDIS_URL=${{Redis.REDIS_URL}}`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_MAPS_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `CORS_ORIGIN`.
   - Healthcheck path: `/api/v1/health`.
3. Add **Admin Panel Service**:
   - Dockerfile path: `deployment/Dockerfile.admin`.
   - Build args: `VITE_API_BASE_URL=https://<backend-domain>/api/v1`, `VITE_WS_URL=wss://<backend-domain>/ws`.
4. Run SQL migrations against Railway Postgres:
   ```bash
   psql "$DATABASE_URL" -f database/migrations/001_init_schema.sql
   psql "$DATABASE_URL" -f database/migrations/002_seed_data.sql
   ```

---

## 4. Render Deployment

1. Provision **Render PostgreSQL** (16+) and **Render Key Value / Redis**.
2. Create a **Web Service** (`Docker` runtime, Dockerfile `deployment/Dockerfile.backend`, Docker build context `.`).
   - Render natively supports WebSockets on Web Services.
   - Set `PORT=4000` and all production secrets in Render Environment Groups.
3. Create a **Static Site** for `admin_panel/`:
   - Root Directory: `admin_panel`
   - Build Command: `npm ci && npm run build`
   - Publish Directory: `dist`
   - Add Rewrite Rule: `/*` -> `/index.html` (for React Router SPA paths).

---

## 5. AWS Deployment (ECS Fargate + RDS PostGIS + CloudFront)

1. **Database**: Launch Amazon RDS for PostgreSQL 16 in private subnets. Connect via bastion/VPN and run:
   ```sql
   CREATE EXTENSION IF NOT EXISTS postgis;
   CREATE EXTENSION IF NOT EXISTS pgcrypto;
   ```
   Apply `database/migrations/001_init_schema.sql`.
2. **Cache**: Launch Amazon ElastiCache for Redis in private subnets.
3. **Backend Container**:
   - Build & push `deployment/Dockerfile.backend` to Amazon ECR.
   - Run on **ECS Fargate** behind an **Application Load Balancer (ALB)** with sticky sessions disabled or session-less WS, HTTPS listener on 443 (ACM certificate), idle timeout `3600` seconds for `/ws` WebSocket stability.
4. **Admin Panel**:
   - Build `admin_panel/` with `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1` and `VITE_WS_URL=wss://api.yourdomain.com/ws`.
   - Sync `admin_panel/dist/` to a private S3 bucket fronted by **CloudFront** (with custom error response `403/404 -> /index.html` HTTP 200).
5. **Secrets**: Store JWT, Razorpay, and Google Maps keys in **AWS Secrets Manager** and inject into ECS Task Definition.

---

## 6. GCP Cloud Run + Cloud SQL (PostGIS)

1. **Cloud SQL**:
   ```bash
   gcloud sql instances create srr-postgres \
     --database-version=POSTGRES_16 \
     --tier=db-custom-2-7680 \
     --region=asia-south1
   gcloud sql databases create smart_return_ride --instance=srr-postgres
   ```
   Connect and enable `postgis`, then apply `001_init_schema.sql`.
2. **Build & Push Backend**:
   ```bash
   gcloud builds submit --tag asia-south1-docker.pkg.dev/PROJECT_ID/srr/backend:latest -f deployment/Dockerfile.backend .
   ```
3. **Deploy to Cloud Run** (with WebSocket support & session affinity):
   ```bash
   gcloud run deploy srr-backend \
     --image asia-south1-docker.pkg.dev/PROJECT_ID/srr/backend:latest \
     --region asia-south1 \
     --platform managed \
     --port 4000 \
     --timeout 3600 \
     --session-affinity \
     --add-cloudsql-instances PROJECT_ID:asia-south1:srr-postgres \
     --set-env-vars NODE_ENV=production \
     --set-secrets JWT_ACCESS_SECRET=srr-jwt-access:latest,RAZORPAY_KEY_SECRET=srr-rzp-secret:latest
   ```
   > **Note**: Cloud Run supports WebSockets natively up to 60 minutes (`--timeout 3600`). For always-on driver GPS streams across horizontal instances, back WebSocket broadcasts with **Memorystore for Redis**.
4. **Admin Panel**: Deploy `deployment/Dockerfile.admin` to Cloud Run or host `admin_panel/dist` on Firebase Hosting / Cloud Storage + Cloud CDN.

---

## 7. Production Security Checklist

- [ ] `NODE_ENV=production` is set (disables dev OTP echo and payment simulation).
- [ ] `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are >= 64 random chars.
- [ ] Google Maps server key (`GOOGLE_MAPS_API_KEY`) is IP-restricted; Android keys are SHA-1 + package-restricted; Admin JS key is HTTP-referrer-restricted to `https://admin.yourdomain.com/*`.
- [ ] Razorpay webhook endpoint (`/api/v1/payments/webhook`) uses HTTPS and verifies `X-Razorpay-Signature` HMAC-SHA256.
- [ ] Automated daily encrypted backups verified with test restore (`deployment/scripts/restore-db.sh`).
