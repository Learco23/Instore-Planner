"""
POI (Point of Interest) filtering services
"""
from math import radians, cos, sin, asin, sqrt
from typing import List

from core.database import db
from models.base import POI, POIFilterRequest


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate the great circle distance in kilometers between two points on earth"""
    lat1, lon1, lat2, lon2 = map(radians, [lat1, lon1, lat2, lon2])
    
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
    c = 2 * asin(sqrt(a))
    
    r = 6371  # Earth radius in kilometers
    return c * r


async def filter_stores_by_poi(request: POIFilterRequest) -> dict:
    """Filter stores within radius of given POIs with detailed mapping"""
    query = {}
    if request.country_id:
        query["country_id"] = request.country_id
    
    all_stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    
    matching_stores = []
    matching_store_ids = set()
    store_poi_distances = {}
    poi_stores_map = {poi.name: [] for poi in request.pois}
    store_all_pois = {}
    
    for store in all_stores:
        store_lat = store.get("lat")
        store_lng = store.get("lng")
        
        if store_lat is None or store_lng is None:
            continue
        
        store_id = store.get("id")
        store_pois = []
        closest_poi = None
        closest_distance = float('inf')
        
        for poi in request.pois:
            distance = haversine_distance(store_lat, store_lng, poi.lat, poi.lng)
            if distance <= request.radius_km:
                store_pois.append({
                    "poi_name": poi.name,
                    "distance_km": round(distance, 2)
                })
                
                poi_stores_map[poi.name].append({
                    "store_id": store_id,
                    "store_name": store.get("name"),
                    "city": store.get("city"),
                    "distance_km": round(distance, 2)
                })
                
                if distance < closest_distance:
                    closest_distance = distance
                    closest_poi = poi
        
        if closest_poi:
            if store_id not in matching_store_ids:
                matching_stores.append(store)
                matching_store_ids.add(store_id)
            
            store_poi_distances[store_id] = {
                "poi_name": closest_poi.name,
                "distance_km": round(closest_distance, 2),
                "is_duplicate": len(store_pois) > 1
            }
            store_all_pois[store_id] = sorted(store_pois, key=lambda x: x["distance_km"])
    
    for poi_name in poi_stores_map:
        poi_stores_map[poi_name] = sorted(poi_stores_map[poi_name], key=lambda x: x["distance_km"])
    
    duplicate_count = sum(1 for info in store_poi_distances.values() if info.get("is_duplicate"))
    
    return {
        "stores": matching_stores,
        "store_count": len(matching_stores),
        "poi_count": len(request.pois),
        "radius_km": request.radius_km,
        "store_poi_info": store_poi_distances,
        "poi_stores_map": poi_stores_map,
        "store_all_pois": store_all_pois,
        "duplicate_count": duplicate_count
    }
