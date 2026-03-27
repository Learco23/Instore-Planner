"""
DOOH Planning Tool API Tests
Tests for MMS Store Activator backend APIs
Focus: Terminology changes (Impressions/Playouts), Pricing Preview, Excel Export
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
TEST_EMAIL = "test@example.com"
TEST_PASSWORD = "test123"

class TestAuthentication:
    """Authentication endpoint tests"""
    
    def test_login_success(self):
        """Test login with valid credentials"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        data = response.json()
        assert "access_token" in data
        assert "user" in data
        assert data["user"]["email"] == TEST_EMAIL
        print(f"✓ Login successful for {TEST_EMAIL}")
        return data["access_token"]
    
    def test_login_invalid_credentials(self):
        """Test login with invalid credentials"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": "wrong@example.com",
            "password": "wrongpass"
        })
        assert response.status_code == 401
        print("✓ Invalid credentials correctly rejected")


class TestPricingPreview:
    """Tests for /api/pricing/preview endpoint - verifies playouts and impressions"""
    
    @pytest.fixture
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        if response.status_code == 200:
            return response.json()["access_token"]
        pytest.skip("Authentication failed")
    
    @pytest.fixture
    def country_id(self, auth_token):
        """Get a valid country ID for testing"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/countries", headers=headers)
        if response.status_code == 200 and len(response.json()) > 0:
            return response.json()[0]["id"]
        pytest.skip("No countries available")
    
    def test_pricing_preview_returns_playouts_and_impressions(self, auth_token, country_id):
        """Verify pricing preview returns playouts and impressions (not contacts)"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        payload = {
            "country_id": country_id,
            "start_date": "2026-02-01",
            "end_date": "2026-02-28",
            "spot_length": 10,
            "selected_stores": [],
            "selected_days": [1, 2, 3, 4, 5, 6],
            "selected_hours": [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]
        }
        response = requests.post(f"{BASE_URL}/api/pricing/preview", json=payload, headers=headers)
        assert response.status_code == 200, f"Pricing preview failed: {response.text}"
        
        data = response.json()
        # Verify new terminology - should have playouts and impressions
        assert "playouts" in data, "Response should contain 'playouts'"
        assert "impressions" in data, "Response should contain 'impressions'"
        assert "cpm" in data, "Response should contain 'cpm'"
        assert "gross_price" in data, "Response should contain 'gross_price'"
        
        # Verify NO contacts field (old terminology)
        assert "contacts" not in data, "Response should NOT contain 'contacts' (old terminology)"
        
        # Verify data types
        assert isinstance(data["playouts"], int), "Playouts should be integer"
        assert isinstance(data["impressions"], int), "Impressions should be integer"
        assert isinstance(data["cpm"], (int, float)), "CPM should be numeric"
        
        print(f"✓ Pricing preview returns correct fields: playouts={data['playouts']}, impressions={data['impressions']}, cpm={data['cpm']}")


class TestLineItems:
    """Tests for line items - verify impressions/playouts terminology"""
    
    @pytest.fixture
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        if response.status_code == 200:
            return response.json()["access_token"]
        pytest.skip("Authentication failed")
    
    @pytest.fixture
    def campaign_id(self, auth_token):
        """Get a valid campaign ID for testing"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/campaigns", headers=headers)
        if response.status_code == 200 and len(response.json()) > 0:
            return response.json()[0]["id"]
        pytest.skip("No campaigns available")
    
    def test_line_items_have_impressions_and_playouts(self, auth_token, campaign_id):
        """Verify line items return impressions and playouts (not contacts)"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/line-items?campaign_id={campaign_id}", headers=headers)
        assert response.status_code == 200, f"Get line items failed: {response.text}"
        
        line_items = response.json()
        if len(line_items) > 0:
            li = line_items[0]
            assert "playouts" in li, "Line item should have 'playouts'"
            assert "impressions" in li, "Line item should have 'impressions'"
            assert "cpm" in li, "Line item should have 'cpm'"
            assert "contacts" not in li, "Line item should NOT have 'contacts' (old terminology)"
            print(f"✓ Line item has correct fields: impressions={li['impressions']}, playouts={li['playouts']}")
        else:
            print("✓ No line items to verify, but endpoint works")


class TestExcelExport:
    """Tests for Excel export functionality"""
    
    @pytest.fixture
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        if response.status_code == 200:
            return response.json()["access_token"]
        pytest.skip("Authentication failed")
    
    @pytest.fixture
    def campaign_id(self, auth_token):
        """Get a valid campaign ID for testing"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/campaigns", headers=headers)
        if response.status_code == 200 and len(response.json()) > 0:
            return response.json()[0]["id"]
        pytest.skip("No campaigns available")
    
    def test_excel_export_returns_xlsx(self, auth_token, campaign_id):
        """Verify Excel export returns correct content type"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/export/campaign/{campaign_id}", headers=headers)
        assert response.status_code == 200, f"Export failed: {response.text}"
        
        # Verify content type is Excel
        content_type = response.headers.get("content-type", "")
        assert "spreadsheetml" in content_type or "application/vnd" in content_type, \
            f"Expected Excel content type, got: {content_type}"
        
        # Verify content disposition has filename
        content_disp = response.headers.get("content-disposition", "")
        assert "attachment" in content_disp, "Should be attachment download"
        assert ".xlsx" in content_disp, "Filename should have .xlsx extension"
        
        # Verify file has content
        assert len(response.content) > 0, "Excel file should have content"
        
        print(f"✓ Excel export successful: {len(response.content)} bytes, content-type: {content_type}")


class TestStoreOptions:
    """Tests for store options endpoint - granular selection"""
    
    @pytest.fixture
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        if response.status_code == 200:
            return response.json()["access_token"]
        pytest.skip("Authentication failed")
    
    @pytest.fixture
    def country_id(self, auth_token):
        """Get a valid country ID for testing"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/countries", headers=headers)
        if response.status_code == 200 and len(response.json()) > 0:
            return response.json()[0]["id"]
        pytest.skip("No countries available")
    
    def test_store_options_returns_filter_data(self, auth_token, country_id):
        """Verify store options returns cities, states, brands for multi-select"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/stores/options?country_id={country_id}", headers=headers)
        assert response.status_code == 200, f"Store options failed: {response.text}"
        
        data = response.json()
        assert "cities" in data, "Should return cities list"
        assert "states" in data, "Should return states list"
        assert "brands" in data, "Should return brands list"
        assert "contact_classes" in data, "Should return contact_classes list"
        
        # Verify contact classes structure
        if len(data["contact_classes"]) > 0:
            cc = data["contact_classes"][0]
            assert "value" in cc, "Contact class should have value"
            assert "label" in cc, "Contact class should have label"
        
        print(f"✓ Store options: {len(data['cities'])} cities, {len(data['states'])} states, {len(data['brands'])} brands")


class TestStoreFilter:
    """Tests for store filter endpoint - multi-select filtering"""
    
    @pytest.fixture
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        if response.status_code == 200:
            return response.json()["access_token"]
        pytest.skip("Authentication failed")
    
    @pytest.fixture
    def country_id(self, auth_token):
        """Get a valid country ID for testing"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/countries", headers=headers)
        if response.status_code == 200 and len(response.json()) > 0:
            return response.json()[0]["id"]
        pytest.skip("No countries available")
    
    def test_store_filter_by_brand(self, auth_token, country_id):
        """Test filtering stores by brand (MediaMarkt/Saturn)"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        payload = {
            "country_id": country_id,
            "brands": ["MediaMarkt"]
        }
        response = requests.post(f"{BASE_URL}/api/stores/filter", json=payload, headers=headers)
        assert response.status_code == 200, f"Store filter failed: {response.text}"
        
        stores = response.json()
        # All returned stores should be MediaMarkt
        for store in stores:
            if "brand" in store:
                assert store["brand"] == "MediaMarkt", f"Expected MediaMarkt, got {store['brand']}"
        
        print(f"✓ Brand filter works: {len(stores)} MediaMarkt stores")
    
    def test_store_filter_by_contact_class(self, auth_token, country_id):
        """Test filtering stores by contact class (K1-K4)"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        payload = {
            "country_id": country_id,
            "contact_classes": [1, 2]  # High traffic stores
        }
        response = requests.post(f"{BASE_URL}/api/stores/filter", json=payload, headers=headers)
        assert response.status_code == 200, f"Store filter failed: {response.text}"
        
        stores = response.json()
        # All returned stores should be class 1 or 2
        for store in stores:
            if "contact_class" in store:
                assert store["contact_class"] in [1, 2], f"Expected class 1 or 2, got {store['contact_class']}"
        
        print(f"✓ Contact class filter works: {len(stores)} stores in class 1-2")


class TestCampaignCRUD:
    """Tests for campaign CRUD operations"""
    
    @pytest.fixture
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        if response.status_code == 200:
            return response.json()["access_token"]
        pytest.skip("Authentication failed")
    
    def test_get_campaigns(self, auth_token):
        """Test getting all campaigns"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/campaigns", headers=headers)
        assert response.status_code == 200
        
        campaigns = response.json()
        assert isinstance(campaigns, list)
        
        if len(campaigns) > 0:
            c = campaigns[0]
            assert "id" in c
            assert "name" in c
            assert "programmatic_guaranteed" in c
            print(f"✓ Got {len(campaigns)} campaigns, first: {c['name']}")
        else:
            print("✓ Campaigns endpoint works (no campaigns)")
    
    def test_get_single_campaign(self, auth_token):
        """Test getting a single campaign with programmatic_guaranteed field"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        
        # First get list
        response = requests.get(f"{BASE_URL}/api/campaigns", headers=headers)
        if response.status_code != 200 or len(response.json()) == 0:
            pytest.skip("No campaigns available")
        
        campaign_id = response.json()[0]["id"]
        
        # Get single campaign
        response = requests.get(f"{BASE_URL}/api/campaigns/{campaign_id}", headers=headers)
        assert response.status_code == 200
        
        campaign = response.json()
        assert "programmatic_guaranteed" in campaign, "Campaign should have programmatic_guaranteed field"
        print(f"✓ Campaign {campaign['name']}: programmatic_guaranteed={campaign['programmatic_guaranteed']}")


class TestSalesforceSync:
    """Tests for Salesforce sync endpoint"""
    
    @pytest.fixture
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        if response.status_code == 200:
            return response.json()["access_token"]
        pytest.skip("Authentication failed")
    
    @pytest.fixture
    def campaign_id(self, auth_token):
        """Get a valid campaign ID for testing"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.get(f"{BASE_URL}/api/campaigns", headers=headers)
        if response.status_code == 200 and len(response.json()) > 0:
            return response.json()[0]["id"]
        pytest.skip("No campaigns available")
    
    def test_salesforce_sync_returns_impressions(self, auth_token, campaign_id):
        """Verify Salesforce sync uses impressions terminology"""
        headers = {"Authorization": f"Bearer {auth_token}"}
        response = requests.post(f"{BASE_URL}/api/salesforce/sync?campaign_id={campaign_id}", headers=headers)
        assert response.status_code == 200, f"Salesforce sync failed: {response.text}"
        
        data = response.json()
        assert "payload" in data
        
        payload = data["payload"]
        assert "metrics" in payload
        assert "total_impressions" in payload["metrics"], "Should use 'impressions' terminology"
        
        # Check line items also use impressions
        if "line_items" in payload and len(payload["line_items"]) > 0:
            li = payload["line_items"][0]
            assert "impressions" in li, "Line items should have 'impressions'"
        
        print(f"✓ Salesforce sync uses impressions: {payload['metrics']['total_impressions']}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
