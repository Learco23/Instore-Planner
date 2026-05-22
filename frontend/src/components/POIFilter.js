import React, { useState, useRef } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Slider } from './ui/slider';
import { Checkbox } from './ui/checkbox';
import { useTranslation } from 'react-i18next';
import { filterStoresByPOI } from '../services/api';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import { 
  MapPin, 
  Upload, 
  X, 
  Loader2, 
  Target,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Filter,
  Trash2,
  Download,
  FileDown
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
  const [expandedPois, setExpandedPois] = useState({});
  const [selectedStoreIds, setSelectedStoreIds] = useState(new Set());

  // Helper function to parse CSV line with proper quote handling
  const parseCSVLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if ((char === ',' || char === ';' || char === '\t') && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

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
        let nameIndex = 0;
        
        headerParts.forEach((col, idx) => {
          if (col === 'lat' || col === 'latitude' || col === 'breitengrad') latIndex = idx;
          if (col === 'lng' || col === 'longitude' || col === 'längengrad' || col === 'long') lngIndex = idx;
          if (col === 'name' || col === 'firmierung' || col === 'bezeichnung' || col === 'ort') nameIndex = idx;
        });
        
        const hasHeader = headerLine.includes('lat') || headerLine.includes('lng') || 
                         headerLine.includes('name') || headerLine.includes('firmierung') ||
                         headerLine.includes('longitude') || headerLine.includes('latitude');
        const startIndex = hasHeader ? 1 : 0;
        
        if (latIndex === -1 || lngIndex === -1) {
          latIndex = 1;
          lngIndex = 2;
          nameIndex = 0;
        }
        
        const parsedPois = [];
        for (let i = startIndex; i < lines.length; i++) {
          // Use proper CSV parsing that handles quoted fields
          const parts = parseCSVLine(lines[i]);
          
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
        setSelectedStoreIds(new Set());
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
        // Initially select all stores
        const allIds = new Set(response.data.stores.map(s => s.id));
        setSelectedStoreIds(allIds);
        // Expand all POIs
        const expanded = {};
        Object.keys(response.data.poi_stores_map || {}).forEach(poiName => {
          expanded[poiName] = true;
        });
        setExpandedPois(expanded);
        toast.success(t('poi.storesFound', '{{count}} Stores gefunden', { count: response.data.stores.length }));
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
    setSelectedStoreIds(new Set());
  };

  const clearAll = () => {
    setPois([]);
    setResult(null);
    setSelectedStoreIds(new Set());
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const togglePoiExpanded = (poiName) => {
    setExpandedPois(prev => ({
      ...prev,
      [poiName]: !prev[poiName]
    }));
  };

  const toggleStoreSelection = (storeId) => {
    setSelectedStoreIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(storeId)) {
        newSet.delete(storeId);
      } else {
        newSet.add(storeId);
      }
      return newSet;
    });
  };

  // Select Top N stores per POI
  const selectTopN = (n) => {
    if (!result?.poi_stores_map) return;
    
    const newSelected = new Set();
    Object.values(result.poi_stores_map).forEach(stores => {
      stores.slice(0, n).forEach(s => newSelected.add(s.store_id));
    });
    setSelectedStoreIds(newSelected);
    toast.success(t('poi.topNSelected', 'Top {{n}} pro POI ausgewählt ({{count}} Stores)', { n, count: newSelected.size }));
  };

  // Remove duplicates - keep store only at nearest POI
  const removeDuplicates = () => {
    if (!result?.store_poi_info) return;
    
    const newSelected = new Set();
    // For each store, only keep if it's selected AND it's at its nearest POI
    selectedStoreIds.forEach(storeId => {
      const info = result.store_poi_info[storeId];
      if (info && !info.is_duplicate) {
        newSelected.add(storeId);
      } else if (info) {
        // Check if this store should be kept (it's at its nearest POI)
        const allPois = result.store_all_pois?.[storeId] || [];
        if (allPois.length > 0 && allPois[0].poi_name === info.poi_name) {
          newSelected.add(storeId);
        }
      }
    });
    
    const removed = selectedStoreIds.size - newSelected.size;
    setSelectedStoreIds(newSelected);
    toast.success(t('poi.duplicatesRemoved', '{{count}} Doppelungen entfernt', { count: removed }));
  };

  // Download sample CSV template
  const downloadSampleCsv = () => {
    const sampleData = `Name;Latitude;Longitude
Beispiel Händler 1;52.5200;13.4050
Beispiel Händler 2;48.1351;11.5820
Beispiel Händler 3;50.9375;6.9603
Mein Standort Berlin;52.4800;13.3900
Mein Standort München;48.1500;11.6000`;
    
    const blob = new Blob([sampleData], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'poi_vorlage.csv';
    link.click();
    toast.success(t('poi.sampleDownloaded', 'Beispiel-CSV heruntergeladen'));
  };

  // Export POI → Store mapping to Excel
  const exportToExcel = () => {
    if (!result?.poi_stores_map) return;

    // Create workbook
    const wb = XLSX.utils.book_new();
    
    // Sheet 1: Übersicht (Summary)
    const summaryData = [
      ['POI-Store Zuordnung - Export'],
      [''],
      ['Zusammenfassung'],
      ['Radius (km)', result.radius_km],
      ['Anzahl POIs', result.poi_count],
      ['Anzahl Stores gesamt', result.store_count],
      ['Ausgewählte Stores', selectedStoreIds.size],
      ['Doppelungen', result.duplicate_count],
      ['Export-Datum', new Date().toLocaleString('de-DE')],
    ];
    const summaryWs = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, summaryWs, 'Übersicht');

    // Sheet 2: POI → Stores Detail
    const detailData = [
      ['POI Name', 'POI Latitude', 'POI Longitude', 'Store Name', 'Store Stadt', 'Entfernung (km)', 'Ausgewählt', 'Doppelt']
    ];
    
    pois.forEach(poi => {
      const stores = result.poi_stores_map[poi.name] || [];
      if (stores.length === 0) {
        detailData.push([poi.name, poi.lat, poi.lng, 'Keine Stores im Umkreis', '', '', '', '']);
      } else {
        stores.forEach((store, idx) => {
          detailData.push([
            idx === 0 ? poi.name : '',
            idx === 0 ? poi.lat : '',
            idx === 0 ? poi.lng : '',
            store.store_name,
            store.city || '',
            store.distance_km,
            selectedStoreIds.has(store.store_id) ? 'Ja' : 'Nein',
            isDuplicate(store.store_id) ? 'Ja' : 'Nein'
          ]);
        });
      }
    });
    
    const detailWs = XLSX.utils.aoa_to_sheet(detailData);
    // Set column widths
    detailWs['!cols'] = [
      { wch: 35 }, // POI Name
      { wch: 12 }, // Lat
      { wch: 12 }, // Lng
      { wch: 40 }, // Store Name
      { wch: 20 }, // Stadt
      { wch: 15 }, // Entfernung
      { wch: 12 }, // Ausgewählt
      { wch: 10 }, // Doppelt
    ];
    XLSX.utils.book_append_sheet(wb, detailWs, 'POI-Store Zuordnung');

    // Sheet 3: Nur ausgewählte Stores (flat list)
    const selectedData = [
      ['Store Name', 'Stadt', 'Nächster POI', 'Entfernung (km)']
    ];
    
    result.stores
      .filter(s => selectedStoreIds.has(s.id))
      .forEach(store => {
        const info = result.store_poi_info[store.id];
        selectedData.push([
          store.name,
          store.city || '',
          info?.poi_name || '',
          info?.distance_km || ''
        ]);
      });
    
    const selectedWs = XLSX.utils.aoa_to_sheet(selectedData);
    selectedWs['!cols'] = [
      { wch: 45 },
      { wch: 20 },
      { wch: 35 },
      { wch: 15 },
    ];
    XLSX.utils.book_append_sheet(wb, selectedWs, 'Ausgewählte Stores');

    // Download
    const fileName = `POI_Store_Zuordnung_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, fileName);
    toast.success(t('poi.excelDownloaded', 'Excel-Export heruntergeladen'));
  };

  // Apply selection and close
  const applySelection = () => {
    if (!result) return;
    
    const selectedStores = result.stores.filter(s => selectedStoreIds.has(s.id));
    const storeInfo = {};
    selectedStores.forEach(s => {
      if (result.store_poi_info[s.id]) {
        storeInfo[s.id] = result.store_poi_info[s.id];
      }
    });
    
    onStoresFiltered(selectedStores, storeInfo);
    toast.success(t('poi.selectionApplied', '{{count}} Stores übernommen', { count: selectedStores.length }));
  };

  // Check if a store is a duplicate (near multiple POIs)
  const isDuplicate = (storeId) => {
    return result?.store_poi_info?.[storeId]?.is_duplicate || false;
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
        {pois.length > 0 && !result && (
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
              {pois.slice(0, 10).map((poi, index) => (
                <div key={index} className="flex items-center justify-between text-xs bg-[#F9FAFB] px-2 py-1 rounded">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3 h-3 text-[#DF0000]" />
                    <span className="font-medium truncate max-w-[150px]">{poi.name}</span>
                    <span className="text-[#5E6470]">({poi.lat.toFixed(2)}, {poi.lng.toFixed(2)})</span>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => removePoi(index)} className="h-5 w-5 p-0">
                    <X className="w-3 h-3" />
                  </Button>
                </div>
              ))}
              {pois.length > 10 && (
                <p className="text-xs text-[#5E6470] text-center">
                  +{pois.length - 10} {t('poi.morePois', 'weitere POIs')}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Radius Slider */}
        {!result && (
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
        )}

        {/* Filter Button */}
        {!result && (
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
        )}

        {/* Results with POI → Store Mapping */}
        {result && (
          <div className="space-y-3">
            {/* Summary */}
            <div className="p-3 bg-green-50 border border-green-200 rounded-sm">
              <div className="flex items-center gap-2 text-green-700">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-sm font-medium">
                  {result.store_count} Stores gefunden
                  {result.duplicate_count > 0 && (
                    <span className="text-yellow-600 ml-2">
                      ({result.duplicate_count} {t('poi.duplicates', 'Doppelungen')})
                    </span>
                  )}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => selectTopN(1)}
                className="text-xs h-7 rounded-sm"
              >
                Top 1
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => selectTopN(3)}
                className="text-xs h-7 rounded-sm"
              >
                Top 3
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => selectTopN(5)}
                className="text-xs h-7 rounded-sm"
              >
                Top 5
              </Button>
              {result.duplicate_count > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={removeDuplicates}
                  className="text-xs h-7 rounded-sm border-yellow-500 text-yellow-700 hover:bg-yellow-50"
                >
                  <Trash2 className="w-3 h-3 mr-1" />
                  {t('poi.removeDuplicates', 'Doppelungen entfernen')}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={exportToExcel}
                className="text-xs h-7 rounded-sm border-green-600 text-green-700 hover:bg-green-50 ml-auto"
                data-testid="poi-excel-export-btn"
              >
                <Download className="w-3 h-3 mr-1" />
                {t('poi.exportExcel', 'Excel Export')}
              </Button>
            </div>

            {/* Selection Counter */}
            <div className="text-xs text-[#5E6470] flex items-center justify-between">
              <span>{selectedStoreIds.size} von {result.store_count} Stores ausgewählt</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setResult(null);
                  setSelectedStoreIds(new Set());
                }}
                className="h-6 text-xs"
              >
                {t('poi.newSearch', 'Neue Suche')}
              </Button>
            </div>

            {/* POI → Store List */}
            <div className="max-h-[300px] overflow-y-auto space-y-2 border border-[#E5E7EB] rounded-sm p-2">
              {Object.entries(result.poi_stores_map || {}).map(([poiName, stores]) => (
                <div key={poiName} className="border-b border-[#E5E7EB] last:border-b-0 pb-2">
                  {/* POI Header */}
                  <button
                    onClick={() => togglePoiExpanded(poiName)}
                    className="w-full flex items-center gap-2 text-left py-1 hover:bg-[#F9FAFB] rounded"
                  >
                    {expandedPois[poiName] ? (
                      <ChevronDown className="w-4 h-4 text-[#5E6470]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#5E6470]" />
                    )}
                    <MapPin className="w-4 h-4 text-[#DF0000]" />
                    <span className="text-xs font-semibold truncate flex-1">{poiName}</span>
                    <span className="text-[10px] text-[#5E6470] bg-[#F9FAFB] px-2 py-0.5 rounded">
                      {stores.filter(s => selectedStoreIds.has(s.store_id)).length}/{stores.length}
                    </span>
                  </button>

                  {/* Store List */}
                  {expandedPois[poiName] && (
                    <div className="ml-6 mt-1 space-y-1">
                      {stores.map((store, idx) => {
                        const duplicate = isDuplicate(store.store_id);
                        return (
                          <div
                            key={store.store_id}
                            className={`flex items-center gap-2 text-xs py-1 px-2 rounded ${
                              duplicate ? 'bg-yellow-50' : 'bg-[#F9FAFB]'
                            }`}
                          >
                            <Checkbox
                              checked={selectedStoreIds.has(store.store_id)}
                              onCheckedChange={() => toggleStoreSelection(store.store_id)}
                              className="h-3.5 w-3.5"
                            />
                            <span className="text-[10px] text-[#5E6470] w-5">#{idx + 1}</span>
                            <span className="font-medium truncate flex-1">{store.store_name}</span>
                            <span className="text-[#5E6470]">{store.city}</span>
                            <span className="text-[#DF0000] font-medium w-14 text-right">
                              {store.distance_km} km
                            </span>
                            {duplicate && (
                              <AlertTriangle className="w-3 h-3 text-yellow-500" title="Doppelt" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Apply Button */}
            <Button 
              onClick={applySelection}
              disabled={selectedStoreIds.size === 0}
              className="w-full bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
            >
              <CheckCircle2 className="w-4 h-4 mr-2" />
              {t('poi.applySelection', '{{count}} Stores übernehmen', { count: selectedStoreIds.size })}
            </Button>
          </div>
        )}

        {/* Help Text */}
        {!result && (
          <div className="text-[10px] text-[#5E6470] bg-[#F9FAFB] p-2 rounded">
            <div className="flex items-center justify-between mb-2">
              <p className="font-medium">{t('poi.csvExample', 'CSV Beispiel')}:</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={downloadSampleCsv}
                className="h-5 text-[10px] text-[#DF0000] hover:bg-[#DF0000]/10 px-2"
              >
                <FileDown className="w-3 h-3 mr-1" />
                {t('poi.downloadTemplate', 'Vorlage')}
              </Button>
            </div>
            <code className="block bg-white p-1 rounded text-[9px] mb-2">
              Name;Latitude;Longitude<br/>
              Händler A;52.5200;13.4050
            </code>
            <p className="text-[9px] text-[#5E6470]">
              {t('poi.csvHint', 'Auch Spalten wie Firmierung, latitude, longitude werden automatisch erkannt.')}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default POIFilter;
