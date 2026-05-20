import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Checkbox } from '../components/ui/checkbox';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../components/ui/collapsible';
import { getStores, getCountries, deleteStore, getNetworks, getScreenPackages, createScreenPackage, updateScreenPackage, deleteScreenPackage } from '../services/api';
import { toast } from 'sonner';
import { MapPin, Search, Trash2, Filter, Download, CheckSquare, Square, Package, Plus, Edit2, Save, Upload, Target, X, Globe, ChevronDown, ChevronUp } from 'lucide-react';
import StoreMapInteractive from '../components/StoreMapInteractive';
import POIFilter from '../components/POIFilter';
import BulkGeocoder from '../components/BulkGeocoder';
import * as XLSX from 'xlsx';

const StoresPage = () => {
  const { t } = useTranslation();
  const [stores, setStores] = useState([]);
  const [countries, setCountries] = useState([]);
  const [networks, setNetworks] = useState([]);
  const [screenPackages, setScreenPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCountry, setFilterCountry] = useState('all');
  const [filterNetwork, setFilterNetwork] = useState('all');
  const [filterPackage, setFilterPackage] = useState('all');
  const [filterCity, setFilterCity] = useState('');
  const [selectedStores, setSelectedStores] = useState(new Set());
  
  // POI Filter state
  const [showPOIFilter, setShowPOIFilter] = useState(false);
  const [poiFilteredStores, setPoiFilteredStores] = useState(null);
  const [poiInfo, setPoiInfo] = useState(null);
  
  // Package dialog state
  const [packageDialogOpen, setPackageDialogOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState(null);
  const [packageForm, setPackageForm] = useState({ name: '', description: '' });
  
  // CSV Upload mode: 'select' or 'exclude'
  const [csvUploadMode, setCsvUploadMode] = useState('select');
  const [showCsvModeDialog, setShowCsvModeDialog] = useState(false);
  const [pendingCsvFile, setPendingCsvFile] = useState(null);
  
  // Geocoder section
  const [showGeocoder, setShowGeocoder] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    fetchStores();
  }, [filterCountry, filterNetwork]);

  const fetchData = async () => {
    try {
      const countriesRes = await getCountries();
      setCountries(countriesRes.data);
      
      // Fetch screen packages
      try {
        const packagesRes = await getScreenPackages();
        setScreenPackages(packagesRes.data || []);
      } catch (e) {
        console.log('Screen packages not loaded');
      }
      
      // Fetch networks (needs admin token from localStorage)
      const token = localStorage.getItem('adminToken');
      if (token) {
        try {
          const networksRes = await getNetworks(token);
          setNetworks(networksRes.data || []);
        } catch (e) {
          // Networks API might fail without admin token, use fallback from stores
          console.log('Networks loaded from stores instead');
        }
      }
      
      await fetchStores();
    } catch (error) {
      toast.error(t('common.loadError', 'Daten konnten nicht geladen werden'));
    }
  };

  const fetchStores = async () => {
    try {
      setLoading(true);
      const params = {};
      if (filterCountry && filterCountry !== 'all') params.country_id = filterCountry;
      if (filterCity) params.city = filterCity;
      
      const response = await getStores(params);
      setStores(response.data);
    } catch (error) {
      toast.error(t('stores.loadError', 'Stores konnten nicht geladen werden'));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(t('stores.deleteConfirm', 'Diesen Store löschen?'))) return;
    try {
      await deleteStore(id);
      setStores(stores.filter(s => s.id !== id));
      toast.success(t('stores.deleted', 'Store gelöscht'));
    } catch (error) {
      toast.error(t('stores.deleteError', 'Store konnte nicht gelöscht werden'));
    }
  };

  const getCountryName = (countryId) => {
    const country = countries.find(c => c.id === countryId);
    return country?.name || 'Unknown';
  };

  const filteredStores = stores.filter(store => {
    const matchesSearch = store.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         store.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         store.zip.includes(searchTerm);
    const matchesNetwork = filterNetwork === 'all' || store.network === filterNetwork;
    
    // Filter by package
    let matchesPackage = true;
    if (filterPackage !== 'all') {
      const pkg = screenPackages.find(p => p.id === filterPackage);
      matchesPackage = pkg ? pkg.store_ids.includes(store.id) : true;
    }
    
    // Filter by POI if active
    let matchesPOI = true;
    if (poiFilteredStores !== null) {
      matchesPOI = poiFilteredStores.some(s => s.id === store.id);
    }
    
    return matchesSearch && matchesNetwork && matchesPackage && matchesPOI;
  });

  // Handle POI filter results
  const handlePOIStoresFiltered = (filteredStores, storePoiInfo) => {
    setPoiFilteredStores(filteredStores);
    setPoiInfo(storePoiInfo);
    // Auto-select the filtered stores
    setSelectedStores(new Set(filteredStores.map(s => s.id)));
  };

  const clearPOIFilter = () => {
    setPoiFilteredStores(null);
    setPoiInfo(null);
  };

  // Get unique networks from loaded stores for filter dropdown
  const uniqueNetworks = [...new Set(stores.map(s => s.network).filter(Boolean))].sort();

  // Get unique cities for filter
  const cities = [...new Set(stores.map(s => s.city))].sort();

  // Package management functions
  const handleCreatePackage = () => {
    if (selectedStores.size === 0) {
      toast.error(t('stores.selectStoresFirst', 'Bitte wählen Sie zuerst Stores aus'));
      return;
    }
    setEditingPackage(null);
    setPackageForm({ name: '', description: '' });
    setPackageDialogOpen(true);
  };

  const handleEditPackage = (pkg) => {
    setEditingPackage(pkg);
    setPackageForm({ name: pkg.name, description: pkg.description || '' });
    // Select stores from this package
    setSelectedStores(new Set(pkg.store_ids));
    setPackageDialogOpen(true);
  };

  const handleSavePackage = async () => {
    if (!packageForm.name.trim()) {
      toast.error(t('stores.packageNameRequired', 'Paketname ist erforderlich'));
      return;
    }

    try {
      const storeIds = Array.from(selectedStores);
      
      if (editingPackage) {
        // Update existing package
        await updateScreenPackage(editingPackage.id, {
          name: packageForm.name,
          description: packageForm.description,
          store_ids: storeIds
        });
        toast.success(t('stores.packageUpdated', 'Paket aktualisiert'));
      } else {
        // Create new package
        await createScreenPackage({
          name: packageForm.name,
          description: packageForm.description,
          store_ids: storeIds
        });
        toast.success(t('stores.packageCreated', 'Paket erstellt'));
      }

      // Refresh packages
      const packagesRes = await getScreenPackages();
      setScreenPackages(packagesRes.data || []);
      setPackageDialogOpen(false);
      setSelectedStores(new Set());
    } catch (error) {
      toast.error(t('stores.packageSaveError', 'Fehler beim Speichern des Pakets'));
    }
  };

  const handleDeletePackage = async (pkg) => {
    if (!window.confirm(t('stores.deletePackageConfirm', 'Dieses Paket löschen?'))) return;
    
    try {
      await deleteScreenPackage(pkg.id);
      setScreenPackages(screenPackages.filter(p => p.id !== pkg.id));
      if (filterPackage === pkg.id) setFilterPackage('all');
      toast.success(t('stores.packageDeleted', 'Paket gelöscht'));
    } catch (error) {
      toast.error(t('stores.packageDeleteError', 'Fehler beim Löschen des Pakets'));
    }
  };

  // CSV/Excel Upload - opens mode selection dialog
  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    // Store the file and open mode selection dialog
    setPendingCsvFile(file);
    setShowCsvModeDialog(true);
    
    // Reset input
    event.target.value = '';
  };

  // Process CSV file with selected mode
  const processCsvFile = (mode) => {
    if (!pendingCsvFile) return;
    
    const file = pendingCsvFile;
    setCsvUploadMode(mode);
    setShowCsvModeDialog(false);
    
    try {
      const reader = new FileReader();
      reader.onload = (e) => {
        const data = e.target.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        // Extract IDs from first column (skip header if present)
        const uploadedIds = [];
        jsonData.forEach((row, index) => {
          if (row && row[0]) {
            let id = String(row[0]).trim();
            // Handle MMS prefix formats
            if (id.startsWith('MMS-SP-')) {
              id = id.replace('MMS-SP-', 'SP-');
            } else if (id.startsWith('MMS')) {
              id = id.replace(/^MMS/, '');
            }
            // Skip header row if it looks like a header
            if (index === 0 && (id.toLowerCase().includes('id') || id.toLowerCase().includes('store') || id.toLowerCase().includes('external'))) {
              return;
            }
            uploadedIds.push(id);
          }
        });

        // Match uploaded IDs with stores
        const matchedStoreIds = new Set();
        stores.forEach(store => {
          const storeExtId = store.external_id || '';
          if (uploadedIds.includes(storeExtId) || 
              uploadedIds.includes(store.id) ||
              uploadedIds.includes(store.name)) {
            matchedStoreIds.add(store.id);
          }
        });

        if (matchedStoreIds.size > 0) {
          if (mode === 'select') {
            // SELECT mode: set selection to matched stores
            setSelectedStores(matchedStoreIds);
            toast.success(t('stores.uploadSelectSuccess', '{{count}} Stores aus Datei ausgewählt', { count: matchedStoreIds.size }));
          } else {
            // EXCLUDE mode: remove matched stores from current selection
            // If nothing selected, first select all filtered stores, then exclude
            setSelectedStores(prev => {
              let baseSet;
              if (prev.size === 0) {
                // Select all filtered stores first
                baseSet = new Set(filteredStores.map(s => s.id));
              } else {
                baseSet = new Set(prev);
              }
              // Remove matched stores
              matchedStoreIds.forEach(id => baseSet.delete(id));
              return baseSet;
            });
            toast.success(t('stores.uploadExcludeSuccess', '{{count}} Stores aus Datei exkludiert', { count: matchedStoreIds.size }));
          }
        } else {
          toast.error(t('stores.uploadNoMatch', 'Keine passenden Stores gefunden. Prüfen Sie die IDs in der Datei.'));
        }
      };
      reader.readAsBinaryString(file);
    } catch (error) {
      toast.error(t('stores.uploadError', 'Fehler beim Lesen der Datei'));
    }
    
    setPendingCsvFile(null);
  };

  // Selection handlers
  const toggleStoreSelection = (storeId) => {
    setSelectedStores(prev => {
      const newSet = new Set(prev);
      if (newSet.has(storeId)) {
        newSet.delete(storeId);
      } else {
        newSet.add(storeId);
      }
      return newSet;
    });
  };

  // Handle map multi-select (polygon/rectangle)
  const handleMapMultiSelect = (storeIds) => {
    setSelectedStores(prev => {
      const newSet = new Set(prev);
      storeIds.forEach(id => newSet.add(id));
      return newSet;
    });
    toast.success(t('stores.mapSelectSuccess', '{{count}} Stores per Karte ausgewählt', { count: storeIds.length }));
  };

  const toggleSelectAll = () => {
    if (selectedStores.size === filteredStores.length) {
      // Deselect all
      setSelectedStores(new Set());
    } else {
      // Select all filtered stores
      setSelectedStores(new Set(filteredStores.map(s => s.id)));
    }
  };

  const isAllSelected = filteredStores.length > 0 && selectedStores.size === filteredStores.length;
  const isSomeSelected = selectedStores.size > 0 && selectedStores.size < filteredStores.length;

  // Export to XLSX
  const handleExportXLSX = () => {
    const storesToExport = filteredStores.filter(s => selectedStores.has(s.id));
    
    if (storesToExport.length === 0) {
      toast.error(t('stores.noSelection', 'Bitte wählen Sie mindestens einen Store aus'));
      return;
    }

    exportStoresToXLSX(storesToExport, 'MMS_Inventar_Auswahl');
  };

  // Export filtered stores (all currently visible)
  const handleExportFiltered = () => {
    if (filteredStores.length === 0) {
      toast.error(t('stores.noStores', 'Keine Stores zum Exportieren'));
      return;
    }

    const countryName = filterCountry !== 'all' 
      ? countries.find(c => c.id === filterCountry)?.name || 'Filter'
      : 'Alle';
    
    exportStoresToXLSX(filteredStores, `MMS_Inventar_${countryName.replace(/\s+/g, '_')}`);
  };

  // Shared export logic
  const exportStoresToXLSX = (storesToExport, filenamePrefix) => {
    // Prepare data for export with visible fields
    const exportData = storesToExport.map(store => ({
      'Name': store.name,
      'Straße': store.street || '',
      'Hausnummer': store.street_number || '',
      'PLZ': store.zip || '',
      'Stadt': store.city || '',
      'Land': getCountryName(store.country_id),
      'External ID': store.external_id || '',
      'Breitengrad': store.latitude || '',
      'Längengrad': store.longitude || '',
    }));

    // Create workbook and worksheet
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportData);

    // Set column widths
    ws['!cols'] = [
      { wch: 30 }, // Name
      { wch: 25 }, // Straße
      { wch: 12 }, // Hausnummer
      { wch: 10 }, // PLZ
      { wch: 20 }, // Stadt
      { wch: 15 }, // Land
      { wch: 15 }, // External ID
      { wch: 12 }, // Breitengrad
      { wch: 12 }, // Längengrad
    ];

    XLSX.utils.book_append_sheet(wb, ws, 'Inventar');

    // Generate filename with date
    const date = new Date().toISOString().split('T')[0];
    const filename = `${filenamePrefix}_${date}.xlsx`;

    // Download file
    XLSX.writeFile(wb, filename);
    toast.success(t('stores.exportSuccess', '{{count}} Stores exportiert', { count: storesToExport.length }));
  };

  return (
    <div className="space-y-6" data-testid="stores-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
            {t('stores.title')}
          </h1>
          <p className="text-sm text-[#5E6470] mt-1">
            {t('stores.storeCount', '{{count}} Stores in {{countries}} Ländern', { count: stores.length, countries: countries.length })}
          </p>
        </div>
        {/* Download Buttons */}
        <div className="flex gap-2 flex-wrap">
          {/* POI Filter Button */}
          <Button
            onClick={() => setShowPOIFilter(!showPOIFilter)}
            variant={showPOIFilter ? "default" : "outline"}
            className={showPOIFilter 
              ? "rounded-sm bg-[#DF0000] hover:bg-[#B30000] text-white" 
              : "rounded-sm border-[#DF0000] text-[#DF0000] hover:bg-[#DF0000] hover:text-white"}
            data-testid="poi-filter-toggle-btn"
          >
            <Target className="w-4 h-4 mr-2" />
            {t('poi.title', 'POI Umkreis')}
          </Button>
          {/* Upload CSV/Excel to select stores */}
          <label className="cursor-pointer">
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileUpload}
              className="hidden"
              data-testid="upload-stores-input"
            />
            <Button
              variant="outline"
              className="rounded-sm border-[#10B981] text-[#10B981] hover:bg-[#10B981] hover:text-white"
              asChild
            >
              <span>
                <Upload className="w-4 h-4 mr-2" />
                {t('stores.uploadToSelect', 'CSV Import')}
              </span>
            </Button>
          </label>
          {/* Create Package from Selection */}
          <Button
            onClick={handleCreatePackage}
            disabled={selectedStores.size === 0}
            variant="outline"
            className="rounded-sm border-[#F59E0B] text-[#F59E0B] hover:bg-[#F59E0B] hover:text-white"
            data-testid="create-package-btn"
          >
            <Package className="w-4 h-4 mr-2" />
            {t('stores.createPackage', 'Paket erstellen')} ({selectedStores.size})
          </Button>
          {/* Export Filtered */}
          <Button
            onClick={handleExportFiltered}
            variant="outline"
            className="rounded-sm border-[#E5E7EB] text-[#5E6470] hover:text-[#0A0A0A]"
            data-testid="download-filtered-btn"
          >
            <Download className="w-4 h-4 mr-2" />
            {t('stores.downloadFiltered', 'Gefilterte')} ({filteredStores.length})
          </Button>
          {/* Export Selected */}
          <Button
            onClick={handleExportXLSX}
            disabled={selectedStores.size === 0}
            className="bg-[#DF0000] hover:bg-[#C00000] text-white rounded-sm"
            data-testid="download-inventory-btn"
          >
            <Download className="w-4 h-4 mr-2" />
            {t('stores.downloadSelected', 'Auswahl')} ({selectedStores.size})
          </Button>
          {/* Geocoder Toggle */}
          <Button
            onClick={() => setShowGeocoder(!showGeocoder)}
            variant={showGeocoder ? "default" : "outline"}
            className={showGeocoder 
              ? "bg-[#0055FF] hover:bg-[#0044CC] text-white rounded-sm"
              : "rounded-sm border-[#0055FF] text-[#0055FF] hover:bg-[#0055FF] hover:text-white"
            }
            data-testid="toggle-geocoder-btn"
          >
            <Globe className="w-4 h-4 mr-2" />
            {t('stores.geocoder', 'Geocoder')}
            {showGeocoder ? <ChevronUp className="w-4 h-4 ml-1" /> : <ChevronDown className="w-4 h-4 ml-1" />}
          </Button>
        </div>
      </div>

      {/* Geocoder Section (Collapsible) */}
      {showGeocoder && (
        <BulkGeocoder onStoresUpdated={fetchStores} />
      )}

      {/* Filters */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6470]" />
              <Input
                placeholder={t('stores.searchPlaceholder', 'Stores nach Name, Stadt oder PLZ suchen...')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 rounded-sm border-[#E5E7EB]"
                data-testid="search-stores-input"
              />
            </div>
            <Select value={filterCountry} onValueChange={setFilterCountry}>
              <SelectTrigger className="w-full sm:w-[200px] rounded-sm border-[#E5E7EB]" data-testid="filter-country-select">
                <SelectValue placeholder={t('lineItem.allCountries')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('lineItem.allCountries')}</SelectItem>
                {countries.map((country) => (
                  <SelectItem key={country.id} value={country.id}>
                    {country.name} ({country.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterNetwork} onValueChange={setFilterNetwork}>
              <SelectTrigger className="w-full sm:w-[200px] rounded-sm border-[#E5E7EB]" data-testid="filter-network-select">
                <SelectValue placeholder={t('stores.allNetworks', 'Alle Netze')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('stores.allNetworks', 'Alle Netze')}</SelectItem>
                {uniqueNetworks.map((network) => (
                  <SelectItem key={network} value={network}>
                    {network}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterPackage} onValueChange={setFilterPackage}>
              <SelectTrigger className="w-full sm:w-[200px] rounded-sm border-[#F59E0B]" data-testid="filter-package-select">
                <SelectValue placeholder={t('stores.allPackages', 'Alle Pakete')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('stores.allPackages', 'Alle Pakete')}</SelectItem>
                {screenPackages.map((pkg) => (
                  <SelectItem key={pkg.id} value={pkg.id}>
                    <span className="flex items-center gap-2">
                      <Package className="w-3 h-3" />
                      {pkg.name} ({pkg.store_count || pkg.store_ids?.length || 0})
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button 
              variant="outline" 
              onClick={fetchStores}
              className="rounded-sm border-[#E5E7EB]"
            >
              <Filter className="w-4 h-4 mr-2" />
              {t('common.apply', 'Anwenden')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Screen Packages Overview */}
      {screenPackages.length > 0 && (
        <Card className="border-[#F59E0B]/30 rounded-sm shadow-sm bg-[#FFFBEB]">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
              <Package className="w-5 h-5 text-[#F59E0B]" />
              {t('stores.screenPackages', 'Screen-Pakete')} ({screenPackages.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {screenPackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="flex items-center gap-2 px-3 py-2 bg-white border border-[#F59E0B]/30 rounded-sm"
                >
                  <span className="text-sm font-medium">{pkg.name}</span>
                  <span className="text-xs text-[#5E6470]">({pkg.store_count || pkg.store_ids?.length || 0} Stores)</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 hover:bg-[#F59E0B]/10"
                    onClick={() => handleEditPackage(pkg)}
                  >
                    <Edit2 className="w-3 h-3 text-[#F59E0B]" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 hover:bg-red-50"
                    onClick={() => handleDeletePackage(pkg)}
                  >
                    <Trash2 className="w-3 h-3 text-red-500" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* POI Filter Panel */}
      {showPOIFilter && (
        <POIFilter
          onStoresFiltered={handlePOIStoresFiltered}
          countryId={filterCountry !== 'all' ? filterCountry : null}
          onClose={() => {
            setShowPOIFilter(false);
            clearPOIFilter();
          }}
          className="mb-0"
        />
      )}

      {/* Active POI Filter Indicator */}
      {poiFilteredStores !== null && (
        <Card className="border-[#DF0000]/30 rounded-sm shadow-sm bg-[#FEF2F2]">
          <CardContent className="p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#DF0000]">
                <Target className="w-4 h-4" />
                <span className="text-sm font-medium">
                  {t('poi.activeFilter', 'POI-Filter aktiv')}: {poiFilteredStores.length} {t('stores.stores', 'Stores')}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearPOIFilter}
                className="h-6 text-xs text-[#DF0000] hover:bg-[#DF0000]/10"
              >
                <X className="w-3 h-3 mr-1" />
                {t('poi.clearFilter', 'Filter aufheben')}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Map */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
              {t('stores.storeLocations', 'Store-Standorte')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-sm overflow-hidden border border-[#E5E7EB]">
              <StoreMapInteractive 
                stores={filteredStores} 
                selectedStores={Array.from(selectedStores)}
                onStoreSelect={toggleStoreSelection}
                onMultiSelect={handleMapMultiSelect}
                height="450px"
                enableDrawing={true}
              />
            </div>
          </CardContent>
        </Card>

        {/* Store List */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
                {t('stores.storeList', 'Store-Liste')} ({filteredStores.length})
              </CardTitle>
              {/* Select All Toggle */}
              {filteredStores.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={toggleSelectAll}
                  className="h-8 px-3 text-sm text-[#5E6470] hover:text-[#0A0A0A] rounded-sm"
                  data-testid="select-all-btn"
                >
                  {isAllSelected ? (
                    <>
                      <CheckSquare className="w-4 h-4 mr-2 text-[#DF0000]" />
                      {t('stores.deselectAll', 'Auswahl aufheben')}
                    </>
                  ) : (
                    <>
                      <Square className="w-4 h-4 mr-2" />
                      {t('stores.selectAll', 'Alle auswählen')}
                    </>
                  )}
                </Button>
              )}
            </div>
            {selectedStores.size > 0 && (
              <p className="text-xs text-[#DF0000] mt-1">
                {t('stores.selectedCount', '{{count}} ausgewählt', { count: selectedStores.size })}
              </p>
            )}
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-8 text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000] mx-auto"></div>
              </div>
            ) : filteredStores.length === 0 ? (
              <div className="p-8 text-center text-[#5E6470]">
                <MapPin className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>{t('stores.noStores', 'Keine Stores gefunden')}</p>
                <p className="text-sm mt-1">{t('stores.tryImport', 'Versuchen Sie, Stores über die Import-Seite zu importieren')}</p>
              </div>
            ) : (
              <div className="max-h-[400px] overflow-y-auto">
                {filteredStores.map((store) => (
                  <div 
                    key={store.id}
                    className={`flex items-start justify-between p-4 border-b border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors cursor-pointer ${selectedStores.has(store.id) ? 'bg-[#DF0000]/5' : ''}`}
                    data-testid={`store-row-${store.id}`}
                    onClick={() => toggleStoreSelection(store.id)}
                  >
                    <div className="flex items-start gap-3">
                      {/* Checkbox */}
                      <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selectedStores.has(store.id)}
                          onCheckedChange={() => toggleStoreSelection(store.id)}
                          className="border-[#E5E7EB] data-[state=checked]:bg-[#DF0000] data-[state=checked]:border-[#DF0000]"
                          data-testid={`store-checkbox-${store.id}`}
                        />
                      </div>
                      <div className="w-8 h-8 bg-[#DF0000]/10 rounded-sm flex items-center justify-center flex-shrink-0 mt-0.5">
                        <MapPin className="w-4 h-4 text-[#DF0000]" />
                      </div>
                      <div>
                        <h4 className="font-medium text-[#0A0A0A]">{store.name}</h4>
                        <p className="text-sm text-[#5E6470]">
                          {store.street} {store.street_number}
                        </p>
                        <p className="text-sm text-[#5E6470]">
                          {store.zip} {store.city}
                        </p>
                        <span className="text-xs text-[#5E6470] bg-[#F9FAFB] px-2 py-0.5 rounded mt-1 inline-block">
                          {getCountryName(store.country_id)}
                        </span>
                      </div>
                    </div>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="h-8 w-8 p-0 rounded-sm text-[#EF4444] hover:bg-[#EF4444]/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(store.id);
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Stats */}
      {stores.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {countries.map((country) => {
            const countryStores = stores.filter(s => s.country_id === country.id);
            return (
              <Card key={country.id} className="border-[#E5E7EB] rounded-sm shadow-sm">
                <CardContent className="p-4">
                  <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">{country.name}</p>
                  <p className="text-2xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
                    {countryStores.length}
                  </p>
                  <p className="text-xs text-[#5E6470]">stores</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Package Dialog */}
      <Dialog open={packageDialogOpen} onOpenChange={setPackageDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
              <Package className="w-5 h-5 text-[#F59E0B]" />
              {editingPackage 
                ? t('stores.editPackage', 'Paket bearbeiten')
                : t('stores.createPackage', 'Neues Paket erstellen')
              }
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="packageName">{t('stores.packageName', 'Paketname')}</Label>
              <Input
                id="packageName"
                value={packageForm.name}
                onChange={(e) => setPackageForm({ ...packageForm, name: e.target.value })}
                placeholder={t('stores.packageNamePlaceholder', 'z.B. Premium Standorte')}
                className="rounded-sm"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="packageDesc">{t('stores.packageDescription', 'Beschreibung (optional)')}</Label>
              <Input
                id="packageDesc"
                value={packageForm.description}
                onChange={(e) => setPackageForm({ ...packageForm, description: e.target.value })}
                placeholder={t('stores.packageDescPlaceholder', 'Kurze Beschreibung des Pakets')}
                className="rounded-sm"
              />
            </div>
            <div className="p-3 bg-[#F9FAFB] rounded-sm">
              <p className="text-sm text-[#5E6470]">
                <strong className="text-[#0A0A0A]">{selectedStores.size}</strong> {t('stores.storesSelected', 'Stores ausgewählt')}
              </p>
              {editingPackage && (
                <p className="text-xs text-[#F59E0B] mt-1">
                  {t('stores.editPackageHint', 'Ändern Sie die Auswahl in der Store-Liste vor dem Speichern')}
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPackageDialogOpen(false)}
              className="rounded-sm"
            >
              {t('common.cancel', 'Abbrechen')}
            </Button>
            <Button
              onClick={handleSavePackage}
              disabled={!packageForm.name.trim() || selectedStores.size === 0}
              className="bg-[#F59E0B] hover:bg-[#D97706] text-white rounded-sm"
            >
              <Save className="w-4 h-4 mr-2" />
              {t('common.save', 'Speichern')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CSV Upload Mode Selection Dialog */}
      <Dialog open={showCsvModeDialog} onOpenChange={setShowCsvModeDialog}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="text-[#0A0A0A] font-semibold">
              {t('stores.csvModeTitle', 'Import-Modus wählen')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-4">
            <p className="text-sm text-[#5E6470]">
              {t('stores.csvModeDescription', 'Wie sollen die Stores aus der Datei verarbeitet werden?')}
            </p>
            <Button
              onClick={() => processCsvFile('select')}
              className="w-full justify-start bg-[#10B981] hover:bg-[#059669] text-white rounded-sm"
              data-testid="csv-mode-select-btn"
            >
              <CheckSquare className="w-5 h-5 mr-3" />
              <div className="text-left">
                <div className="font-medium">{t('stores.csvModeSelect', 'Selektieren')}</div>
                <div className="text-xs opacity-80">{t('stores.csvModeSelectDesc', 'Stores aus Datei auswählen')}</div>
              </div>
            </Button>
            <Button
              onClick={() => processCsvFile('exclude')}
              className="w-full justify-start bg-[#EF4444] hover:bg-[#DC2626] text-white rounded-sm"
              data-testid="csv-mode-exclude-btn"
            >
              <X className="w-5 h-5 mr-3" />
              <div className="text-left">
                <div className="font-medium">{t('stores.csvModeExclude', 'Exkludieren')}</div>
                <div className="text-xs opacity-80">{t('stores.csvModeExcludeDesc', 'Stores aus Datei von Auswahl entfernen')}</div>
              </div>
            </Button>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowCsvModeDialog(false);
                setPendingCsvFile(null);
              }}
              className="rounded-sm"
            >
              {t('common.cancel', 'Abbrechen')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default StoresPage;
