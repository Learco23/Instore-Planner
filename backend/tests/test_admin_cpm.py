"""
Test Admin Page APIs - CPM Settings, Countries, Stores
Tests for the new Admin Panel with CPM & Aufschläge functionality
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://dooh-planner.preview.emergentagent.com')

# Test credentials
TEST_EMAIL = "test@example.com"
TEST_PASSWORD = "test123"


class TestAuthentication:
    """Test authentication flow"""
    
    def test_login_success(self):
        """Test successful login with valid credentials"""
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
            "password": "wrongpassword"
        })
        assert response.status_code == 401, f"Expected 401, got {response.status_code}"
        print("✓ Invalid credentials correctly rejected")


class TestCPMSettings:
    """Test CPM Settings API - new fields: base_cpm_q1q3, base_cpm_q4, time_surcharge, store_surcharge"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token before each test"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_cpm_settings(self):
        """Test GET /api/cpm-settings returns all CPM settings"""
        response = requests.get(f"{BASE_URL}/api/cpm-settings", headers=self.headers)
        assert response.status_code == 200, f"Failed to get CPM settings: {response.text}"
        data = response.json()
        assert isinstance(data, list), "Expected list of CPM settings"
        print(f"✓ GET /api/cpm-settings returned {len(data)} settings")
        
        # Check structure of each setting
        for setting in data:
            assert "id" in setting
            assert "country_id" in setting
            assert "base_cpm_q1q3" in setting, "Missing base_cpm_q1q3 field"
            assert "base_cpm_q4" in setting, "Missing base_cpm_q4 field"
            assert "time_surcharge" in setting, "Missing time_surcharge field"
            assert "store_surcharge" in setting, "Missing store_surcharge field"
            print(f"  - Country {setting['country_id']}: Q1-Q3={setting['base_cpm_q1q3']}, Q4={setting['base_cpm_q4']}, Zeit+={setting['time_surcharge']}, Store+={setting['store_surcharge']}")
        
        return data
    
    def test_post_cpm_settings_new_fields(self):
        """Test POST /api/cpm-settings with new surcharge fields"""
        # First get a country to use
        countries_response = requests.get(f"{BASE_URL}/api/countries", headers=self.headers)
        countries = countries_response.json()
        
        if not countries:
            pytest.skip("No countries available for testing")
        
        country_id = countries[0]["id"]
        
        # Create/update CPM settings with new fields
        cpm_data = {
            "country_id": country_id,
            "base_cpm_q1q3": 10.5,
            "base_cpm_q4": 12.0,
            "time_surcharge": 1.5,
            "store_surcharge": 2.0,
            "local_currency": "EUR"
        }
        
        response = requests.post(f"{BASE_URL}/api/cpm-settings", json=cpm_data, headers=self.headers)
        assert response.status_code == 200, f"Failed to create CPM settings: {response.text}"
        
        data = response.json()
        assert data["base_cpm_q1q3"] == 10.5, f"Expected base_cpm_q1q3=10.5, got {data['base_cpm_q1q3']}"
        assert data["base_cpm_q4"] == 12.0, f"Expected base_cpm_q4=12.0, got {data['base_cpm_q4']}"
        assert data["time_surcharge"] == 1.5, f"Expected time_surcharge=1.5, got {data['time_surcharge']}"
        assert data["store_surcharge"] == 2.0, f"Expected store_surcharge=2.0, got {data['store_surcharge']}"
        
        print(f"✓ POST /api/cpm-settings saved new values correctly")
        print(f"  - base_cpm_q1q3: {data['base_cpm_q1q3']}")
        print(f"  - base_cpm_q4: {data['base_cpm_q4']}")
        print(f"  - time_surcharge: {data['time_surcharge']}")
        print(f"  - store_surcharge: {data['store_surcharge']}")
        
        return data
    
    def test_cpm_settings_persistence(self):
        """Test that CPM settings are persisted correctly (Create → GET verification)"""
        # Get countries
        countries_response = requests.get(f"{BASE_URL}/api/countries", headers=self.headers)
        countries = countries_response.json()
        
        if not countries:
            pytest.skip("No countries available for testing")
        
        country_id = countries[0]["id"]
        
        # Create CPM settings with specific values
        test_values = {
            "country_id": country_id,
            "base_cpm_q1q3": 15.0,
            "base_cpm_q4": 18.0,
            "time_surcharge": 2.5,
            "store_surcharge": 3.0,
            "local_currency": "EUR"
        }
        
        # POST to create/update
        post_response = requests.post(f"{BASE_URL}/api/cpm-settings", json=test_values, headers=self.headers)
        assert post_response.status_code == 200
        
        # GET to verify persistence
        get_response = requests.get(f"{BASE_URL}/api/cpm-settings", headers=self.headers)
        assert get_response.status_code == 200
        
        settings = get_response.json()
        country_setting = next((s for s in settings if s["country_id"] == country_id), None)
        
        assert country_setting is not None, f"CPM settings for country {country_id} not found after save"
        assert country_setting["base_cpm_q1q3"] == 15.0, "base_cpm_q1q3 not persisted"
        assert country_setting["base_cpm_q4"] == 18.0, "base_cpm_q4 not persisted"
        assert country_setting["time_surcharge"] == 2.5, "time_surcharge not persisted"
        assert country_setting["store_surcharge"] == 3.0, "store_surcharge not persisted"
        
        print("✓ CPM settings persisted and retrieved correctly")


class TestCountriesAndStores:
    """Test Countries and Stores APIs for Admin Panel"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token before each test"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_countries(self):
        """Test GET /api/countries returns list of countries"""
        response = requests.get(f"{BASE_URL}/api/countries", headers=self.headers)
        assert response.status_code == 200, f"Failed to get countries: {response.text}"
        
        data = response.json()
        assert isinstance(data, list), "Expected list of countries"
        print(f"✓ GET /api/countries returned {len(data)} countries")
        
        for country in data:
            assert "id" in country
            assert "name" in country
            assert "code" in country
            print(f"  - {country['name']} ({country['code']})")
        
        return data
    
    def test_get_stores(self):
        """Test GET /api/stores returns list of stores"""
        response = requests.get(f"{BASE_URL}/api/stores", headers=self.headers)
        assert response.status_code == 200, f"Failed to get stores: {response.text}"
        
        data = response.json()
        assert isinstance(data, list), "Expected list of stores"
        print(f"✓ GET /api/stores returned {len(data)} stores")
        
        for store in data[:5]:  # Show first 5
            print(f"  - {store.get('name', 'Unknown')} ({store.get('city', 'Unknown')})")
        
        return data
    
    def test_stores_by_country(self):
        """Test filtering stores by country_id"""
        # Get countries first
        countries_response = requests.get(f"{BASE_URL}/api/countries", headers=self.headers)
        countries = countries_response.json()
        
        if not countries:
            pytest.skip("No countries available")
        
        country_id = countries[0]["id"]
        
        # Get stores for this country
        response = requests.get(f"{BASE_URL}/api/stores", params={"country_id": country_id}, headers=self.headers)
        assert response.status_code == 200
        
        stores = response.json()
        print(f"✓ Found {len(stores)} stores for country {countries[0]['name']}")
        
        # Verify all stores belong to this country
        for store in stores:
            assert store["country_id"] == country_id, f"Store {store['name']} has wrong country_id"


class TestImportEndpoint:
    """Test Import Stores endpoint for Admin Panel"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token before each test"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_import_endpoint_exists(self):
        """Test that import endpoint exists (without actually uploading)"""
        # Just verify the endpoint responds (even with error for missing file)
        response = requests.post(f"{BASE_URL}/api/import/stores", headers=self.headers)
        # Should return 422 (validation error) because no file was provided, not 404
        assert response.status_code in [422, 400], f"Import endpoint returned unexpected status: {response.status_code}"
        print("✓ Import endpoint /api/import/stores exists and requires file upload")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
