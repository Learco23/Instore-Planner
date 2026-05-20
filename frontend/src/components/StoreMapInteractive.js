import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet-draw';
import 'leaflet-draw/dist/leaflet.draw.css';
import { Button } from './ui/button';
import { MousePointer2, Pentagon, Trash2, Hand } from 'lucide-react';

// Fix for default markers in Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

/**
 * Interactive Store Map with selection capabilities:
 * - Click on individual markers to select/deselect stores
 * - Draw polygon to select all stores within
 * - Lasso/rectangle selection
 */
const StoreMapInteractive = ({ 
  stores = [], 
  selectedStores = [], 
  onStoreSelect,
  onMultiSelect,
  height = '400px',
  enableDrawing = true 
}) => {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markersRef = useRef([]);
  const drawnItemsRef = useRef(null);
  const drawControlRef = useRef(null);
  const initialFitDoneRef = useRef(false);
  const lastStoresKeyRef = useRef('');
  const [selectionMode, setSelectionMode] = useState('click'); // 'click', 'polygon', 'rectangle'
  const [isDrawing, setIsDrawing] = useState(false);

  // Initialize map
  useEffect(() => {
    if (!mapRef.current) return;

    if (!mapInstance.current) {
      mapInstance.current = L.map(mapRef.current, {
        scrollWheelZoom: true,
        doubleClickZoom: true
      }).setView([48.5, 10], 5);
      
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
      }).addTo(mapInstance.current);

      // Initialize drawn items layer
      drawnItemsRef.current = new L.FeatureGroup();
      mapInstance.current.addLayer(drawnItemsRef.current);
    }

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  // Setup drawing controls
  useEffect(() => {
    if (!mapInstance.current || !enableDrawing) return;

    // Remove existing draw control
    if (drawControlRef.current) {
      mapInstance.current.removeControl(drawControlRef.current);
    }

    // We won't add the default Leaflet draw toolbar - we'll use our custom buttons
    // But we need to handle draw events

    const handleDrawCreated = (e) => {
      const layer = e.layer;
      drawnItemsRef.current.addLayer(layer);

      // Get stores within the drawn shape
      const bounds = layer.getBounds ? layer.getBounds() : null;
      const polygon = layer.getLatLngs ? layer.getLatLngs()[0] : null;

      if (polygon && onMultiSelect) {
        const storesInPolygon = stores.filter(store => {
          if (!store.lat || !store.lng) return false;
          return isPointInPolygon([store.lat, store.lng], polygon);
        });
        
        if (storesInPolygon.length > 0) {
          onMultiSelect(storesInPolygon.map(s => s.id));
        }
      } else if (bounds && onMultiSelect) {
        const storesInBounds = stores.filter(store => {
          if (!store.lat || !store.lng) return false;
          return bounds.contains([store.lat, store.lng]);
        });
        
        if (storesInBounds.length > 0) {
          onMultiSelect(storesInBounds.map(s => s.id));
        }
      }

      // Clear the drawn shape after selection
      setTimeout(() => {
        drawnItemsRef.current.clearLayers();
      }, 500);

      setIsDrawing(false);
      setSelectionMode('click');
    };

    mapInstance.current.on(L.Draw.Event.CREATED, handleDrawCreated);

    return () => {
      if (mapInstance.current) {
        mapInstance.current.off(L.Draw.Event.CREATED, handleDrawCreated);
      }
    };
  }, [stores, onMultiSelect, enableDrawing]);

  // Helper function to check if a point is inside a polygon
  const isPointInPolygon = (point, polygon) => {
    const [y, x] = point;
    let inside = false;
    
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const yi = polygon[i].lat, xi = polygon[i].lng;
      const yj = polygon[j].lat, xj = polygon[j].lng;
      
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    
    return inside;
  };

  // Start drawing polygon
  const startPolygonDraw = () => {
    if (!mapInstance.current) return;
    
    setIsDrawing(true);
    setSelectionMode('polygon');
    
    // Clear previous drawings
    drawnItemsRef.current.clearLayers();

    // Start polygon draw
    const polygonDrawer = new L.Draw.Polygon(mapInstance.current, {
      shapeOptions: {
        color: '#DF0000',
        fillColor: '#DF0000',
        fillOpacity: 0.2,
        weight: 2
      },
      allowIntersection: false,
      showArea: true
    });
    polygonDrawer.enable();
  };

  // Start drawing rectangle
  const startRectangleDraw = () => {
    if (!mapInstance.current) return;
    
    setIsDrawing(true);
    setSelectionMode('rectangle');
    
    // Clear previous drawings
    drawnItemsRef.current.clearLayers();

    // Start rectangle draw
    const rectangleDrawer = new L.Draw.Rectangle(mapInstance.current, {
      shapeOptions: {
        color: '#DF0000',
        fillColor: '#DF0000',
        fillOpacity: 0.2,
        weight: 2
      }
    });
    rectangleDrawer.enable();
  };

  // Cancel drawing
  const cancelDrawing = () => {
    setIsDrawing(false);
    setSelectionMode('click');
    drawnItemsRef.current.clearLayers();
  };

  // Update markers when stores or selection changes
  useEffect(() => {
    if (!mapInstance.current) return;

    // Clear existing markers
    markersRef.current.forEach(marker => marker.remove());
    markersRef.current = [];

    if (stores.length === 0) return;

    // Check if stores have changed (not just selection)
    const storesKey = stores.map(s => s.id).sort().join(',');
    const storesChanged = storesKey !== lastStoresKeyRef.current;
    lastStoresKeyRef.current = storesKey;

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
            transition: transform 0.15s ease;
          " onmouseover="this.style.transform='scale(1.2)'" onmouseout="this.style.transform='scale(1)'">
            ${isSelected ? '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      const marker = L.marker([store.lat, store.lng], { icon })
        .addTo(mapInstance.current)
        .bindPopup(`
          <div style="min-width: 180px; font-family: system-ui, sans-serif;">
            <strong style="font-size: 14px;">${store.name}</strong><br/>
            <span style="color: #5E6470; font-size: 12px;">${store.city}, ${store.zip}</span><br/>
            ${store.street ? `<span style="color: #5E6470; font-size: 12px;">${store.street} ${store.street_number || ''}</span><br/>` : ''}
            <span style="color: ${isSelected ? '#DF0000' : '#5E6470'}; font-size: 11px; font-weight: 500;">
              ${isSelected ? '✓ Ausgewählt' : 'Klicken zum Auswählen'}
            </span>
          </div>
        `);

      if (onStoreSelect && selectionMode === 'click') {
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onStoreSelect(store.id);
        });
      }

      markersRef.current.push(marker);
      bounds.push([store.lat, store.lng]);
    });

    // Only fit bounds on initial load OR when stores list actually changes
    // Do NOT fit bounds when just selection or mode changes
    if (bounds.length > 0 && (!initialFitDoneRef.current || storesChanged)) {
      mapInstance.current.fitBounds(bounds, { padding: [20, 20], maxZoom: 12 });
      initialFitDoneRef.current = true;
    }
  }, [stores, selectedStores, onStoreSelect, selectionMode]);

  return (
    <div className="relative">
      {/* Selection Mode Toolbar */}
      {enableDrawing && (
        <div className="absolute top-2 left-2 z-[1000] flex gap-1 bg-white rounded-sm shadow-lg p-1 border border-[#E5E7EB]">
          <Button
            size="sm"
            variant={selectionMode === 'click' && !isDrawing ? 'default' : 'outline'}
            className={`rounded-sm h-8 px-2 ${selectionMode === 'click' && !isDrawing ? 'bg-[#DF0000] hover:bg-[#B30000] text-white' : ''}`}
            onClick={() => { cancelDrawing(); setSelectionMode('click'); }}
            title="Einzelauswahl (Klick)"
            data-testid="map-select-click"
          >
            <MousePointer2 className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant={selectionMode === 'polygon' ? 'default' : 'outline'}
            className={`rounded-sm h-8 px-2 ${selectionMode === 'polygon' ? 'bg-[#DF0000] hover:bg-[#B30000] text-white' : ''}`}
            onClick={startPolygonDraw}
            disabled={isDrawing && selectionMode !== 'polygon'}
            title="Polygon zeichnen"
            data-testid="map-select-polygon"
          >
            <Pentagon className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant={selectionMode === 'rectangle' ? 'default' : 'outline'}
            className={`rounded-sm h-8 px-2 ${selectionMode === 'rectangle' ? 'bg-[#DF0000] hover:bg-[#B30000] text-white' : ''}`}
            onClick={startRectangleDraw}
            disabled={isDrawing && selectionMode !== 'rectangle'}
            title="Rechteck zeichnen"
            data-testid="map-select-rectangle"
          >
            <Hand className="w-4 h-4" />
          </Button>
          {isDrawing && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-sm h-8 px-2 text-[#EF4444] border-[#EF4444]"
              onClick={cancelDrawing}
              title="Abbrechen"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>
      )}

      {/* Drawing Instructions */}
      {isDrawing && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-[1000] bg-[#DF0000] text-white text-sm px-4 py-2 rounded-sm shadow-lg">
          {selectionMode === 'polygon' 
            ? 'Klicken Sie, um Punkte zu setzen. Doppelklick zum Abschließen.'
            : 'Ziehen Sie ein Rechteck auf der Karte.'}
        </div>
      )}

      {/* Map Container */}
      <div 
        ref={mapRef} 
        style={{ height, width: '100%' }}
        data-testid="store-map-interactive"
      />

      {/* Selection Info */}
      {selectedStores.length > 0 && (
        <div className="absolute bottom-2 left-2 z-[1000] bg-white/95 backdrop-blur-sm text-sm px-3 py-2 rounded-sm shadow-lg border border-[#E5E7EB]">
          <span className="font-medium text-[#DF0000]">{selectedStores.length}</span>
          <span className="text-[#5E6470]"> Store{selectedStores.length !== 1 ? 's' : ''} ausgewählt</span>
        </div>
      )}
    </div>
  );
};

export default StoreMapInteractive;
