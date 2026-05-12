# MMS Store Activator - PRD (RM Instore Planner)

## Last Updated: May 12, 2026

## Session Summary (May 12, 2026) - New Features

### ✅ Feature 1: Bulk Geocoder Integration (FERTIG)
- **Ort:** Stores-Seite, aufklappbare Sektion via "Geocoder" Button
- **Funktion:** 
  - Excel-Upload (.xlsx/.xls) mit Adressen
  - Konvertierung zu Koordinaten (Lat/Lng) via Nominatim (OpenStreetMap)
  - Rate-Limit: 1 Anfrage/Sekunde (wie externes Tool)
  - Fortschrittsanzeige + Fehlerübersicht
  - Download der Ergebnisse als Excel
- **Dateien:** `/app/frontend/src/components/BulkGeocoder.js` (neu)

### ✅ Feature 2: CSV Import mit Exkludieren-Modus (FERTIG)
- **Ort:** Stores-Seite UND Campaign Builder (Line Item Dialog)
- **Funktion:**
  - Beim CSV-Upload erscheint Modus-Auswahl-Dialog:
    - **Selektieren** (grün): Stores aus Datei werden ausgewählt
    - **Exkludieren** (rot): Stores aus Datei werden ABgewählt
  - Bei Exkludieren: Falls keine Stores ausgewählt, werden erst alle gefilterten Stores ausgewählt, dann die aus der Datei entfernt
- **Dateien geändert:** 
  - `/app/frontend/src/pages/StoresPage.js`
  - `/app/frontend/src/pages/CampaignBuilderPage.js`

---

## Session Summary (April 23, 2026) - Cloud Run Deployment Setup

### ✅ Google Cloud Run Deployment (FERTIG)
Die Anwendung ist jetzt Cloud Run-ready mit folgenden Dateien:

| Datei | Beschreibung |
|-------|--------------|
| `/app/backend/Dockerfile` | FastAPI + gunicorn für Production |
| `/app/frontend/Dockerfile` | Multi-stage Build (Node → nginx) |
| `/app/frontend/nginx.conf` | Optimierte nginx Config mit SPA Support |
| `/app/docker-compose.yml` | Lokales Testing mit MongoDB |
| `/app/cloudbuild.yaml` | CI/CD Pipeline für automatisches Deployment |
| `/app/CLOUD_RUN_DEPLOYMENT.md` | Ausführliche Deployment-Anleitung |
| `/app/backend/.dockerignore` | Optimierter Build-Context |
| `/app/frontend/.dockerignore` | Optimierter Build-Context |

### Änderungen am Code:
- `/app/backend/server.py`: Port jetzt via `PORT` Umgebungsvariable (Cloud Run kompatibel)

### Wichtig:
- **Emergent Deployment funktioniert weiterhin** - Änderungen sind abwärtskompatibel
- **MongoDB Atlas erforderlich** für Cloud Run (externe Datenbank)

---

## Session Summary (April 23, 2026) - Network Renaming Feature

### ✅ Netz-Umbenennung (Feature - FERTIG)
- **Funktion:** Netzwerke können im Admin Panel umbenannt werden
- **Auswirkung:** 
  - Der neue Name wird automatisch auf alle zugehörigen Stores übertragen
  - Der neue Name erscheint sofort in der Kampagnenplanung (Line Item Netz-Filter)
- **Backend:** Neue Route `PUT /api/admin/networks/{network_name}` in `/app/backend/routes/admin.py`
- **Frontend:** Inline-Edit-Modus in der Netzwerk-Liste (`AdminPage.js`)

### Dateien geändert:
- `/app/backend/routes/admin.py` - NetworkUpdate Model + PUT Route
- `/app/frontend/src/services/api.js` - renameNetwork Funktion
- `/app/frontend/src/pages/AdminPage.js` - Edit-Button und Inline-Edit-Form

---

## Session Summary (April 22, 2026) - Pricing/CPM Fixes

### ✅ Kampagnen-Level CPM Display (P0 - FERTIG)
- **Problem:** CPM wurde nur auf Line-Item-Ebene angezeigt, nicht auf Kampagnen-Ebene
- **Lösung:** Gewichteter Durchschnitts-CPM für die gesamte Kampagne implementiert
  - Formel: `Kampagnen-CPM = Brutto Media / (Impressions / 1000)`
  - Neue UI-Box in der Zusammenfassung: "⌀ CPM KAMPAGNE" mit rotem Highlight
  - Zeigt nur an wenn Impressions > 0

### ✅ Falsche Zuschlagsberechnung behoben (P0 - FERTIG)
- **Problem:** Bei Standard-Auswahl (alle 7 Tage, alle Stunden) wurde fälschlicherweise ein Zeit-Zuschlag angezeigt
- **Lösung:** `getDynamicCPM()` Funktion korrigiert - prüft nun korrekt gegen die verfügbaren Öffnungszeiten des Landes
- Zeit-Zuschlag wird NUR angewendet wenn tatsächlich weniger Tage/Stunden als verfügbar ausgewählt sind

### Dateien geändert:
- `/app/frontend/src/pages/CampaignBuilderPage.js` - Zeile ~803 (campaignAverageCPM), Zeile ~1109 (CPM Display)

---

## Session Summary (April 20, 2026) - Backend Refactoring

### ✅ Server.py Refactoring (P0 - FERTIG)
- **Vorher:** Monolithische `server.py` mit **3837 Zeilen**
- **Nachher:** Modulare Struktur mit **121 Zeilen** in `server.py`

#### Neue Architektur:
```
/app/backend/
├── server.py          (121 Zeilen - nur App-Init + Router)
├── core/
│   ├── config.py      (30 Zeilen - Settings)
│   ├── database.py    (8 Zeilen - MongoDB connection)
│   └── auth.py        (57 Zeilen - JWT Auth)
├── models/
│   └── base.py        (400 Zeilen - alle Pydantic Models)
├── services/
│   ├── pricing.py     (486 Zeilen - CPM/Playout Berechnung)
│   └── poi.py         (95 Zeilen - Haversine/POI Filter)
├── routes/
│   ├── auth.py        (158 Zeilen)
│   ├── campaigns.py   (176 Zeilen)
│   ├── line_items.py  (253 Zeilen)
│   ├── admin.py       (407 Zeilen)
│   ├── forecast.py    (368 Zeilen)
│   ├── exports.py     (243 Zeilen)
│   ├── imports.py     (209 Zeilen)
│   ├── stores.py      (135 Zeilen)
│   ├── screen_packages.py (97 Zeilen)
│   ├── countries.py   (66 Zeilen)
│   ├── customers.py   (34 Zeilen)
│   ├── networks.py    (39 Zeilen)
│   ├── cpm.py         (81 Zeilen)
│   ├── currencies.py  (78 Zeilen)
│   ├── surcharges.py  (43 Zeilen)
│   ├── seasons.py     (35 Zeilen)
│   ├── loops.py       (31 Zeilen)
│   ├── pricing.py     (30 Zeilen)
│   ├── salesforce.py  (65 Zeilen)
│   └── stats.py       (72 Zeilen)
```

#### Vorteile:
- **Wartbarkeit:** Jedes Modul ist unabhängig und leicht zu verstehen
- **Skalierbarkeit:** Neue Features können als eigene Module hinzugefügt werden
- **Testing:** Einzelne Module können isoliert getestet werden
- **Context Window:** Keine Probleme mehr mit zu großen Dateien

---

## Session Summary (April 15, 2026) - POI Umkreissuche Feature

### ✅ POI (Point of Interest) Radius-Filter (FERTIG)
- **Backend Endpoint**: `POST /api/stores/filter-by-poi`
  - Haversine-Formel zur Distanzberechnung
  - Parameter: `pois` (Array mit Name, Lat, Lng), `radius_km` (1-50), optional `country_id`
  - Response: gefilterte Stores + Distanz-Info pro Store
- **StoresPage Integration**:
  - "POI Radius Search" Button im Header
  - POI-Panel mit CSV-Upload, Radius-Slider, Filter-Button
  - Gefilterte Stores werden automatisch ausgewählt
- **CampaignBuilderPage Integration**:
  - "POI Radius Search" Button in STORE-AUSWAHL Sektion des Line Item Dialogs
  - Gleiche POI-Panel Funktionalität wie auf StoresPage
- **i18n**: Alle 8 Sprachen mit 20 POI-Übersetzungsschlüsseln
- **Testing**: 100% Backend (12/12 Tests), 100% Frontend verifiziert

---

## Session Summary (April 15, 2026) - 13-Punkte Feedback Liste KOMPLETT

### ✅ Punkt 11 - Rollenverwaltung (FERTIG)
- 3 Rollen: `read`, `readwrite`, `admin`
- Admin-Tab nur für Admin-Rolle sichtbar
- Rollenverwaltung im Admin Panel → Benutzer Tab
- `oestereich@mediamarktsaturn.com` automatisch als Admin

### ✅ Reservierungs-Ablauf (FERTIG)
- Reservierungen älter als 7 Tage → automatisch auf "draft" zurückgesetzt
- API: `/api/admin/expire-reservations`

### ✅ Punkte 7-10 - Forecast-Seite Überarbeitung (FERTIG)
- Kaskadierende Filter: Land → Bundesland → Stadt
- **Netzwerk-Filter** hinzugefügt
- Zeitraum-Filter (Von/Bis)
- Heatmap pro Store aufklappbar (Tag/Stunde Matrix)
- **Fillrate-Farben korrigiert:** Grün <60%, Gelb 60-80%, Rot >80%

### ✅ Punkt 2 - Dynamischer CPM Display (FERTIG)
- "Berechneter CPM" mit Spotlängen-Multiplikator
- Zeigt: "Basis: €10.00 × 3x (30s) = €30.00"

### ✅ Punkt 12 - Übersetzungen für alle 8 Sprachen (FERTIG)
- 🇩🇪 Deutsch, 🇬🇧 English, 🇪🇸 Español, 🇹🇷 Türkçe
- 🇳🇱 Nederlands, 🇮🇹 Italiano, 🇭🇺 Magyar, 🇵🇱 Polski
- Forecast, Stores, Line Items - alle neuen Keys übersetzt

---

## Session Summary (April 15, 2026) - Part 4
- ✅ **Tool Umbenennung** zu "RM Instore Planner"
- ✅ **Footer Copyright** hinzugefügt: "© 2026 All rights reserved by Learco Oestereich"
- ✅ **Screen-Pakete Feature** implementiert:
  - Pakete erstellen aus ausgewählten Stores in der Standortübersicht
  - Pakete filtern und verwalten (bearbeiten, löschen)
  - Paket-Filter im Line Item Dialog im Campaign Builder
  - Automatische Store-Auswahl wenn Paket ausgewählt wird
- ✅ **Excel Export Formatierung** verbessert:
  - Unterschiedliche Spalten je nach Berechnungsmodus:
    - SOV-Planung: "Share of Voice" + "playouts campaign" Spalten
    - Frequenz-Planung: "Playouts per hour" + "playouts campaign" Spalten
    - Programmatic Guaranteed: "SSP" Spalte
  - Spaltenreihenfolge wie in der Vorlage

## Session Summary (April 14, 2026) - Part 3
- ✅ Implemented **Inventory Download** Feature on StoresPage
  - Checkbox per Store für Einzelauswahl
  - "Alle auswählen" / "Auswahl aufheben" Toggle
  - Download-Button exportiert ausgewählte Stores als XLSX
  - Exportierte Felder: Name, Straße, Hausnummer, PLZ, Stadt, Land, External ID, Lat/Lng
  - Client-seitige Export-Logik mit xlsx-Bibliothek (bereits installiert)
  - **NEU:** "Gefilterte exportieren" Button - exportiert alle aktuell gefilterten Stores mit einem Klick
- ✅ Implemented **Network Filter** on StoresPage
  - Dropdown "Alle Netze" im Filter-Bereich
  - Filtert Stores nach zugewiesenem Netzwerk
- ✅ Implemented **Network Filter** on Line Item Level (Campaign Builder)
  - "Netz" Filter zwischen Marke und Kontaktklasse
  - Dynamische Netzwerk-Liste basierend auf verfügbaren Stores
  - Mehrfachauswahl möglich (wie bei Marke)
- ✅ Implemented **Target SOV (Share of Voice)** for Auto Mode
  - Neues Eingabefeld "Ziel-SOV" im Berechnungsmodus "Automatisch"
  - Backend skaliert Playouts und Impressions entsprechend dem Ziel-SOV
  - Beispiel: 50% SOV → 50% der Playouts von 100% SOV
  - Validiert per API-Test (50% SOV → 1.378.944 Playouts, 100% SOV → 2.757.888 Playouts)

## Session Summary (April 14, 2026) - Part 2
- Completed i18n translations for ALL 8 languages (DE, EN, ES, TR, NL, IT, HU, PL)
- Added Table of Contents navigation to server.py for better maintainability
- Created backend module structure (/core, /models, /services, /routes) - partially implemented

## Session Summary (April 14, 2026) - Part 1
- Added 3% impression reduction feature (configurable in Admin → Einstellungen)
- Changed default time selection to ALL days (Mo-So) and ALL hours (08:00-21:00) in Campaign Builder
- Fixed CampaignsPage.js syntax error from previous session

## Previous Session Summary (April 13, 2026)
- Fixed CampaignsPage.js syntax error (duplicate JSX block removed)
- i18n translations integrated in all main pages (Dashboard, Forecast, Campaigns, Stores)

## Original Problem Statement
Build a DOOH In-Store Advertising Planning Tool for MediaMarktSaturn with:
- Campaign/LineItem management with SKU, targeting options
- Store selection by multiple criteria (brand, contact class, state, city, zip)
- Dynamic pricing with AMC data from JSON
- Admin inventory management (password protected)
- Excel export for offers (using official MMS template format)
- Salesforce API preparation

## Terminology Mapping (User Specification)
- **Playouts** = Number of ad plays (slot-based calculation, Ausspielungen)
- **Impressions** = AMC × Playouts (Kontakte/Reichweite) - EXACT AMC values per store/day/hour
- **CPM** = Cost per 1000 Impressions (calculated on Impressions, not Playouts)
- **Gross Price** = (Impressions / 1000) × CPM

## Campaign Status System (NEW April 13, 2026)
- **draft** (Geplant) - Default after creation, does NOT block inventory
- **reserved** (Reserviert) - BLOCKS inventory, shown in Fillrate
- **booked** (Gebucht) - BLOCKS inventory, shown in Fillrate
- **archived** - Hidden from active lists, does NOT block inventory

## Dashboard Stats (Updated April 13, 2026)
- Fillrate: % of total inventory blocked by reserved+booked campaigns
- Campaign counts by status: Gebucht, Reserviert, Geplant, Aktiv Gesamt
- Aktiv Stats: Impressions & Revenue from reserved+booked only
- Geplant Stats: Impressions & Revenue from draft campaigns

## User Management (NEW April 13, 2026)
- Admin Panel → Benutzer Tab
- Lists all users: Name, Email, Created Date
- Delete users (with confirmation)

## AMC Calculation Formula (VERIFIED March 27, 2026)
```
Impressions = Σ(weekly_impressions × selection_ratio × weeks_factor)

Where:
- weekly_impressions = authoritative total from JSON per store
- selection_ratio = selected_amc / total_amc_week (what % of week's AMC is selected)
- weeks_factor = number of occurrences of selected weekdays in campaign period

AMC JSON Structure:
{
  "amc": {
    "1": [h0, h1, ..., h23],  // Monday, 24 hours
    "2": [...],               // Tuesday
    ...
    "7": [...]                // Sunday
  }
}
```

## Implemented Features

### Core Features (Completed)
- ✅ JWT-based authentication with Password Reset
- ✅ Campaign Builder with Programmatic Guaranteed flag
- ✅ Line Items with SKU field
- ✅ Day/Hour targeting (weekly basis)
- ✅ Multi-Country Selection at Line Item Level
- ✅ Granular Store Filtering: Multi-select for City, State, Brand, Contact Class
- ✅ Individual Store Selection with checkbox list
- ✅ Store Search: Quick text search by name, city, PLZ
- ✅ Contact Classes: Class 1 (250k+), Class 2 (200k-250k), Class 3 (100k-200k), Class 4 (0-100k)
- ✅ CSV import for store selection
- ✅ JSON inventory import with AMC data
- ✅ Campaign Archiving (soft delete with restore)

### AMC-Based Impression Calculation (FIXED March 27, 2026)
- ✅ Uses EXACT AMC values per store/day/hour from imported JSON
- ✅ weekly_impressions from JSON is ground truth
- ✅ Proportional calculation: full week = weekly_impressions, partial = proportionally less
- ✅ requests_per_hour per store from inventory (varies: 48, 60, 72, 99, 198)
- ✅ Fallback logic for stores without AMC data

### Calculation Modes (UPDATED March 27, 2026)
- ✅ **Automatisch** - System berechnet Playouts, Impressions, Preis basierend auf Store-Auswahl
- ✅ **Frequenz (Option A)** - User gibt Playouts/Stunde ein → System berechnet Playouts = Frequenz × Stores × Stunden × Tage
- ✅ **Ziel-Budget (Option B)** - User gibt Budget ein → System zeigt erreichbare Playouts/Impressions

### Multi-Currency Support (UPDATED April 13, 2026)
- ✅ Currency Settings in Admin Panel (Währungen Tab)
- ✅ Fixed CPM per Currency (no automatic exchange rates)
- ✅ Quick Add Buttons: CHF, PLN, HUF, GBP, TRY, USD
- ✅ **Campaign Builder Currency Dropdown** - User can select display currency per campaign
- ✅ Price conversion using exchange_rate_to_eur
- ✅ EUR is protected base currency (cannot be deleted)
- ✅ New currencies appear immediately in Campaign Builder dropdown

### Multi-Language Support / i18n (NEW April 13, 2026)
- ✅ 8 Languages: Deutsch, English, Español, Türkçe, Nederlands, Italiano, Magyar, Polski
- ✅ Language Selector in Header (flag + dropdown)
- ✅ Translation files: /app/frontend/src/i18n/locales/*.json
- ✅ react-i18next integration with browser language detection

### Admin Panel Refactoring (COMPLETED April 13, 2026)
- ✅ **Inventar Import Tab**: JSON/CSV/Excel file upload for store data with AMC values
- ✅ **CPM & Aufschläge Tab**: New surcharge fields per country:
  - Basis Q1-Q3 (€/10s)
  - Basis Q4 (€/10s) - Automatic Q4 surcharge (Oct-Dec)
  - **Misch-CPM**: Bei Kampagnen über Q3/Q4-Grenze wird anteiliger CPM berechnet
  - Zeit-Aufschlag (€) - Wenn weniger als alle Öffnungsstunden/Tage gebucht (dynamisch aus AMC-Daten)
  - Store-Aufschlag (€) - When not all stores booked
- ✅ **Länder & Stores Tab**: Country overview with store statistics (AMC data, weekly impressions, brands)
- ✅ **Wählbare Aufschläge Tab** (NEW): CRUD for optional surcharges
- ✅ Auto-creation of countries from JSON import
- ✅ Öffnungszeiten aus Inventardaten: 8:00-21:00 (14 Stunden) aus AMC-Werten ermittelt

### Selectable Surcharges / Wählbare Aufschläge (COMPLETED April 13, 2026)
- ✅ Admin UI to create/edit/delete optional surcharges
- ✅ Two surcharge types:
  - **Fixed (€)**: Added directly to CPM (e.g., +€2.00)
  - **Percentage (%)**: Calculated on current CPM (e.g., +15% → +€1.50 on €10 CPM)
- ✅ Campaign Builder shows surcharges as selectable checkboxes in Line Item dialog
- ✅ Multiple surcharges can be combined
- ✅ Pricing calculation correctly applies selected surcharges
- ✅ Default surcharges in DB: Weather Targeting (+€2), Prime Time Boost (+15%), Weekend Premium (+€1.50)

### Financial Discount Cascade (NEW March 27, 2026)
- ✅ Brutto Media (Gross Price)
- ✅ Rabatt % (Discount)
- ✅ N/-/- (Net after discount)
- ✅ AE % (Agency Commission)
- ✅ N/N/- (Net-Net final price)

### Excel Export (UPDATED March 27, 2026)
- ✅ Full discount cascade in export: Brutto → Rabatt % → N/-/- → AE % → N/N/-
- ✅ "Offer IO" sheet for standard campaigns
- ✅ "Offer Programmatic Guaranteed" sheet for PG campaigns
- ✅ Line Items Detail sheet with all pricing tiers
- ✅ Stores sheet with selected store details

### Share of Voice (SOV)
- ✅ SOV = (booked slots / total available slots) × 100
- ✅ Displayed in campaign summary and line item cards

## Technical Stack
- Backend: FastAPI, MongoDB (Motor Async), JWT, openpyxl/xlsxwriter
- Frontend: React, TailwindCSS, Shadcn UI, Leaflet, Recharts
- Auth: User JWT + separate Admin JWT

## API Endpoints

### Authentication
- POST /api/auth/register
- POST /api/auth/login
- GET /api/auth/me
- POST /api/auth/password-reset/request
- POST /api/auth/password-reset/confirm

### Campaigns
- GET/POST /api/campaigns
- GET /api/campaigns/archived
- GET/PUT/DELETE /api/campaigns/{id}
- POST /api/campaigns/{id}/archive
- POST /api/campaigns/{id}/restore

### Line Items
- GET/POST /api/line-items
- GET/PUT/DELETE /api/line-items/{id}

### Pricing
- POST /api/pricing/preview

### Export
- GET /api/export/campaign/{id} (Excel download)

### Admin
- POST /api/admin/login
- POST /api/import/stores

## Test Credentials
- User: test@example.com / test123
- Admin: MMS-Admin-2024!

## Database Schema

### stores collection
```json
{
  "id": "uuid",
  "external_id": "SP-001785-G7",
  "name": "Media Markt Store",
  "country_id": "uuid",
  "city": "Berlin",
  "zip": "10115",
  "brand": "MediaMarkt|Saturn",
  "weekly_impressions": 24929,
  "contact_class": 1-4,
  "requests_per_hour": 48,
  "amc_data": { "1": [...], "2": [...], ... },
  "screen_count": 1
}
```

### line_items collection
```json
{
  "id": "uuid",
  "campaign_id": "uuid",
  "name": "Line Item Name",
  "playouts": 14400,
  "impressions": 121562,
  "cpm": 23.0,
  "gross_price": 2795.93,
  "discount_percent": 15.0,
  "net_price": 2376.54,
  "ae_percent": 5.0,
  "net_net_price": 2257.71,
  "share_of_voice": 51.9
}
```

## Pending/Future Tasks

### P0 - Completed
- ✅ Exact AMC-based Impression Calculation
- ✅ Share of Voice (SOV) Calculation
- ✅ Discount Financials in Excel Export
- ✅ Admin Panel Refactoring with Surcharge UI (April 13, 2026)
- ✅ Wählbare Aufschläge / Selectable Surcharges (April 13, 2026)
- ✅ Multi-Language Support / i18n (April 13, 2026)
- ✅ Currency Selection in Campaign Builder (April 13, 2026)
- ✅ **Inventory Download** Feature (April 14, 2026) - XLSX Export von ausgewählten Stores

### P1 - Next
- [ ] server.py Refactoring (>3200 Zeilen - sollte aufgeteilt werden in /routes und /services)

### P2 - Backlog (Geparkt)
- [ ] **Salesforce Integration** - Impressions, CPM, Budget-Daten an Salesforce übermitteln
- [ ] **CMS Integration** - Übertragung von Creatives und Spielplänen an Digital Signage CMS
- [ ] **Reporting auf Playout-Approvals** - Auswertungen basierend auf CMS-Bestätigungen
- [ ] **Q4 AMC-Daten** - Separate amc_data_q4 pro Store, CSV-Upload im Admin Panel
- [ ] **Automatische AMC-Schnittstelle** - API für regelmäßige AMC-Datenübermittlung
- [ ] **Self-Service Buchungs-Frontend** - Separates Frontend für Kunden-Selbstbuchung (gleiche Backend-Logik, modular aktivierbar)
- [ ] **CMS Approval Workflow** - Freigabe-Prozess für Kampagnen vor CMS-Übertragung

### P2 - Nice to Have
- [ ] Real-time availability sync
- [ ] Campaign approval workflow
- [ ] Email notifications
- [ ] Historical performance dashboard
- [ ] server.py Refactoring (currently >2400 lines - should be split into separate route/service files)

### Known Issues
- Duplicate countries in database (e.g., "CHE" with code "CHE" and "Switzerland" with code "CH") - non-critical
- Legacy surcharges use type "fixed_cpm" instead of "fixed" - non-critical

## Test Reports
- Latest: /app/test_reports/iteration_5.json (Currency & i18n - 100% passed)
- Backend API: Verified working
- Frontend: Verified working
