import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { getStatsOverview, getCampaigns, getCountries } from '../services/api';
import { 
  MapPin, 
  Users, 
  Megaphone, 
  Globe2, 
  TrendingUp,
  Plus,
  ArrowRight,
  Eye,
  BookmarkCheck,
  CalendarCheck,
  FileEdit,
  Percent
} from 'lucide-react';
import { toast } from 'sonner';

const DashboardPage = () => {
  const { t } = useTranslation();
  const [stats, setStats] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [countries, setCountries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [statsRes, campaignsRes, countriesRes] = await Promise.all([
        getStatsOverview(),
        getCampaigns(),
        getCountries()
      ]);
      setStats(statsRes.data);
      setCampaigns(campaignsRes.data.slice(0, 5));
      setCountries(countriesRes.data);
    } catch (error) {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const StatCard = ({ title, value, icon: Icon, color, suffix = '' }) => (
    <Card className="border-[#E5E7EB] rounded-sm shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">{title}</p>
            <p className="text-2xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
              {loading ? '-' : value?.toLocaleString()}{suffix}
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
    <div className="space-y-6" data-testid="dashboard-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
            {t('dashboard.title')}
          </h1>
          <p className="text-sm text-[#5E6470] mt-1">{t('dashboard.subtitle', 'Übersicht Ihres DOOH-Planungssystems')}</p>
        </div>
        <Link to="/campaigns/new">
          <Button className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm h-9" data-testid="new-campaign-btn">
            <Plus className="w-4 h-4 mr-2" />
            {t('campaigns.newCampaign')}
          </Button>
        </Link>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard 
          title={t('dashboard.countries', 'Länder')} 
          value={stats?.countries || 0} 
          icon={Globe2} 
          color="bg-[#0055FF]/10 text-[#0055FF]" 
        />
        <StatCard 
          title={t('stores.title', 'Stores')} 
          value={stats?.stores || 0} 
          icon={MapPin} 
          color="bg-[#10B981]/10 text-[#10B981]" 
        />
        <StatCard 
          title={t('dashboard.customers', 'Kunden')} 
          value={stats?.customers || 0} 
          icon={Users} 
          color="bg-[#F59E0B]/10 text-[#F59E0B]" 
        />
        <StatCard 
          title={t('forecast.fillRate', 'Fillrate')} 
          value={stats?.fillrate || 0} 
          suffix="%" 
          icon={Percent} 
          color="bg-[#8B5CF6]/10 text-[#8B5CF6]" 
        />
      </div>

      {/* Campaign Status Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">{t('campaigns.booked')}</p>
                <p className="text-2xl font-bold text-[#10B981]" style={{ fontFamily: 'Manrope' }}>
                  {loading ? '-' : stats?.campaigns_booked || 0}
                </p>
              </div>
              <div className="w-10 h-10 rounded-sm flex items-center justify-center bg-[#10B981]/10">
                <CalendarCheck className="w-5 h-5 text-[#10B981]" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">{t('campaigns.reserved')}</p>
                <p className="text-2xl font-bold text-[#F59E0B]" style={{ fontFamily: 'Manrope' }}>
                  {loading ? '-' : stats?.campaigns_reserved || 0}
                </p>
              </div>
              <div className="w-10 h-10 rounded-sm flex items-center justify-center bg-[#F59E0B]/10">
                <BookmarkCheck className="w-5 h-5 text-[#F59E0B]" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">{t('campaigns.draft')}</p>
                <p className="text-2xl font-bold text-[#6B7280]" style={{ fontFamily: 'Manrope' }}>
                  {loading ? '-' : stats?.campaigns_draft || 0}
                </p>
              </div>
              <div className="w-10 h-10 rounded-sm flex items-center justify-center bg-[#6B7280]/10">
                <FileEdit className="w-5 h-5 text-[#6B7280]" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">{t('dashboard.activeTotal', 'Aktiv Gesamt')}</p>
                <p className="text-2xl font-bold text-[#DF0000]" style={{ fontFamily: 'Manrope' }}>
                  {loading ? '-' : stats?.campaigns_active || 0}
                </p>
                <p className="text-[10px] text-[#5E6470]">{t('campaigns.booked')} + {t('campaigns.reserved')}</p>
              </div>
              <div className="w-10 h-10 rounded-sm flex items-center justify-center bg-[#DF0000]/10">
                <Megaphone className="w-5 h-5 text-[#DF0000]" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Stats - Aktiv (Gebucht + Reserviert) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm border-l-4 border-l-[#10B981]">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#10B981] mb-1">{t('dashboard.activeImpressions', 'Aktiv: Impressions')}</p>
                <p className="text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
                  {loading ? '-' : (stats?.total_impressions || 0).toLocaleString()}
                </p>
                <p className="text-sm text-[#5E6470] mt-2">{t('campaigns.booked')} + {t('campaigns.reserved')}</p>
              </div>
              <div className="w-12 h-12 rounded-sm bg-[#10B981]/10 flex items-center justify-center">
                <Eye className="w-6 h-6 text-[#10B981]" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E7EB] rounded-sm shadow-sm border-l-4 border-l-[#10B981]">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#10B981] mb-1">{t('dashboard.activeRevenue', 'Aktiv: Revenue')}</p>
                <p className="text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
                  €{loading ? '-' : (stats?.total_revenue || 0).toLocaleString()}
                </p>
                <p className="text-sm text-[#5E6470] mt-2">{t('dashboard.grossMediaValue')}</p>
              </div>
              <div className="w-12 h-12 rounded-sm bg-[#10B981]/10 flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-[#10B981]" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Stats - Geplant */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm border-l-4 border-l-[#6B7280]">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#6B7280] mb-1">{t('dashboard.draftImpressions')}</p>
                <p className="text-3xl font-bold text-[#6B7280]" style={{ fontFamily: 'Manrope' }}>
                  {loading ? '-' : (stats?.draft_impressions || 0).toLocaleString()}
                </p>
                <p className="text-sm text-[#5E6470] mt-2">{t('dashboard.notYetBooked', 'Noch nicht gebucht/reserviert')}</p>
              </div>
              <div className="w-12 h-12 rounded-sm bg-[#6B7280]/10 flex items-center justify-center">
                <Eye className="w-6 h-6 text-[#6B7280]" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E7EB] rounded-sm shadow-sm border-l-4 border-l-[#6B7280]">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#6B7280] mb-1">{t('dashboard.draftRevenue')}</p>
                <p className="text-3xl font-bold text-[#6B7280]" style={{ fontFamily: 'Manrope' }}>
                  €{loading ? '-' : (stats?.draft_revenue || 0).toLocaleString()}
                </p>
                <p className="text-sm text-[#5E6470] mt-2">{t('dashboard.draftGrossMedia', 'Brutto-Mediawert (geplant)')}</p>
              </div>
              <div className="w-12 h-12 rounded-sm bg-[#6B7280]/10 flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-[#6B7280]" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Campaigns & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Campaigns */}
        <Card className="lg:col-span-2 border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>{t('dashboard.recentCampaigns', 'Letzte Kampagnen')}</CardTitle>
              <Link to="/campaigns" className="text-sm text-[#DF0000] hover:underline flex items-center gap-1">
                {t('dashboard.viewAll', 'Alle anzeigen')} <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {[1,2,3].map(i => (
                  <div key={i} className="h-16 bg-[#E5E7EB] rounded animate-pulse" />
                ))}
              </div>
            ) : campaigns.length === 0 ? (
              <div className="text-center py-8 text-[#5E6470]">
                <Megaphone className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>{t('dashboard.noCampaigns', 'Noch keine Kampagnen')}</p>
                <Link to="/campaigns/new">
                  <Button className="mt-3 bg-[#DF0000] hover:bg-[#B30000] rounded-sm" size="sm">
                    {t('dashboard.createFirst', 'Erste Kampagne erstellen')}
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {campaigns.map((campaign) => (
                  <Link 
                    key={campaign.id}
                    to={`/campaigns/${campaign.id}`}
                    className="block p-3 border border-[#E5E7EB] rounded-sm hover:bg-[#F9FAFB] transition-colors"
                    data-testid={`campaign-row-${campaign.id}`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium text-[#0A0A0A]">{campaign.name}</h4>
                        <p className="text-xs text-[#5E6470] mt-0.5">
                          {campaign.start_date} — {campaign.end_date}
                        </p>
                      </div>
                      <span className={`text-xs px-2 py-1 rounded-sm font-medium ${
                        campaign.status === 'booked' 
                          ? 'bg-[#10B981]/10 text-[#10B981]'
                          : campaign.status === 'reserved'
                          ? 'bg-[#F59E0B]/10 text-[#F59E0B]'
                          : 'bg-[#6B7280]/10 text-[#6B7280]'
                      }`}>
                        {t(`campaigns.${campaign.status}`, campaign.status)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>{t('dashboard.quickActions', 'Schnellaktionen')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Link to="/campaigns/new" className="block">
              <Button variant="outline" className="w-full justify-start rounded-sm border-[#E5E7EB] hover:bg-[#F9FAFB] hover:border-[#DF0000] hover:text-[#DF0000]">
                <Plus className="w-4 h-4 mr-2" />
                {t('dashboard.createCampaign', 'Kampagne erstellen')}
              </Button>
            </Link>
            <Link to="/stores" className="block">
              <Button variant="outline" className="w-full justify-start rounded-sm border-[#E5E7EB] hover:bg-[#F9FAFB] hover:border-[#DF0000] hover:text-[#DF0000]">
                <MapPin className="w-4 h-4 mr-2" />
                {t('dashboard.viewStores', 'Stores anzeigen')}
              </Button>
            </Link>
            <Link to="/forecast" className="block">
              <Button variant="outline" className="w-full justify-start rounded-sm border-[#E5E7EB] hover:bg-[#F9FAFB] hover:border-[#DF0000] hover:text-[#DF0000]">
                <TrendingUp className="w-4 h-4 mr-2" />
                {t('dashboard.viewForecast', 'Forecast anzeigen')}
              </Button>
            </Link>
            <Link to="/admin" className="block">
              <Button variant="outline" className="w-full justify-start rounded-sm border-[#E5E7EB] hover:bg-[#F9FAFB] hover:border-[#DF0000] hover:text-[#DF0000]">
                <Globe2 className="w-4 h-4 mr-2" />
                {t('dashboard.manageCountries', 'Länder verwalten')}
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Countries Overview */}
      {countries.length > 0 && (
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>{t('dashboard.activeMarkets', 'Aktive Märkte')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {countries.map((country) => (
                <div 
                  key={country.id}
                  className="px-4 py-2 bg-[#F9FAFB] border border-[#E5E7EB] rounded-sm"
                >
                  <span className="font-medium text-[#0A0A0A]">{country.name}</span>
                  <span className="ml-2 text-xs text-[#5E6470]">{country.code}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default DashboardPage;
