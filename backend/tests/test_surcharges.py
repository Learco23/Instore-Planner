"""
Test Suite for Wählbare Aufschläge (Selectable Surcharges) Feature
Tests:
- CRUD operations for surcharges
- GET /api/surcharges returns active surcharges
- POST /api/surcharges creates new surcharge
- PUT /api/surcharges/{id} updates surcharge
- DELETE /api/surcharges/{id} deletes surcharge
- POST /api/pricing/preview with selected_surcharges increases CPM correctly
"""

import pytest
import requests
import os
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
TEST_EMAIL = "test@example.com"
TEST_PASSWORD = "test123"


class TestSurchargesAPI:
    """Test suite for Surcharges CRUD operations"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup - get auth token"""
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        # Login to get token
        login_response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        
        if login_response.status_code == 200:
            token = login_response.json().get("access_token")
            self.session.headers.update({"Authorization": f"Bearer {token}"})
            self.token = token
        else:
            pytest.skip(f"Authentication failed: {login_response.status_code}")
    
    def test_01_get_surcharges_returns_list(self):
        """GET /api/surcharges should return a list of surcharges"""
        response = self.session.get(f"{BASE_URL}/api/surcharges")
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        data = response.json()
        assert isinstance(data, list), "Response should be a list"
        print(f"✓ GET /api/surcharges returned {len(data)} surcharges")
        
        # Check if test surcharges exist (Weather Targeting, Prime Time Boost, Weekend Premium)
        surcharge_names = [s.get("name") for s in data]
        print(f"  Existing surcharges: {surcharge_names}")
    
    def test_02_create_fixed_surcharge(self):
        """POST /api/surcharges should create a new fixed type surcharge"""
        test_surcharge = {
            "name": f"TEST_Fixed_Surcharge_{uuid.uuid4().hex[:6]}",
            "description": "Test fixed surcharge for automated testing",
            "type": "fixed",
            "value": 2.50,
            "condition_type": "optional",
            "active": True,
            "auto": False
        }
        
        response = self.session.post(f"{BASE_URL}/api/surcharges", json=test_surcharge)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify response structure
        assert "id" in data, "Response should contain 'id'"
        assert data["name"] == test_surcharge["name"], "Name should match"
        assert data["type"] == "fixed", "Type should be 'fixed'"
        assert data["value"] == 2.50, "Value should be 2.50"
        assert data["active"] == True, "Should be active"
        assert data["auto"] == False, "Should not be auto"
        
        print(f"✓ Created fixed surcharge: {data['name']} (ID: {data['id']})")
        
        # Store for cleanup
        self.__class__.created_surcharge_id = data["id"]
        self.__class__.created_surcharge_name = data["name"]
    
    def test_03_create_percentage_surcharge(self):
        """POST /api/surcharges should create a new percentage type surcharge"""
        test_surcharge = {
            "name": f"TEST_Percentage_Surcharge_{uuid.uuid4().hex[:6]}",
            "description": "Test percentage surcharge for automated testing",
            "type": "percentage",
            "value": 10.0,
            "condition_type": "optional",
            "active": True,
            "auto": False
        }
        
        response = self.session.post(f"{BASE_URL}/api/surcharges", json=test_surcharge)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert data["type"] == "percentage", "Type should be 'percentage'"
        assert data["value"] == 10.0, "Value should be 10.0"
        
        print(f"✓ Created percentage surcharge: {data['name']} (ID: {data['id']})")
        
        # Store for cleanup
        self.__class__.percentage_surcharge_id = data["id"]
    
    def test_04_update_surcharge(self):
        """PUT /api/surcharges/{id} should update an existing surcharge"""
        if not hasattr(self.__class__, 'created_surcharge_id'):
            pytest.skip("No surcharge created to update")
        
        surcharge_id = self.__class__.created_surcharge_id
        updated_data = {
            "name": f"TEST_Updated_Surcharge_{uuid.uuid4().hex[:6]}",
            "description": "Updated description",
            "type": "fixed",
            "value": 3.00,
            "condition_type": "optional",
            "active": True,
            "auto": False
        }
        
        response = self.session.put(f"{BASE_URL}/api/surcharges/{surcharge_id}", json=updated_data)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert data["value"] == 3.00, "Value should be updated to 3.00"
        assert data["description"] == "Updated description", "Description should be updated"
        
        print(f"✓ Updated surcharge: {data['name']} - value now {data['value']}")
    
    def test_05_get_surcharges_includes_created(self):
        """GET /api/surcharges should include the created surcharges"""
        response = self.session.get(f"{BASE_URL}/api/surcharges")
        
        assert response.status_code == 200
        data = response.json()
        
        # Check if our test surcharges are in the list
        surcharge_ids = [s.get("id") for s in data]
        
        if hasattr(self.__class__, 'created_surcharge_id'):
            assert self.__class__.created_surcharge_id in surcharge_ids, "Created surcharge should be in list"
            print(f"✓ Created surcharge found in GET response")
        
        if hasattr(self.__class__, 'percentage_surcharge_id'):
            assert self.__class__.percentage_surcharge_id in surcharge_ids, "Percentage surcharge should be in list"
            print(f"✓ Percentage surcharge found in GET response")
    
    def test_06_delete_surcharge(self):
        """DELETE /api/surcharges/{id} should delete a surcharge"""
        if not hasattr(self.__class__, 'percentage_surcharge_id'):
            pytest.skip("No percentage surcharge to delete")
        
        surcharge_id = self.__class__.percentage_surcharge_id
        
        response = self.session.delete(f"{BASE_URL}/api/surcharges/{surcharge_id}")
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        assert data.get("status") == "deleted", "Status should be 'deleted'"
        
        print(f"✓ Deleted surcharge: {surcharge_id}")
        
        # Verify it's gone
        get_response = self.session.get(f"{BASE_URL}/api/surcharges")
        surcharge_ids = [s.get("id") for s in get_response.json()]
        assert surcharge_id not in surcharge_ids, "Deleted surcharge should not be in list"
        print(f"✓ Verified surcharge no longer in list")
    
    def test_07_cleanup_test_surcharges(self):
        """Cleanup: Delete test surcharges created during tests"""
        if hasattr(self.__class__, 'created_surcharge_id'):
            response = self.session.delete(f"{BASE_URL}/api/surcharges/{self.__class__.created_surcharge_id}")
            if response.status_code == 200:
                print(f"✓ Cleaned up test surcharge: {self.__class__.created_surcharge_id}")


class TestPricingWithSurcharges:
    """Test suite for pricing calculation with selected surcharges"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup - get auth token and find a country"""
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        # Login
        login_response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        
        if login_response.status_code == 200:
            token = login_response.json().get("access_token")
            self.session.headers.update({"Authorization": f"Bearer {token}"})
        else:
            pytest.skip("Authentication failed")
        
        # Get a country for testing
        countries_response = self.session.get(f"{BASE_URL}/api/countries")
        if countries_response.status_code == 200 and countries_response.json():
            self.country_id = countries_response.json()[0].get("id")
        else:
            pytest.skip("No countries available for testing")
    
    def test_01_pricing_preview_without_surcharges(self):
        """POST /api/pricing/preview without surcharges should return base CPM"""
        payload = {
            "country_id": self.country_id,
            "start_date": "2025-02-01",
            "end_date": "2025-02-28",
            "spot_length": 10,
            "selected_stores": [],
            "selected_days": [1, 2, 3, 4, 5, 6],
            "selected_hours": [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
            "selected_surcharges": []
        }
        
        response = self.session.post(f"{BASE_URL}/api/pricing/preview", json=payload)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert "cpm" in data, "Response should contain 'cpm'"
        assert "gross_price" in data, "Response should contain 'gross_price'"
        assert "impressions" in data, "Response should contain 'impressions'"
        
        self.__class__.base_cpm = data["cpm"]
        print(f"✓ Base CPM without surcharges: €{data['cpm']}")
        print(f"  Gross price: €{data['gross_price']}, Impressions: {data['impressions']}")
    
    def test_02_pricing_preview_with_fixed_surcharge(self):
        """POST /api/pricing/preview with fixed surcharge should increase CPM"""
        # First, get existing surcharges
        surcharges_response = self.session.get(f"{BASE_URL}/api/surcharges")
        surcharges = surcharges_response.json()
        
        # Find a fixed type surcharge
        fixed_surcharge = next((s for s in surcharges if s.get("type") == "fixed" and s.get("active")), None)
        
        if not fixed_surcharge:
            # Create one for testing
            create_response = self.session.post(f"{BASE_URL}/api/surcharges", json={
                "name": "TEST_Pricing_Fixed",
                "description": "Test fixed surcharge",
                "type": "fixed",
                "value": 2.0,
                "condition_type": "optional",
                "active": True,
                "auto": False
            })
            fixed_surcharge = create_response.json()
            self.__class__.test_fixed_surcharge_id = fixed_surcharge["id"]
        
        payload = {
            "country_id": self.country_id,
            "start_date": "2025-02-01",
            "end_date": "2025-02-28",
            "spot_length": 10,
            "selected_stores": [],
            "selected_days": [1, 2, 3, 4, 5, 6],
            "selected_hours": [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
            "selected_surcharges": [fixed_surcharge["id"]]
        }
        
        response = self.session.post(f"{BASE_URL}/api/pricing/preview", json=payload)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # CPM should be higher than base
        if hasattr(self.__class__, 'base_cpm'):
            expected_min_cpm = self.__class__.base_cpm + fixed_surcharge["value"]
            assert data["cpm"] >= expected_min_cpm - 0.01, f"CPM should be at least {expected_min_cpm}, got {data['cpm']}"
            print(f"✓ CPM with fixed surcharge (+€{fixed_surcharge['value']}): €{data['cpm']}")
            print(f"  Increase from base: €{data['cpm'] - self.__class__.base_cpm}")
        
        # Check applied_surcharges in response
        if "applied_surcharges" in data:
            print(f"  Applied surcharges: {data['applied_surcharges']}")
    
    def test_03_pricing_preview_with_percentage_surcharge(self):
        """POST /api/pricing/preview with percentage surcharge should increase CPM by %"""
        # Get or create a percentage surcharge
        surcharges_response = self.session.get(f"{BASE_URL}/api/surcharges")
        surcharges = surcharges_response.json()
        
        percentage_surcharge = next((s for s in surcharges if s.get("type") == "percentage" and s.get("active")), None)
        
        if not percentage_surcharge:
            create_response = self.session.post(f"{BASE_URL}/api/surcharges", json={
                "name": "TEST_Pricing_Percentage",
                "description": "Test percentage surcharge",
                "type": "percentage",
                "value": 15.0,
                "condition_type": "optional",
                "active": True,
                "auto": False
            })
            percentage_surcharge = create_response.json()
            self.__class__.test_percentage_surcharge_id = percentage_surcharge["id"]
        
        payload = {
            "country_id": self.country_id,
            "start_date": "2025-02-01",
            "end_date": "2025-02-28",
            "spot_length": 10,
            "selected_stores": [],
            "selected_days": [1, 2, 3, 4, 5, 6],
            "selected_hours": [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
            "selected_surcharges": [percentage_surcharge["id"]]
        }
        
        response = self.session.post(f"{BASE_URL}/api/pricing/preview", json=payload)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        if hasattr(self.__class__, 'base_cpm'):
            # Percentage surcharge should increase CPM by the percentage
            expected_increase = self.__class__.base_cpm * (percentage_surcharge["value"] / 100)
            expected_cpm = self.__class__.base_cpm + expected_increase
            # Allow some tolerance for rounding
            assert data["cpm"] >= expected_cpm - 0.5, f"CPM should be around {expected_cpm}, got {data['cpm']}"
            print(f"✓ CPM with percentage surcharge (+{percentage_surcharge['value']}%): €{data['cpm']}")
            print(f"  Expected increase: €{expected_increase:.2f}")
    
    def test_04_pricing_preview_with_multiple_surcharges(self):
        """POST /api/pricing/preview with multiple surcharges should stack correctly"""
        surcharges_response = self.session.get(f"{BASE_URL}/api/surcharges")
        surcharges = surcharges_response.json()
        
        # Get active surcharges (non-auto)
        active_surcharges = [s for s in surcharges if s.get("active") and not s.get("auto")]
        
        if len(active_surcharges) < 2:
            pytest.skip("Need at least 2 active surcharges for this test")
        
        surcharge_ids = [s["id"] for s in active_surcharges[:2]]
        
        payload = {
            "country_id": self.country_id,
            "start_date": "2025-02-01",
            "end_date": "2025-02-28",
            "spot_length": 10,
            "selected_stores": [],
            "selected_days": [1, 2, 3, 4, 5, 6],
            "selected_hours": [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
            "selected_surcharges": surcharge_ids
        }
        
        response = self.session.post(f"{BASE_URL}/api/pricing/preview", json=payload)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        if hasattr(self.__class__, 'base_cpm'):
            assert data["cpm"] > self.__class__.base_cpm, "CPM with multiple surcharges should be higher than base"
            print(f"✓ CPM with {len(surcharge_ids)} surcharges: €{data['cpm']}")
            print(f"  Surcharges applied: {surcharge_ids}")
    
    def test_05_cleanup_test_surcharges(self):
        """Cleanup test surcharges"""
        if hasattr(self.__class__, 'test_fixed_surcharge_id'):
            self.session.delete(f"{BASE_URL}/api/surcharges/{self.__class__.test_fixed_surcharge_id}")
            print(f"✓ Cleaned up test fixed surcharge")
        
        if hasattr(self.__class__, 'test_percentage_surcharge_id'):
            self.session.delete(f"{BASE_URL}/api/surcharges/{self.__class__.test_percentage_surcharge_id}")
            print(f"✓ Cleaned up test percentage surcharge")


class TestExistingSurcharges:
    """Test that the pre-seeded surcharges exist and work correctly"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup - get auth token"""
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        login_response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_EMAIL,
            "password": TEST_PASSWORD
        })
        
        if login_response.status_code == 200:
            token = login_response.json().get("access_token")
            self.session.headers.update({"Authorization": f"Bearer {token}"})
        else:
            pytest.skip("Authentication failed")
    
    def test_01_check_weather_targeting_surcharge(self):
        """Check if Weather Targeting surcharge exists (fixed +€2)"""
        response = self.session.get(f"{BASE_URL}/api/surcharges")
        assert response.status_code == 200
        
        surcharges = response.json()
        weather_surcharge = next((s for s in surcharges if "Weather" in s.get("name", "")), None)
        
        if weather_surcharge:
            assert weather_surcharge["type"] == "fixed", "Weather Targeting should be fixed type"
            assert weather_surcharge["value"] == 2.0, "Weather Targeting should be +€2"
            print(f"✓ Weather Targeting surcharge found: +€{weather_surcharge['value']}")
        else:
            print("⚠ Weather Targeting surcharge not found in database")
    
    def test_02_check_prime_time_boost_surcharge(self):
        """Check if Prime Time Boost surcharge exists (percentage +15%)"""
        response = self.session.get(f"{BASE_URL}/api/surcharges")
        assert response.status_code == 200
        
        surcharges = response.json()
        prime_time_surcharge = next((s for s in surcharges if "Prime Time" in s.get("name", "")), None)
        
        if prime_time_surcharge:
            assert prime_time_surcharge["type"] == "percentage", "Prime Time Boost should be percentage type"
            assert prime_time_surcharge["value"] == 15.0, "Prime Time Boost should be +15%"
            print(f"✓ Prime Time Boost surcharge found: +{prime_time_surcharge['value']}%")
        else:
            print("⚠ Prime Time Boost surcharge not found in database")
    
    def test_03_check_weekend_premium_surcharge(self):
        """Check if Weekend Premium surcharge exists (fixed +€1.50)"""
        response = self.session.get(f"{BASE_URL}/api/surcharges")
        assert response.status_code == 200
        
        surcharges = response.json()
        weekend_surcharge = next((s for s in surcharges if "Weekend" in s.get("name", "")), None)
        
        if weekend_surcharge:
            assert weekend_surcharge["type"] == "fixed", "Weekend Premium should be fixed type"
            assert weekend_surcharge["value"] == 1.5, "Weekend Premium should be +€1.50"
            print(f"✓ Weekend Premium surcharge found: +€{weekend_surcharge['value']}")
        else:
            print("⚠ Weekend Premium surcharge not found in database")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
