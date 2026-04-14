import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { getStores, getCountries, deleteStore, getStoreOptions } from '../services/api';
import { toast } from 'sonner';
import { MapPin, Search, Trash2, Filter } from 'lucide-react';
import StoreMap from '../components/StoreMap';

const StoresPage = () => {
  const { t } = useTranslation();
  const [stores, setStores] = useState([]);
  const [countries, setCountries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCountry, setFilterCountry] = useState('all');
  const [filterCity, setFilterCity] = useState('');
  const [filterNetwork, setFilterNetwork] = useState('all');
  const [networks, setNetworks] = useState(['TV Department']);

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
      // Load available networks from store options
      try {
        const optionsRes = await getStoreOptions();
        if (optionsRes.data.networks && optionsRes.data.networks.length > 0) {
          setNetworks(optionsRes.data.networks);
        }
      } catch (e) {
        // Keep default networks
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
      if (filterNetwork && filterNetwork !== 'all') params.network = filterNetwork;
      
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
    return matchesSearch;
  });

  // Get unique cities for filter
  const cities = [...new Set(stores.map(s => s.city))].sort();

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
              <SelectTrigger className="w-full sm:w-[180px] rounded-sm border-[#E5E7EB]" data-testid="filter-network-select">
                <SelectValue placeholder="Alle Netze" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Alle Netze</SelectItem>
                {networks.map((network) => (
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
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
              {t('stores.storeList', 'Store-Liste')} ({filteredStores.length})
            </CardTitle>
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
                    className="flex items-start justify-between p-4 border-b border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors"
                    data-testid={`store-row-${store.id}`}
                  >
                    <div className="flex items-start gap-3">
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
                      onClick={() => handleDelete(store.id)}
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
