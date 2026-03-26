import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Calendar } from '../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { 
  getCampaign, 
  createCampaign, 
  updateCampaign,
  getCustomers, 
  createCustomer,
  getCountries, 
  getStores,
  getLineItems,
  createLineItem,
  updateLineItem,
  deleteLineItem,
  exportCampaign
} from '../services/api';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { 
  CalendarIcon, 
  Plus, 
  Save, 
  ArrowLeft,
  Trash2,
  Edit2,
  MapPin,
  Clock,
  Target,
  DollarSign,
  Eye,
  Play,
  FileSpreadsheet,
  Users
} from 'lucide-react';
import StoreMap from '../components/StoreMap';

const CampaignBuilderPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [countries, setCountries] = useState([]);
  const [stores, setStores] = useState([]);
  const [lineItems, setLineItems] = useState([]);

  // Campaign form state
  const [campaign, setCampaign] = useState({
    name: '',
    customer_id: '',
    country_id: '',
    start_date: null,
    end_date: null
  });

  // New customer dialog
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', email: '', company: '' });

  // Line item dialog
  const [showLineItem, setShowLineItem] = useState(false);
  const [editingLineItem, setEditingLineItem] = useState(null);
  const [lineItemForm, setLineItemForm] = useState({
    name: '',
    type: 'standard',
    start_date: null,
    end_date: null,
    spot_length: 10,
    targeting_time: false,
    targeting_geo: false,
    selected_stores: []
  });

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    if (isEdit) {
      fetchCampaignData();
    }
  }, [id]);

  useEffect(() => {
    if (campaign.country_id) {
      fetchStores(campaign.country_id);
    }
  }, [campaign.country_id]);

  const fetchInitialData = async () => {
    try {
      const [customersRes, countriesRes] = await Promise.all([
        getCustomers(),
        getCountries()
      ]);
      setCustomers(customersRes.data);
      setCountries(countriesRes.data);
    } catch (error) {
      toast.error('Failed to load data');
    } finally {
      if (!isEdit) setLoading(false);
    }
  };

  const fetchCampaignData = async () => {
    try {
      const [campaignRes, lineItemsRes] = await Promise.all([
        getCampaign(id),
        getLineItems({ campaign_id: id })
      ]);
      const c = campaignRes.data;
      setCampaign({
        name: c.name,
        customer_id: c.customer_id,
        country_id: c.country_id,
        start_date: c.start_date ? new Date(c.start_date) : null,
        end_date: c.end_date ? new Date(c.end_date) : null
      });
      setLineItems(lineItemsRes.data);
    } catch (error) {
      toast.error('Failed to load campaign');
      navigate('/campaigns');
    } finally {
      setLoading(false);
    }
  };

  const fetchStores = async (countryId) => {
    try {
      const response = await getStores({ country_id: countryId });
      setStores(response.data);
    } catch (error) {
      console.error('Failed to fetch stores', error);
    }
  };

  const handleSaveCampaign = async () => {
    if (!campaign.name || !campaign.customer_id || !campaign.country_id || !campaign.start_date || !campaign.end_date) {
      toast.error('Please fill all required fields');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...campaign,
        start_date: format(campaign.start_date, 'yyyy-MM-dd'),
        end_date: format(campaign.end_date, 'yyyy-MM-dd')
      };

      if (isEdit) {
        await updateCampaign(id, payload);
        toast.success('Campaign updated');
      } else {
        const response = await createCampaign(payload);
        toast.success('Campaign created');
        navigate(`/campaigns/${response.data.id}`);
      }
    } catch (error) {
      toast.error('Failed to save campaign');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustomer = async () => {
    if (!newCustomer.name) {
      toast.error('Customer name is required');
      return;
    }
    try {
      const response = await createCustomer(newCustomer);
      setCustomers([...customers, response.data]);
      setCampaign({ ...campaign, customer_id: response.data.id });
      setShowNewCustomer(false);
      setNewCustomer({ name: '', email: '', company: '' });
      toast.success('Customer created');
    } catch (error) {
      toast.error('Failed to create customer');
    }
  };

  const handleSaveLineItem = async () => {
    if (!lineItemForm.name || !lineItemForm.start_date || !lineItemForm.end_date) {
      toast.error('Please fill required fields');
      return;
    }

    try {
      const payload = {
        ...lineItemForm,
        campaign_id: id,
        start_date: format(lineItemForm.start_date, 'yyyy-MM-dd'),
        end_date: format(lineItemForm.end_date, 'yyyy-MM-dd')
      };

      if (editingLineItem) {
        const response = await updateLineItem(editingLineItem.id, payload);
        setLineItems(lineItems.map(li => li.id === editingLineItem.id ? response.data : li));
        toast.success('Line item updated');
      } else {
        const response = await createLineItem(payload);
        setLineItems([...lineItems, response.data]);
        toast.success('Line item created');
      }
      
      setShowLineItem(false);
      resetLineItemForm();
    } catch (error) {
      toast.error('Failed to save line item');
    }
  };

  const handleDeleteLineItem = async (lineItemId) => {
    if (!window.confirm('Delete this line item?')) return;
    try {
      await deleteLineItem(lineItemId);
      setLineItems(lineItems.filter(li => li.id !== lineItemId));
      toast.success('Line item deleted');
    } catch (error) {
      toast.error('Failed to delete line item');
    }
  };

  const handleEditLineItem = (lineItem) => {
    setEditingLineItem(lineItem);
    setLineItemForm({
      name: lineItem.name,
      type: lineItem.type,
      start_date: new Date(lineItem.start_date),
      end_date: new Date(lineItem.end_date),
      spot_length: lineItem.spot_length,
      targeting_time: lineItem.targeting_time,
      targeting_geo: lineItem.targeting_geo,
      selected_stores: lineItem.selected_stores
    });
    setShowLineItem(true);
  };

  const resetLineItemForm = () => {
    setEditingLineItem(null);
    setLineItemForm({
      name: '',
      type: 'standard',
      start_date: campaign.start_date,
      end_date: campaign.end_date,
      spot_length: 10,
      targeting_time: false,
      targeting_geo: false,
      selected_stores: []
    });
  };

  const handleExport = async () => {
    try {
      const response = await exportCampaign(id);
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

  const handleStoreSelection = (storeId) => {
    const current = lineItemForm.selected_stores;
    if (current.includes(storeId)) {
      setLineItemForm({ ...lineItemForm, selected_stores: current.filter(id => id !== storeId) });
    } else {
      setLineItemForm({ ...lineItemForm, selected_stores: [...current, storeId] });
    }
  };

  const totalPrice = lineItems.reduce((sum, li) => sum + (li.gross_price || 0), 0);
  const totalImpressions = lineItems.reduce((sum, li) => sum + (li.impressions || 0), 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000]"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="campaign-builder-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => navigate('/campaigns')}
            className="rounded-sm"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
              {isEdit ? 'Edit Campaign' : 'New Campaign'}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isEdit && (
            <Button 
              variant="outline" 
              onClick={handleExport}
              className="rounded-sm border-[#E5E7EB]"
              data-testid="export-campaign-btn"
            >
              <FileSpreadsheet className="w-4 h-4 mr-2" />
              Export
            </Button>
          )}
          <Button 
            onClick={handleSaveCampaign}
            disabled={saving}
            className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm"
            data-testid="save-campaign-btn"
          >
            <Save className="w-4 h-4 mr-2" />
            {saving ? 'Saving...' : 'Save Campaign'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Campaign Details */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Campaign Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Campaign Name *</Label>
                  <Input
                    value={campaign.name}
                    onChange={(e) => setCampaign({ ...campaign, name: e.target.value })}
                    placeholder="Q1 2025 Retail Campaign"
                    className="rounded-sm border-[#E5E7EB]"
                    data-testid="campaign-name-input"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Customer *</Label>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="h-6 text-xs text-[#DF0000]"
                      onClick={() => setShowNewCustomer(true)}
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      New
                    </Button>
                  </div>
                  <Select value={campaign.customer_id} onValueChange={(v) => setCampaign({ ...campaign, customer_id: v })}>
                    <SelectTrigger className="rounded-sm border-[#E5E7EB]" data-testid="customer-select">
                      <SelectValue placeholder="Select customer" />
                    </SelectTrigger>
                    <SelectContent>
                      {customers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Country *</Label>
                  <Select value={campaign.country_id} onValueChange={(v) => setCampaign({ ...campaign, country_id: v })}>
                    <SelectTrigger className="rounded-sm border-[#E5E7EB]" data-testid="country-select">
                      <SelectValue placeholder="Select country" />
                    </SelectTrigger>
                    <SelectContent>
                      {countries.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name} ({c.code})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Start Date *</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button 
                        variant="outline" 
                        className="w-full justify-start text-left font-normal rounded-sm border-[#E5E7EB]"
                        data-testid="start-date-btn"
                      >
                        <CalendarIcon className="w-4 h-4 mr-2 text-[#5E6470]" />
                        {campaign.start_date ? format(campaign.start_date, 'PPP') : 'Pick a date'}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={campaign.start_date}
                        onSelect={(date) => setCampaign({ ...campaign, start_date: date })}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">End Date *</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button 
                        variant="outline" 
                        className="w-full justify-start text-left font-normal rounded-sm border-[#E5E7EB]"
                        data-testid="end-date-btn"
                      >
                        <CalendarIcon className="w-4 h-4 mr-2 text-[#5E6470]" />
                        {campaign.end_date ? format(campaign.end_date, 'PPP') : 'Pick a date'}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={campaign.end_date}
                        onSelect={(date) => setCampaign({ ...campaign, end_date: date })}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Line Items - Only show if campaign is saved */}
          {isEdit && (
            <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Line Items</CardTitle>
                  <Button 
                    size="sm"
                    onClick={() => { resetLineItemForm(); setShowLineItem(true); }}
                    className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm h-8"
                    data-testid="add-line-item-btn"
                  >
                    <Plus className="w-4 h-4 mr-1" />
                    Add Line Item
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {lineItems.length === 0 ? (
                  <div className="text-center py-8 text-[#5E6470]">
                    <Target className="w-10 h-10 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No line items yet. Add your first line item to define ad placements.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {lineItems.map((li) => (
                      <div 
                        key={li.id} 
                        className="p-4 border border-[#E5E7EB] rounded-sm hover:bg-[#F9FAFB] transition-colors"
                        data-testid={`line-item-${li.id}`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <h4 className="font-medium text-[#0A0A0A]">{li.name}</h4>
                            <div className="flex flex-wrap gap-4 mt-2 text-sm text-[#5E6470]">
                              <span className="flex items-center gap-1">
                                <CalendarIcon className="w-3 h-3" />
                                {li.start_date} — {li.end_date}
                              </span>
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {li.spot_length}s
                              </span>
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                {li.selected_stores?.length || 0} stores
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2 mt-2">
                              {li.targeting_time && (
                                <span className="text-xs px-2 py-0.5 bg-[#0055FF]/10 text-[#0055FF] rounded-sm">Time Targeting</span>
                              )}
                              {li.targeting_geo && (
                                <span className="text-xs px-2 py-0.5 bg-[#10B981]/10 text-[#10B981] rounded-sm">Geo Targeting</span>
                              )}
                            </div>
                          </div>
                          <div className="text-right ml-4">
                            <div className="text-lg font-bold text-[#0A0A0A]">€{li.gross_price?.toLocaleString()}</div>
                            <div className="text-xs text-[#5E6470]">
                              {li.impressions?.toLocaleString()} imp · €{li.cpm} CPM
                            </div>
                            <div className="flex items-center gap-1 mt-2 justify-end">
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-7 w-7 p-0"
                                onClick={() => handleEditLineItem(li)}
                              >
                                <Edit2 className="w-3 h-3" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-7 w-7 p-0 text-[#EF4444] hover:bg-[#EF4444]/10"
                                onClick={() => handleDeleteLineItem(li.id)}
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Summary Sidebar */}
        <div className="space-y-6">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm sticky top-24">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Campaign Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-[#F9FAFB] rounded-sm">
                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">Total Price</p>
                <p className="text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
                  €{totalPrice.toLocaleString()}
                </p>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">Impressions</p>
                  <p className="text-lg font-semibold text-[#0A0A0A]">{totalImpressions.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">Line Items</p>
                  <p className="text-lg font-semibold text-[#0A0A0A]">{lineItems.length}</p>
                </div>
              </div>

              {isEdit && stores.length > 0 && (
                <div className="pt-4 border-t border-[#E5E7EB]">
                  <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-2">Available Stores</p>
                  <p className="text-lg font-semibold text-[#0A0A0A]">{stores.length} stores</p>
                </div>
              )}

              {totalPrice > 0 && totalPrice < 3000 && (
                <div className="p-3 bg-[#F59E0B]/10 border border-[#F59E0B]/20 rounded-sm">
                  <p className="text-xs text-[#F59E0B] font-medium">
                    ⚠️ Minimum order value is €3,000
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* New Customer Dialog */}
      <Dialog open={showNewCustomer} onOpenChange={setShowNewCustomer}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: 'Manrope' }}>New Customer</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Name *</Label>
              <Input
                value={newCustomer.name}
                onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                placeholder="Company Name"
                className="rounded-sm"
                data-testid="new-customer-name"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Email</Label>
              <Input
                type="email"
                value={newCustomer.email}
                onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                placeholder="contact@company.com"
                className="rounded-sm"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Company</Label>
              <Input
                value={newCustomer.company}
                onChange={(e) => setNewCustomer({ ...newCustomer, company: e.target.value })}
                placeholder="Agency/Brand"
                className="rounded-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowNewCustomer(false)} className="rounded-sm">
                Cancel
              </Button>
              <Button onClick={handleCreateCustomer} className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm" data-testid="save-customer-btn">
                Create Customer
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Line Item Dialog */}
      <Dialog open={showLineItem} onOpenChange={setShowLineItem}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: 'Manrope' }}>
              {editingLineItem ? 'Edit Line Item' : 'New Line Item'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Name *</Label>
                <Input
                  value={lineItemForm.name}
                  onChange={(e) => setLineItemForm({ ...lineItemForm, name: e.target.value })}
                  placeholder="Line Item Name"
                  className="rounded-sm"
                  data-testid="line-item-name"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Spot Length</Label>
                <Select 
                  value={lineItemForm.spot_length.toString()} 
                  onValueChange={(v) => setLineItemForm({ ...lineItemForm, spot_length: parseInt(v) })}
                >
                  <SelectTrigger className="rounded-sm" data-testid="spot-length-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10 seconds</SelectItem>
                    <SelectItem value="15">15 seconds</SelectItem>
                    <SelectItem value="20">20 seconds</SelectItem>
                    <SelectItem value="25">25 seconds</SelectItem>
                    <SelectItem value="30">30 seconds</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Start Date *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-start rounded-sm">
                      <CalendarIcon className="w-4 h-4 mr-2" />
                      {lineItemForm.start_date ? format(lineItemForm.start_date, 'PPP') : 'Pick date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={lineItemForm.start_date}
                      onSelect={(date) => setLineItemForm({ ...lineItemForm, start_date: date })}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">End Date *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-start rounded-sm">
                      <CalendarIcon className="w-4 h-4 mr-2" />
                      {lineItemForm.end_date ? format(lineItemForm.end_date, 'PPP') : 'Pick date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={lineItemForm.end_date}
                      onSelect={(date) => setLineItemForm({ ...lineItemForm, end_date: date })}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            <div className="space-y-4 p-4 bg-[#F9FAFB] rounded-sm">
              <h4 className="text-sm font-semibold text-[#0A0A0A]">Targeting Options</h4>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Time Targeting</p>
                  <p className="text-xs text-[#5E6470]">Target specific time slots</p>
                </div>
                <Switch
                  checked={lineItemForm.targeting_time}
                  onCheckedChange={(v) => setLineItemForm({ ...lineItemForm, targeting_time: v })}
                  data-testid="time-targeting-switch"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Geo Targeting</p>
                  <p className="text-xs text-[#5E6470]">Target specific locations</p>
                </div>
                <Switch
                  checked={lineItemForm.targeting_geo}
                  onCheckedChange={(v) => setLineItemForm({ ...lineItemForm, targeting_geo: v })}
                  data-testid="geo-targeting-switch"
                />
              </div>
            </div>

            {/* Store Selection */}
            {stores.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">
                  Select Stores ({lineItemForm.selected_stores.length} selected)
                </Label>
                <div className="h-[200px] border border-[#E5E7EB] rounded-sm overflow-hidden">
                  <StoreMap 
                    stores={stores} 
                    selectedStores={lineItemForm.selected_stores}
                    onStoreSelect={handleStoreSelection}
                  />
                </div>
                <div className="max-h-[150px] overflow-y-auto border border-[#E5E7EB] rounded-sm">
                  {stores.map((store) => (
                    <label 
                      key={store.id}
                      className="flex items-center gap-2 p-2 hover:bg-[#F9FAFB] cursor-pointer border-b border-[#E5E7EB] last:border-0"
                    >
                      <input
                        type="checkbox"
                        checked={lineItemForm.selected_stores.includes(store.id)}
                        onChange={() => handleStoreSelection(store.id)}
                        className="rounded border-[#E5E7EB]"
                      />
                      <span className="text-sm">{store.name}</span>
                      <span className="text-xs text-[#5E6470] ml-auto">{store.city}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowLineItem(false)} className="rounded-sm">
                Cancel
              </Button>
              <Button 
                onClick={handleSaveLineItem} 
                className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                data-testid="save-line-item-btn"
              >
                {editingLineItem ? 'Update' : 'Add'} Line Item
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CampaignBuilderPage;
