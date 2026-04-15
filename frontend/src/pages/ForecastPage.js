import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Input } from '../components/ui/input';
import { useTranslation } from 'react-i18next';
import { 
  getForecastSummary, 
  getForecastHeatmap, 
  getForecastFilterOptions,
  getCountries
} from '../services/api';
import { toast } from 'sonner';
import { 
  BarChart3,
  TrendingUp,
  Package,
  Loader2,
  ChevronDown,
  ChevronRight,
  Calendar,
  MapPin,
  Building2,
  Filter,
  RefreshCw,
  Network
} from 'lucide-react';

const ForecastPage = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [heatmapData, setHeatmapData] = useState([]);
  const [expandedStores, setExpandedStores] = useState({});
  
  // Filter states
  const [countries, setCountries] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [networks, setNetworks] = useState([]);
  
  // Selected filters
  const [selectedCountry, setSelectedCountry] = useState('all');
  const [selectedState, setSelectedState] = useState('all');
  const [selectedCity, setSelectedCity] = useState('all');
  const [selectedNetwork, setSelectedNetwork] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Load initial data
  useEffect(() => {
    loadCountries();
    loadFilterOptions();
  }, []);

  const loadCountries = async () => {
    try {
      const res = await getCountries();
      setCountries(res.data);
    } catch (error) {
      console.error('Error loading countries:', error);
    }
  };

  // Load filter options when country changes
  useEffect(() => {
    loadFilterOptions();
  }, [selectedCountry]);

  const loadFilterOptions = async () => {
    try {
      const params = {};
      if (selectedCountry && selectedCountry !== 'all') {
        params.country_id = selectedCountry;
      }
      const res = await getForecastFilterOptions(params);
      setStates(res.data.states || []);
      setCities(res.data.cities || []);
      setNetworks(res.data.networks || ['TV Department']);
      
      // Reset state/city if they're no longer valid
      if (selectedState !== 'all' && !res.data.states.includes(selectedState)) {
        setSelectedState('all');
      }
      if (selectedCity !== 'all' && !res.data.cities.includes(selectedCity)) {
        setSelectedCity('all');
      }
    } catch (error) {
      console.error('Error loading filter options:', error);
    }
  };

  // Load states when state filter changes
  useEffect(() => {
    if (selectedState !== 'all') {
      loadCitiesForState();
    }
  }, [selectedState]);

  const loadCitiesForState = async () => {
    try {
      const params = {};
      if (selectedCountry && selectedCountry !== 'all') {
        params.country_id = selectedCountry;
      }
      if (selectedState && selectedState !== 'all') {
        params.state = selectedState;
      }
      const res = await getForecastFilterOptions(params);
      setCities(res.data.cities || []);
      
      if (selectedCity !== 'all' && !res.data.cities.includes(selectedCity)) {
        setSelectedCity('all');
      }
    } catch (error) {
      console.error('Error loading cities:', error);
    }
  };

  // Load forecast data when filters change
  const loadForecastData = useCallback(async () => {
    try {
      setLoading(true);
      
      const params = {};
      if (selectedCountry && selectedCountry !== 'all') params.country_id = selectedCountry;
      if (selectedState && selectedState !== 'all') params.state = selectedState;
      if (selectedCity && selectedCity !== 'all') params.city = selectedCity;
      if (selectedNetwork && selectedNetwork !== 'all') params.network = selectedNetwork;
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      
      const [summaryRes, heatmapRes] = await Promise.all([
        getForecastSummary(params),
        getForecastHeatmap(params)
      ]);
      
      setSummary(summaryRes.data);
      setHeatmapData(heatmapRes.data);
    } catch (error) {
      toast.error(t('common.loadError', 'Fehler beim Laden der Daten'));
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [selectedCountry, selectedState, selectedCity, selectedNetwork, startDate, endDate, t]);

  useEffect(() => {
    loadForecastData();
  }, [loadForecastData]);

  const toggleStoreExpand = (storeId) => {
    setExpandedStores(prev => ({
      ...prev,
      [storeId]: !prev[storeId]
    }));
  };

  // Color based on fillrate: Green (<60%), Yellow (60-80%), Red (>80%)
  const getStatusColor = (status) => {
    switch (status) {
      case 'available': return 'bg-green-500';
      case 'limited': return 'bg-yellow-500';
      case 'full': return 'bg-red-500';
      default: return 'bg-gray-300';
    }
  };

  const getStatusBgColor = (status) => {
    switch (status) {
      case 'available': return 'bg-green-50 border-green-200';
      case 'limited': return 'bg-yellow-50 border-yellow-200';
      case 'full': return 'bg-red-50 border-red-200';
      default: return 'bg-gray-50 border-gray-200';
    }
  };

  // Get fillrate color class based on percentage
  const getFillrateColor = (fillRate) => {
    if (fillRate < 60) return 'text-green-600';
    if (fillRate < 80) return 'text-yellow-600';
    return 'text-red-600';
  };

  const formatNumber = (num) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
    return num?.toLocaleString('de-DE') || '0';
  };

  const formatCurrency = (num) => {
    return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(num || 0);
  };

  const resetFilters = () => {
    setSelectedCountry('all');
    setSelectedState('all');
    setSelectedCity('all');
    setSelectedNetwork('all');
    setStartDate('');
    setEndDate('');
  };

  if (loading && !summary) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-[#DF0000]" />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="forecast-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
            {t('forecast.title', 'Forecast')}
          </h1>
          <p className="text-sm text-[#5E6470] mt-1">
            {t('forecast.subtitle', 'Gebuchte & reservierte Kampagnen - Verfügbarkeit nach Store/Tag/Stunde')}
          </p>
        </div>
        <Button 
          onClick={loadForecastData} 
          variant="outline" 
          size="sm"
          disabled={loading}
          data-testid="refresh-forecast-btn"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          {t('common.refresh', 'Aktualisieren')}
        </Button>
      </div>

      {/* Filters */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Filter className="w-4 h-4" />
            {t('forecast.filters', 'Filter')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
            {/* Country Filter */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">{t('forecast.country', 'Land')}</label>
              <Select value={selectedCountry} onValueChange={setSelectedCountry}>
                <SelectTrigger className="h-9" data-testid="country-filter">
                  <SelectValue placeholder={t('forecast.allCountries', 'Alle Länder')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('forecast.allCountries', 'Alle Länder')}</SelectItem>
                  {countries.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* State Filter - Cascading */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">{t('forecast.state', 'Bundesland')}</label>
              <Select 
                value={selectedState} 
                onValueChange={setSelectedState}
                disabled={selectedCountry === 'all'}
              >
                <SelectTrigger className="h-9" data-testid="state-filter">
                  <SelectValue placeholder={t('forecast.allStates', 'Alle Bundesländer')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('forecast.allStates', 'Alle Bundesländer')}</SelectItem>
                  {states.map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* City Filter - Cascading */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">{t('forecast.city', 'Stadt')}</label>
              <Select 
                value={selectedCity} 
                onValueChange={setSelectedCity}
                disabled={selectedCountry === 'all' && selectedState === 'all'}
              >
                <SelectTrigger className="h-9" data-testid="city-filter">
                  <SelectValue placeholder={t('forecast.allCities', 'Alle Städte')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('forecast.allCities', 'Alle Städte')}</SelectItem>
                  {cities.map(c => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Network Filter */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">{t('forecast.network', 'Netz')}</label>
              <Select value={selectedNetwork} onValueChange={setSelectedNetwork}>
                <SelectTrigger className="h-9" data-testid="network-filter">
                  <SelectValue placeholder={t('forecast.allNetworks', 'Alle Netze')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('forecast.allNetworks', 'Alle Netze')}</SelectItem>
                  {networks.map(n => (
                    <SelectItem key={n} value={n}>{n}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Start Date */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">{t('forecast.from', 'Von')}</label>
              <Input 
                type="date" 
                value={startDate} 
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9"
                data-testid="start-date-filter"
              />
            </div>

            {/* End Date */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">{t('forecast.to', 'Bis')}</label>
              <Input 
                type="date" 
                value={endDate} 
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9"
                data-testid="end-date-filter"
              />
            </div>

            {/* Reset Button */}
            <div className="flex items-end">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={resetFilters}
                className="h-9 text-[#5E6470]"
                data-testid="reset-filters-btn"
              >
                {t('forecast.resetFilters', 'Filter zurücksetzen')}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Stats */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#5E6470]">{t('forecast.totalInventory', 'Gesamt Inventar')}</p>
                  <p className="text-2xl font-bold text-[#0A0A0A]">{formatNumber(summary.total_inventory)}</p>
                  <p className="text-xs text-[#5E6470]">{summary.stores_count} Stores</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center">
                  <Package className="w-5 h-5 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#5E6470]">{t('forecast.booked', 'Gebucht')}</p>
                  <p className="text-2xl font-bold text-green-600">{formatNumber(summary.booked_inventory)}</p>
                  <p className="text-xs text-green-600">{formatCurrency(summary.revenue_booked)}</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-green-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#5E6470]">{t('forecast.reserved', 'Reserviert')}</p>
                  <p className="text-2xl font-bold text-yellow-600">{formatNumber(summary.reserved_inventory)}</p>
                  <p className="text-xs text-yellow-600">{formatCurrency(summary.revenue_reserved)}</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-yellow-50 flex items-center justify-center">
                  <Calendar className="w-5 h-5 text-yellow-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#5E6470]">{t('forecast.fillRate', 'Fillrate')}</p>
                  <p className={`text-2xl font-bold ${getFillrateColor(summary.fill_rate)}`}>{summary.fill_rate}%</p>
                  <p className="text-xs text-[#5E6470]">{formatNumber(summary.remaining_inventory)} {t('forecast.available', 'verfügbar')}</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center">
                  <BarChart3 className={`w-5 h-5 ${getFillrateColor(summary.fill_rate)}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Legend */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardContent className="py-3 px-4">
          <div className="flex items-center gap-6 text-xs">
            <span className="font-medium text-[#5E6470]">{t('forecast.legend', 'Legende')}:</span>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-green-500"></div>
              <span>{t('forecast.available', 'Verfügbar')} (&lt;60%)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-yellow-500"></div>
              <span>{t('forecast.limited', 'Begrenzt')} (60-80%)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-red-500"></div>
              <span>{t('forecast.full', 'Ausgebucht')} (&gt;80%)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Store Heatmap - Expandable */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <MapPin className="w-4 h-4" />
            {t('forecast.storeAvailability', 'Verfügbarkeit pro Store')}
            <span className="text-xs font-normal text-[#5E6470] ml-2">
              ({t('forecast.clickToExpand', 'Klicken zum Aufklappen')})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-[#DF0000]" />
            </div>
          ) : heatmapData.length === 0 ? (
            <div className="text-center py-12 text-[#5E6470]">
              <Building2 className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p>{t('forecast.noData', 'Keine Store-Daten für die ausgewählten Filter')}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {heatmapData.map((store) => {
                const isExpanded = expandedStores[store.store_id];
                const fillColor = getFillrateColor(store.overall_fill_rate);
                
                return (
                  <div 
                    key={store.store_id} 
                    className="border border-[#E5E7EB] rounded-sm overflow-hidden"
                    data-testid={`store-row-${store.store_id}`}
                  >
                    {/* Store Header - Clickable */}
                    <div 
                      className="flex items-center justify-between p-3 bg-[#F9FAFB] cursor-pointer hover:bg-[#F3F4F6] transition-colors"
                      onClick={() => toggleStoreExpand(store.store_id)}
                    >
                      <div className="flex items-center gap-3">
                        <div className="text-[#5E6470]">
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </div>
                        <div>
                          <p className="font-medium text-[#0A0A0A]">{store.store_name}</p>
                          <p className="text-xs text-[#5E6470]">
                            {store.city}{store.state ? `, ${store.state}` : ''} • {store.brand}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-sm">
                        <div className="text-right">
                          <p className="text-xs text-[#5E6470]">{t('forecast.booked', 'Gebucht')}</p>
                          <p className="font-medium text-green-600">{store.total_booked?.toFixed(0) || 0}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-[#5E6470]">{t('forecast.reserved', 'Reserviert')}</p>
                          <p className="font-medium text-yellow-600">{store.total_reserved?.toFixed(0) || 0}</p>
                        </div>
                        <div className="text-right min-w-[70px]">
                          <p className="text-xs text-[#5E6470]">{t('forecast.fillRate', 'Fillrate')}</p>
                          <p className={`font-bold ${fillColor}`}>{store.overall_fill_rate}%</p>
                        </div>
                      </div>
                    </div>

                    {/* Expanded Day/Hour Matrix */}
                    {isExpanded && (
                      <div className="p-4 bg-white border-t border-[#E5E7EB]">
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr>
                                <th className="text-left py-2 px-2 font-medium text-[#5E6470] w-16">{t('lineItem.days', 'Tag')}</th>
                                {store.days[0]?.hours.map((h) => (
                                  <th key={h.hour} className="text-center py-2 px-1 font-medium text-[#5E6470] min-w-[45px]">
                                    {h.hour}:00
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {store.days.map((day) => (
                                <tr key={day.day} className="border-t border-[#E5E7EB]">
                                  <td className="py-2 px-2 font-medium text-[#0A0A0A]">{day.day_name}</td>
                                  {day.hours.map((hourData) => (
                                    <td 
                                      key={hourData.hour} 
                                      className="py-1 px-1"
                                      title={`${hourData.fill_rate}% ${t('forecast.booked', 'belegt')} | ${t('forecast.booked', 'Gebucht')}: ${hourData.booked_slots} | ${t('forecast.reserved', 'Reserviert')}: ${hourData.reserved_slots}`}
                                    >
                                      <div className={`
                                        text-center py-1 px-1 rounded text-[10px] font-medium border
                                        ${getStatusBgColor(hourData.status)}
                                      `}>
                                        <div className={`w-2 h-2 rounded-full mx-auto mb-0.5 ${getStatusColor(hourData.status)}`}></div>
                                        {hourData.fill_rate}%
                                      </div>
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        
                        {/* Store Details */}
                        <div className="mt-4 pt-3 border-t border-[#E5E7EB] grid grid-cols-3 gap-4 text-xs">
                          <div>
                            <p className="text-[#5E6470]">{t('stores.weeklyImpressions', 'Wöchentliche Impressions')}</p>
                            <p className="font-medium text-[#0A0A0A]">{formatNumber(store.weekly_impressions)}</p>
                          </div>
                          <div>
                            <p className="text-[#5E6470]">{t('forecast.totalBooked', 'Gesamt Gebucht')}</p>
                            <p className="font-medium text-green-600">{store.total_booked?.toFixed(0) || 0} Slots</p>
                          </div>
                          <div>
                            <p className="text-[#5E6470]">{t('forecast.totalReserved', 'Gesamt Reserviert')}</p>
                            <p className="font-medium text-yellow-600">{store.total_reserved?.toFixed(0) || 0} Slots</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ForecastPage;
