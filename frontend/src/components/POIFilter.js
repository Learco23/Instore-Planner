import React, { useState, useRef } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Slider } from './ui/slider';
import { useTranslation } from 'react-i18next';
import { filterStoresByPOI } from '../services/api';
import { toast } from 'sonner';
import { 
  MapPin, 
  Upload, 
  X, 
  Loader2, 
  FileText,
  Target,
  CheckCircle2
} from 'lucide-react';

const POIFilter = ({ 
  onStoresFiltered, 
  countryId = null,
  onClose,
  className = ""
}) => {
  const { t } = useTranslation();
  const fileInputRef = useRef(null);
  
  const [pois, setPois] = useState([]);
  const [radiusKm, setRadiusKm] = useState(5);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target.result;
        const lines = text.split('\n').filter(line => line.trim());
        
        if (lines.length === 0) {
          toast.error(t('poi.noValidPois', 'Keine gültigen POIs gefunden'));
          return;
        }

        // Detect column structure from header
        const headerLine = lines[0].toLowerCase();
        const headerParts = lines[0].split(/[,;\t]/).map(p => p.trim().toLowerCase());
        
        // Find column indices for lat/lng
        let latIndex = -1;
        let lngIndex = -1;
        let nameIndex = 0; // Default to first column
        
        headerParts.forEach((col, idx) => {
          if (col === 'lat' || col === 'latitude' || col === 'breitengrad') latIndex = idx;
          if (col === 'lng' || col === 'longitude' || col === 'längengrad' || col === 'long') lngIndex = idx;
          if (col === 'name' || col === 'firmierung' || col === 'bezeichnung' || col === 'ort') nameIndex = idx;
        });
        
        // Check if header row exists
        const hasHeader = headerLine.includes('lat') || headerLine.includes('lng') || 
                         headerLine.includes('name') || headerLine.includes('firmierung') ||
                         headerLine.includes('longitude') || headerLine.includes('latitude');
        const startIndex = hasHeader ? 1 : 0;
        
        // If no lat/lng columns found in header, assume simple format: Name, Lat, Lng
        if (latIndex === -1 || lngIndex === -1) {
          latIndex = 1;
          lngIndex = 2;
          nameIndex = 0;
        }
        
        const parsedPois = [];
        for (let i = startIndex; i < lines.length; i++) {
          const parts = lines[i].split(/[,;\t]/).map(p => p.trim());
          
          if (parts.length > Math.max(latIndex, lngIndex, nameIndex)) {
            const name = parts[nameIndex] || `POI ${i}`;
            const lat = parseFloat(parts[latIndex]);
            const lng = parseFloat(parts[lngIndex]);
            
            if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
              parsedPois.push({ name, lat, lng });
            }
          }
        }
        
        if (parsedPois.length === 0) {
          toast.error(t('poi.noValidPois', 'Keine gültigen POIs gefunden'));
          return;
        }
        
        setPois(parsedPois);
        setResult(null);
        toast.success(t('poi.poisLoaded', '{{count}} POIs geladen', { count: parsedPois.length }));
      } catch (error) {
        toast.error(t('poi.parseError', 'Fehler beim Parsen der Datei'));
        console.error(error);
      }
    };
    reader.readAsText(file);
  };

  const handleFilter = async () => {
    if (pois.length === 0) {
      toast.error(t('poi.noPoisSelected', 'Keine POIs ausgewählt'));
      return;
    }

    try {
      setLoading(true);
      const response = await filterStoresByPOI({
        pois,
        radius_km: radiusKm,
        country_id: countryId
      });
      
      setResult(response.data);
      
      if (response.data.stores.length === 0) {
        toast.warning(t('poi.noStoresFound', 'Keine Stores im Umkreis gefunden'));
      } else {
        toast.success(t('poi.storesFound', '{{count}} Stores gefunden', { count: response.data.stores.length }));
        onStoresFiltered(response.data.stores, response.data.store_poi_info);
      }
    } catch (error) {
      toast.error(t('poi.filterError', 'Fehler beim Filtern'));
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const removePoi = (index) => {
    setPois(prev => prev.filter((_, i) => i !== index));
    setResult(null);
  };

  const clearAll = () => {
    setPois([]);
    setResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <Card className={`border-[#E5E7EB] rounded-sm shadow-sm ${className}`}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Target className="w-4 h-4 text-[#DF0000]" />
            {t('poi.title', 'POI Umkreissuche')}
          </CardTitle>
          {onClose && (
            <Button variant="ghost" size="sm" onClick={onClose} className="h-6 w-6 p-0">
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* File Upload */}
        <div>
          <Label className="text-xs font-medium text-[#5E6470] mb-1.5 block">
            {t('poi.uploadCsv', 'POI-Liste hochladen (CSV)')}
          </Label>
          <div 
            className="border-2 border-dashed border-[#E5E7EB] rounded-sm p-4 text-center hover:border-[#DF0000] transition-colors cursor-pointer"
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
            <Upload className="w-6 h-6 mx-auto text-[#5E6470] mb-2" />
            <p className="text-xs text-[#5E6470]">
              {t('poi.csvFormat', 'Format: Name, Lat, Lng')}
            </p>
          </div>
        </div>

        {/* POI List */}
        {pois.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="text-xs font-medium text-[#5E6470]">
                {t('poi.loadedPois', 'Geladene POIs')} ({pois.length})
              </Label>
              <Button variant="ghost" size="sm" onClick={clearAll} className="h-6 text-xs">
                {t('common.clearAll', 'Alle löschen')}
              </Button>
            </div>
            <div className="max-h-32 overflow-y-auto space-y-1">
              {pois.map((poi, index) => (
                <div key={index} className="flex items-center justify-between text-xs bg-[#F9FAFB] px-2 py-1 rounded">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3 h-3 text-[#DF0000]" />
                    <span className="font-medium">{poi.name}</span>
                    <span className="text-[#5E6470]">({poi.lat.toFixed(4)}, {poi.lng.toFixed(4)})</span>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => removePoi(index)} className="h-5 w-5 p-0">
                    <X className="w-3 h-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Radius Slider */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <Label className="text-xs font-medium text-[#5E6470]">
              {t('poi.radius', 'Umkreis')}
            </Label>
            <span className="text-sm font-bold text-[#DF0000]">{radiusKm} km</span>
          </div>
          <Slider
            value={[radiusKm]}
            onValueChange={(value) => setRadiusKm(value[0])}
            min={1}
            max={50}
            step={1}
            className="w-full"
          />
          <div className="flex justify-between text-[10px] text-[#5E6470] mt-1">
            <span>1 km</span>
            <span>25 km</span>
            <span>50 km</span>
          </div>
        </div>

        {/* Filter Button */}
        <Button 
          onClick={handleFilter} 
          disabled={pois.length === 0 || loading}
          className="w-full bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
          data-testid="poi-filter-btn"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              {t('poi.filtering', 'Filtern...')}
            </>
          ) : (
            <>
              <Target className="w-4 h-4 mr-2" />
              {t('poi.applyFilter', 'Stores im Umkreis finden')}
            </>
          )}
        </Button>

        {/* Result */}
        {result && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-sm">
            <div className="flex items-center gap-2 text-green-700">
              <CheckCircle2 className="w-4 h-4" />
              <span className="text-sm font-medium">
                {t('poi.resultFound', '{{count}} Stores in {{radius}} km Umkreis von {{pois}} POIs gefunden', {
                  count: result.store_count,
                  radius: result.radius_km,
                  pois: result.poi_count
                })}
              </span>
            </div>
          </div>
        )}

        {/* Help Text */}
        <div className="text-[10px] text-[#5E6470] bg-[#F9FAFB] p-2 rounded">
          <p className="font-medium mb-1">{t('poi.csvExample', 'CSV Beispiel')}:</p>
          <code className="block bg-white p-1 rounded text-[9px] mb-2">
            Name,Lat,Lng<br/>
            Konkurrent A,52.5200,13.4050
          </code>
          <p className="text-[9px] text-[#5E6470]">
            {t('poi.csvHint', 'Auch Spalten wie "Firmierung", "latitude", "longitude" werden automatisch erkannt.')}
          </p>
        </div>
      </CardContent>
    </Card>
  );
};

export default POIFilter;
