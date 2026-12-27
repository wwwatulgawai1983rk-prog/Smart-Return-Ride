# Smart Return Ride — Complete Production Deployment Blueprint

This document specifies the complete production architecture, server setup, database migration, HTTPS binding, and mobile application compilation steps to deploy **Smart Return Ride** to a permanent production server (VPS or Cloud PaaS).

---

## 🏗️ 1. Architecture Overview

```
                      ┌─────────────────────────────────────────┐
                      │    DNS (e.g., api.smartreturnride.in)   │
                      └────────────────────┬────────────────────┘
                                           │
                                           ▼
                      ┌─────────────────────────────────────────┐
                      │    Nginx Reverse Proxy + Certbot SSL    │
                      │           (Ports 80 / 443)              │
                      └──────────────┬───────────┬──────────────┘
                                     │           │
                     /api/v1 & /ws  │           │  Web Admin SPA (/)
                                     ▼           ▼
                      ┌───────────────────┐ ┌───────────────────┐
                      │ Node.js Express   │ │ React Admin Panel │
                      │ Backend (Port 4000) │ │ (Static Web SPA)  │
                      └─────────┬─────────┘ └───────────────────┘
                                │
                      ┌─────────┴─────────┐
                      │ PostgreSQL 16 +   │
                      │ PostGIS 3.4 DB    │
                      └───────────────────┘
```

---

## 📋 2. Production Server System Requirements

* **Recommended VPS Specifications**: 2 vCPU, 4 GB RAM, 40 GB NVMe SSD (e.g. AWS EC2 t3.medium, DigitalOcean Droplet, Hetzner CPX21).
* **OS**: Ubuntu 22.04 LTS / 24.04 LTS
* **Required Installed Packages**: Docker, Docker Compose, Git, Certbot.

---

## 🚀 3. VPS Deployment Steps (Docker Compose)

### Step 3.1: Clone Repository & Create Environment File
```bash
git clone https://github.com/your-org/smart-return-ride.git
cd smart-return-ride
cp deployment/.env.production.example deployment/.env.production
```

### Step 3.2: Configure Production Environment Variables (`deployment/.env.production`)
Fill in your secrets:
```env
NODE_ENV=production
PORT=4000
POSTGRES_USER=srr_admin
POSTGRES_PASSWORD=SetAStrongRandomPassword123!
POSTGRES_DB=smart_return_ride
REDIS_PASSWORD=SetAStrongRedisPassword123!
JWT_ACCESS_SECRET=GenerateA32ByteSecretForJwtAccessTokens!
JWT_REFRESH_SECRET=GenerateA32ByteSecretForJwtRefreshTokens!
ADMIN_BOOTSTRAP_EMAIL=admin@smartreturnride.in
ADMIN_BOOTSTRAP_PASSWORD=SetAStrongAdminPassword123!
SMS_OTP_WEBHOOK_URL=https://www.fast2sms.com/dev/bulkV2
SMS_OTP_API_KEY=your_production_fast2sms_api_key
CORS_ORIGIN=https://admin.smartreturnride.in
```

### Step 3.3: Launch Services via Docker Compose
```bash
cd deployment
docker compose --env-file .env.production up -d --build
```

### Step 3.4: Obtain SSL Certificates with Certbot
```bash
sudo certbot --nginx -d api.smartreturnride.in -d admin.smartreturnride.in
```

---

## ☁️ 4. Alternative PaaS Deployment (Render / Railway / Fly.io)

If deploying to Render:
1. Log in to [Render Dashboard](https://dashboard.render.com/).
2. Click **New** -> **Blueprint**.
3. Select your repository. Render automatically reads [`render.yaml`](file:///C:/Users/ATUL/Downloads/my-agent-workspace/render.yaml) to create the Web Service & PostgreSQL Database.
4. Populate `SMS_OTP_WEBHOOK_URL` and `SMS_OTP_API_KEY` under Render Environment.

---

## 📱 5. Final Android APK Build for Production Domain

Once your permanent domain (e.g., `https://api.smartreturnride.in`) is active with SSL:

```bash
cd customer_android_app
flutter build apk --release \
  --dart-define=API_BASE_URL=https://api.smartreturnride.in/api/v1 \
  --dart-define=WS_URL=wss://api.smartreturnride.in/ws
```

Your production APK will be available at:
`customer_android_app/build/app/outputs/apk/release/app-release.apk`
