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
  DollarSign,
  Loader2,
  ChevronDown,
  ChevronRight,
  Calendar,
  MapPin,
  Building2,
  Filter,
  RefreshCw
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
  
  // Selected filters
  const [selectedCountry, setSelectedCountry] = useState('all');
  const [selectedState, setSelectedState] = useState('all');
  const [selectedCity, setSelectedCity] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Load initial data
  useEffect(() => {
    loadCountries();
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
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      
      const [summaryRes, heatmapRes] = await Promise.all([
        getForecastSummary(params),
        getForecastHeatmap(params)
      ]);
      
      setSummary(summaryRes.data);
      setHeatmapData(heatmapRes.data);
    } catch (error) {
      toast.error('Fehler beim Laden der Forecast-Daten');
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [selectedCountry, selectedState, selectedCity, startDate, endDate]);

  useEffect(() => {
    loadForecastData();
  }, [loadForecastData]);

  const toggleStoreExpand = (storeId) => {
    setExpandedStores(prev => ({
      ...prev,
      [storeId]: !prev[storeId]
    }));
  };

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
            {t('forecast.title', 'Inventar Forecast')}
          </h1>
          <p className="text-sm text-[#5E6470] mt-1">
            Gebuchte & reservierte Kampagnen - Verfügbarkeit nach Store/Tag/Stunde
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
          Aktualisieren
        </Button>
      </div>

      {/* Filters */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Filter className="w-4 h-4" />
            Filter
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {/* Country Filter */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">Land</label>
              <Select value={selectedCountry} onValueChange={setSelectedCountry}>
                <SelectTrigger className="h-9" data-testid="country-filter">
                  <SelectValue placeholder="Alle Länder" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle Länder</SelectItem>
                  {countries.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* State Filter - Cascading */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">Bundesland</label>
              <Select 
                value={selectedState} 
                onValueChange={setSelectedState}
                disabled={selectedCountry === 'all'}
              >
                <SelectTrigger className="h-9" data-testid="state-filter">
                  <SelectValue placeholder="Alle Bundesländer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle Bundesländer</SelectItem>
                  {states.map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* City Filter - Cascading */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">Stadt</label>
              <Select 
                value={selectedCity} 
                onValueChange={setSelectedCity}
                disabled={selectedCountry === 'all' && selectedState === 'all'}
              >
                <SelectTrigger className="h-9" data-testid="city-filter">
                  <SelectValue placeholder="Alle Städte" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle Städte</SelectItem>
                  {cities.map(c => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Start Date */}
            <div>
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">Von</label>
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
              <label className="text-xs font-medium text-[#5E6470] mb-1.5 block">Bis</label>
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
                Filter zurücksetzen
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
                  <p className="text-xs font-medium text-[#5E6470]">Gesamt Inventar</p>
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
                  <p className="text-xs font-medium text-[#5E6470]">Gebucht</p>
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
                  <p className="text-xs font-medium text-[#5E6470]">Reserviert</p>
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
                  <p className="text-xs font-medium text-[#5E6470]">Fillrate</p>
                  <p className="text-2xl font-bold text-[#DF0000]">{summary.fill_rate}%</p>
                  <p className="text-xs text-[#5E6470]">{formatNumber(summary.remaining_inventory)} verfügbar</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center">
                  <BarChart3 className="w-5 h-5 text-[#DF0000]" />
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
            <span className="font-medium text-[#5E6470]">Legende:</span>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-green-500"></div>
              <span>Verfügbar (&lt;50%)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-yellow-500"></div>
              <span>Begrenzt (50-80%)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-red-500"></div>
              <span>Ausgebucht (&gt;80%)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Store Heatmap - Expandable */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <MapPin className="w-4 h-4" />
            Verfügbarkeit pro Store
            <span className="text-xs font-normal text-[#5E6470] ml-2">
              (Klicken zum Aufklappen)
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
              <p>Keine Store-Daten für die ausgewählten Filter</p>
            </div>
          ) : (
            <div className="space-y-2">
              {heatmapData.map((store) => {
                const isExpanded = expandedStores[store.store_id];
                const fillColor = store.overall_fill_rate < 50 ? 'text-green-600' : 
                                  store.overall_fill_rate < 80 ? 'text-yellow-600' : 'text-red-600';
                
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
                          <p className="text-xs text-[#5E6470]">Gebucht</p>
                          <p className="font-medium text-green-600">{store.total_booked?.toFixed(0) || 0}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-[#5E6470]">Reserviert</p>
                          <p className="font-medium text-yellow-600">{store.total_reserved?.toFixed(0) || 0}</p>
                        </div>
                        <div className="text-right min-w-[70px]">
                          <p className="text-xs text-[#5E6470]">Fillrate</p>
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
                                <th className="text-left py-2 px-2 font-medium text-[#5E6470] w-16">Tag</th>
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
                                      title={`${hourData.fill_rate}% belegt | Gebucht: ${hourData.booked_slots} | Reserviert: ${hourData.reserved_slots}`}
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
                            <p className="text-[#5E6470]">Wöchentliche Impressions</p>
                            <p className="font-medium text-[#0A0A0A]">{formatNumber(store.weekly_impressions)}</p>
                          </div>
                          <div>
                            <p className="text-[#5E6470]">Gesamt Gebucht</p>
                            <p className="font-medium text-green-600">{store.total_booked?.toFixed(0) || 0} Slots</p>
                          </div>
                          <div>
                            <p className="text-[#5E6470]">Gesamt Reserviert</p>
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
