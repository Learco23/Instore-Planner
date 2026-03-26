import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default markers in Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const StoreMap = ({ stores = [], selectedStores = [], onStoreSelect, height = '100%' }) => {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markersRef = useRef([]);

  useEffect(() => {
    if (!mapRef.current) return;

    // Initialize map
    if (!mapInstance.current) {
      mapInstance.current = L.map(mapRef.current).setView([48.5, 10], 5);
      
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
      }).addTo(mapInstance.current);
    }

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapInstance.current) return;

    // Clear existing markers
    markersRef.current.forEach(marker => marker.remove());
    markersRef.current = [];

    if (stores.length === 0) return;

    // Add markers for each store
    const bounds = [];
    stores.forEach((store) => {
      if (!store.lat || !store.lng) return;

      const isSelected = selectedStores.includes(store.id);
      
      // Create custom icon
      const markerColor = isSelected ? '#DF0000' : '#5E6470';
      const icon = L.divIcon({
        className: 'custom-marker',
        html: `
          <div style="
            width: 24px;
            height: 24px;
            background: ${markerColor};
            border: 2px solid white;
            border-radius: 50%;
            box-shadow: 0 2px 4px rgba(0,0,0,0.3);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
          ">
            ${isSelected ? '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      const marker = L.marker([store.lat, store.lng], { icon })
        .addTo(mapInstance.current)
        .bindPopup(`
          <div style="min-width: 150px;">
            <strong style="font-family: Manrope;">${store.name}</strong><br/>
            <span style="color: #5E6470; font-size: 12px;">${store.city}, ${store.zip}</span><br/>
            ${store.street ? `<span style="color: #5E6470; font-size: 12px;">${store.street} ${store.street_number}</span>` : ''}
          </div>
        `);

      if (onStoreSelect) {
        marker.on('click', () => {
          onStoreSelect(store.id);
        });
      }

      markersRef.current.push(marker);
      bounds.push([store.lat, store.lng]);
    });

    // Fit map to bounds
    if (bounds.length > 0) {
      mapInstance.current.fitBounds(bounds, { padding: [20, 20], maxZoom: 12 });
    }
  }, [stores, selectedStores, onStoreSelect]);

  return (
    <div 
      ref={mapRef} 
      style={{ height, width: '100%' }}
      data-testid="store-map"
    />
  );
};

export default StoreMap;
