# RM Instore Planner - Cloud Run Deployment Guide

## Übersicht

Diese Anwendung ist für Google Cloud Run optimiert. Sie besteht aus:
- **Backend**: FastAPI (Python) - REST API
- **Frontend**: React - SPA mit nginx
- **Datenbank**: MongoDB Atlas (extern)

---

## Voraussetzungen

1. **Google Cloud Account** mit aktiviertem Billing
2. **Google Cloud SDK** (gcloud CLI) installiert
3. **MongoDB Atlas Account** (kostenloser Tier reicht für Tests)
4. **Docker** installiert (für lokales Testing)

---

## Schritt 1: MongoDB Atlas Setup

1. Erstellen Sie einen Account auf [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
2. Erstellen Sie einen neuen Cluster (Free Tier M0 reicht)
3. Erstellen Sie einen Database User mit Passwort
4. Fügen Sie `0.0.0.0/0` zu den Network Access IP-Adressen hinzu (für Cloud Run)
5. Kopieren Sie die Connection String: `mongodb+srv://<user>:<password>@cluster.xxxxx.mongodb.net/rm_instore_planner`

---

## Schritt 2: Google Cloud Projekt einrichten

```bash
# Projekt erstellen (oder existierendes nutzen)
gcloud projects create rm-instore-planner --name="RM Instore Planner"

# Projekt aktivieren
gcloud config set project rm-instore-planner

# APIs aktivieren
gcloud services enable cloudbuild.googleapis.com
gcloud services enable run.googleapis.com
gcloud services enable artifactregistry.googleapis.com

# Artifact Registry für Docker Images erstellen
gcloud artifacts repositories create rm-instore \
    --repository-format=docker \
    --location=europe-west1 \
    --description="RM Instore Planner Docker images"
```

---

## Schritt 3: Backend deployen

```bash
# In den backend Ordner wechseln
cd backend

# Image bauen und pushen
gcloud builds submit --tag europe-west1-docker.pkg.dev/rm-instore-planner/rm-instore/backend:latest

# Cloud Run Service deployen
gcloud run deploy rm-instore-backend \
    --image europe-west1-docker.pkg.dev/rm-instore-planner/rm-instore/backend:latest \
    --platform managed \
    --region europe-west1 \
    --allow-unauthenticated \
    --set-env-vars "MONGO_URL=mongodb+srv://user:password@cluster.xxxxx.mongodb.net/rm_instore_planner" \
    --set-env-vars "DB_NAME=rm_instore_planner" \
    --set-env-vars "CORS_ORIGINS=*" \
    --set-env-vars "JWT_SECRET=your-production-secret-key" \
    --set-env-vars "ADMIN_PASSWORD=your-admin-password" \
    --memory 512Mi \
    --cpu 1 \
    --min-instances 0 \
    --max-instances 10
```

**Notieren Sie die Backend-URL**, z.B.: `https://rm-instore-backend-xxxxx-ew.a.run.app`

---

## Schritt 4: Frontend deployen

```bash
# In den frontend Ordner wechseln
cd frontend

# Image bauen mit Backend URL als Build-Argument
gcloud builds submit \
    --tag europe-west1-docker.pkg.dev/rm-instore-planner/rm-instore/frontend:latest \
    --build-arg REACT_APP_BACKEND_URL=https://rm-instore-backend-xxxxx-ew.a.run.app

# Cloud Run Service deployen
gcloud run deploy rm-instore-frontend \
    --image europe-west1-docker.pkg.dev/rm-instore-planner/rm-instore/frontend:latest \
    --platform managed \
    --region europe-west1 \
    --allow-unauthenticated \
    --memory 256Mi \
    --cpu 1 \
    --min-instances 0 \
    --max-instances 5
```

---

## Schritt 5: Custom Domain (Optional)

```bash
# Domain Mapping erstellen
gcloud run domain-mappings create \
    --service rm-instore-frontend \
    --domain instore.yourdomain.com \
    --region europe-west1

# DNS Records gemäß Anleitung konfigurieren
gcloud run domain-mappings describe \
    --domain instore.yourdomain.com \
    --region europe-west1
```

---

## Lokales Testing mit Docker Compose

```bash
# Im Hauptverzeichnis
cd /app

# Alles starten
docker-compose up --build

# Zugriff:
# Frontend: http://localhost:3000
# Backend:  http://localhost:8001
# MongoDB:  localhost:27017
```

---

## Umgebungsvariablen

### Backend
| Variable | Beschreibung | Beispiel |
|----------|--------------|----------|
| `PORT` | Server Port (Cloud Run setzt dies automatisch) | `8080` |
| `MONGO_URL` | MongoDB Connection String | `mongodb+srv://...` |
| `DB_NAME` | Datenbankname | `rm_instore_planner` |
| `JWT_SECRET` | Secret für JWT Tokens | `your-secret-key` |
| `ADMIN_PASSWORD` | Admin Passwort | `secure-password` |
| `CORS_ORIGINS` | Erlaubte CORS Origins | `*` oder `https://yourdomain.com` |

### Frontend
| Variable | Beschreibung | Beispiel |
|----------|--------------|----------|
| `PORT` | nginx Port (Cloud Run setzt dies automatisch) | `8080` |
| `REACT_APP_BACKEND_URL` | Backend API URL (Build-Zeit) | `https://api.yourdomain.com` |

---

## Kosten-Schätzung (Cloud Run)

| Service | Konfiguration | Geschätzte Kosten/Monat |
|---------|---------------|-------------------------|
| Backend | 512MB RAM, 1 vCPU, min 0 | ~$5-15 (je nach Traffic) |
| Frontend | 256MB RAM, 1 vCPU, min 0 | ~$2-5 (je nach Traffic) |
| MongoDB Atlas | M0 Free Tier | $0 |
| **Gesamt** | | **~$7-20/Monat** |

*Bei geringem Traffic (< 1000 Requests/Tag) kann es kostenlos sein durch Cloud Run Free Tier.*

---

## Troubleshooting

### Backend startet nicht
```bash
# Logs anzeigen
gcloud run services logs read rm-instore-backend --region europe-west1

# Häufige Ursachen:
# - MONGO_URL falsch
# - Fehlende Umgebungsvariablen
```

### Frontend zeigt "API Error"
- Prüfen Sie ob Backend-URL korrekt ist
- Prüfen Sie CORS-Einstellungen
- Prüfen Sie Netzwerk-Tab im Browser für Details

### MongoDB Connection Failed
- IP `0.0.0.0/0` in Atlas Network Access hinzugefügt?
- User/Passwort korrekt?
- Connection String Format korrekt?

---

## Wichtige Befehle

```bash
# Services auflisten
gcloud run services list --region europe-west1

# Service-Details anzeigen
gcloud run services describe rm-instore-backend --region europe-west1

# Neues Deployment (nach Code-Änderungen)
gcloud builds submit --tag europe-west1-docker.pkg.dev/rm-instore-planner/rm-instore/backend:latest
gcloud run deploy rm-instore-backend --image europe-west1-docker.pkg.dev/rm-instore-planner/rm-instore/backend:latest --region europe-west1

# Service löschen
gcloud run services delete rm-instore-backend --region europe-west1
```
