import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Checkbox } from '../components/ui/checkbox';
import { getStores, getCountries, deleteStore, getNetworks } from '../services/api';
import { toast } from 'sonner';
import { MapPin, Search, Trash2, Filter, Download, CheckSquare, Square } from 'lucide-react';
import StoreMap from '../components/StoreMap';
import * as XLSX from 'xlsx';

const StoresPage = () => {
  const { t } = useTranslation();
  const [stores, setStores] = useState([]);
  const [countries, setCountries] = useState([]);
  const [networks, setNetworks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCountry, setFilterCountry] = useState('all');
  const [filterNetwork, setFilterNetwork] = useState('all');
  const [filterCity, setFilterCity] = useState('');
  const [selectedStores, setSelectedStores] = useState(new Set());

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
    return matchesSearch && matchesNetwork;
  });

  // Get unique networks from loaded stores for filter dropdown
  const uniqueNetworks = [...new Set(stores.map(s => s.network).filter(Boolean))].sort();

  // Get unique cities for filter
  const cities = [...new Set(stores.map(s => s.city))].sort();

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
        <div className="flex gap-2">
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
        </div>
      </div>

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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Map */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
              {t('stores.storeLocations', 'Store-Standorte')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[400px] rounded-sm overflow-hidden border border-[#E5E7EB]">
              <StoreMap stores={filteredStores} />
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
    </div>
  );
};

export default StoresPage;
