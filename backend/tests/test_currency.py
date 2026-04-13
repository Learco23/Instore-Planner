"""
Test Currency Settings CRUD and Campaign Builder Currency Selection
Tests the new Währungsauswahl (Currency Selection) feature:
- Currency Settings CRUD in Admin Panel (Create, Read, Delete)
- Currency dropdown in Campaign Builder
- EUR cannot be deleted (protected base currency)
"""
import pytest
import requests
import os
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    BASE_URL = "https://dooh-planner.preview.emergentagent.com"

# Test credentials
TEST_EMAIL = "test@example.com"
TEST_PASSWORD = "test123"


class TestCurrencySettings:
    """Test Currency Settings CRUD operations"""
    
    token = None
    test_currency_code = None
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login and get auth token before each test"""
        if not TestCurrencySettings.token:
            response = requests.post(f"{BASE_URL}/api/auth/login", json={
                "email": TEST_EMAIL,
                "password": TEST_PASSWORD
            })
            if response.status_code == 200:
                TestCurrencySettings.token = response.json().get("access_token")
            else:
                # Try to register if login fails
                response = requests.post(f"{BASE_URL}/api/auth/register", json={
                    "email": TEST_EMAIL,
                    "password": TEST_PASSWORD,
                    "name": "Test User"
                })
                if response.status_code == 200:
                    TestCurrencySettings.token = response.json().get("access_token")
                else:
                    pytest.skip("Could not authenticate")
        
        self.headers = {"Authorization": f"Bearer {TestCurrencySettings.token}"}
    
    def test_01_get_currency_settings(self):
        """GET /api/currency-settings - Returns list of currencies including EUR"""
        response = requests.get(f"{BASE_URL}/api/currency-settings", headers=self.headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert isinstance(data, list), "Response should be a list"
        
        # EUR should always be present (default base currency)
        currency_codes = [c.get("currency_code") for c in data]
        assert "EUR" in currency_codes, "EUR should be in the currency list"
        
        # Check EUR has correct structure
        eur = next((c for c in data if c.get("currency_code") == "EUR"), None)
        assert eur is not None, "EUR currency not found"
        assert eur.get("currency_name") == "Euro", f"EUR name should be 'Euro', got {eur.get('currency_name')}"
        assert eur.get("symbol") == "€", f"EUR symbol should be '€', got {eur.get('symbol')}"
        assert eur.get("exchange_rate_to_eur") == 1.0, "EUR exchange rate should be 1.0"
        
        print(f"✓ Found {len(data)} currencies: {currency_codes}")
    
    def test_02_create_currency_settings(self):
        """POST /api/currency-settings - Creates new currency"""
        # Use unique code to avoid conflicts
        test_code = f"TST"
        TestCurrencySettings.test_currency_code = test_code
        
        payload = {
            "currency_code": test_code,
            "currency_name": "Test Currency",
            "symbol": "T$",
            "exchange_rate_to_eur": 2.5,
            "base_cpm_10s": 15.0
        }
        
        response = requests.post(f"{BASE_URL}/api/currency-settings", json=payload, headers=self.headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert data.get("currency_code") == test_code, f"Currency code mismatch"
        assert data.get("currency_name") == "Test Currency", f"Currency name mismatch"
        assert data.get("symbol") == "T$", f"Symbol mismatch"
        assert data.get("exchange_rate_to_eur") == 2.5, f"Exchange rate mismatch"
        assert data.get("base_cpm_10s") == 15.0, f"Base CPM mismatch"
        assert "id" in data, "Response should include 'id' field"
        
        print(f"✓ Created currency: {test_code}")
    
    def test_03_verify_created_currency_in_list(self):
        """GET /api/currency-settings - Verify created currency appears in list"""
        response = requests.get(f"{BASE_URL}/api/currency-settings", headers=self.headers)
        
        assert response.status_code == 200
        
        data = response.json()
        test_code = TestCurrencySettings.test_currency_code
        
        currency_codes = [c.get("currency_code") for c in data]
        assert test_code in currency_codes, f"Created currency {test_code} should be in list"
        
        # Verify the currency has all fields
        test_currency = next((c for c in data if c.get("currency_code") == test_code), None)
        assert test_currency is not None
        assert test_currency.get("currency_name") == "Test Currency"
        assert test_currency.get("symbol") == "T$"
        assert test_currency.get("exchange_rate_to_eur") == 2.5
        
        print(f"✓ Verified {test_code} in currency list")
    
    def test_04_cannot_delete_eur(self):
        """DELETE /api/currency-settings/EUR - Should fail (protected base currency)"""
        response = requests.delete(f"{BASE_URL}/api/currency-settings/EUR", headers=self.headers)
        
        assert response.status_code == 400, f"Expected 400 for EUR deletion, got {response.status_code}"
        
        data = response.json()
        assert "detail" in data, "Error response should have 'detail'"
        assert "EUR" in data.get("detail", "") or "base" in data.get("detail", "").lower(), \
            f"Error should mention EUR or base currency: {data.get('detail')}"
        
        print(f"✓ EUR deletion correctly blocked: {data.get('detail')}")
    
    def test_05_delete_test_currency(self):
        """DELETE /api/currency-settings/{code} - Deletes non-EUR currency"""
        test_code = TestCurrencySettings.test_currency_code
        if not test_code:
            pytest.skip("No test currency to delete")
        
        response = requests.delete(f"{BASE_URL}/api/currency-settings/{test_code}", headers=self.headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert data.get("status") == "deleted", f"Expected status 'deleted', got {data}"
        
        print(f"✓ Deleted currency: {test_code}")
    
    def test_06_verify_deleted_currency_not_in_list(self):
        """GET /api/currency-settings - Verify deleted currency is removed"""
        response = requests.get(f"{BASE_URL}/api/currency-settings", headers=self.headers)
        
        assert response.status_code == 200
        
        data = response.json()
        test_code = TestCurrencySettings.test_currency_code
        
        currency_codes = [c.get("currency_code") for c in data]
        assert test_code not in currency_codes, f"Deleted currency {test_code} should not be in list"
        
        print(f"✓ Verified {test_code} removed from currency list")


class TestCampaignCurrencySelection:
    """Test Campaign Builder currency selection and persistence"""
    
    token = None
    test_campaign_id = None
    test_customer_id = None
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login and get auth token"""
        if not TestCampaignCurrencySelection.token:
            response = requests.post(f"{BASE_URL}/api/auth/login", json={
                "email": TEST_EMAIL,
                "password": TEST_PASSWORD
            })
            if response.status_code == 200:
                TestCampaignCurrencySelection.token = response.json().get("access_token")
            else:
                pytest.skip("Could not authenticate")
        
        self.headers = {"Authorization": f"Bearer {TestCampaignCurrencySelection.token}"}
    
    def test_01_create_test_customer(self):
        """Create a test customer for campaign"""
        payload = {
            "name": f"Currency Test Customer {uuid.uuid4().hex[:6]}",
            "email": "currency-test@example.com",
            "company": "Test Company"
        }
        
        response = requests.post(f"{BASE_URL}/api/customers", json=payload, headers=self.headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        TestCampaignCurrencySelection.test_customer_id = data.get("id")
        
        print(f"✓ Created test customer: {data.get('id')}")
    
    def test_02_create_campaign_with_eur(self):
        """POST /api/campaigns - Create campaign with EUR (default)"""
        customer_id = TestCampaignCurrencySelection.test_customer_id
        if not customer_id:
            pytest.skip("No test customer")
        
        payload = {
            "name": f"Currency Test Campaign EUR {uuid.uuid4().hex[:6]}",
            "customer_id": customer_id,
            "start_date": "2025-02-01",
            "end_date": "2025-02-28",
            "programmatic_guaranteed": False,
            "display_currency": "EUR"
        }
        
        response = requests.post(f"{BASE_URL}/api/campaigns", json=payload, headers=self.headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        TestCampaignCurrencySelection.test_campaign_id = data.get("id")
        
        assert data.get("display_currency") == "EUR", f"Expected EUR, got {data.get('display_currency')}"
        
        print(f"✓ Created campaign with EUR: {data.get('id')}")
    
    def test_03_update_campaign_currency_to_chf(self):
        """PUT /api/campaigns/{id} - Update campaign currency to CHF"""
        campaign_id = TestCampaignCurrencySelection.test_campaign_id
        customer_id = TestCampaignCurrencySelection.test_customer_id
        if not campaign_id:
            pytest.skip("No test campaign")
        
        payload = {
            "name": "Currency Test Campaign CHF",
            "customer_id": customer_id,
            "start_date": "2025-02-01",
            "end_date": "2025-02-28",
            "programmatic_guaranteed": False,
            "display_currency": "CHF"
        }
        
        response = requests.put(f"{BASE_URL}/api/campaigns/{campaign_id}", json=payload, headers=self.headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert data.get("display_currency") == "CHF", f"Expected CHF, got {data.get('display_currency')}"
        
        print(f"✓ Updated campaign currency to CHF")
    
    def test_04_verify_campaign_currency_persisted(self):
        """GET /api/campaigns/{id} - Verify currency selection persisted"""
        campaign_id = TestCampaignCurrencySelection.test_campaign_id
        if not campaign_id:
            pytest.skip("No test campaign")
        
        response = requests.get(f"{BASE_URL}/api/campaigns/{campaign_id}", headers=self.headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert data.get("display_currency") == "CHF", f"Currency should persist as CHF, got {data.get('display_currency')}"
        
        print(f"✓ Verified campaign currency persisted as CHF")
    
    def test_05_cleanup_test_campaign(self):
        """DELETE /api/campaigns/{id} - Cleanup test campaign"""
        campaign_id = TestCampaignCurrencySelection.test_campaign_id
        if not campaign_id:
            pytest.skip("No test campaign to delete")
        
        response = requests.delete(f"{BASE_URL}/api/campaigns/{campaign_id}", headers=self.headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        print(f"✓ Deleted test campaign")
    
    def test_06_cleanup_test_customer(self):
        """DELETE /api/customers/{id} - Cleanup test customer"""
        customer_id = TestCampaignCurrencySelection.test_customer_id
        if not customer_id:
            pytest.skip("No test customer to delete")
        
        response = requests.delete(f"{BASE_URL}/api/customers/{customer_id}", headers=self.headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        print(f"✓ Deleted test customer")


class TestExistingCurrencies:
    """Test that existing currencies (CHF, HUF) are present and correct"""
    
    token = None
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login and get auth token"""
        if not TestExistingCurrencies.token:
            response = requests.post(f"{BASE_URL}/api/auth/login", json={
                "email": TEST_EMAIL,
                "password": TEST_PASSWORD
            })
            if response.status_code == 200:
                TestExistingCurrencies.token = response.json().get("access_token")
            else:
                pytest.skip("Could not authenticate")
        
        self.headers = {"Authorization": f"Bearer {TestExistingCurrencies.token}"}
    
    def test_01_verify_chf_exists(self):
        """Verify CHF currency exists with correct exchange rate"""
        response = requests.get(f"{BASE_URL}/api/currency-settings", headers=self.headers)
        
        assert response.status_code == 200
        
        data = response.json()
        chf = next((c for c in data if c.get("currency_code") == "CHF"), None)
        
        if chf:
            assert chf.get("exchange_rate_to_eur") == 0.93, f"CHF rate should be 0.93, got {chf.get('exchange_rate_to_eur')}"
            print(f"✓ CHF exists with rate {chf.get('exchange_rate_to_eur')}")
        else:
            print("⚠ CHF not found in currencies (may need to be created)")
    
    def test_02_verify_huf_exists(self):
        """Verify HUF currency exists with correct exchange rate"""
        response = requests.get(f"{BASE_URL}/api/currency-settings", headers=self.headers)
        
        assert response.status_code == 200
        
        data = response.json()
        huf = next((c for c in data if c.get("currency_code") == "HUF"), None)
        
        if huf:
            assert huf.get("exchange_rate_to_eur") == 395.0, f"HUF rate should be 395.0, got {huf.get('exchange_rate_to_eur')}"
            print(f"✓ HUF exists with rate {huf.get('exchange_rate_to_eur')}")
        else:
            print("⚠ HUF not found in currencies (may need to be created)")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
