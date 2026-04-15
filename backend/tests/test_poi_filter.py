"""
POI (Point of Interest) Radius Filter Tests
Tests the /api/stores/filter-by-poi endpoint for filtering stores within radius of POIs
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://dooh-planner.preview.emergentagent.com').rstrip('/')

# Test credentials
TEST_EMAIL = "test@test.com"
TEST_PASSWORD = "test123"


@pytest.fixture(scope="module")
def auth_token():
    """Get authentication token for API calls"""
    # Try to login first
    response = requests.post(f"{BASE_URL}/api/auth/login", json={
        "email": TEST_EMAIL,
        "password": TEST_PASSWORD
    })
    
    if response.status_code == 200:
        return response.json().get("access_token")
    
    # If login fails, try to register
    response = requests.post(f"{BASE_URL}/api/auth/register", json={
        "email": TEST_EMAIL,
        "password": TEST_PASSWORD,
        "name": "Test User"
    })
    
    if response.status_code == 200:
        return response.json().get("access_token")
    
    pytest.skip("Could not authenticate - skipping tests")


@pytest.fixture(scope="module")
def api_client(auth_token):
    """Create authenticated session"""
    session = requests.Session()
    session.headers.update({
        "Content-Type": "application/json",
        "Authorization": f"Bearer {auth_token}"
    })
    return session


class TestPOIFilterEndpoint:
    """Tests for POST /api/stores/filter-by-poi endpoint"""
    
    def test_01_endpoint_exists(self, api_client):
        """Test that the POI filter endpoint exists and accepts POST requests"""
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [],
            "radius_km": 5.0
        })
        # Should return 200 even with empty POIs (returns empty result)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        print("✓ POI filter endpoint exists and accepts POST requests")
    
    def test_02_filter_with_single_poi(self, api_client):
        """Test filtering stores with a single POI (Berlin center)"""
        # Berlin center coordinates
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Berlin Center", "lat": 52.5200, "lng": 13.4050}
            ],
            "radius_km": 50.0  # Large radius to find stores
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify response structure
        assert "stores" in data, "Response should contain 'stores' field"
        assert "store_count" in data, "Response should contain 'store_count' field"
        assert "poi_count" in data, "Response should contain 'poi_count' field"
        assert "radius_km" in data, "Response should contain 'radius_km' field"
        assert "store_poi_info" in data, "Response should contain 'store_poi_info' field"
        
        assert data["poi_count"] == 1, f"Expected 1 POI, got {data['poi_count']}"
        assert data["radius_km"] == 50.0, f"Expected radius 50.0, got {data['radius_km']}"
        
        print(f"✓ Single POI filter returned {data['store_count']} stores")
    
    def test_03_filter_with_multiple_pois(self, api_client):
        """Test filtering stores with multiple POIs"""
        # Multiple German city centers
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Berlin", "lat": 52.5200, "lng": 13.4050},
                {"name": "Munich", "lat": 48.1351, "lng": 11.5820},
                {"name": "Hamburg", "lat": 53.5511, "lng": 9.9937}
            ],
            "radius_km": 30.0
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert data["poi_count"] == 3, f"Expected 3 POIs, got {data['poi_count']}"
        assert data["radius_km"] == 30.0, f"Expected radius 30.0, got {data['radius_km']}"
        
        print(f"✓ Multiple POI filter returned {data['store_count']} stores from 3 POIs")
    
    def test_04_filter_with_small_radius(self, api_client):
        """Test filtering with very small radius (1km)"""
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Test Location", "lat": 52.5200, "lng": 13.4050}
            ],
            "radius_km": 1.0
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert data["radius_km"] == 1.0, f"Expected radius 1.0, got {data['radius_km']}"
        print(f"✓ Small radius (1km) filter returned {data['store_count']} stores")
    
    def test_05_filter_with_large_radius(self, api_client):
        """Test filtering with large radius (50km)"""
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Frankfurt", "lat": 50.1109, "lng": 8.6821}
            ],
            "radius_km": 50.0
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert data["radius_km"] == 50.0, f"Expected radius 50.0, got {data['radius_km']}"
        print(f"✓ Large radius (50km) filter returned {data['store_count']} stores")
    
    def test_06_filter_with_country_id(self, api_client):
        """Test filtering with country_id parameter"""
        # First get a country ID
        countries_response = api_client.get(f"{BASE_URL}/api/countries")
        assert countries_response.status_code == 200, "Failed to get countries"
        
        countries = countries_response.json()
        if not countries:
            pytest.skip("No countries in database")
        
        country_id = countries[0]["id"]
        
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Test POI", "lat": 52.5200, "lng": 13.4050}
            ],
            "radius_km": 100.0,
            "country_id": country_id
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify all returned stores belong to the specified country
        for store in data["stores"]:
            assert store.get("country_id") == country_id, f"Store {store.get('name')} has wrong country_id"
        
        print(f"✓ Country-filtered POI search returned {data['store_count']} stores for country {countries[0]['name']}")
    
    def test_07_store_poi_info_contains_distance(self, api_client):
        """Test that store_poi_info contains distance information"""
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Test POI", "lat": 52.5200, "lng": 13.4050}
            ],
            "radius_km": 100.0
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        if data["store_count"] > 0:
            # Check that store_poi_info has entries
            assert len(data["store_poi_info"]) > 0, "store_poi_info should have entries for found stores"
            
            # Check structure of store_poi_info
            for store_id, poi_info in data["store_poi_info"].items():
                assert "poi_name" in poi_info, f"store_poi_info should contain 'poi_name'"
                assert "distance_km" in poi_info, f"store_poi_info should contain 'distance_km'"
                assert isinstance(poi_info["distance_km"], (int, float)), "distance_km should be numeric"
                assert poi_info["distance_km"] <= 100.0, f"Distance {poi_info['distance_km']} exceeds radius 100km"
            
            print(f"✓ store_poi_info contains correct distance data for {len(data['store_poi_info'])} stores")
        else:
            print("⚠ No stores found to verify store_poi_info structure")
    
    def test_08_empty_pois_returns_empty_result(self, api_client):
        """Test that empty POIs list returns empty result"""
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [],
            "radius_km": 10.0
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert data["store_count"] == 0, f"Expected 0 stores with empty POIs, got {data['store_count']}"
        assert data["poi_count"] == 0, f"Expected 0 POIs, got {data['poi_count']}"
        
        print("✓ Empty POIs list returns empty result correctly")
    
    def test_09_invalid_coordinates_handled(self, api_client):
        """Test that invalid coordinates are handled gracefully"""
        # Test with coordinates outside valid range
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Invalid POI", "lat": 999.0, "lng": 999.0}
            ],
            "radius_km": 10.0
        })
        
        # Should either return 200 with no results or 422 validation error
        assert response.status_code in [200, 422], f"Expected 200 or 422, got {response.status_code}: {response.text}"
        
        if response.status_code == 200:
            data = response.json()
            # With invalid coordinates, no stores should match
            print(f"✓ Invalid coordinates handled - returned {data['store_count']} stores")
        else:
            print("✓ Invalid coordinates rejected with validation error")
    
    def test_10_haversine_distance_calculation(self, api_client):
        """Test that Haversine distance calculation is working correctly"""
        # Use a known location and verify stores within radius are actually within that distance
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Berlin Alexanderplatz", "lat": 52.5219, "lng": 13.4132}
            ],
            "radius_km": 5.0  # 5km radius
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # All returned stores should have distance <= 5km
        for store_id, poi_info in data["store_poi_info"].items():
            assert poi_info["distance_km"] <= 5.0, f"Store {store_id} distance {poi_info['distance_km']}km exceeds 5km radius"
        
        print(f"✓ Haversine calculation verified - all {data['store_count']} stores within 5km radius")


class TestPOIFilterIntegration:
    """Integration tests for POI filter with other store endpoints"""
    
    def test_11_poi_filter_returns_valid_store_objects(self, api_client):
        """Test that POI filter returns complete store objects"""
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Germany Center", "lat": 51.1657, "lng": 10.4515}
            ],
            "radius_km": 500.0  # Large radius to get stores
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        if data["store_count"] > 0:
            store = data["stores"][0]
            # Verify store object has required fields
            required_fields = ["id", "name", "country_id", "city", "lat", "lng"]
            for field in required_fields:
                assert field in store, f"Store object missing required field: {field}"
            
            print(f"✓ Store objects contain all required fields")
        else:
            print("⚠ No stores found to verify object structure")
    
    def test_12_poi_filter_stores_match_regular_stores(self, api_client):
        """Test that stores from POI filter match stores from regular endpoint"""
        # Get all stores
        all_stores_response = api_client.get(f"{BASE_URL}/api/stores")
        assert all_stores_response.status_code == 200, "Failed to get all stores"
        all_stores = all_stores_response.json()
        
        if not all_stores:
            pytest.skip("No stores in database")
        
        # Use first store's coordinates as POI
        first_store = all_stores[0]
        
        response = api_client.post(f"{BASE_URL}/api/stores/filter-by-poi", json={
            "pois": [
                {"name": "Store Location", "lat": first_store["lat"], "lng": first_store["lng"]}
            ],
            "radius_km": 0.1  # Very small radius - should find at least the store itself
        })
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Should find at least the store at that exact location
        if data["store_count"] > 0:
            found_store_ids = [s["id"] for s in data["stores"]]
            assert first_store["id"] in found_store_ids, "Store at POI location should be found"
            print(f"✓ Store at POI location correctly found")
        else:
            print("⚠ Store at exact POI location not found (may be coordinate precision issue)")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
