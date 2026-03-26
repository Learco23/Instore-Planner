import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { getCampaigns, getCustomers, deleteCampaign, exportCampaign } from '../services/api';
import { toast } from 'sonner';
import { 
  Plus, 
  Search, 
  Download, 
  Trash2, 
  Edit2, 
  Calendar,
  FileSpreadsheet
} from 'lucide-react';

const CampaignsPage = () => {
  const [campaigns, setCampaigns] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCustomer, setFilterCustomer] = useState('all');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [campaignsRes, customersRes] = await Promise.all([
        getCampaigns(),
        getCustomers()
      ]);
      setCampaigns(campaignsRes.data);
      setCustomers(customersRes.data);
    } catch (error) {
      toast.error('Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this campaign?')) return;
    try {
      await deleteCampaign(id);
      setCampaigns(campaigns.filter(c => c.id !== id));
      toast.success('Campaign deleted');
    } catch (error) {
      toast.error('Failed to delete campaign');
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
      toast.success('Export downloaded');
    } catch (error) {
      toast.error('Export failed');
    }
  };

  const getCustomerName = (customerId) => {
    const customer = customers.find(c => c.id === customerId);
    return customer?.name || 'Unknown';
  };

  const filteredCampaigns = campaigns.filter(campaign => {
    const matchesSearch = campaign.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCustomer = filterCustomer === 'all' || campaign.customer_id === filterCustomer;
    return matchesSearch && matchesCustomer;
  });

  return (
    <div className="space-y-6" data-testid="campaigns-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
            Campaigns
          </h1>
          <p className="text-sm text-[#5E6470] mt-1">Manage your advertising campaigns</p>
        </div>
        <Link to="/campaigns/new">
          <Button className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm h-9" data-testid="create-campaign-btn">
            <Plus className="w-4 h-4 mr-2" />
            New Campaign
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6470]" />
              <Input
                placeholder="Search campaigns..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 rounded-sm border-[#E5E7EB]"
                data-testid="search-campaigns-input"
              />
            </div>
            <Select value={filterCustomer} onValueChange={setFilterCustomer}>
              <SelectTrigger className="w-full sm:w-[200px] rounded-sm border-[#E5E7EB]" data-testid="filter-customer-select">
                <SelectValue placeholder="All Customers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Customers</SelectItem>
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

      {/* Campaigns List */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000] mx-auto"></div>
            </div>
          ) : filteredCampaigns.length === 0 ? (
            <div className="p-8 text-center text-[#5E6470]">
              <Calendar className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>No campaigns found</p>
              {campaigns.length === 0 && (
                <Link to="/campaigns/new">
                  <Button className="mt-3 bg-[#DF0000] hover:bg-[#B30000] rounded-sm" size="sm">
                    Create your first campaign
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                    <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Campaign</th>
                    <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Customer</th>
                    <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Duration</th>
                    <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Status</th>
                    <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCampaigns.map((campaign) => (
                    <tr 
                      key={campaign.id} 
                      className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors"
                      data-testid={`campaign-row-${campaign.id}`}
                    >
                      <td className="py-3 px-4">
                        <Link to={`/campaigns/${campaign.id}`} className="font-medium text-[#0A0A0A] hover:text-[#DF0000]">
                          {campaign.name}
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-sm text-[#5E6470]">
                        {getCustomerName(campaign.customer_id)}
                      </td>
                      <td className="py-3 px-4 text-sm text-[#5E6470]">
                        {campaign.start_date} — {campaign.end_date}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`text-xs px-2 py-1 rounded-sm font-medium ${
                          campaign.status === 'active' 
                            ? 'bg-[#10B981]/10 text-[#10B981]'
                            : 'bg-[#F59E0B]/10 text-[#F59E0B]'
                        }`}>
                          {campaign.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <Link to={`/campaigns/${campaign.id}`}>
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 rounded-sm hover:bg-[#F9FAFB]" data-testid={`edit-campaign-${campaign.id}`}>
                              <Edit2 className="w-4 h-4 text-[#5E6470]" />
                            </Button>
                          </Link>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-8 w-8 p-0 rounded-sm hover:bg-[#10B981]/10"
                            onClick={() => handleExport(campaign)}
                            data-testid={`export-campaign-${campaign.id}`}
                          >
                            <FileSpreadsheet className="w-4 h-4 text-[#10B981]" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-8 w-8 p-0 rounded-sm hover:bg-[#EF4444]/10"
                            onClick={() => handleDelete(campaign.id)}
                            data-testid={`delete-campaign-${campaign.id}`}
                          >
                            <Trash2 className="w-4 h-4 text-[#EF4444]" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default CampaignsPage;
