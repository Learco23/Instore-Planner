# MMS Store Activator - PRD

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
- **Impressions** = AMC × Playouts (Kontakte/Reichweite)
- **CPM** = Cost per 1000 Impressions (calculated on Impressions, not Playouts)
- **Gross Price** = (Impressions / 1000) × CPM

## Implemented Features

### Core Features (Completed March 27, 2026)
- ✅ JWT-based authentication
- ✅ Campaign Builder with Programmatic Guaranteed flag
- ✅ Line Items with SKU field
- ✅ Day/Hour targeting (weekly basis)
- ✅ **Multi-Country Selection at Line Item Level** - Can select DE, AT, TUR in one campaign
- ✅ **Granular Store Filtering**: Multi-select buttons for City, State, Brand (MediaMarkt/Saturn), Contact Class
- ✅ **Individual Store Selection**: Checkbox list with all stores after filtering
- ✅ **Store Search**: Quick text search by name, city, PLZ
- ✅ Contact Classes: Class 1 (250k+), Class 2 (200k-250k), Class 3 (100k-200k), Class 4 (0-100k)
- ✅ CSV import for store selection
- ✅ JSON inventory import with AMC data
- ✅ Separate Admin login for Inventory Management
- ✅ White background dialog (no transparency)

### Multi-Currency Support (NEW - March 27, 2026)
- ✅ **Currency Settings in Admin Panel**: Separate tab "Währungen & CPM"
- ✅ **Fixed CPM per Currency**: EUR €23.00, TRY ₺800.00, etc.
- ✅ **Exchange Rates**: Store exchange rate to EUR for reference
- ✅ **Quick Add Buttons**: CHF, PLN, HUF, GBP with preset values
- ✅ **Cannot Delete EUR**: Base currency is protected

### Campaign Archive (NEW - March 27, 2026)
- ✅ **Tabs**: "Aktiv" and "Archiv" tabs on Campaigns page
- ✅ **Archive Button**: Move campaigns to archive instead of deleting
- ✅ **Restore Button**: Bring archived campaigns back to active
- ✅ **Permanent Delete**: Only from archive view
- ✅ **Counter Display**: "Aktiv (4)" / "Archiv (0)"

### Calculation Logic (Updated March 27, 2026)
- ✅ **Playouts** = slots_per_loop × hours × targeting_days × stores
- ✅ **Impressions** = Playouts × AMC_factor (audience measurement based)
- ✅ **CPM** calculated on Impressions
- ✅ Removed "contacts" field from API responses

### Export Features
- ✅ **Excel Offer Export** using official MMS template format
  - "Offer IO" sheet for standard campaigns
  - "Offer Programmatic Guaranteed" sheet for PG campaigns
  - Columns: region, Medium, company, Targeting, campaign dates, Spot in Sec, Playouts, Impressions, CPM, Gross Media
  - Line Items Detail sheet
  - Stores sheet with all selected stores
- ✅ Salesforce API structure (prepared for later integration)

### Admin Features
- ✅ Password protected admin area (MMS-Admin-2024!)
- ✅ Store inventory management
- ✅ Edit store: brand, state, weekly impressions, screen count
- ✅ Bulk import/delete operations
- ✅ Country-wise statistics
- ✅ **Currency Management**: Add/Edit/Delete currencies with CPM values

### UI/UX (Updated March 27, 2026)
- ✅ Summary section shows:
  - "IMPRESSIONS" with "AMC × Playouts" sublabel
  - "PLAYOUTS" with "Ausspielungen" sublabel
- ✅ Line Item cards show: "X Imp · Y Plays · €Z CPM"
- ✅ **Granular Store Selection Dialog**:
  - Country multi-select at top (DE, AT, TUR, etc.)
  - City multi-select with toggle buttons
  - State multi-select with toggle buttons
  - Brand toggle buttons (MediaMarkt/Saturn)
  - Contact class toggle buttons (K1-K4)
  - "Alle auswählen" (Select All) button
  - CSV Import button
  - Filter reset functionality
  - **Store Search field**
  - Store checkbox list with map
  - **White background, no transparency**

## Technical Stack
- Backend: FastAPI, MongoDB, JWT, openpyxl/xlsxwriter
- Frontend: React, TailwindCSS, Shadcn UI, Leaflet, Recharts
- Auth: User JWT + separate Admin JWT

## Pending/Future Tasks

### P0 - Not Started
- [ ] Salesforce API integration (waiting for credentials from user)
- [ ] Currency toggle in Campaign Builder (switch between EUR and local currency display)

### P1 - Future
- [ ] Real-time availability sync
- [ ] Share of Voice calculation per store/hour
- [ ] Multi-currency display in exports

### P2 - Nice to Have
- [ ] Campaign approval workflow
- [ ] Email notifications
- [ ] Historical performance dashboard

## API Endpoints

### Authentication
- POST /api/auth/register
- POST /api/auth/login
- GET /api/auth/me

### Campaigns
- GET/POST /api/campaigns
- GET /api/campaigns/archived (NEW)
- GET/PUT/DELETE /api/campaigns/{id}
- POST /api/campaigns/{id}/archive (NEW)
- POST /api/campaigns/{id}/restore (NEW)

### Line Items
- GET/POST /api/line-items
- GET/PUT/DELETE /api/line-items/{id}

### Stores
- GET/POST /api/stores
- GET /api/stores/options (for multi-select dropdowns)
- POST /api/stores/filter

### Pricing
- POST /api/pricing/preview

### Currency Settings (NEW)
- GET/POST /api/currency-settings
- PUT /api/currency-settings/{code}
- DELETE /api/currency-settings/{code}

### Export
- GET /api/export/campaign/{id} (Excel download)
- POST /api/salesforce/sync

### Admin
- POST /api/admin/login
- GET /api/admin/inventory
- PUT /api/admin/inventory/{id}
- POST /api/import/stores

## Test Credentials
- User: test@example.com / test123
- Admin: MMS-Admin-2024!

## Test Report
- Latest: /app/test_reports/iteration_2.json
- Backend: 100% pass rate
- Frontend: 100% verified
