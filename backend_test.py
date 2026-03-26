#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime, timedelta
import uuid

class DOOHPlannerAPITester:
    def __init__(self, base_url="https://dooh-planner.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.created_resources = {
            'users': [],
            'countries': [],
            'customers': [],
            'campaigns': [],
            'line_items': [],
            'stores': [],
            'cpm_settings': [],
            'surcharges': [],
            'season_rules': [],
            'loop_settings': []
        }

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if self.token:
            headers['Authorization'] = f'Bearer {self.token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers)
            elif method == 'POST':
                if files:
                    # Remove Content-Type for file uploads
                    headers.pop('Content-Type', None)
                    response = requests.post(url, files=files, headers=headers)
                else:
                    response = requests.post(url, json=data, headers=headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    return True, response.json() if response.content else {}
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"   Error: {error_detail}")
                except:
                    print(f"   Response: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_user_registration(self):
        """Test user registration"""
        user_data = {
            "email": "test@test.com",
            "password": "test123",
            "name": "Test User"
        }
        success, response = self.run_test(
            "User Registration",
            "POST",
            "auth/register",
            200,
            data=user_data
        )
        if success and 'access_token' in response:
            self.token = response['access_token']
            self.created_resources['users'].append(response['user']['id'])
            return True
        return False

    def test_user_login(self):
        """Test user login"""
        login_data = {
            "email": "test@test.com",
            "password": "test123"
        }
        success, response = self.run_test(
            "User Login",
            "POST",
            "auth/login",
            200,
            data=login_data
        )
        if success and 'access_token' in response:
            self.token = response['access_token']
            return True
        return False

    def test_get_user_profile(self):
        """Test get current user profile"""
        success, response = self.run_test(
            "Get User Profile",
            "GET",
            "auth/me",
            200
        )
        return success

    def test_countries_crud(self):
        """Test countries CRUD operations"""
        # Create country
        country_data = {
            "name": "Test Country",
            "code": "TC",
            "currency": "EUR"
        }
        success, response = self.run_test(
            "Create Country",
            "POST",
            "countries",
            200,
            data=country_data
        )
        if not success:
            return False
        
        country_id = response['id']
        self.created_resources['countries'].append(country_id)

        # Get countries
        success, response = self.run_test(
            "Get Countries",
            "GET",
            "countries",
            200
        )
        if not success:
            return False

        # Delete country (cleanup)
        success, response = self.run_test(
            "Delete Country",
            "DELETE",
            f"countries/{country_id}",
            200
        )
        return success

    def test_customers_crud(self):
        """Test customers CRUD operations"""
        # Create customer
        customer_data = {
            "name": "Test Customer",
            "email": "customer@test.com",
            "company": "Test Company"
        }
        success, response = self.run_test(
            "Create Customer",
            "POST",
            "customers",
            200,
            data=customer_data
        )
        if not success:
            return False
        
        customer_id = response['id']
        self.created_resources['customers'].append(customer_id)

        # Get customers
        success, response = self.run_test(
            "Get Customers",
            "GET",
            "customers",
            200
        )
        return success

    def test_stores_crud(self):
        """Test stores CRUD operations"""
        # First create a country for the store
        country_data = {
            "name": "Germany",
            "code": "DE",
            "currency": "EUR"
        }
        success, country_response = self.run_test(
            "Create Country for Store",
            "POST",
            "countries",
            200,
            data=country_data
        )
        if not success:
            return False
        
        country_id = country_response['id']
        self.created_resources['countries'].append(country_id)

        # Create store
        store_data = {
            "name": "Test Store",
            "country_id": country_id,
            "city": "Berlin",
            "zip": "10115",
            "lat": 52.5200,
            "lng": 13.4050,
            "street": "Test Street",
            "street_number": "123",
            "external_id": "test_store_001"
        }
        success, response = self.run_test(
            "Create Store",
            "POST",
            "stores",
            200,
            data=store_data
        )
        if not success:
            return False
        
        store_id = response['id']
        self.created_resources['stores'].append(store_id)

        # Get stores
        success, response = self.run_test(
            "Get Stores",
            "GET",
            "stores",
            200
        )
        if not success:
            return False

        # Get stores with filters
        success, response = self.run_test(
            "Get Stores with Country Filter",
            "GET",
            f"stores?country_id={country_id}",
            200
        )
        return success

    def test_cpm_settings(self):
        """Test CPM settings"""
        # Need a country first
        country_data = {
            "name": "Austria",
            "code": "AT",
            "currency": "EUR"
        }
        success, country_response = self.run_test(
            "Create Country for CPM",
            "POST",
            "countries",
            200,
            data=country_data
        )
        if not success:
            return False
        
        country_id = country_response['id']
        self.created_resources['countries'].append(country_id)

        # Create CPM settings
        cpm_data = {
            "country_id": country_id,
            "base_cpm_10s": 12.50
        }
        success, response = self.run_test(
            "Create CPM Settings",
            "POST",
            "cpm-settings",
            200,
            data=cpm_data
        )
        if not success:
            return False

        # Get CPM settings
        success, response = self.run_test(
            "Get CPM Settings",
            "GET",
            "cpm-settings",
            200
        )
        return success

    def test_surcharges_crud(self):
        """Test surcharges CRUD operations"""
        # Need a country first
        country_data = {
            "name": "Switzerland",
            "code": "CH",
            "currency": "CHF"
        }
        success, country_response = self.run_test(
            "Create Country for Surcharge",
            "POST",
            "countries",
            200,
            data=country_data
        )
        if not success:
            return False
        
        country_id = country_response['id']
        self.created_resources['countries'].append(country_id)

        # Create surcharge
        surcharge_data = {
            "country_id": country_id,
            "name": "Time Targeting Surcharge",
            "type": "percentage",
            "value": 25.0,
            "condition_type": "time",
            "active": True
        }
        success, response = self.run_test(
            "Create Surcharge",
            "POST",
            "surcharges",
            200,
            data=surcharge_data
        )
        if not success:
            return False
        
        surcharge_id = response['id']
        self.created_resources['surcharges'].append(surcharge_id)

        # Get surcharges
        success, response = self.run_test(
            "Get Surcharges",
            "GET",
            "surcharges",
            200
        )
        if not success:
            return False

        # Update surcharge
        updated_data = {
            "country_id": country_id,
            "name": "Updated Time Targeting Surcharge",
            "type": "percentage",
            "value": 30.0,
            "condition_type": "time",
            "active": True
        }
        success, response = self.run_test(
            "Update Surcharge",
            "PUT",
            f"surcharges/{surcharge_id}",
            200,
            data=updated_data
        )
        return success

    def test_season_rules_crud(self):
        """Test season rules CRUD operations"""
        # Need a country first
        country_data = {
            "name": "Spain",
            "code": "ES",
            "currency": "EUR"
        }
        success, country_response = self.run_test(
            "Create Country for Season Rule",
            "POST",
            "countries",
            200,
            data=country_data
        )
        if not success:
            return False
        
        country_id = country_response['id']
        self.created_resources['countries'].append(country_id)

        # Create season rule
        season_data = {
            "country_id": country_id,
            "name": "Christmas Season",
            "start_month": 11,
            "end_month": 12,
            "multiplier": 1.5
        }
        success, response = self.run_test(
            "Create Season Rule",
            "POST",
            "season-rules",
            200,
            data=season_data
        )
        if not success:
            return False
        
        rule_id = response['id']
        self.created_resources['season_rules'].append(rule_id)

        # Get season rules
        success, response = self.run_test(
            "Get Season Rules",
            "GET",
            "season-rules",
            200
        )
        return success

    def test_loop_settings(self):
        """Test loop settings"""
        # Need a country first
        country_data = {
            "name": "Turkey",
            "code": "TR",
            "currency": "TRY"
        }
        success, country_response = self.run_test(
            "Create Country for Loop Settings",
            "POST",
            "countries",
            200,
            data=country_data
        )
        if not success:
            return False
        
        country_id = country_response['id']
        self.created_resources['countries'].append(country_id)

        # Create loop settings
        loop_data = {
            "country_id": country_id,
            "loop_length_seconds": 600,
            "ad_share_percentage": 25.0
        }
        success, response = self.run_test(
            "Create Loop Settings",
            "POST",
            "loop-settings",
            200,
            data=loop_data
        )
        if not success:
            return False

        # Get loop settings
        success, response = self.run_test(
            "Get Loop Settings",
            "GET",
            "loop-settings",
            200
        )
        return success

    def test_campaigns_and_line_items(self):
        """Test campaigns and line items workflow"""
        # Create prerequisites
        country_data = {
            "name": "Netherlands",
            "code": "NL",
            "currency": "EUR"
        }
        success, country_response = self.run_test(
            "Create Country for Campaign",
            "POST",
            "countries",
            200,
            data=country_data
        )
        if not success:
            return False
        
        country_id = country_response['id']
        self.created_resources['countries'].append(country_id)

        customer_data = {
            "name": "Campaign Customer",
            "email": "campaign@test.com",
            "company": "Campaign Company"
        }
        success, customer_response = self.run_test(
            "Create Customer for Campaign",
            "POST",
            "customers",
            200,
            data=customer_data
        )
        if not success:
            return False
        
        customer_id = customer_response['id']
        self.created_resources['customers'].append(customer_id)

        # Create campaign
        campaign_data = {
            "customer_id": customer_id,
            "name": "Test Campaign",
            "start_date": "2025-02-01",
            "end_date": "2025-02-28",
            "country_id": country_id
        }
        success, response = self.run_test(
            "Create Campaign",
            "POST",
            "campaigns",
            200,
            data=campaign_data
        )
        if not success:
            return False
        
        campaign_id = response['id']
        self.created_resources['campaigns'].append(campaign_id)

        # Get campaigns
        success, response = self.run_test(
            "Get Campaigns",
            "GET",
            "campaigns",
            200
        )
        if not success:
            return False

        # Get single campaign
        success, response = self.run_test(
            "Get Single Campaign",
            "GET",
            f"campaigns/{campaign_id}",
            200
        )
        if not success:
            return False

        # Create line item
        line_item_data = {
            "campaign_id": campaign_id,
            "name": "Test Line Item",
            "type": "standard",
            "start_date": "2025-02-01",
            "end_date": "2025-02-14",
            "spot_length": 15,
            "targeting_time": True,
            "targeting_geo": False,
            "selected_stores": []
        }
        success, response = self.run_test(
            "Create Line Item",
            "POST",
            "line-items",
            200,
            data=line_item_data
        )
        if not success:
            return False
        
        line_item_id = response['id']
        self.created_resources['line_items'].append(line_item_id)

        # Get line items
        success, response = self.run_test(
            "Get Line Items",
            "GET",
            f"line-items?campaign_id={campaign_id}",
            200
        )
        if not success:
            return False

        # Test pricing preview
        pricing_data = {
            "country_id": country_id,
            "start_date": "2025-02-01",
            "end_date": "2025-02-14",
            "spot_length": 15,
            "selected_stores": [],
            "targeting_time": True,
            "targeting_geo": False
        }
        success, response = self.run_test(
            "Pricing Preview",
            "POST",
            "pricing/preview",
            200,
            data=pricing_data
        )
        return success

    def test_forecast_endpoints(self):
        """Test forecast dashboard endpoints"""
        # Get forecast summary
        success, response = self.run_test(
            "Get Forecast Summary",
            "GET",
            "forecast/summary",
            200
        )
        if not success:
            return False

        # Get time series
        success, response = self.run_test(
            "Get Forecast Time Series",
            "GET",
            "forecast/time-series",
            200
        )
        if not success:
            return False

        # Get heatmap
        success, response = self.run_test(
            "Get Forecast Heatmap",
            "GET",
            "forecast/heatmap",
            200
        )
        if not success:
            return False

        # Get country comparison
        success, response = self.run_test(
            "Get Country Comparison",
            "GET",
            "forecast/country-comparison",
            200
        )
        return success

    def test_stats_overview(self):
        """Test stats overview endpoint"""
        success, response = self.run_test(
            "Get Stats Overview",
            "GET",
            "stats/overview",
            200
        )
        return success

    def test_import_functionality(self):
        """Test import endpoints with sample data"""
        # Test store import with JSON data
        sample_store_data = {
            "players": [
                {
                    "id": "test_store_import",
                    "name": "Imported Test Store",
                    "location": {
                        "city": "Munich",
                        "zip": "80331",
                        "lat": 48.1351,
                        "lon": 11.5820,
                        "country_code": "DE"
                    }
                }
            ]
        }
        
        # Create a temporary JSON file
        import tempfile
        import os
        
        with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as f:
            json.dump(sample_store_data, f)
            temp_file_path = f.name
        
        try:
            with open(temp_file_path, 'rb') as f:
                files = {'file': ('test_stores.json', f, 'application/json')}
                success, response = self.run_test(
                    "Import Stores",
                    "POST",
                    "import/stores",
                    200,
                    files=files
                )
        finally:
            os.unlink(temp_file_path)
        
        return success

    def run_all_tests(self):
        """Run all API tests"""
        print("🚀 Starting DOOH Planner API Tests")
        print(f"📍 Base URL: {self.base_url}")
        print("=" * 60)

        # Authentication tests
        print("\n📋 AUTHENTICATION TESTS")
        if not self.test_user_registration():
            print("⚠️  Registration failed, trying login...")
            if not self.test_user_login():
                print("❌ Authentication failed completely. Stopping tests.")
                return False
        
        self.test_get_user_profile()

        # Core functionality tests
        print("\n📋 CORE FUNCTIONALITY TESTS")
        self.test_countries_crud()
        self.test_customers_crud()
        self.test_stores_crud()
        
        print("\n📋 PRICING & SETTINGS TESTS")
        self.test_cpm_settings()
        self.test_surcharges_crud()
        self.test_season_rules_crud()
        self.test_loop_settings()
        
        print("\n📋 CAMPAIGN MANAGEMENT TESTS")
        self.test_campaigns_and_line_items()
        
        print("\n📋 DASHBOARD & ANALYTICS TESTS")
        self.test_forecast_endpoints()
        self.test_stats_overview()
        
        print("\n📋 IMPORT FUNCTIONALITY TESTS")
        self.test_import_functionality()

        # Print results
        print("\n" + "=" * 60)
        print(f"📊 TEST RESULTS")
        print(f"✅ Tests passed: {self.tests_passed}/{self.tests_run}")
        print(f"❌ Tests failed: {self.tests_run - self.tests_passed}/{self.tests_run}")
        
        success_rate = (self.tests_passed / self.tests_run * 100) if self.tests_run > 0 else 0
        print(f"📈 Success rate: {success_rate:.1f}%")
        
        if success_rate >= 80:
            print("🎉 Backend API tests mostly successful!")
            return True
        else:
            print("⚠️  Backend API has significant issues")
            return False

def main():
    tester = DOOHPlannerAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())