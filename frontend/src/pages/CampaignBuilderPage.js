import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { Checkbox } from '../components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Calendar } from '../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { 
  getCampaign, 
  createCampaign, 
  updateCampaign,
  updateCampaignStatus,
  getCustomers, 
  createCustomer,
  getCountries, 
  getStores,
  getStoreOptions,
  getLineItems,
  createLineItem,
  updateLineItem,
  deleteLineItem,
  duplicateLineItem,
  exportCampaign,
  syncToSalesforce,
  importStoresCsvSelection,
  getScreenPackages,
  getSurcharges,
  getCPMSettings,
  getCurrencySettings,
  getPublicNetworks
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
  FileSpreadsheet,
  Upload,
  Filter,
  CheckSquare,
  Send,
  Search,
  X,
  Zap,
  Coins,
  BookmarkCheck,
  CalendarCheck,
  Copy
} from 'lucide-react';
import StoreMapInteractive from '../components/StoreMapInteractive';
import POIFilter from '../components/POIFilter';

const DAYS = [
  { value: 1, label: 'Mo' },
  { value: 2, label: 'Di' },
  { value: 3, label: 'Mi' },
  { value: 4, label: 'Do' },
  { value: 5, label: 'Fr' },
  { value: 6, label: 'Sa' },
  { value: 7, label: 'So' }
];

const HOURS = Array.from({ length: 24 }, (_, i) => ({
  value: i,
  label: `${i.toString().padStart(2, '0')}:00`
}));

const CONTACT_CLASSES = [
  { value: 1, label: 'K1', description: 'Stores mit 250.000+ Kontakten/Woche' },
  { value: 2, label: 'K2', description: 'Stores mit 200.000-250.000 Kontakten/Woche' },
  { value: 3, label: 'K3', description: 'Stores mit 100.000-200.000 Kontakten/Woche' },
  { value: 4, label: 'K4', description: 'Stores mit 0-100.000 Kontakten/Woche' }
];

// Currency formatting helper
const formatCurrency = (amount, currencyCode, currencies) => {
  const currency = currencies.find(c => c.currency_code === currencyCode);
  if (!currency || currencyCode === 'EUR') {
    return `€${amount?.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}`;
  }
  // Convert EUR to display currency
  const converted = amount * (currency.exchange_rate_to_eur || 1);
  const symbol = currency.symbol || currency.currency_code;
  return `${symbol}${converted.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const CampaignBuilderPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const isEdit = !!id;
  const fileInputRef = useRef(null);
  
  // CSV Upload mode for Line Items
  const [showCsvModeDialog, setShowCsvModeDialog] = useState(false);
  const [pendingCsvFile, setPendingCsvFile] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [countries, setCountries] = useState([]);
  const [stores, setStores] = useState([]);
  const [storeOptions, setStoreOptions] = useState({ cities: [], states: [], brands: [] });
  const [lineItems, setLineItems] = useState([]);
  const [availableSurcharges, setAvailableSurcharges] = useState([]);
  const [cpmSettings, setCpmSettings] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [screenPackages, setScreenPackages] = useState([]);

  const [campaign, setCampaign] = useState({
    name: '',
    customer_id: '',
    country_id: '',
    start_date: null,
    end_date: null,
    programmatic_guaranteed: false,
    display_currency: 'EUR',
    status: 'draft'
  });

  const [campaignStatus, setCampaignStatus] = useState('draft');

  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', email: '', company: '' });

  const [showLineItem, setShowLineItem] = useState(false);
  const [editingLineItem, setEditingLineItem] = useState(null);
  const [lineItemForm, setLineItemForm] = useState({
    name: '',
    sku: '',
    type: 'standard',
    start_date: null,
    end_date: null,
    spot_length: 10,
    selected_days: [1, 2, 3, 4, 5, 6, 7],
    selected_hours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
    selected_stores: [],
    filter_countries: [],  // Multi-country selection at line item level
    filter_cities: [],
    filter_states: [],
    filter_zips: [],
    filter_brands: [],
    filter_networks: [],  // Sub Net / Network filter
    filter_contact_classes: [],
    filter_screen_package: '',  // Screen package filter
    // Discount structure
    discount_percent: 0,
    ae_percent: 0,
    // Calculation mode: "auto" | "manual_frequency" | "target_budget"
    calculation_mode: 'auto',
    manual_frequency: null,
    target_budget: null,
    target_sov: 100, // Target Share of Voice for auto mode (default 100%)
    // Selectable surcharges with multipliers: { surchargeId: multiplier }
    selected_surcharges: [],
    surcharge_multipliers: {}  // { "surcharge-id": 2 } for 2x multiplier
  });
  
  // All stores from all countries for line item selection
  const [allStores, setAllStores] = useState([]);
  const [allStoreOptions, setAllStoreOptions] = useState({ cities: [], states: [], brands: [], networks: ['TV Department'] });
  const [availableNetworks, setAvailableNetworks] = useState([]);  // Networks from API
  
  // Store search
  const [storeSearchQuery, setStoreSearchQuery] = useState('');
  
  // POI Filter state for Line Item
  const [showPOIFilter, setShowPOIFilter] = useState(false);
  const [poiFilterActive, setPoiFilterActive] = useState(false);

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    if (isEdit) {
      fetchCampaignData();
    }
  }, [id]);

  // Fetch all stores when line item dialog opens (for multi-country selection)
  useEffect(() => {
    if (showLineItem && countries.length > 0) {
      fetchAllStoresForLineItem();
    }
  }, [showLineItem, countries]);

  // Update store options when country filter changes in line item
  useEffect(() => {
    if (lineItemForm.filter_countries.length > 0) {
      updateStoreOptionsForSelectedCountries();
    }
  }, [lineItemForm.filter_countries, allStores]);

  const fetchInitialData = async () => {
    try {
      const [customersRes, countriesRes, surchargesRes, cpmSettingsRes, currenciesRes, packagesRes, networksRes] = await Promise.all([
        getCustomers(),
        getCountries(),
        getSurcharges(),
        getCPMSettings(),
        getCurrencySettings(),
        getScreenPackages(),
        getPublicNetworks()
      ]);
      setCustomers(customersRes.data);
      setCountries(countriesRes.data);
      // Filter only active, non-auto surcharges
      setAvailableSurcharges(surchargesRes.data.filter(s => s.active && !s.auto));
      setCpmSettings(cpmSettingsRes.data);
      setCurrencies(currenciesRes.data);
      setScreenPackages(packagesRes.data || []);
      setAvailableNetworks(networksRes.data || []);
    } catch (error) {
      toast.error('Daten konnten nicht geladen werden');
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
        end_date: c.end_date ? new Date(c.end_date) : null,
        programmatic_guaranteed: c.programmatic_guaranteed || false,
        display_currency: c.display_currency || 'EUR',
        status: c.status || 'draft'
      });
      setCampaignStatus(c.status || 'draft');
      setLineItems(lineItemsRes.data);
    } catch (error) {
      toast.error('Kampagne nicht gefunden');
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
      console.error('Stores konnten nicht geladen werden', error);
    }
  };

  const fetchStoreOptions = async (countryId) => {
    try {
      const response = await getStoreOptions({ country_id: countryId });
      setStoreOptions(response.data);
    } catch (error) {
      console.error('Store-Optionen konnten nicht geladen werden', error);
    }
  };

  // Fetch all stores from all countries for line item selection
  const fetchAllStoresForLineItem = async () => {
    try {
      const response = await getStores({});  // No country filter = all stores
      setAllStores(response.data);
    } catch (error) {
      console.error('Alle Stores konnten nicht geladen werden', error);
    }
  };

  // Update store options based on selected countries in line item
  const updateStoreOptionsForSelectedCountries = () => {
    const selectedCountryIds = lineItemForm.filter_countries;
    const filteredStores = selectedCountryIds.length > 0 
      ? allStores.filter(s => selectedCountryIds.includes(s.country_id))
      : allStores;
    
    const cities = [...new Set(filteredStores.map(s => s.city).filter(Boolean))].sort();
    const states = [...new Set(filteredStores.map(s => s.state).filter(Boolean))].sort();
    const brands = [...new Set(filteredStores.map(s => s.brand).filter(Boolean))].sort();
    const networks = [...new Set(filteredStores.map(s => s.network || 'TV Department').filter(Boolean))].sort();
    
    setAllStoreOptions({ cities, states, brands, networks });
  };

  // Get CPM for a specific country (returns Q1-Q3 base CPM by default)
  const getCPMForCountry = (countryId) => {
    const setting = cpmSettings.find(s => s.country_id === countryId);
    return setting ? setting.base_cpm_q1q3 : 10.0; // Default 10€ if not found
  };

  // Calculate mixed CPM for selected countries (weighted by store count, or simple average if no stores)
  const getMixedCPM = () => {
    const selectedCountryIds = lineItemForm.filter_countries;
    if (selectedCountryIds.length === 0) return null;
    if (selectedCountryIds.length === 1) return getCPMForCountry(selectedCountryIds[0]);
    
    // Calculate weighted average based on store count per country
    let totalStores = 0;
    let weightedSum = 0;
    let simpleSum = 0;
    
    selectedCountryIds.forEach(countryId => {
      const countryStores = allStores.filter(s => s.country_id === countryId).length;
      const cpm = getCPMForCountry(countryId);
      weightedSum += cpm * countryStores;
      totalStores += countryStores;
      simpleSum += cpm;
    });
    
    // If no stores, return simple average of CPMs
    if (totalStores === 0) {
      return simpleSum / selectedCountryIds.length;
    }
    
    return weightedSum / totalStores;
  };

  // Calculate Dynamic CPM with surcharges applied
  const getDynamicCPM = () => {
    let baseCpm = getMixedCPM();
    if (!baseCpm) return null;
    
    // Get CPM settings for selected country
    const selectedCountryIds = lineItemForm.filter_countries;
    let timeSurcharge = 0;
    let storeSurcharge = 0;
    
    if (selectedCountryIds.length > 0) {
      const setting = cpmSettings.find(s => selectedCountryIds.includes(s.country_id));
      if (setting) {
        // Get opening hours for selected countries
        let expectedHours = 14; // Default 8-21
        if (selectedCountryIds.length > 0) {
          const selectedCountryData = countries.filter(c => selectedCountryIds.includes(c.id));
          if (selectedCountryData.length > 0) {
            const earliest = Math.min(...selectedCountryData.map(c => c.opening_hour ?? 8));
            const latest = Math.max(...selectedCountryData.map(c => c.closing_hour ?? 21));
            expectedHours = latest - earliest + 1;
          }
        }
        
        // Apply time surcharge only if LESS than full selection
        const allHoursSelected = lineItemForm.selected_hours.length >= expectedHours;
        const allDaysSelected = lineItemForm.selected_days.length === 7;
        if (!allHoursSelected || !allDaysSelected) {
          timeSurcharge = setting.time_surcharge || 1.0;
        }
        
        // Apply store surcharge only if SPECIFIC stores selected (not all)
        if (lineItemForm.selected_stores.length > 0) {
          // Check if all stores in the selected countries are selected
          const storesInCountries = allStores.filter(s => selectedCountryIds.includes(s.country_id));
          const allStoresSelected = lineItemForm.selected_stores.length >= storesInCountries.length;
          if (!allStoresSelected) {
            storeSurcharge = setting.store_surcharge || 1.0;
          }
        }
      }
    }
    
    // Apply selectable surcharges - only 'flat' type gets multiplier
    let selectableSurchargeTotal = 0;
    let flatSurchargeTotal = 0;  // Flat fees (like Produktions-Pauschale) - added to total price, not CPM
    
    if (lineItemForm.selected_surcharges && lineItemForm.selected_surcharges.length > 0) {
      lineItemForm.selected_surcharges.forEach(surchargeId => {
        const surcharge = availableSurcharges.find(s => s.id === surchargeId);
        if (surcharge) {
          if (surcharge.type === 'flat') {
            // Flat surcharges (total price) - WITH multiplier
            const multiplier = lineItemForm.surcharge_multipliers?.[surchargeId] || 1;
            flatSurchargeTotal += (surcharge.value || 0) * multiplier;
          } else if (surcharge.type === 'percentage') {
            // Percentage surcharges apply to base CPM - NO multiplier
            selectableSurchargeTotal += (baseCpm * surcharge.value / 100);
          } else {
            // fixed_cpm and fixed - CPM based surcharges - NO multiplier
            selectableSurchargeTotal += surcharge.value || 0;
          }
        }
      });
    }
    
    // Apply spot length multiplier
    const spotLength = lineItemForm.spot_length || 10;
    const spotLengthMultiplier = spotLength / 10; // 10s = 1x, 20s = 2x, 30s = 3x
    
    // Calculate final CPM with spot length factor
    const baseCpmWithSpotLength = baseCpm * spotLengthMultiplier;
    const dynamicCpm = baseCpmWithSpotLength + timeSurcharge + storeSurcharge + selectableSurchargeTotal;
    
    return {
      base: baseCpm,
      spotLengthMultiplier,
      spotLengthCpm: baseCpmWithSpotLength,
      timeSurcharge,
      storeSurcharge,
      selectableSurcharges: selectableSurchargeTotal,
      flatSurcharges: flatSurchargeTotal,  // Flat fees added to total price
      total: dynamicCpm
    };
  };

  const handleSaveCampaign = async () => {
    if (!campaign.name || !campaign.customer_id || !campaign.start_date || !campaign.end_date) {
      toast.error('Bitte alle Pflichtfelder ausfüllen');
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
        toast.success('Kampagne aktualisiert');
      } else {
        const response = await createCampaign(payload);
        toast.success('Kampagne erstellt');
        navigate(`/campaigns/${response.data.id}`);
      }
    } catch (error) {
      toast.error('Kampagne konnte nicht gespeichert werden');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!isEdit) {
      toast.error('Bitte zuerst die Kampagne speichern');
      return;
    }
    
    try {
      await updateCampaignStatus(id, newStatus);
      setCampaignStatus(newStatus);
      setCampaign(prev => ({ ...prev, status: newStatus }));
      
      const statusLabels = {
        draft: 'Geplant',
        reserved: 'Reserviert',
        booked: 'Gebucht',
        archived: 'Archiviert'
      };
      toast.success(`Status geändert: ${statusLabels[newStatus]}`);
    } catch (error) {
      toast.error('Status konnte nicht geändert werden');
    }
  };

  const handleCreateCustomer = async () => {
    if (!newCustomer.name) {
      toast.error('Kundenname erforderlich');
      return;
    }
    try {
      const response = await createCustomer(newCustomer);
      setCustomers([...customers, response.data]);
      setCampaign({ ...campaign, customer_id: response.data.id });
      setShowNewCustomer(false);
      setNewCustomer({ name: '', email: '', company: '' });
      toast.success('Kunde erstellt');
    } catch (error) {
      toast.error('Kunde konnte nicht erstellt werden');
    }
  };

  const getFilteredStores = () => {
    // Use allStores for line item (multi-country), or campaign stores as fallback
    let filtered = allStores.length > 0 ? allStores : stores;
    
    // If a screen package is selected, start with only those stores
    if (lineItemForm.filter_screen_package) {
      const pkg = screenPackages.find(p => p.id === lineItemForm.filter_screen_package);
      if (pkg && pkg.store_ids) {
        filtered = filtered.filter(s => pkg.store_ids.includes(s.id));
      }
    }
    
    // Filter by selected countries (line item level)
    if (lineItemForm.filter_countries.length > 0) {
      filtered = filtered.filter(s => lineItemForm.filter_countries.includes(s.country_id));
    }
    if (lineItemForm.filter_cities.length > 0) {
      filtered = filtered.filter(s => lineItemForm.filter_cities.includes(s.city));
    }
    if (lineItemForm.filter_states.length > 0) {
      filtered = filtered.filter(s => lineItemForm.filter_states.includes(s.state));
    }
    if (lineItemForm.filter_brands.length > 0) {
      filtered = filtered.filter(s => lineItemForm.filter_brands.includes(s.brand));
    }
    if ((lineItemForm.filter_networks || []).length > 0) {
      filtered = filtered.filter(s => (lineItemForm.filter_networks || []).includes(s.network || 'TV Department'));
    }
    if (lineItemForm.filter_contact_classes.length > 0) {
      filtered = filtered.filter(s => lineItemForm.filter_contact_classes.includes(s.contact_class));
    }
    return filtered;
  };

  // Get stores filtered by search query (for display in list)
  const getSearchedStores = () => {
    const filtered = getFilteredStores();
    if (!storeSearchQuery.trim()) return filtered;
    
    const query = storeSearchQuery.toLowerCase().trim();
    return filtered.filter(store => 
      store.name?.toLowerCase().includes(query) ||
      store.city?.toLowerCase().includes(query) ||
      store.state?.toLowerCase().includes(query) ||
      store.zip?.toLowerCase().includes(query) ||
      store.brand?.toLowerCase().includes(query)
    );
  };

  const handleSaveLineItem = async () => {
    if (!lineItemForm.name) {
      toast.error('Bitte Name eingeben');
      return;
    }
    
    // Use campaign dates as fallback if not set
    let startDate = lineItemForm.start_date;
    let endDate = lineItemForm.end_date;
    
    // If dates are null, use campaign dates
    if (!startDate && campaign?.start_date) {
      startDate = campaign.start_date;
    }
    if (!endDate && campaign?.end_date) {
      endDate = campaign.end_date;
    }
    
    if (!startDate || !endDate) {
      toast.error('Bitte Start- und Enddatum auswählen');
      return;
    }

    try {
      const filteredStores = getFilteredStores();
      const storeIds = lineItemForm.selected_stores.length > 0 
        ? lineItemForm.selected_stores 
        : filteredStores.map(s => s.id);

      // Format dates properly
      let formattedStartDate, formattedEndDate;
      
      if (typeof startDate === 'string') {
        formattedStartDate = startDate;
      } else if (startDate instanceof Date) {
        formattedStartDate = format(startDate, 'yyyy-MM-dd');
      } else {
        formattedStartDate = format(new Date(startDate), 'yyyy-MM-dd');
      }
      
      if (typeof endDate === 'string') {
        formattedEndDate = endDate;
      } else if (endDate instanceof Date) {
        formattedEndDate = format(endDate, 'yyyy-MM-dd');
      } else {
        formattedEndDate = format(new Date(endDate), 'yyyy-MM-dd');
      }

      const payload = {
        ...lineItemForm,
        campaign_id: id,
        start_date: formattedStartDate,
        end_date: formattedEndDate,
        selected_stores: storeIds
      };

      console.log('Saving line item with payload:', payload);

      if (editingLineItem) {
        const response = await updateLineItem(editingLineItem.id, payload);
        setLineItems(lineItems.map(li => li.id === editingLineItem.id ? response.data : li));
        toast.success('Line Item aktualisiert');
      } else {
        const response = await createLineItem(payload);
        setLineItems([...lineItems, response.data]);
        toast.success('Line Item erstellt');
      }
      
      setShowLineItem(false);
      resetLineItemForm();
    } catch (error) {
      console.error('Save error:', error);
      console.error('Error response:', error.response?.data);
      toast.error(error.response?.data?.detail || 'Line Item konnte nicht gespeichert werden');
    }
  };

  const handleDeleteLineItem = async (lineItemId) => {
    if (!window.confirm('Line Item löschen?')) return;
    try {
      await deleteLineItem(lineItemId);
      setLineItems(lineItems.filter(li => li.id !== lineItemId));
      toast.success('Line Item gelöscht');
    } catch (error) {
      toast.error('Line Item konnte nicht gelöscht werden');
    }
  };

  const handleDuplicateLineItem = async (lineItemId) => {
    try {
      const response = await duplicateLineItem(lineItemId);
      const newLineItem = response.data.new_line_item;
      setLineItems([...lineItems, newLineItem]);
      toast.success(`Line Item dupliziert: ${newLineItem.name}`);
    } catch (error) {
      toast.error('Line Item konnte nicht dupliziert werden');
    }
  };

  const handleEditLineItem = (lineItem) => {
    setEditingLineItem(lineItem);
    setLineItemForm({
      name: lineItem.name,
      sku: lineItem.sku || '',
      type: lineItem.type,
      start_date: new Date(lineItem.start_date),
      end_date: new Date(lineItem.end_date),
      spot_length: lineItem.spot_length,
      selected_days: lineItem.selected_days || [1, 2, 3, 4, 5, 6, 7],
      selected_hours: lineItem.selected_hours || [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
      selected_stores: lineItem.selected_stores || [],
      filter_countries: lineItem.filter_countries || [],
      filter_cities: lineItem.filter_cities || [],
      filter_states: lineItem.filter_states || [],
      filter_zips: lineItem.filter_zips || [],
      filter_brands: lineItem.filter_brands || [],
      filter_networks: lineItem.filter_networks || [],
      filter_contact_classes: lineItem.filter_contact_classes || [],
      discount_percent: lineItem.discount_percent || 0,
      ae_percent: lineItem.ae_percent || 0,
      calculation_mode: lineItem.calculation_mode || 'auto',
      manual_frequency: lineItem.manual_frequency || null,
      target_budget: lineItem.target_budget || null,
      target_sov: lineItem.target_sov || 100,
      selected_surcharges: lineItem.selected_surcharges || [],
      surcharge_multipliers: lineItem.surcharge_multipliers || {}
    });
    setShowLineItem(true);
  };

  const resetLineItemForm = () => {
    setEditingLineItem(null);
    // Parse campaign dates - they could be strings or Date objects
    let startDate = null;
    let endDate = null;
    
    if (campaign?.start_date) {
      startDate = typeof campaign.start_date === 'string' ? new Date(campaign.start_date) : campaign.start_date;
    }
    if (campaign?.end_date) {
      endDate = typeof campaign.end_date === 'string' ? new Date(campaign.end_date) : campaign.end_date;
    }
    
    setLineItemForm({
      name: '',
      sku: '',
      type: 'standard',
      start_date: startDate,
      end_date: endDate,
      spot_length: 10,
      selected_days: [1, 2, 3, 4, 5, 6, 7],
      selected_hours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
      selected_stores: [],
      filter_countries: [],
      filter_cities: [],
      filter_states: [],
      filter_zips: [],
      filter_brands: [],
      filter_networks: [],
      filter_contact_classes: [],
      discount_percent: 0,
      ae_percent: 0,
      calculation_mode: 'auto',
      manual_frequency: null,
      target_budget: null,
      target_sov: 100,
      selected_surcharges: [],
      surcharge_multipliers: {}
    });
  };

  const handleExport = async () => {
    try {
      const response = await exportCampaign(id);
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `MMS_Offer_${campaign.name.replace(/\s/g, '_')}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Export heruntergeladen');
    } catch (error) {
      toast.error('Export fehlgeschlagen');
    }
  };

  const handleSalesforceSync = async () => {
    try {
      const response = await syncToSalesforce(id);
      toast.success('Salesforce Daten vorbereitet');
      console.log('Salesforce Payload:', response.data);
    } catch (error) {
      toast.error('Salesforce Sync fehlgeschlagen');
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

  // Handle map multi-select (polygon/rectangle)
  const handleMapMultiStoreSelect = (storeIds) => {
    const current = lineItemForm.selected_stores;
    const newSelection = [...new Set([...current, ...storeIds])];
    setLineItemForm({ ...lineItemForm, selected_stores: newSelection });
    toast.success(`${storeIds.length} Stores per Karte ausgewählt`);
  };

  const handleDayToggle = (day) => {
    const current = lineItemForm.selected_days;
    if (current.includes(day)) {
      setLineItemForm({ ...lineItemForm, selected_days: current.filter(d => d !== day) });
    } else {
      setLineItemForm({ ...lineItemForm, selected_days: [...current, day].sort() });
    }
  };

  const handleHourToggle = (hour) => {
    const current = lineItemForm.selected_hours;
    if (current.includes(hour)) {
      setLineItemForm({ ...lineItemForm, selected_hours: current.filter(h => h !== hour) });
    } else {
      setLineItemForm({ ...lineItemForm, selected_hours: [...current, hour].sort((a, b) => a - b) });
    }
  };

  const handleCsvImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Store file and show mode selection dialog
    setPendingCsvFile(file);
    setShowCsvModeDialog(true);
    e.target.value = '';
  };

  const processCsvImport = async (mode) => {
    if (!pendingCsvFile) return;
    
    try {
      const response = await importStoresCsvSelection(pendingCsvFile);
      const importedStoreIds = response.data.store_ids || [];
      
      if (mode === 'select') {
        // SELECT mode: set selection to imported stores
        setLineItemForm({ ...lineItemForm, selected_stores: importedStoreIds });
        toast.success(`${response.data.count} Stores aus CSV ausgewählt`);
      } else {
        // EXCLUDE mode: remove imported stores from current selection
        // If nothing selected, first select all filtered stores, then exclude
        const filteredStores = getFilteredStores();
        let baseStoreIds = lineItemForm.selected_stores?.length > 0 
          ? lineItemForm.selected_stores 
          : filteredStores.map(s => s.id);
        
        const excludedIds = new Set(importedStoreIds);
        const remainingIds = baseStoreIds.filter(id => !excludedIds.has(id));
        
        setLineItemForm({ ...lineItemForm, selected_stores: remainingIds });
        toast.success(`${response.data.count} Stores aus CSV exkludiert`);
      }
    } catch (error) {
      toast.error('CSV Import fehlgeschlagen');
    }
    
    setPendingCsvFile(null);
    setShowCsvModeDialog(false);
  };

  // POI Filter handler - selects stores within radius of POIs
  const handlePOIStoresFiltered = (filteredStores, storePoiInfo) => {
    const storeIds = filteredStores.map(s => s.id);
    setLineItemForm({ ...lineItemForm, selected_stores: storeIds });
    setPoiFilterActive(true);
    setShowPOIFilter(false);
    toast.success(t('poi.storesFound', '{{count}} Stores gefunden', { count: filteredStores.length }));
  };

  const clearPOIFilter = () => {
    setPoiFilterActive(false);
    setLineItemForm({ ...lineItemForm, selected_stores: [] });
  };

  const selectAllFilteredStores = () => {
    const filtered = getFilteredStores();
    setLineItemForm({ ...lineItemForm, selected_stores: filtered.map(s => s.id) });
  };

  // Calculate totals with discount structure
  const totalGrossPrice = lineItems.reduce((sum, li) => sum + (li.gross_price || 0), 0);
  const totalNetPrice = lineItems.reduce((sum, li) => sum + (li.net_price || li.gross_price || 0), 0);
  const totalNetNetPrice = lineItems.reduce((sum, li) => sum + (li.net_net_price || li.net_price || li.gross_price || 0), 0);
  const totalImpressions = lineItems.reduce((sum, li) => sum + (li.impressions || 0), 0);
  const totalPlayouts = lineItems.reduce((sum, li) => sum + (li.playouts || 0), 0);
  
  // Calculate campaign-level weighted average CPM
  // Formula: CPM = Gross Price / (Impressions / 1000)
  const campaignAverageCPM = totalImpressions > 0 
    ? totalGrossPrice / (totalImpressions / 1000)
    : 0;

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
          <Button variant="ghost" size="sm" onClick={() => navigate('/campaigns')} className="rounded-sm">
            <ArrowLeft className="w-4 h-4 mr-1" /> Zurück
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
              {isEdit ? 'Kampagne bearbeiten' : 'Neue Kampagne'}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isEdit && (
            <>
              <Button variant="outline" onClick={handleSalesforceSync} className="rounded-sm border-[#E5E7EB]" data-testid="salesforce-sync-btn">
                <Send className="w-4 h-4 mr-2" /> Salesforce
              </Button>
              <Button variant="outline" onClick={handleExport} className="rounded-sm border-[#E5E7EB]" data-testid="export-campaign-btn">
                <FileSpreadsheet className="w-4 h-4 mr-2" /> Export
              </Button>
            </>
          )}
          
          {/* Status Buttons - Only show for existing campaigns */}
          {isEdit && (
            <div className="flex items-center gap-2 px-3 py-1 bg-[#F9FAFB] rounded-sm border border-[#E5E7EB]">
              <span className="text-xs text-[#5E6470] font-medium">Status:</span>
              <Button 
                variant={campaignStatus === 'draft' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => handleStatusChange('draft')}
                className={`h-7 text-xs rounded-sm ${campaignStatus === 'draft' ? 'bg-[#6B7280] hover:bg-[#4B5563] text-white' : 'text-[#6B7280]'}`}
                data-testid="status-draft-btn"
              >
                Geplant
              </Button>
              <Button 
                variant={campaignStatus === 'reserved' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => handleStatusChange('reserved')}
                className={`h-7 text-xs rounded-sm ${campaignStatus === 'reserved' ? 'bg-[#F59E0B] hover:bg-[#D97706] text-white' : 'text-[#F59E0B]'}`}
                data-testid="status-reserved-btn"
              >
                <BookmarkCheck className="w-3 h-3 mr-1" /> Reserviert
              </Button>
              <Button 
                variant={campaignStatus === 'booked' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => handleStatusChange('booked')}
                className={`h-7 text-xs rounded-sm ${campaignStatus === 'booked' ? 'bg-[#10B981] hover:bg-[#059669] text-white' : 'text-[#10B981]'}`}
                data-testid="status-booked-btn"
              >
                <CalendarCheck className="w-3 h-3 mr-1" /> Gebucht
              </Button>
            </div>
          )}
          
          <Button onClick={handleSaveCampaign} disabled={saving} className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm" data-testid="save-campaign-btn">
            <Save className="w-4 h-4 mr-2" /> {saving ? 'Speichern...' : 'Speichern'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Campaign Details */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm bg-white">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Kampagnen-Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Kampagnenname *</Label>
                  <Input value={campaign.name} onChange={(e) => setCampaign({ ...campaign, name: e.target.value })} placeholder="Q1 2025 Retail Kampagne" className="rounded-sm border-[#E5E7EB]" data-testid="campaign-name-input" />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Kunde *</Label>
                    <Button variant="ghost" size="sm" className="h-6 text-xs text-[#DF0000]" onClick={() => setShowNewCustomer(true)}>
                      <Plus className="w-3 h-3 mr-1" /> Neu
                    </Button>
                  </div>
                  <Select value={campaign.customer_id} onValueChange={(v) => setCampaign({ ...campaign, customer_id: v })}>
                    <SelectTrigger className="rounded-sm border-[#E5E7EB]" data-testid="customer-select">
                      <SelectValue placeholder="Kunde auswählen" />
                    </SelectTrigger>
                    <SelectContent>
                      {customers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Startdatum *</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start text-left font-normal rounded-sm border-[#E5E7EB]" data-testid="start-date-btn">
                        <CalendarIcon className="w-4 h-4 mr-2 text-[#5E6470]" />
                        {campaign.start_date ? format(campaign.start_date, 'dd.MM.yyyy') : 'Datum wählen'}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar mode="single" selected={campaign.start_date} onSelect={(date) => setCampaign({ ...campaign, start_date: date })} initialFocus />
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Enddatum *</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start text-left font-normal rounded-sm border-[#E5E7EB]" data-testid="end-date-btn">
                        <CalendarIcon className="w-4 h-4 mr-2 text-[#5E6470]" />
                        {campaign.end_date ? format(campaign.end_date, 'dd.MM.yyyy') : 'Datum wählen'}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar mode="single" selected={campaign.end_date} onSelect={(date) => setCampaign({ ...campaign, end_date: date })} initialFocus />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              {/* Currency Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">
                    <Coins className="w-3 h-3 inline mr-1" />
                    Anzeige-Währung
                  </Label>
                  <Select 
                    value={campaign.display_currency} 
                    onValueChange={(v) => setCampaign({ ...campaign, display_currency: v })}
                  >
                    <SelectTrigger className="rounded-sm border-[#E5E7EB]" data-testid="currency-select">
                      <SelectValue placeholder="Währung wählen" />
                    </SelectTrigger>
                    <SelectContent>
                      {currencies.map((c) => (
                        <SelectItem key={c.currency_code} value={c.currency_code}>
                          {c.symbol || c.currency_code} {c.currency_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-[#5E6470]">Preise werden in dieser Währung angezeigt</p>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 bg-[#F9FAFB] rounded-sm">
                <div>
                  <p className="text-sm font-medium">Programmatic Guaranteed</p>
                  <p className="text-xs text-[#5E6470]">Garantierte Kampagne markieren</p>
                </div>
                <Switch checked={campaign.programmatic_guaranteed} onCheckedChange={(v) => setCampaign({ ...campaign, programmatic_guaranteed: v })} data-testid="programmatic-switch" />
              </div>
            </CardContent>
          </Card>

          {/* Line Items */}
          {isEdit && (
            <Card className="border-[#E5E7EB] rounded-sm shadow-sm bg-white">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Line Items</CardTitle>
                  <Button size="sm" onClick={() => { resetLineItemForm(); setShowLineItem(true); }} className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm h-8" data-testid="add-line-item-btn">
                    <Plus className="w-4 h-4 mr-1" /> Line Item hinzufügen
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {lineItems.length === 0 ? (
                  <div className="text-center py-8 text-[#5E6470]">
                    <Target className="w-10 h-10 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">Noch keine Line Items. Füge dein erstes Line Item hinzu.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {lineItems.map((li) => (
                      <div key={li.id} className="p-4 bg-white border border-[#E5E7EB] rounded-sm hover:border-[#DF0000]/30 transition-colors" data-testid={`line-item-${li.id}`}>
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h4 className="font-medium text-[#0A0A0A]">{li.name}</h4>
                              {li.sku && <span className="text-xs px-2 py-0.5 bg-[#F9FAFB] text-[#5E6470] rounded">SKU: {li.sku}</span>}
                            </div>
                            <div className="flex flex-wrap gap-4 mt-2 text-sm text-[#5E6470]">
                              <span className="flex items-center gap-1"><CalendarIcon className="w-3 h-3" />{li.start_date} — {li.end_date}</span>
                              <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{li.spot_length}s</span>
                              <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{li.selected_stores?.length || 0} Stores</span>
                            </div>
                            <div className="flex flex-wrap gap-2 mt-2">
                              <span className="text-xs px-2 py-0.5 bg-[#0055FF]/10 text-[#0055FF] rounded-sm">
                                {li.selected_days?.length || 6} Tage
                              </span>
                              <span className="text-xs px-2 py-0.5 bg-[#10B981]/10 text-[#10B981] rounded-sm">
                                {li.selected_hours?.length || 11} Stunden
                              </span>
                            </div>
                          </div>
                          <div className="text-right ml-4">
                            <div className="text-lg font-bold text-[#0A0A0A]">{formatCurrency(li.gross_price, campaign.display_currency, currencies)}</div>
                            <div className="text-xs text-[#5E6470]">{li.impressions?.toLocaleString()} Imp · {li.playouts?.toLocaleString()} Plays · {formatCurrency(li.cpm, campaign.display_currency, currencies)} CPM</div>
                            <div className={`text-xs ${li.share_of_voice > 100 ? 'text-[#EF4444] font-bold' : 'text-[#0055FF]'}`}>
                              SOV: {li.share_of_voice?.toFixed(1) || 100}%
                              {li.share_of_voice > 100 && ' ⚠️'}
                            </div>
                            {li.share_of_voice > 100 && (
                              <div className="text-xs text-[#EF4444] bg-[#FEE2E2] px-2 py-1 rounded mt-1">
                                Verfügbarkeit überschritten!
                              </div>
                            )}
                            {(li.discount_percent > 0 || li.ae_percent > 0) && (
                              <div className="text-xs text-[#10B981] mt-1">
                                {li.discount_percent > 0 && <span>-{li.discount_percent}% </span>}
                                {li.ae_percent > 0 && <span>AE -{li.ae_percent}% </span>}
                                → N/N: {formatCurrency(li.net_net_price, campaign.display_currency, currencies)}
                              </div>
                            )}
                            <div className="flex items-center gap-1 mt-2 justify-end">
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => handleEditLineItem(li)} title="Bearbeiten"><Edit2 className="w-3 h-3" /></Button>
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-[#3B82F6] hover:bg-[#3B82F6]/10" onClick={() => handleDuplicateLineItem(li.id)} title="Duplizieren"><Copy className="w-3 h-3" /></Button>
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-[#EF4444] hover:bg-[#EF4444]/10" onClick={() => handleDeleteLineItem(li.id)} title="Löschen"><Trash2 className="w-3 h-3" /></Button>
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

        {/* Summary */}
        <div className="space-y-6">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm sticky top-24 bg-white">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Zusammenfassung</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Currency indicator */}
              {campaign.display_currency !== 'EUR' && (
                <div className="p-2 bg-[#FEF3C7] border border-[#F59E0B]/30 rounded-sm">
                  <p className="text-xs text-[#92400E]">
                    <Coins className="w-3 h-3 inline mr-1" />
                    Preise in {currencies.find(c => c.currency_code === campaign.display_currency)?.currency_name || campaign.display_currency}
                  </p>
                </div>
              )}
              
              {/* Pricing Structure */}
              <div className="p-4 bg-[#F9FAFB] rounded-sm space-y-2">
                <div className="flex justify-between items-center">
                  <p className="text-xs text-[#5E6470]">Brutto Media</p>
                  <p className="text-lg font-bold text-[#0A0A0A]">{formatCurrency(totalGrossPrice, campaign.display_currency, currencies)}</p>
                </div>
                {totalGrossPrice !== totalNetPrice && (
                  <div className="flex justify-between items-center">
                    <p className="text-xs text-[#5E6470]">N/-/- (nach Rabatt)</p>
                    <p className="text-base font-semibold text-[#0A0A0A]">{formatCurrency(totalNetPrice, campaign.display_currency, currencies)}</p>
                  </div>
                )}
                {totalNetPrice !== totalNetNetPrice && (
                  <div className="flex justify-between items-center border-t border-[#E5E7EB] pt-2">
                    <p className="text-xs text-[#5E6470]">N/N/- (nach AE)</p>
                    <p className="text-lg font-bold text-[#10B981]">{formatCurrency(totalNetNetPrice, campaign.display_currency, currencies)}</p>
                  </div>
                )}
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">Impressions</p>
                  <p className="text-lg font-semibold text-[#0A0A0A]">{totalImpressions.toLocaleString()}</p>
                  <p className="text-[9px] text-[#5E6470]">AMC × Playouts</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">Playouts</p>
                  <p className="text-lg font-semibold text-[#0A0A0A]">{totalPlayouts.toLocaleString()}</p>
                  <p className="text-[9px] text-[#5E6470]">Ausspielungen</p>
                </div>
              </div>

              {/* Campaign Average CPM Display */}
              {totalImpressions > 0 && (
                <div className="p-4 bg-[#DF0000]/5 border border-[#DF0000]/20 rounded-sm">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#DF0000] mb-1">⌀ CPM Kampagne</p>
                      <p className="text-[9px] text-[#5E6470]">Gewichteter Durchschnitt</p>
                    </div>
                    <p className="text-xl font-bold text-[#DF0000]" data-testid="campaign-average-cpm">
                      €{campaignAverageCPM.toFixed(2)}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">Line Items</p>
                  <p className="text-lg font-semibold text-[#0A0A0A]">{lineItems.length}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-1">Stores</p>
                  <p className="text-lg font-semibold text-[#0A0A0A]">{stores.length}</p>
                </div>
              </div>

              {/* Share of Voice */}
              {lineItems.length > 0 && (
                <div className="p-3 bg-[#0055FF]/10 border border-[#0055FF]/20 rounded-sm">
                  <div className="flex justify-between items-center">
                    <p className="text-xs text-[#0055FF] font-medium">Share of Voice (SOV)</p>
                    <p className="text-sm font-bold text-[#0055FF]">
                      {(lineItems.reduce((sum, li) => sum + (li.share_of_voice || 0), 0) / lineItems.length).toFixed(1)}%
                    </p>
                  </div>
                  <p className="text-[9px] text-[#5E6470] mt-1">Anteil an verfügbarem Inventar</p>
                </div>
              )}

              {campaign.programmatic_guaranteed && (
                <div className="p-3 bg-[#10B981]/10 border border-[#10B981]/20 rounded-sm">
                  <p className="text-xs text-[#10B981] font-medium">✓ Programmatic Guaranteed</p>
                </div>
              )}

              {totalGrossPrice > 0 && totalGrossPrice < 3000 && (
                <div className="p-3 bg-[#F59E0B]/10 border border-[#F59E0B]/20 rounded-sm">
                  <p className="text-xs text-[#F59E0B] font-medium">Mindestbestellwert: {formatCurrency(3000, campaign.display_currency, currencies)}</p>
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
            <DialogTitle style={{ fontFamily: 'Manrope' }}>Neuer Kunde</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Name *</Label>
              <Input value={newCustomer.name} onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} placeholder="Firmenname" className="rounded-sm" data-testid="new-customer-name" />
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">E-Mail</Label>
              <Input type="email" value={newCustomer.email} onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })} placeholder="kontakt@firma.de" className="rounded-sm" />
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Firma/Agentur</Label>
              <Input value={newCustomer.company} onChange={(e) => setNewCustomer({ ...newCustomer, company: e.target.value })} placeholder="Agentur/Marke" className="rounded-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowNewCustomer(false)} className="rounded-sm">Abbrechen</Button>
              <Button onClick={handleCreateCustomer} className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm" data-testid="save-customer-btn">Kunde erstellen</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Line Item Dialog */}
      <Dialog open={showLineItem} onOpenChange={setShowLineItem}>
        <DialogContent className="sm:max-w-[950px] max-h-[90vh] overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: 'Manrope' }}>{editingLineItem ? 'Line Item bearbeiten' : 'Neues Line Item'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4 bg-white">
            {/* Basic Info */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Name *</Label>
                <Input value={lineItemForm.name} onChange={(e) => setLineItemForm({ ...lineItemForm, name: e.target.value })} placeholder="Line Item Name" className="rounded-sm" data-testid="line-item-name" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">SKU</Label>
                <Input value={lineItemForm.sku} onChange={(e) => setLineItemForm({ ...lineItemForm, sku: e.target.value })} placeholder="SKU-12345" className="rounded-sm" data-testid="line-item-sku" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Spot-Länge</Label>
                <Select value={lineItemForm.spot_length.toString()} onValueChange={(v) => setLineItemForm({ ...lineItemForm, spot_length: parseInt(v) })}>
                  <SelectTrigger className="rounded-sm" data-testid="spot-length-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10 Sekunden</SelectItem>
                    <SelectItem value="15">15 Sekunden</SelectItem>
                    <SelectItem value="20">20 Sekunden</SelectItem>
                    <SelectItem value="25">25 Sekunden</SelectItem>
                    <SelectItem value="30">30 Sekunden</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Startdatum *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-start rounded-sm">
                      <CalendarIcon className="w-4 h-4 mr-2" />
                      {lineItemForm.start_date ? format(lineItemForm.start_date, 'dd.MM.yyyy') : 'Datum wählen'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar mode="single" selected={lineItemForm.start_date} onSelect={(date) => setLineItemForm({ ...lineItemForm, start_date: date })} initialFocus />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Enddatum *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-start rounded-sm">
                      <CalendarIcon className="w-4 h-4 mr-2" />
                      {lineItemForm.end_date ? format(lineItemForm.end_date, 'dd.MM.yyyy') : 'Datum wählen'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar mode="single" selected={lineItemForm.end_date} onSelect={(date) => setLineItemForm({ ...lineItemForm, end_date: date })} initialFocus />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* LÄNDER AUSWAHL - Oben für bessere UX */}
            <div className="space-y-3 p-4 bg-[#FFFBEB] border border-[#F59E0B]/30 rounded-sm">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">
                  Länder ({lineItemForm.filter_countries.length} von {countries.length})
                </Label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (lineItemForm.filter_countries.length === countries.length) {
                      setLineItemForm({ ...lineItemForm, filter_countries: [] });
                    } else {
                      setLineItemForm({ ...lineItemForm, filter_countries: countries.map(c => c.id) });
                    }
                  }}
                  className="h-6 text-xs text-[#F59E0B] hover:bg-[#F59E0B]/10"
                >
                  {lineItemForm.filter_countries.length === countries.length ? 'Keine' : 'Alle'}
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {countries.map((country) => {
                  const isSelected = lineItemForm.filter_countries.includes(country.id);
                  return (
                    <button
                      key={country.id}
                      onClick={() => {
                        const current = lineItemForm.filter_countries;
                        let newCountries;
                        if (isSelected) {
                          newCountries = current.filter(c => c !== country.id);
                        } else {
                          newCountries = [...current, country.id];
                        }
                        
                        // Auto-adjust hours based on selected countries' opening hours
                        let newHours = lineItemForm.selected_hours;
                        if (newCountries.length > 0) {
                          // Find earliest opening and latest closing across all selected countries
                          let earliestOpen = 24;
                          let latestClose = 0;
                          
                          newCountries.forEach(countryId => {
                            const c = countries.find(co => co.id === countryId);
                            if (c) {
                              const openHour = c.opening_hour ?? 8;
                              const closeHour = c.closing_hour ?? 21;
                              earliestOpen = Math.min(earliestOpen, openHour);
                              latestClose = Math.max(latestClose, closeHour);
                            }
                          });
                          
                          // Generate hours array from earliest to latest (inclusive)
                          newHours = [];
                          for (let h = earliestOpen; h <= latestClose; h++) {
                            newHours.push(h);
                          }
                        }
                        
                        // If a screen package is selected, update selected_stores to only include stores from selected countries
                        let newSelectedStores = lineItemForm.selected_stores;
                        if (lineItemForm.filter_screen_package && newCountries.length > 0) {
                          const pkg = screenPackages.find(p => p.id === lineItemForm.filter_screen_package);
                          if (pkg && pkg.store_ids) {
                            const countryStoreIds = allStores
                              .filter(s => newCountries.includes(s.country_id))
                              .map(s => s.id);
                            newSelectedStores = pkg.store_ids.filter(id => countryStoreIds.includes(id));
                          }
                        } else if (lineItemForm.filter_screen_package && newCountries.length === 0) {
                          // No country filter, show all stores from package
                          const pkg = screenPackages.find(p => p.id === lineItemForm.filter_screen_package);
                          if (pkg && pkg.store_ids) {
                            newSelectedStores = pkg.store_ids;
                          }
                        }
                        
                        setLineItemForm({ 
                          ...lineItemForm, 
                          filter_countries: newCountries,
                          selected_hours: newHours,
                          selected_stores: newSelectedStores
                        });
                      }}
                      className={`px-3 py-2 rounded-sm text-sm font-medium transition-colors ${
                        isSelected
                          ? 'bg-[#F59E0B] text-white'
                          : 'bg-white border border-[#E5E7EB] text-[#5E6470] hover:border-[#F59E0B]'
                      }`}
                    >
                      {country.name} ({country.store_count || 0})
                      {country.opening_hour !== undefined && (
                        <span className="text-[10px] ml-1 opacity-75">
                          {country.opening_hour}:00-{country.closing_hour}:00
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {countries.length === 0 && (
                <p className="text-xs text-[#5E6470]">Keine Länder verfügbar. Bitte Inventar importieren.</p>
              )}
            </div>

            {/* Day Targeting */}
            <div className="space-y-2 p-4 bg-[#F9FAFB] rounded-sm">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Tage-Targeting</Label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((day) => (
                  <button
                    key={day.value}
                    onClick={() => handleDayToggle(day.value)}
                    className={`px-3 py-2 rounded-sm text-sm font-medium transition-colors ${
                      lineItemForm.selected_days.includes(day.value)
                        ? 'bg-[#DF0000] text-white'
                        : 'bg-white border border-[#E5E7EB] text-[#5E6470] hover:border-[#DF0000]'
                    }`}
                  >
                    {day.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Hour Targeting */}
            <div className="space-y-2 p-4 bg-[#F9FAFB] rounded-sm">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">
                  Stunden-Targeting ({lineItemForm.selected_hours.length} Stunden)
                </Label>
                {lineItemForm.filter_countries.length > 0 && (
                  <span className="text-[10px] text-[#5E6470]">
                    Öffnungszeiten: {(() => {
                      let earliest = 24, latest = 0;
                      lineItemForm.filter_countries.forEach(cId => {
                        const c = countries.find(co => co.id === cId);
                        if (c) {
                          earliest = Math.min(earliest, c.opening_hour ?? 8);
                          latest = Math.max(latest, c.closing_hour ?? 21);
                        }
                      });
                      return `${earliest}:00-${latest}:00`;
                    })()}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {HOURS.filter(h => h.value >= 6 && h.value <= 22).map((hour) => (
                  <button
                    key={hour.value}
                    onClick={() => handleHourToggle(hour.value)}
                    className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                      lineItemForm.selected_hours.includes(hour.value)
                        ? 'bg-[#DF0000] text-white'
                        : 'bg-white border border-[#E5E7EB] text-[#5E6470] hover:border-[#DF0000]'
                    }`}
                  >
                    {hour.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Calculation Mode Section */}
            <div className="space-y-4 p-4 bg-white border border-[#E5E7EB] rounded-sm">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#0A0A0A]">Berechnungsmodus</Label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setLineItemForm({ ...lineItemForm, calculation_mode: 'auto', manual_frequency: null, target_budget: null })}
                  className={`p-3 text-center border rounded-sm transition-all ${
                    lineItemForm.calculation_mode === 'auto' 
                      ? 'bg-[#CC0000] text-white border-[#CC0000]' 
                      : 'bg-white text-[#0A0A0A] border-[#E5E7EB] hover:border-[#CC0000]'
                  }`}
                  data-testid="calc-mode-auto"
                >
                  <div className="text-xs font-semibold">Automatisch</div>
                  <div className="text-[10px] opacity-75">System berechnet</div>
                </button>
                <button
                  type="button"
                  onClick={() => setLineItemForm({ ...lineItemForm, calculation_mode: 'manual_frequency', target_budget: null })}
                  className={`p-3 text-center border rounded-sm transition-all ${
                    lineItemForm.calculation_mode === 'manual_frequency' 
                      ? 'bg-[#CC0000] text-white border-[#CC0000]' 
                      : 'bg-white text-[#0A0A0A] border-[#E5E7EB] hover:border-[#CC0000]'
                  }`}
                  data-testid="calc-mode-frequency"
                >
                  <div className="text-xs font-semibold">Frequenz</div>
                  <div className="text-[10px] opacity-75">Playouts/Stunde</div>
                </button>
                <button
                  type="button"
                  onClick={() => setLineItemForm({ ...lineItemForm, calculation_mode: 'target_budget', manual_frequency: null })}
                  className={`p-3 text-center border rounded-sm transition-all ${
                    lineItemForm.calculation_mode === 'target_budget' 
                      ? 'bg-[#CC0000] text-white border-[#CC0000]' 
                      : 'bg-white text-[#0A0A0A] border-[#E5E7EB] hover:border-[#CC0000]'
                  }`}
                  data-testid="calc-mode-budget"
                >
                  <div className="text-xs font-semibold">Ziel-Budget</div>
                  <div className="text-[10px] opacity-75">Brutto festlegen</div>
                </button>
              </div>
              
              {lineItemForm.calculation_mode === 'manual_frequency' && (
                <div className="mt-4 space-y-2">
                  <Label className="text-xs text-[#5E6470]">Frequenz (Playouts pro Stunde)</Label>
                  <Input
                    type="number"
                    min="1"
                    max="200"
                    value={lineItemForm.manual_frequency || ''}
                    onChange={(e) => setLineItemForm({ ...lineItemForm, manual_frequency: parseInt(e.target.value) || null })}
                    placeholder="z.B. 48"
                    className="rounded-sm"
                    data-testid="manual-frequency-input"
                  />
                  <p className="text-[10px] text-[#5E6470]">Standard: 48-72 Playouts/Stunde je nach Inventar</p>
                </div>
              )}

              {lineItemForm.calculation_mode === 'auto' && (
                <div className="mt-4 space-y-2">
                  <Label className="text-xs text-[#5E6470]">Ziel-SOV (Share of Voice)</Label>
                  <div className="relative">
                    <Input
                      type="number"
                      min="1"
                      max="100"
                      value={lineItemForm.target_sov || 100}
                      onChange={(e) => setLineItemForm({ ...lineItemForm, target_sov: Math.min(100, Math.max(1, parseInt(e.target.value) || 100)) })}
                      placeholder="100"
                      className="rounded-sm pr-8"
                      data-testid="target-sov-input"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5E6470]">%</span>
                  </div>
                  <p className="text-[10px] text-[#5E6470]">Anteil an verfügbaren Slots (100% = alle verfügbaren Slots)</p>
                </div>
              )}
              
              {lineItemForm.calculation_mode === 'target_budget' && (
                <div className="mt-4 space-y-2">
                  <Label className="text-xs text-[#5E6470]">Ziel-Budget (Brutto)</Label>
                  <div className="relative">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={lineItemForm.target_budget || ''}
                      onChange={(e) => setLineItemForm({ ...lineItemForm, target_budget: parseFloat(e.target.value) || null })}
                      placeholder="z.B. 50000"
                      className="rounded-sm pl-8"
                      data-testid="target-budget-input"
                    />
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E6470]">€</span>
                  </div>
                  <p className="text-[10px] text-[#5E6470]">Playouts und Impressions werden für dieses Budget berechnet</p>
                </div>
              )}
            </div>

            {/* Financial / Discount Section */}
            <div className="space-y-4 p-4 bg-white border border-[#E5E7EB] rounded-sm">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#0A0A0A]">Rabatte (Financials)</Label>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs text-[#5E6470]">Rabatt % (→ N/-/-)</Label>
                  <div className="relative">
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={lineItemForm.discount_percent}
                      onChange={(e) => setLineItemForm({ ...lineItemForm, discount_percent: parseFloat(e.target.value) || 0 })}
                      placeholder="z.B. 17"
                      className="rounded-sm pr-8"
                      data-testid="discount-percent-input"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5E6470]">%</span>
                  </div>
                  <p className="text-[10px] text-[#5E6470]">Skonto / Kundenrabatt</p>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-[#5E6470]">AE % (→ N/N/-)</Label>
                  <div className="relative">
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={lineItemForm.ae_percent}
                      onChange={(e) => setLineItemForm({ ...lineItemForm, ae_percent: parseFloat(e.target.value) || 0 })}
                      placeholder="z.B. 15"
                      className="rounded-sm pr-8"
                      data-testid="ae-percent-input"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5E6470]">%</span>
                  </div>
                  <p className="text-[10px] text-[#5E6470]">Agentur-Provision</p>
                </div>
              </div>
            </div>

            {/* Selectable Surcharges Section */}
            {availableSurcharges.length > 0 && (
              <div className="space-y-4 p-4 bg-white border border-[#E5E7EB] rounded-sm">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#DF0000]" />
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#0A0A0A]">Wählbare Aufschläge</Label>
                </div>
                <p className="text-xs text-[#5E6470]">
                  Optionale Premium-Features, die den CPM erhöhen
                </p>
                <div className="space-y-2">
                  {availableSurcharges.map((surcharge) => {
                    const isSelected = lineItemForm.selected_surcharges.includes(surcharge.id);
                    const multiplier = lineItemForm.surcharge_multipliers?.[surcharge.id] || 1;
                    const isFlat = surcharge.type === 'flat';  // Only flat surcharges get multiplier
                    const displayValue = isFlat 
                      ? surcharge.value * multiplier 
                      : surcharge.value;
                    
                    return (
                      <div 
                        key={surcharge.id}
                        className={`p-3 border rounded-sm transition-all ${
                          isSelected 
                            ? 'border-[#DF0000] bg-[#FEF2F2]' 
                            : 'border-[#E5E7EB] hover:border-[#DF0000]/50'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div 
                            className="flex items-center gap-3 cursor-pointer flex-1"
                            onClick={() => {
                              const newSelected = isSelected
                                ? lineItemForm.selected_surcharges.filter(id => id !== surcharge.id)
                                : [...lineItemForm.selected_surcharges, surcharge.id];
                              setLineItemForm({ ...lineItemForm, selected_surcharges: newSelected });
                            }}
                            data-testid={`surcharge-option-${surcharge.id}`}
                          >
                            <Checkbox 
                              checked={isSelected}
                              className="data-[state=checked]:bg-[#DF0000] data-[state=checked]:border-[#DF0000]"
                            />
                            <div>
                              <p className="font-medium text-sm">{surcharge.name}</p>
                              {surcharge.description && (
                                <p className="text-xs text-[#5E6470]">{surcharge.description}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {/* Multiplier input ONLY for flat surcharges (total price, not CPM) */}
                            {isFlat && isSelected && (
                              <div className="flex items-center gap-1 mr-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const newMultiplier = Math.max(1, multiplier - 1);
                                    setLineItemForm({
                                      ...lineItemForm,
                                      surcharge_multipliers: {
                                        ...lineItemForm.surcharge_multipliers,
                                        [surcharge.id]: newMultiplier
                                      }
                                    });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center border border-[#E5E7EB] rounded text-xs hover:bg-[#F9FAFB]"
                                >
                                  -
                                </button>
                                <span className="w-8 text-center text-sm font-medium">{multiplier}x</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const newMultiplier = Math.min(10, multiplier + 1);
                                    setLineItemForm({
                                      ...lineItemForm,
                                      surcharge_multipliers: {
                                        ...lineItemForm.surcharge_multipliers,
                                        [surcharge.id]: newMultiplier
                                      }
                                    });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center border border-[#E5E7EB] rounded text-xs hover:bg-[#F9FAFB]"
                                >
                                  +
                                </button>
                              </div>
                            )}
                            <span className="text-sm font-semibold text-[#DF0000] min-w-[70px] text-right">
                              {surcharge.type === 'percentage' 
                                ? `+${surcharge.value}%` 
                                : `+€${displayValue.toFixed(2)}`}
                              {isFlat && multiplier > 1 && (
                                <span className="text-[10px] text-[#5E6470] block">
                                  (€{surcharge.value.toFixed(2)} × {multiplier})
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {lineItemForm.selected_surcharges.length > 0 && (
                  <div className="text-xs text-[#5E6470] mt-2">
                    {lineItemForm.selected_surcharges.length} Aufschlag(e) ausgewählt
                  </div>
                )}
              </div>
            )}

            {/* Store Selection - Full Granular Multi-Select */}
            <div className="space-y-4 p-4 bg-white border border-[#E5E7EB] rounded-sm">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#0A0A0A]">Store-Auswahl</Label>
                <div className="flex gap-2">
                  <input type="file" ref={fileInputRef} accept=".csv,.xlsx,.xls" onChange={handleCsvImport} className="hidden" />
                  <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="rounded-sm h-8 bg-white">
                    <Upload className="w-3 h-3 mr-1" /> CSV Import
                  </Button>
                  <Button 
                    variant={showPOIFilter ? "default" : "outline"} 
                    size="sm" 
                    onClick={() => setShowPOIFilter(!showPOIFilter)} 
                    className={showPOIFilter 
                      ? "rounded-sm h-8 bg-[#DF0000] hover:bg-[#B30000] text-white" 
                      : "rounded-sm h-8 bg-white border-[#DF0000] text-[#DF0000] hover:bg-[#DF0000] hover:text-white"}
                    data-testid="poi-filter-toggle-btn"
                  >
                    <Target className="w-3 h-3 mr-1" /> {t('poi.title', 'POI Umkreis')}
                  </Button>
                </div>
              </div>

              {/* POI Filter Panel */}
              {showPOIFilter && (
                <POIFilter
                  onStoresFiltered={handlePOIStoresFiltered}
                  countryId={lineItemForm.filter_countries.length === 1 ? lineItemForm.filter_countries[0] : null}
                  onClose={() => setShowPOIFilter(false)}
                  className="border-[#DF0000]/30"
                />
              )}

              {/* Active POI Filter Indicator */}
              {poiFilterActive && lineItemForm.selected_stores.length > 0 && (
                <div className="flex items-center justify-between p-2 bg-[#FEF2F2] border border-[#DF0000]/30 rounded-sm">
                  <div className="flex items-center gap-2 text-[#DF0000]">
                    <Target className="w-4 h-4" />
                    <span className="text-xs font-medium">
                      {t('poi.activeFilter', 'POI-Filter aktiv')}: {lineItemForm.selected_stores.length} Stores
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearPOIFilter}
                    className="h-6 text-xs text-[#DF0000] hover:bg-[#DF0000]/10"
                  >
                    <X className="w-3 h-3 mr-1" />
                    {t('poi.clearFilter', 'Filter aufheben')}
                  </Button>
                </div>
              )}

              {/* CPM Info Box - shows when countries are selected */}
              {lineItemForm.filter_countries.length > 0 && (
                <div className="p-3 bg-white border border-[#E5E7EB] rounded-sm">
                  {/* Dynamic CPM Display - Shows calculated CPM with surcharges */}
                  {getDynamicCPM() && (
                    <div className="mb-3 pb-3 border-b border-[#E5E7EB]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#0A0A0A]">{t('lineItem.calculatedCpm', 'Berechneter CPM')}:</span>
                        <span className="text-xl font-bold text-[#DF0000]" data-testid="dynamic-cpm-display">€{getDynamicCPM().total.toFixed(2)}</span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] mt-2 text-[#5E6470]">
                        <span>{t('lineItem.baseCpm', 'Basis')}: €{getDynamicCPM().base.toFixed(2)}</span>
                        {getDynamicCPM().spotLengthMultiplier !== 1 && (
                          <span className="text-green-600">× {getDynamicCPM().spotLengthMultiplier}x ({lineItemForm.spot_length}s) = €{getDynamicCPM().spotLengthCpm.toFixed(2)}</span>
                        )}
                        {getDynamicCPM().timeSurcharge > 0 && (
                          <span className="text-yellow-600">+ {t('lineItem.timeSurcharge', 'Zeit/Tag')}: €{getDynamicCPM().timeSurcharge.toFixed(2)}</span>
                        )}
                        {getDynamicCPM().storeSurcharge > 0 && (
                          <span className="text-blue-600">+ {t('lineItem.storeSurcharge', 'Store-Auswahl')}: €{getDynamicCPM().storeSurcharge.toFixed(2)}</span>
                        )}
                        {getDynamicCPM().selectableSurcharges > 0 && (
                          <span className="text-purple-600">+ {t('lineItem.surcharges', 'Aufschläge')}: €{getDynamicCPM().selectableSurcharges.toFixed(2)}</span>
                        )}
                      </div>
                    </div>
                  )}
                  
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-[#5E6470]">BASIS-CPM PRO LAND</span>
                    {lineItemForm.filter_countries.length > 1 && (
                      <span className="text-sm font-bold text-[#5E6470]">
                        Misch-Basis: €{getMixedCPM()?.toFixed(2) || '—'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    {lineItemForm.filter_countries.map(countryId => {
                      const country = countries.find(c => c.id === countryId);
                      const cpm = getCPMForCountry(countryId);
                      const cpmSetting = cpmSettings.find(s => s.country_id === countryId);
                      return (
                        <div key={countryId} className="flex items-center gap-1">
                          <span className="font-medium">{country?.code || '?'}:</span>
                          <span className="text-[#5E6470]">€{cpm.toFixed(2)}</span>
                          {cpmSetting && (
                            <span className="text-[#5E6470]/60">(Q4: €{cpmSetting.base_cpm_q4?.toFixed(2) || cpm.toFixed(2)})</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Filter Row: City, State, Brand, Contact Class */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Cities */}
                <div className="space-y-2">
                  <Label className="text-xs text-[#5E6470]">Städte ({lineItemForm.filter_cities.length})</Label>
                  <div className="max-h-[100px] overflow-y-auto border border-[#E5E7EB] rounded-sm bg-white p-2">
                    <div className="flex flex-wrap gap-1">
                      {(allStoreOptions.cities || storeOptions.cities || []).slice(0, 50).map((city) => (
                        <button
                          key={city}
                          onClick={() => {
                            const current = lineItemForm.filter_cities;
                            if (current.includes(city)) {
                              setLineItemForm({ ...lineItemForm, filter_cities: current.filter(c => c !== city) });
                            } else {
                              setLineItemForm({ ...lineItemForm, filter_cities: [...current, city] });
                            }
                          }}
                          className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                            lineItemForm.filter_cities.includes(city)
                              ? 'bg-[#DF0000] text-white'
                              : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#5E6470] hover:border-[#DF0000]'
                          }`}
                        >
                          {city}
                        </button>
                      ))}
                      {(allStoreOptions.cities || storeOptions.cities || []).length === 0 && (
                        <p className="text-xs text-[#5E6470]">Land wählen</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* States */}
                <div className="space-y-2">
                  <Label className="text-xs text-[#5E6470]">Bundesland ({lineItemForm.filter_states.length})</Label>
                  <div className="max-h-[100px] overflow-y-auto border border-[#E5E7EB] rounded-sm bg-white p-2">
                    <div className="flex flex-wrap gap-1">
                      {(allStoreOptions.states || storeOptions.states || []).map((state) => (
                        <button
                          key={state}
                          onClick={() => {
                            const current = lineItemForm.filter_states;
                            if (current.includes(state)) {
                              setLineItemForm({ ...lineItemForm, filter_states: current.filter(s => s !== state) });
                            } else {
                              setLineItemForm({ ...lineItemForm, filter_states: [...current, state] });
                            }
                          }}
                          className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                            lineItemForm.filter_states.includes(state)
                              ? 'bg-[#0055FF] text-white'
                              : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#5E6470] hover:border-[#0055FF]'
                          }`}
                        >
                          {state}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Brands */}
                <div className="space-y-2">
                  <Label className="text-xs text-[#5E6470]">Marke</Label>
                  <div className="flex flex-wrap gap-2 p-2 border border-[#E5E7EB] rounded-sm bg-white">
                    {['MediaMarkt', 'Saturn'].map((brand) => (
                      <button
                        key={brand}
                        onClick={() => {
                          const current = lineItemForm.filter_brands;
                          if (current.includes(brand)) {
                            setLineItemForm({ ...lineItemForm, filter_brands: current.filter(b => b !== brand) });
                          } else {
                            setLineItemForm({ ...lineItemForm, filter_brands: [...current, brand] });
                          }
                        }}
                        className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                          lineItemForm.filter_brands.includes(brand)
                            ? 'bg-[#10B981] text-white'
                            : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#5E6470] hover:border-[#10B981]'
                        }`}
                      >
                        {brand}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Networks / Netze */}
                <div className="space-y-2">
                  <Label className="text-xs text-[#5E6470]">Netz</Label>
                  <div className="flex flex-wrap gap-2 p-2 border border-[#E5E7EB] rounded-sm bg-white max-h-24 overflow-y-auto">
                    {/* Combine networks from API + networks from stores */}
                    {(() => {
                      // Merge available networks from API with networks from stores
                      const storeNetworks = allStoreOptions.networks || [];
                      const apiNetworkNames = availableNetworks.map(n => n.name);
                      const allNetworkNames = [...new Set([...storeNetworks, ...apiNetworkNames])].sort();
                      
                      return allNetworkNames.map((network) => {
                        const apiNetwork = availableNetworks.find(n => n.name === network);
                        const storeCount = apiNetwork?.store_count || allStores.filter(s => s.network === network).length || 0;
                        
                        return (
                          <button
                            key={network}
                            onClick={() => {
                              const current = lineItemForm.filter_networks || [];
                              if (current.includes(network)) {
                                setLineItemForm({ ...lineItemForm, filter_networks: current.filter(n => n !== network) });
                              } else {
                                setLineItemForm({ ...lineItemForm, filter_networks: [...current, network] });
                              }
                            }}
                            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                              (lineItemForm.filter_networks || []).includes(network)
                                ? 'bg-[#F59E0B] text-white'
                                : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#5E6470] hover:border-[#F59E0B]'
                            }`}
                          >
                            {network} ({storeCount})
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>

                {/* Screen Packages */}
                <div className="space-y-2">
                  <Label className="text-xs text-[#5E6470]">Screen-Paket</Label>
                  <Select 
                    value={lineItemForm.filter_screen_package || ''} 
                    onValueChange={(value) => {
                      if (value && value !== 'none') {
                        const pkg = screenPackages.find(p => p.id === value);
                        if (pkg && pkg.store_ids) {
                          // Filter package stores by currently selected countries
                          let packageStores = pkg.store_ids;
                          if (lineItemForm.filter_countries.length > 0) {
                            const countryStoreIds = allStores
                              .filter(s => lineItemForm.filter_countries.includes(s.country_id))
                              .map(s => s.id);
                            packageStores = pkg.store_ids.filter(id => countryStoreIds.includes(id));
                          }
                          setLineItemForm(prev => ({ 
                            ...prev, 
                            filter_screen_package: value,
                            selected_stores: packageStores 
                          }));
                        }
                      } else {
                        setLineItemForm({ ...lineItemForm, filter_screen_package: '', selected_stores: [] });
                      }
                    }}
                  >
                    <SelectTrigger className="w-full rounded-sm border-[#F59E0B] bg-white">
                      <SelectValue placeholder="Paket wählen..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Kein Paket</SelectItem>
                      {screenPackages.length > 0 ? (
                        screenPackages.map((pkg) => (
                          <SelectItem key={pkg.id} value={pkg.id}>
                            {pkg.name} ({pkg.store_count || pkg.store_ids?.length || 0} Stores)
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="no-packages" disabled>
                          Keine Pakete vorhanden
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                  {lineItemForm.filter_screen_package && (
                    <p className="text-[10px] text-[#F59E0B]">
                      Stores aus diesem Paket werden automatisch ausgewählt
                    </p>
                  )}
                  {screenPackages.length === 0 && (
                    <p className="text-[10px] text-[#5E6470]">
                      Erstellen Sie Pakete in der Stores-Übersicht
                    </p>
                  )}
                </div>

                {/* Contact Class */}
                <div className="space-y-2">
                  <Label className="text-xs text-[#5E6470]">Kontaktklasse</Label>
                  <div className="flex flex-wrap gap-2 p-2 border border-[#E5E7EB] rounded-sm bg-white">
                    {CONTACT_CLASSES.map((cc) => (
                      <button
                        key={cc.value}
                        onClick={() => {
                          const current = lineItemForm.filter_contact_classes;
                          if (current.includes(cc.value)) {
                            setLineItemForm({ ...lineItemForm, filter_contact_classes: current.filter(c => c !== cc.value) });
                          } else {
                            setLineItemForm({ ...lineItemForm, filter_contact_classes: [...current, cc.value] });
                          }
                        }}
                        title={cc.description}
                        className={`px-2 py-1.5 rounded text-xs font-medium transition-colors ${
                          lineItemForm.filter_contact_classes.includes(cc.value)
                            ? 'bg-[#8B5CF6] text-white'
                            : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#5E6470] hover:border-[#8B5CF6]'
                        }`}
                      >
                        K{cc.value}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Filter Summary & Reset */}
              <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB]">
                <p className="text-sm text-[#0A0A0A]">
                  <strong>{lineItemForm.selected_stores.length > 0 
                    ? `${lineItemForm.selected_stores.length} Stores manuell ausgewählt`
                    : `${getFilteredStores().length} Stores nach Filter`}</strong>
                </p>
                <div className="flex gap-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={selectAllFilteredStores} 
                    className="rounded-sm h-7 text-xs bg-white"
                  >
                    <CheckSquare className="w-3 h-3 mr-1" /> Alle auswählen
                  </Button>
                  {(lineItemForm.filter_countries.length > 0 || lineItemForm.filter_cities.length > 0 || lineItemForm.filter_states.length > 0 || lineItemForm.filter_brands.length > 0 || (lineItemForm.filter_networks || []).length > 0 || lineItemForm.filter_contact_classes.length > 0) && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="text-xs h-7 text-[#EF4444]" 
                      onClick={() => setLineItemForm({ 
                        ...lineItemForm, 
                        filter_countries: [],
                        filter_cities: [], 
                        filter_states: [], 
                        filter_brands: [],
                        filter_networks: [],
                        filter_contact_classes: [],
                        selected_stores: []
                      })}
                    >
                      Alle Filter zurücksetzen
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Store List with Checkboxes (always visible) */}
            <div className="space-y-3 p-4 bg-white border border-[#E5E7EB] rounded-sm">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#0A0A0A]">
                  Stores auswählen ({lineItemForm.selected_stores.length} von {getFilteredStores().length} ausgewählt)
                </Label>
              </div>
              
              {/* Store Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6470]" />
                <Input
                  value={storeSearchQuery}
                  onChange={(e) => setStoreSearchQuery(e.target.value)}
                  placeholder="Store suchen (Name, Stadt, PLZ...)"
                  className="pl-9 rounded-sm h-9 bg-[#F9FAFB] border-[#E5E7EB]"
                  data-testid="store-search-input"
                />
                {storeSearchQuery && (
                  <button 
                    onClick={() => setStoreSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5E6470] hover:text-[#0A0A0A]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              
              {storeSearchQuery && (
                <p className="text-xs text-[#5E6470]">
                  {getSearchedStores().length} Treffer für "{storeSearchQuery}"
                </p>
              )}
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Store Map with Interactive Selection */}
                {getFilteredStores().length > 0 && (
                  <div className="border border-[#E5E7EB] rounded-sm overflow-hidden">
                    <StoreMapInteractive 
                      stores={getSearchedStores()} 
                      selectedStores={lineItemForm.selected_stores} 
                      onStoreSelect={handleStoreSelection}
                      onMultiSelect={handleMapMultiStoreSelect}
                      height="220px"
                      enableDrawing={true}
                    />
                  </div>
                )}
                
                {/* Store Checkbox List */}
                <div className="max-h-[200px] overflow-y-auto border border-[#E5E7EB] rounded-sm bg-white">
                  {getSearchedStores().length === 0 ? (
                    <div className="p-4 text-center text-sm text-[#5E6470]">
                      {storeSearchQuery 
                        ? `Keine Stores gefunden für "${storeSearchQuery}"`
                        : 'Keine Stores gefunden. Bitte Land auswählen oder Filter anpassen.'}
                    </div>
                  ) : (
                    getSearchedStores().map((store) => (
                      <label key={store.id} className="flex items-center gap-2 p-2 hover:bg-[#F9FAFB] cursor-pointer border-b border-[#E5E7EB] last:border-0">
                        <input
                          type="checkbox"
                          checked={lineItemForm.selected_stores.includes(store.id)}
                          onChange={() => handleStoreSelection(store.id)}
                          className="rounded border-[#E5E7EB] text-[#DF0000] focus:ring-[#DF0000]"
                        />
                        <div className="flex-1 min-w-0">
                          <span className="text-sm font-medium truncate block">{store.name}</span>
                          <span className="text-xs text-[#5E6470]">{store.city} · {store.brand} · K{store.contact_class}</span>
                        </div>
                      </label>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowLineItem(false)} className="rounded-sm">Abbrechen</Button>
              <Button onClick={handleSaveLineItem} className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm" data-testid="save-line-item-btn">
                {editingLineItem ? 'Aktualisieren' : 'Hinzufügen'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* CSV Upload Mode Selection Dialog */}
      <Dialog open={showCsvModeDialog} onOpenChange={setShowCsvModeDialog}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="text-[#0A0A0A] font-semibold">
              Import-Modus wählen
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-4">
            <p className="text-sm text-[#5E6470]">
              Wie sollen die Stores aus der Datei verarbeitet werden?
            </p>
            <Button
              onClick={() => processCsvImport('select')}
              className="w-full justify-start bg-[#10B981] hover:bg-[#059669] text-white rounded-sm"
              data-testid="csv-mode-select-btn"
            >
              <CheckSquare className="w-5 h-5 mr-3" />
              <div className="text-left">
                <div className="font-medium">Selektieren</div>
                <div className="text-xs opacity-80">Stores aus Datei auswählen</div>
              </div>
            </Button>
            <Button
              onClick={() => processCsvImport('exclude')}
              className="w-full justify-start bg-[#EF4444] hover:bg-[#DC2626] text-white rounded-sm"
              data-testid="csv-mode-exclude-btn"
            >
              <X className="w-5 h-5 mr-3" />
              <div className="text-left">
                <div className="font-medium">Exkludieren</div>
                <div className="text-xs opacity-80">Stores aus Datei von Auswahl entfernen</div>
              </div>
            </Button>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowCsvModeDialog(false);
                setPendingCsvFile(null);
              }}
              className="rounded-sm"
            >
              Abbrechen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CampaignBuilderPage;
