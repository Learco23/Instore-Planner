# MMS Store Activator - PRD

## Original Problem Statement
Build a DOOH In-Store Advertising Planning Tool for MediaMarktSaturn with:
- Campaign/LineItem management with SKU, targeting options
- Store selection by multiple criteria (brand, contact class, state, city, zip)
- Dynamic pricing with AMC data from JSON
- Admin inventory management (password protected)
- Excel export for offers
- Salesforce API preparation

## Implemented Features (March 27, 2026)

### Core Features
- ✅ JWT-based authentication
- ✅ Campaign Builder with Programmatic Guaranteed flag
- ✅ Line Items with SKU field
- ✅ Day/Hour targeting (weekly basis)
- ✅ Store filtering: City, State, Brand (MediaMarkt/Saturn), Contact Class
- ✅ Contact Classes: Class 1 (250k+), Class 2 (200k-250k), Class 3 (100k-200k), Class 4 (0-100k)
- ✅ CSV import for store selection
- ✅ JSON inventory import with AMC data
- ✅ Separate Admin login for Inventory Management
- ✅ Excel offer export (MMS template format)
- ✅ Salesforce API structure (prepared for later)

### Admin Features
- ✅ Password protected admin area (MMS-Admin-2024!)
- ✅ Store inventory management
- ✅ Edit store: brand, state, weekly impressions, screen count
- ✅ Bulk import/delete operations
- ✅ Country-wise statistics

### Pending
- [ ] Salesforce integration (waiting for credentials)
- [ ] Real-time availability sync
- [ ] Share of Voice calculation per store/hour

## Technical Stack
- Backend: FastAPI, MongoDB, JWT
- Frontend: React, TailwindCSS, Shadcn UI, Leaflet, Recharts
- Auth: User JWT + separate Admin JWT

## Next Tasks
1. Import MMS inventory JSON
2. Configure CPM settings per country
3. Test campaign creation with all targeting options
