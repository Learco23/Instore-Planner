import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { getCampaigns, getArchivedCampaigns, getCustomers, deleteCampaign, archiveCampaign, restoreCampaign, duplicateCampaign, exportCampaign } from '../services/api';
import { toast } from 'sonner';
import { 
  Plus, 
  Search, 
  Download, 
  Trash2, 
  Edit2, 
  Calendar,
  FileSpreadsheet,
  Archive,
  RotateCcw,
  FolderArchive,
  Copy
} from 'lucide-react';

const CampaignsPage = () => {
  const { t } = useTranslation();
  const [campaigns, setCampaigns] = useState([]);
  const [archivedCampaigns, setArchivedCampaigns] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCustomer, setFilterCustomer] = useState('all');
  const [activeTab, setActiveTab] = useState('active');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [campaignsRes, archivedRes, customersRes] = await Promise.all([
        getCampaigns(),
        getArchivedCampaigns(),
        getCustomers()
      ]);
      setCampaigns(campaignsRes.data);
      setArchivedCampaigns(archivedRes.data);
      setCustomers(customersRes.data);
    } catch (error) {
      toast.error('Kampagnen konnten nicht geladen werden');
    } finally {
      setLoading(false);
    }
  };

  const handleArchive = async (id) => {
    if (!window.confirm('Kampagne ins Archiv verschieben?')) return;
    try {
      await archiveCampaign(id);
      const campaign = campaigns.find(c => c.id === id);
      setCampaigns(campaigns.filter(c => c.id !== id));
      setArchivedCampaigns([...archivedCampaigns, { ...campaign, status: 'archived' }]);
      toast.success('Kampagne archiviert');
    } catch (error) {
      toast.error('Archivierung fehlgeschlagen');
    }
  };

  const handleRestore = async (id) => {
    try {
      await restoreCampaign(id);
      const campaign = archivedCampaigns.find(c => c.id === id);
      setArchivedCampaigns(archivedCampaigns.filter(c => c.id !== id));
      setCampaigns([...campaigns, { ...campaign, status: 'draft' }]);
      toast.success('Kampagne wiederhergestellt');
    } catch (error) {
      toast.error('Wiederherstellung fehlgeschlagen');
    }
  };

  const handleDuplicate = async (id) => {
    try {
      const response = await duplicateCampaign(id);
      toast.success(`Kampagne dupliziert: ${response.data.new_campaign_name}`);
      // Reload campaigns to show the new duplicate
      fetchData();
    } catch (error) {
      toast.error('Duplizieren fehlgeschlagen');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Kampagne endgültig löschen? Diese Aktion kann nicht rückgängig gemacht werden.')) return;
    try {
      await deleteCampaign(id);
      setArchivedCampaigns(archivedCampaigns.filter(c => c.id !== id));
      toast.success('Kampagne gelöscht');
    } catch (error) {
      toast.error('Löschen fehlgeschlagen');
    }
  };

  const handleExport = async (campaign) => {
    try {
      const response = await exportCampaign(campaign.id);
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Offer_${campaign.name.replace(/\s/g, '_')}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Export heruntergeladen');
    } catch (error) {
      toast.error('Export fehlgeschlagen');
    }
  };

  const getCustomerName = (customerId) => {
    const customer = customers.find(c => c.id === customerId);
    return customer?.name || 'Unbekannt';
  };

  const filterCampaigns = (list) => {
    return list.filter(campaign => {
      const matchesSearch = campaign.name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCustomer = filterCustomer === 'all' || campaign.customer_id === filterCustomer;
      return matchesSearch && matchesCustomer;
    });
  };

  const filteredCampaigns = filterCampaigns(campaigns);
  const filteredArchivedCampaigns = filterCampaigns(archivedCampaigns);

  const CampaignTable = ({ campaigns: campaignList, isArchived = false }) => (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
            <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">{t('campaigns.campaign', 'Kampagne')}</th>
            <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">{t('campaigns.customer')}</th>
            <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">{t('campaigns.period', 'Zeitraum')}</th>
            <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">{t('campaigns.status')}</th>
            <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">{t('common.actions', 'Aktionen')}</th>
          </tr>
        </thead>
        <tbody>
          {campaignList.map((campaign) => (
            <tr 
              key={campaign.id} 
              className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors"
              data-testid={`campaign-row-${campaign.id}`}
            >
              <td className="py-3 px-4">
                {isArchived ? (
                  <span className="font-medium text-[#5E6470]">{campaign.name}</span>
                ) : (
                  <Link to={`/campaigns/${campaign.id}`} className="font-medium text-[#0A0A0A] hover:text-[#DF0000]">
                    {campaign.name}
                  </Link>
                )}
              </td>
              <td className="py-3 px-4 text-sm text-[#5E6470]">
                {getCustomerName(campaign.customer_id)}
              </td>
              <td className="py-3 px-4 text-sm text-[#5E6470]">
                {campaign.start_date} — {campaign.end_date}
              </td>
              <td className="py-3 px-4">
                <span className={`text-xs px-2 py-1 rounded-sm font-medium ${
                  campaign.status === 'booked' 
                    ? 'bg-[#10B981]/10 text-[#10B981]'
                    : campaign.status === 'reserved'
                    ? 'bg-[#F59E0B]/10 text-[#F59E0B]'
                    : 'bg-[#6B7280]/10 text-[#6B7280]'
                }`}>
                  {t(`campaigns.${campaign.status}`, campaign.status)}
                </span>
              </td>
              <td className="py-3 px-4">
                <div className="flex items-center justify-end gap-1">
                  {isArchived ? (
                    <>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="h-8 w-8 p-0 rounded-sm hover:bg-[#10B981]/10"
                        onClick={() => handleRestore(campaign.id)}
                        title="Wiederherstellen"
                        data-testid={`restore-campaign-${campaign.id}`}
                      >
                        <RotateCcw className="w-4 h-4 text-[#10B981]" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="h-8 w-8 p-0 rounded-sm hover:bg-[#EF4444]/10"
                        onClick={() => handleDelete(campaign.id)}
                        title="Endgültig löschen"
                        data-testid={`delete-campaign-${campaign.id}`}
                      >
                        <Trash2 className="w-4 h-4 text-[#EF4444]" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <Link to={`/campaigns/${campaign.id}`}>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0 rounded-sm hover:bg-[#F9FAFB]" title="Bearbeiten" data-testid={`edit-campaign-${campaign.id}`}>
                          <Edit2 className="w-4 h-4 text-[#5E6470]" />
                        </Button>
                      </Link>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="h-8 w-8 p-0 rounded-sm hover:bg-[#3B82F6]/10"
                        onClick={() => handleDuplicate(campaign.id)}
                        title="Duplizieren"
                        data-testid={`duplicate-campaign-${campaign.id}`}
                      >
                        <Copy className="w-4 h-4 text-[#3B82F6]" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="h-8 w-8 p-0 rounded-sm hover:bg-[#10B981]/10"
                        onClick={() => handleExport(campaign)}
                        title="Excel Export"
                        data-testid={`export-campaign-${campaign.id}`}
                      >
                        <FileSpreadsheet className="w-4 h-4 text-[#10B981]" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="h-8 w-8 p-0 rounded-sm hover:bg-[#6B7280]/10"
                        onClick={() => handleArchive(campaign.id)}
                        title="Archivieren"
                        data-testid={`archive-campaign-${campaign.id}`}
                      >
                        <Archive className="w-4 h-4 text-[#6B7280]" />
                      </Button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6" data-testid="campaigns-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
            {t('campaigns.title')}
          </h1>
          <p className="text-sm text-[#5E6470] mt-1">{t('campaigns.subtitle', 'Verwalten Sie Ihre Werbekampagnen')}</p>
        </div>
        <Link to="/campaigns/new">
          <Button className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm h-9" data-testid="create-campaign-btn">
            <Plus className="w-4 h-4 mr-2" />
            {t('campaigns.newCampaign')}
          </Button>
        </Link>
      </div>

      {/* Tabs: Active / Archived */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="bg-[#F9FAFB] p-1 rounded-sm">
          <TabsTrigger 
            value="active" 
            className="data-[state=active]:bg-white data-[state=active]:text-[#0A0A0A] rounded-sm px-4"
          >
            <Calendar className="w-4 h-4 mr-2" />
            {t('campaigns.active', 'Aktiv')} ({campaigns.length})
          </TabsTrigger>
          <TabsTrigger 
            value="archived" 
            className="data-[state=active]:bg-white data-[state=active]:text-[#0A0A0A] rounded-sm px-4"
          >
            <FolderArchive className="w-4 h-4 mr-2" />
            {t('campaigns.archive', 'Archiv')} ({archivedCampaigns.length})
          </TabsTrigger>
        </TabsList>

        {/* Filters */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm mt-4">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6470]" />
                <Input
                  placeholder={t('campaigns.searchCampaigns', 'Kampagnen suchen...')}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 rounded-sm border-[#E5E7EB]"
                  data-testid="search-campaigns-input"
                />
              </div>
              <Select value={filterCustomer} onValueChange={setFilterCustomer}>
                <SelectTrigger className="w-full sm:w-[200px] rounded-sm border-[#E5E7EB]" data-testid="filter-customer-select">
                  <SelectValue placeholder={t('campaigns.allCustomers', 'Alle Kunden')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('campaigns.allCustomers', 'Alle Kunden')}</SelectItem>
                  {customers.map((customer) => (
                    <SelectItem key={customer.id} value={customer.id}>
                      {customer.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Active Campaigns */}
        <TabsContent value="active" className="mt-0">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardContent className="p-0">
              {loading ? (
                <div className="p-8 text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000] mx-auto"></div>
                </div>
              ) : filteredCampaigns.length === 0 ? (
                <div className="p-8 text-center text-[#5E6470]">
                  <Calendar className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Keine Kampagnen gefunden</p>
                  {campaigns.length === 0 && (
                    <Link to="/campaigns/new">
                      <Button className="mt-3 bg-[#DF0000] hover:bg-[#B30000] rounded-sm" size="sm">
                        Erste Kampagne erstellen
                      </Button>
                    </Link>
                  )}
                </div>
              ) : (
                <CampaignTable campaigns={filteredCampaigns} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Archived Campaigns */}
        <TabsContent value="archived" className="mt-0">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardContent className="p-0">
              {loading ? (
                <div className="p-8 text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000] mx-auto"></div>
                </div>
              ) : filteredArchivedCampaigns.length === 0 ? (
                <div className="p-8 text-center text-[#5E6470]">
                  <FolderArchive className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Keine archivierten Kampagnen</p>
                </div>
              ) : (
                <CampaignTable campaigns={filteredArchivedCampaigns} isArchived={true} />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default CampaignsPage;
