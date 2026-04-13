import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { getForecastSummary, getForecastTimeSeries, getForecastHeatmap, getCountryComparison, getCountries, getStores } from '../services/api';
import { toast } from 'sonner';
import { BarChart3, TrendingUp, Clock, MapPin, Globe2, DollarSign, Eye, Percent } from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell
} from 'recharts';

const ForecastPage = () => {
  const { t } = useTranslation();
  const [countries, setCountries] = useState([]);
  const [stores, setStores] = useState([]);
  const [summary, setSummary] = useState(null);
  const [timeSeries, setTimeSeries] = useState([]);
  const [heatmap, setHeatmap] = useState([]);
  const [countryComparison, setCountryComparison] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Filters
  const [filterCountry, setFilterCountry] = useState('all');
  const [filterCity, setFilterCity] = useState('all');

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    fetchForecastData();
  }, [filterCountry, filterCity]);

  const fetchInitialData = async () => {
    try {
      const [countriesRes, storesRes] = await Promise.all([
        getCountries(),
        getStores()
      ]);
      setCountries(countriesRes.data);
      setStores(storesRes.data);
    } catch (error) {
      toast.error('Failed to load initial data');
    }
  };

  const fetchForecastData = async () => {
    setLoading(true);
    try {
      const params = {};
      if (filterCountry && filterCountry !== 'all') params.country_id = filterCountry;
      if (filterCity && filterCity !== 'all') params.city = filterCity;

      const [summaryRes, timeSeriesRes, heatmapRes, comparisonRes] = await Promise.all([
        getForecastSummary(params),
        getForecastTimeSeries(params),
        getForecastHeatmap(params),
        getCountryComparison()
      ]);

      setSummary(summaryRes.data);
      setTimeSeries(timeSeriesRes.data);
      setHeatmap(heatmapRes.data);
      setCountryComparison(comparisonRes.data);
    } catch (error) {
      toast.error('Failed to load forecast data');
    } finally {
      setLoading(false);
    }
  };

  // Get unique cities
  const cities = [...new Set(stores.map(s => s.city))].sort();

  const StatCard = ({ title, value, icon: Icon, color, suffix = '', prefix = '' }) => (
    <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">{title}</p>
            <p className="text-2xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
              {loading ? '-' : `${prefix}${value?.toLocaleString()}${suffix}`}
            </p>
          </div>
          <div className={`w-10 h-10 rounded-sm flex items-center justify-center ${color}`}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6" data-testid="forecast-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
            {t('forecast.title')}
          </h1>
          <p className="text-sm text-[#5E6470] mt-1">{t('forecast.subtitle', 'Inventar-Verfügbarkeit und Umsatzpotenzial')}</p>
        </div>
      </div>

      {/* Filters */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-4">
            <Select value={filterCountry} onValueChange={setFilterCountry}>
              <SelectTrigger className="w-[180px] rounded-sm border-[#E5E7EB]" data-testid="forecast-country-filter">
                <SelectValue placeholder={t('lineItem.allCountries')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('lineItem.allCountries')}</SelectItem>
                {countries.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterCity} onValueChange={setFilterCity}>
              <SelectTrigger className="w-[180px] rounded-sm border-[#E5E7EB]" data-testid="forecast-city-filter">
                <SelectValue placeholder={t('forecast.allCities', 'Alle Städte')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('forecast.allCities', 'Alle Städte')}</SelectItem>
                {cities.map((city) => (
                  <SelectItem key={city} value={city}>{city}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard 
          title={t('forecast.totalInventory', 'Inventar Gesamt')} 
          value={summary?.total_inventory || 0} 
          icon={BarChart3} 
          color="bg-[#0055FF]/10 text-[#0055FF]"
          suffix=" slots"
        />
        <StatCard 
          title={t('forecast.bookedInventory')} 
          value={summary?.booked_inventory || 0} 
          icon={Clock} 
          color="bg-[#10B981]/10 text-[#10B981]"
          suffix=" slots"
        />
        <StatCard 
          title={t('forecast.fillRate')} 
          value={summary?.fill_rate || 0} 
          icon={Percent} 
          color="bg-[#F59E0B]/10 text-[#F59E0B]"
          suffix="%"
        />
        <StatCard 
          title={t('forecast.revenuePotential', 'Umsatzpotenzial')} 
          value={summary?.revenue_potential || 0} 
          icon={DollarSign} 
          color="bg-[#DF0000]/10 text-[#DF0000]"
          prefix="€"
        />
      </div>

      {/* Additional Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard 
          title={t('forecast.reservedInventory')} 
          value={summary?.reserved_inventory || 0} 
          icon={Clock} 
          color="bg-[#8B5CF6]/10 text-[#8B5CF6]"
          suffix=" slots"
        />
        <StatCard 
          title={t('forecast.remainingInventory')} 
          value={summary?.remaining_inventory || 0} 
          icon={Eye} 
          color="bg-[#EC4899]/10 text-[#EC4899]"
          suffix=" slots"
        />
        <StatCard 
          title={t('forecast.activeStores', 'Aktive Stores')} 
          value={summary?.stores_count || 0} 
          icon={MapPin} 
          color="bg-[#14B8A6]/10 text-[#14B8A6]"
          suffix=" stores"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Time Series Chart */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
              {t('forecast.fillRateTrend', 'Auslastungs- & Umsatztrend')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-[300px] flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000]"></div>
              </div>
            ) : timeSeries.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-[#5E6470]">
                <TrendingUp className="w-12 h-12 opacity-50" />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={timeSeries.slice(0, 14)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis 
                    dataKey="date" 
                    tick={{ fontSize: 10, fill: '#5E6470' }}
                    tickFormatter={(v) => v.slice(5)}
                  />
                  <YAxis 
                    yAxisId="left"
                    tick={{ fontSize: 10, fill: '#5E6470' }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis 
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 10, fill: '#5E6470' }}
                    tickFormatter={(v) => `€${v}`}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#fff', 
                      border: '1px solid #E5E7EB',
                      borderRadius: '2px',
                      fontSize: '12px'
                    }}
                  />
                  <Line 
                    yAxisId="left"
                    type="monotone" 
                    dataKey="fill_rate" 
                    stroke="#DF0000" 
                    strokeWidth={2}
                    dot={false}
                    name="Fill Rate (%)"
                  />
                  <Line 
                    yAxisId="right"
                    type="monotone" 
                    dataKey="revenue" 
                    stroke="#0055FF" 
                    strokeWidth={2}
                    dot={false}
                    name="Revenue (€)"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Country Comparison */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
              {t('forecast.countryComparison')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-[300px] flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000]"></div>
              </div>
            ) : countryComparison.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-[#5E6470]">
                <Globe2 className="w-12 h-12 opacity-50" />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={countryComparison} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                  <XAxis 
                    type="number"
                    tick={{ fontSize: 10, fill: '#5E6470' }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis 
                    type="category"
                    dataKey="country" 
                    tick={{ fontSize: 11, fill: '#0A0A0A' }}
                    width={80}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#fff', 
                      border: '1px solid #E5E7EB',
                      borderRadius: '2px',
                      fontSize: '12px'
                    }}
                    formatter={(value) => [`${value}%`, 'Fill Rate']}
                  />
                  <Bar dataKey="fill_rate" name="Fill Rate">
                    {countryComparison.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill_rate > 70 ? '#10B981' : entry.fill_rate > 50 ? '#F59E0B' : '#DF0000'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Heatmap */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
            {t('forecast.heatmap')} ({t('forecast.hoursStores', 'Stunden × Stores')})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-[400px] flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000]"></div>
            </div>
          ) : heatmap.length === 0 ? (
            <div className="h-[400px] flex items-center justify-center text-[#5E6470]">
              <BarChart3 className="w-12 h-12 opacity-50" />
              <p className="ml-3">{t('forecast.noData')}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <HeatmapGrid data={heatmap} />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

// Heatmap Grid Component
const HeatmapGrid = ({ data }) => {
  // Get unique stores and hours
  const stores = [...new Set(data.map(d => d.store))];
  const hours = [...new Set(data.map(d => d.hour))].sort((a, b) => a - b);

  // Create data matrix
  const getColor = (fillRate) => {
    if (fillRate >= 80) return 'bg-[#DF0000]';
    if (fillRate >= 60) return 'bg-[#F59E0B]';
    if (fillRate >= 40) return 'bg-[#10B981]';
    return 'bg-[#E5E7EB]';
  };

  const getValue = (store, hour) => {
    const item = data.find(d => d.store === store && d.hour === hour);
    return item?.fill_rate || 0;
  };

  if (stores.length === 0 || hours.length === 0) {
    return <p className="text-center py-8 text-[#5E6470]">No heatmap data available</p>;
  }

  return (
    <div className="min-w-[600px]">
      {/* Header row */}
      <div className="flex mb-2">
        <div className="w-32 flex-shrink-0"></div>
        {hours.map(hour => (
          <div key={hour} className="w-10 text-center text-xs text-[#5E6470]">
            {hour}:00
          </div>
        ))}
      </div>
      
      {/* Data rows */}
      {stores.slice(0, 15).map(store => (
        <div key={store} className="flex mb-1 items-center">
          <div className="w-32 flex-shrink-0 text-xs text-[#0A0A0A] truncate pr-2" title={store}>
            {store}
          </div>
          {hours.map(hour => {
            const value = getValue(store, hour);
            return (
              <div 
                key={hour} 
                className={`w-10 h-6 ${getColor(value)} rounded-sm mx-0.5 flex items-center justify-center`}
                title={`${store} at ${hour}:00 - ${value}% fill rate`}
              >
                <span className="text-[9px] text-white font-medium">{value}</span>
              </div>
            );
          })}
        </div>
      ))}

      {/* Legend */}
      <div className="flex items-center gap-4 mt-4 pt-4 border-t border-[#E5E7EB]">
        <span className="text-xs text-[#5E6470]">Fill Rate:</span>
        <div className="flex items-center gap-1">
          <div className="w-4 h-4 bg-[#E5E7EB] rounded-sm"></div>
          <span className="text-xs text-[#5E6470]">&lt;40%</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-4 h-4 bg-[#10B981] rounded-sm"></div>
          <span className="text-xs text-[#5E6470]">40-60%</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-4 h-4 bg-[#F59E0B] rounded-sm"></div>
          <span className="text-xs text-[#5E6470]">60-80%</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-4 h-4 bg-[#DF0000] rounded-sm"></div>
          <span className="text-xs text-[#5E6470]">&gt;80%</span>
        </div>
      </div>
    </div>
  );
};

export default ForecastPage;
