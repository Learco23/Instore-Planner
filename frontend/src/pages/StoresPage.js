import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { getStores, getCountries, deleteStore } from '../services/api';
import { toast } from 'sonner';
import { MapPin, Search, Trash2, Filter } from 'lucide-react';
import StoreMap from '../components/StoreMap';

const StoresPage = () => {
  const [stores, setStores] = useState([]);
  const [countries, setCountries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCountry, setFilterCountry] = useState('all');
  const [filterCity, setFilterCity] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    fetchStores();
  }, [filterCountry]);

  const fetchData = async () => {
    try {
      const countriesRes = await getCountries();
      setCountries(countriesRes.data);
      await fetchStores();
    } catch (error) {
      toast.error('Failed to load data');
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
      toast.error('Failed to load stores');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this store?')) return;
    try {
      await deleteStore(id);
      setStores(stores.filter(s => s.id !== id));
      toast.success('Store deleted');
    } catch (error) {
      toast.error('Failed to delete store');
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
            Stores
          </h1>
          <p className="text-sm text-[#5E6470] mt-1">
            {stores.length} stores across {countries.length} countries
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
                placeholder="Search stores by name, city, or ZIP..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 rounded-sm border-[#E5E7EB]"
                data-testid="search-stores-input"
              />
            </div>
            <Select value={filterCountry} onValueChange={setFilterCountry}>
              <SelectTrigger className="w-full sm:w-[200px] rounded-sm border-[#E5E7EB]" data-testid="filter-country-select">
                <SelectValue placeholder="All Countries" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Countries</SelectItem>
                {countries.map((country) => (
                  <SelectItem key={country.id} value={country.id}>
                    {country.name} ({country.code})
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
              Apply
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Map */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
              Store Locations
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
              Store List ({filteredStores.length})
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
                <p>No stores found</p>
                <p className="text-sm mt-1">Try importing stores from the Import page</p>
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
