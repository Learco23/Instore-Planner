import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Switch } from '../components/ui/switch';
import { useTranslation } from 'react-i18next';
import { 
  getCountries, 
  getCPMSettings,
  createCPMSettings,
  getStores,
  importStores,
  getSurcharges,
  createSurcharge,
  updateSurcharge,
  deleteSurcharge,
  deleteCountry,
  getCurrencySettings,
  createCurrencySettings,
  deleteCurrencySettings,
  getAdminUsers,
  deleteAdminUser,
  getSystemSettings,
  updateSystemSettings,
  getNetworks,
  createNetwork,
  deleteNetwork,
  renameNetwork,
  assignStoresToNetworkCsv,
  updateUserRole
} from '../services/api';
import { toast } from 'sonner';
import { 
  Globe2, 
  DollarSign, 
  Upload,
  Coins,
  Settings,
  Save,
  Database,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  Trash2,
  Zap,
  Edit2,
  Users,
  Mail,
  Network,
  FileUp,
  Shield
} from 'lucide-react';

const AdminPage = () => {
  const { t } = useTranslation();
  const [countries, setCountries] = useState([]);
  const [cpmSettings, setCpmSettings] = useState([]);
  const [stores, setStores] = useState([]);
  const [surcharges, setSurcharges] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [users, setUsers] = useState([]);
  const [systemSettings, setSystemSettings] = useState({ impression_reduction_percent: 3.0 });
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const fileInputRef = useRef(null);
  
  // Surcharge form state
  const [showSurchargeForm, setShowSurchargeForm] = useState(false);
  const [editingSurcharge, setEditingSurcharge] = useState(null);
  const [surchargeForm, setSurchargeForm] = useState({
    name: '',
    description: '',
    type: 'fixed',
    value: 1.0,
    active: true
  });

  // Currency form state
  const [showCurrencyForm, setShowCurrencyForm] = useState(false);
  const [currencyForm, setCurrencyForm] = useState({
    currency_code: '',
    currency_name: '',
    symbol: '',
    exchange_rate_to_eur: 1.0,
    base_cpm_10s: 10.0
  });

  // Network management state
  const [networks, setNetworks] = useState([]);
  const [showNetworkForm, setShowNetworkForm] = useState(false);
  const [networkForm, setNetworkForm] = useState({ name: '', description: '' });
  const [selectedNetworkForAssign, setSelectedNetworkForAssign] = useState('');
  const [networkCsvFile, setNetworkCsvFile] = useState(null);
  const [networkAssigning, setNetworkAssigning] = useState(false);
  const networkFileInputRef = useRef(null);
  
  // Network editing state
  const [editingNetwork, setEditingNetwork] = useState(null);
  const [editNetworkForm, setEditNetworkForm] = useState({ new_name: '', description: '' });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [countriesRes, cpmRes, storesRes, surchargesRes, currenciesRes] = await Promise.all([
        getCountries(),
        getCPMSettings(),
        getStores(),
        getSurcharges(),
        getCurrencySettings()
      ]);
      setCountries(countriesRes.data);
      setCpmSettings(cpmRes.data);
      setStores(storesRes.data);
      setSurcharges(surchargesRes.data.filter(s => !s.auto));
      setCurrencies(currenciesRes.data);
      
      // Load admin-protected data using user token (if user has admin role)
      try {
        // Use normal user token - backend checks if user has admin role
        const userToken = localStorage.getItem('mms_token');
        
        if (userToken) {
          const usersRes = await getAdminUsers(userToken);
          setUsers(usersRes.data);
          
          // Load system settings
          const settingsRes = await getSystemSettings(userToken);
          setSystemSettings(settingsRes.data);
          
          // Load networks
          const networksRes = await getNetworks(userToken);
          setNetworks(networksRes.data);
        }
      } catch (e) {
        // Users will be empty if not admin
        console.log('Admin data load failed:', e);
      }
    } catch (error) {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  // Delete user handler
  const handleDeleteUser = async (userId, userName) => {
    if (!window.confirm(`Benutzer "${userName}" wirklich löschen?`)) return;
    
    try {
      const userToken = localStorage.getItem('mms_token');
      await deleteAdminUser(userId, userToken);
      setUsers(prev => prev.filter(u => u.id !== userId));
      toast.success('Benutzer gelöscht');
    } catch (error) {
      toast.error('Fehler beim Löschen');
    }
  };

  // Update user role handler
  const handleUpdateUserRole = async (userId, newRole) => {
    try {
      const userToken = localStorage.getItem('mms_token');
      await updateUserRole(userId, newRole, userToken);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
      toast.success('Rolle aktualisiert');
    } catch (error) {
      toast.error('Fehler beim Aktualisieren der Rolle');
    }
  };

  // Role display helpers
  const getRoleLabel = (role) => {
    switch (role) {
      case 'admin': return 'Admin';
      case 'readwrite': return 'Lesen & Schreiben';
      case 'read': 
      default: return 'Nur Lesen';
    }
  };

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case 'admin': return 'bg-[#DF0000] text-white';
      case 'readwrite': return 'bg-[#0055FF] text-white';
      case 'read': 
      default: return 'bg-[#E5E7EB] text-[#5E6470]';
    }
  };

  // Network handlers
  const handleCreateNetwork = async () => {
    if (!networkForm.name.trim()) {
      toast.error('Netzname erforderlich');
      return;
    }
    try {
      const userToken = localStorage.getItem('mms_token');
      const response = await createNetwork(networkForm, userToken);
      setNetworks(prev => [...prev, response.data]);
      setNetworkForm({ name: '', description: '' });
      setShowNetworkForm(false);
      toast.success('Netz erstellt');
    } catch (error) {
      toast.error('Fehler beim Erstellen');
    }
  };

  const handleDeleteNetwork = async (networkName) => {
    if (!window.confirm(`Netz "${networkName}" wirklich löschen? Stores werden auf "Nicht zugeordnet" gesetzt.`)) return;
    try {
      const userToken = localStorage.getItem('mms_token');
      await deleteNetwork(networkName, userToken);
      setNetworks(prev => prev.filter(n => n.name !== networkName));
      toast.success('Netz gelöscht');
      loadData(); // Reload to update store counts
    } catch (error) {
      toast.error('Fehler beim Löschen');
    }
  };

  const handleEditNetwork = (network) => {
    setEditingNetwork(network);
    setEditNetworkForm({ new_name: network.name, description: network.description || '' });
  };

  const handleSaveNetworkEdit = async () => {
    if (!editNetworkForm.new_name.trim()) {
      toast.error('Netzname erforderlich');
      return;
    }
    try {
      const userToken = localStorage.getItem('mms_token');
      const response = await renameNetwork(editingNetwork.name, editNetworkForm, userToken);
      
      // Update local state
      setNetworks(prev => prev.map(n => 
        n.name === editingNetwork.name 
          ? { ...n, name: editNetworkForm.new_name, description: editNetworkForm.description }
          : n
      ));
      
      setEditingNetwork(null);
      setEditNetworkForm({ new_name: '', description: '' });
      toast.success(`Netz umbenannt: "${editingNetwork.name}" → "${editNetworkForm.new_name}" (${response.data.stores_updated} Stores aktualisiert)`);
      loadData(); // Reload to get updated store counts
    } catch (error) {
      toast.error('Fehler beim Umbenennen: ' + (error.response?.data?.detail || error.message));
    }
  };

  const handleNetworkCsvUpload = async () => {
    if (!networkCsvFile || !selectedNetworkForAssign) {
      toast.error('Bitte CSV und Netz auswählen');
      return;
    }
    try {
      setNetworkAssigning(true);
      const userToken = localStorage.getItem('mms_token');
      const response = await assignStoresToNetworkCsv(networkCsvFile, selectedNetworkForAssign, userToken);
      toast.success(`${response.data.updated_count} Stores dem Netz "${selectedNetworkForAssign}" zugeordnet`);
      setNetworkCsvFile(null);
      setSelectedNetworkForAssign('');
      if (networkFileInputRef.current) networkFileInputRef.current.value = '';
      loadData(); // Reload to update counts
    } catch (error) {
      toast.error('Fehler bei der Zuordnung: ' + (error.response?.data?.detail || error.message));
    } finally {
      setNetworkAssigning(false);
    }
  };

  // CPM handlers with new surcharge fields
  const handleSaveCPM = async (countryId, values) => {
    try {
      const response = await createCPMSettings({ 
        country_id: countryId,
        base_cpm_q1q3: parseFloat(values.base_cpm_q1q3) || 10.0,
        base_cpm_q4: parseFloat(values.base_cpm_q4) || 11.0,
        time_surcharge: parseFloat(values.time_surcharge) || 1.0,
        store_surcharge: parseFloat(values.store_surcharge) || 1.0,
        local_currency: values.local_currency || 'EUR'
      });
      
      setCpmSettings(prev => {
        const existing = prev.findIndex(c => c.country_id === countryId);
        if (existing >= 0) {
          const updated = [...prev];
          updated[existing] = response.data;
          return updated;
        }
        return [...prev, response.data];
      });
      
      toast.success('CPM-Einstellungen gespeichert');
    } catch (error) {
      toast.error('Speichern fehlgeschlagen');
    }
  };

  // Surcharge handlers
  const handleCreateSurcharge = async () => {
    try {
      const response = await createSurcharge({
        ...surchargeForm,
        condition_type: 'optional',
        auto: false
      });
      setSurcharges(prev => [...prev, response.data]);
      setSurchargeForm({ name: '', description: '', type: 'fixed', value: 1.0, active: true });
      setShowSurchargeForm(false);
      toast.success('Aufschlag erstellt');
    } catch (error) {
      toast.error('Erstellen fehlgeschlagen');
    }
  };

  const handleUpdateSurcharge = async () => {
    if (!editingSurcharge) return;
    try {
      const response = await updateSurcharge(editingSurcharge.id, {
        ...surchargeForm,
        condition_type: 'optional',
        auto: false
      });
      setSurcharges(prev => prev.map(s => s.id === editingSurcharge.id ? response.data : s));
      setEditingSurcharge(null);
      setSurchargeForm({ name: '', description: '', type: 'fixed', value: 1.0, active: true });
      setShowSurchargeForm(false);
      toast.success('Aufschlag aktualisiert');
    } catch (error) {
      toast.error('Aktualisieren fehlgeschlagen');
    }
  };

  const handleDeleteSurcharge = async (id) => {
    if (!window.confirm('Aufschlag wirklich löschen?')) return;
    try {
      await deleteSurcharge(id);
      setSurcharges(prev => prev.filter(s => s.id !== id));
      toast.success('Aufschlag gelöscht');
    } catch (error) {
      toast.error('Löschen fehlgeschlagen');
    }
  };

  const handleDeleteCountry = async (countryId, countryName, storeCount) => {
    let confirmMessage = `Land "${countryName}" wirklich löschen?`;
    if (storeCount > 0) {
      confirmMessage = `Land "${countryName}" hat ${storeCount} Stores. Alle Stores werden ebenfalls gelöscht. Fortfahren?`;
    }
    
    if (!window.confirm(confirmMessage)) return;
    
    try {
      await deleteCountry(countryId, storeCount > 0);
      setCountries(prev => prev.filter(c => c.id !== countryId));
      setStores(prev => prev.filter(s => s.country_id !== countryId));
      toast.success(storeCount > 0 ? `Land und ${storeCount} Stores gelöscht` : 'Land gelöscht');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Löschen fehlgeschlagen');
    }
  };

  // Currency handlers
  const handleCreateCurrency = async () => {
    if (!currencyForm.currency_code || !currencyForm.currency_name) {
      toast.error('Code und Name sind Pflichtfelder');
      return;
    }
    try {
      const response = await createCurrencySettings(currencyForm);
      setCurrencies(prev => [...prev, response.data]);
      setCurrencyForm({
        currency_code: '',
        currency_name: '',
        symbol: '',
        exchange_rate_to_eur: 1.0,
        base_cpm_10s: 10.0
      });
      setShowCurrencyForm(false);
      toast.success('Währung erstellt');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Erstellen fehlgeschlagen');
    }
  };

  const handleDeleteCurrency = async (code) => {
    if (!window.confirm(`Währung "${code}" wirklich löschen?`)) return;
    try {
      await deleteCurrencySettings(code);
      setCurrencies(prev => prev.filter(c => c.currency_code !== code));
      toast.success('Währung gelöscht');
    } catch (error) {
      toast.error('Löschen fehlgeschlagen');
    }
  };

  const quickAddCurrency = (code, name, symbol, rate) => {
    setCurrencyForm({
      currency_code: code,
      currency_name: name,
      symbol: symbol,
      exchange_rate_to_eur: rate,
      base_cpm_10s: 10.0
    });
    setShowCurrencyForm(true);
  };

  const startEditSurcharge = (surcharge) => {
    setEditingSurcharge(surcharge);
    setSurchargeForm({
      name: surcharge.name,
      description: surcharge.description || '',
      type: surcharge.type,
      value: surcharge.value,
      active: surcharge.active
    });
    setShowSurchargeForm(true);
  };

  const cancelSurchargeEdit = () => {
    setEditingSurcharge(null);
    setSurchargeForm({ name: '', description: '', type: 'fixed', value: 1.0, active: true });
    setShowSurchargeForm(false);
  };

  // Import handler
  const handleImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportResult(null);

    try {
      const response = await importStores(file);
      setImportResult({
        success: true,
        ...response.data
      });
      toast.success(`Import erfolgreich: ${response.data.created} erstellt, ${response.data.updated} aktualisiert`);
      
      // Reload data to show new countries/stores
      await loadData();
    } catch (error) {
      setImportResult({
        success: false,
        error: error.response?.data?.detail || 'Import fehlgeschlagen'
      });
      toast.error('Import fehlgeschlagen');
    } finally {
      setImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Get store count by country
  const getStoreCount = (countryId) => {
    return stores.filter(s => s.country_id === countryId).length;
  };

  // CPM Row Component with new fields
  const CPMRow = ({ country, settings }) => {
    const [values, setValues] = useState({
      base_cpm_q1q3: settings?.base_cpm_q1q3 || settings?.base_cpm_10s_eur || 10.0,
      base_cpm_q4: settings?.base_cpm_q4 || 11.0,
      time_surcharge: settings?.time_surcharge || 1.0,
      store_surcharge: settings?.store_surcharge || 1.0,
      local_currency: settings?.local_currency || 'EUR'
    });
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
      setSaving(true);
      await handleSaveCPM(country.id, values);
      setSaving(false);
    };

    return (
      <tr className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
        <td className="py-3 px-4">
          <div className="font-medium">{country.name}</div>
          <div className="text-xs text-[#5E6470]">{country.code} - {getStoreCount(country.id)} Stores</div>
        </td>
        <td className="py-2 px-2">
          <Input
            type="number"
            step="0.5"
            value={values.base_cpm_q1q3}
            onChange={(e) => setValues({...values, base_cpm_q1q3: e.target.value})}
            className="w-20 h-8 text-sm rounded-sm"
          />
        </td>
        <td className="py-2 px-2">
          <Input
            type="number"
            step="0.5"
            value={values.base_cpm_q4}
            onChange={(e) => setValues({...values, base_cpm_q4: e.target.value})}
            className="w-20 h-8 text-sm rounded-sm"
          />
        </td>
        <td className="py-2 px-2">
          <Input
            type="number"
            step="0.5"
            value={values.time_surcharge}
            onChange={(e) => setValues({...values, time_surcharge: e.target.value})}
            className="w-20 h-8 text-sm rounded-sm"
          />
        </td>
        <td className="py-2 px-2">
          <Input
            type="number"
            step="0.5"
            value={values.store_surcharge}
            onChange={(e) => setValues({...values, store_surcharge: e.target.value})}
            className="w-20 h-8 text-sm rounded-sm"
          />
        </td>
        <td className="py-2 px-4 text-right">
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving}
            className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm h-8"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          </Button>
        </td>
      </tr>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-[#DF0000]" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          {t('admin.title', 'Admin Panel')}
        </h1>
        <p className="text-[#5E6470]">{t('admin.subtitle', 'Inventar, Preise und Aufschläge verwalten')}</p>
      </div>

      <Tabs defaultValue="inventory" className="space-y-4">
        <TabsList className="bg-white border border-[#E5E7EB] p-1 rounded-sm">
          <TabsTrigger 
            value="inventory" 
            className="data-[state=active]:bg-[#DF0000] data-[state=active]:text-white rounded-sm"
          >
            <Database className="w-4 h-4 mr-2" />
            {t('admin.inventoryImport', 'Inventar Import')}
          </TabsTrigger>
          <TabsTrigger 
            value="pricing" 
            className="data-[state=active]:bg-[#DF0000] data-[state=active]:text-white rounded-sm"
          >
            <DollarSign className="w-4 h-4 mr-2" />
            {t('admin.cpmSurcharges', 'CPM & Aufschläge')}
          </TabsTrigger>
          <TabsTrigger 
            value="countries" 
            className="data-[state=active]:bg-[#DF0000] data-[state=active]:text-white rounded-sm"
          >
            <Globe2 className="w-4 h-4 mr-2" />
            {t('admin.countriesStores', 'Länder & Stores')}
          </TabsTrigger>
          <TabsTrigger 
            value="surcharges" 
            className="data-[state=active]:bg-[#DF0000] data-[state=active]:text-white rounded-sm"
          >
            <Zap className="w-4 h-4 mr-2" />
            {t('admin.selectableSurcharges', 'Wählbare Aufschläge')}
          </TabsTrigger>
          <TabsTrigger 
            value="networks" 
            className="data-[state=active]:bg-[#DF0000] data-[state=active]:text-white rounded-sm"
          >
            <Network className="w-4 h-4 mr-2" />
            {t('admin.networks', 'Netze')}
          </TabsTrigger>
          <TabsTrigger 
            value="currencies" 
            className="data-[state=active]:bg-[#DF0000] data-[state=active]:text-white rounded-sm"
          >
            <Coins className="w-4 h-4 mr-2" />
            {t('admin.currencies', 'Währungen')}
          </TabsTrigger>
          <TabsTrigger 
            value="users" 
            className="data-[state=active]:bg-[#DF0000] data-[state=active]:text-white rounded-sm"
          >
            <Users className="w-4 h-4 mr-2" />
            {t('admin.users', 'Benutzer')}
          </TabsTrigger>
          <TabsTrigger 
            value="settings" 
            className="data-[state=active]:bg-[#DF0000] data-[state=active]:text-white rounded-sm"
          >
            <Settings className="w-4 h-4 mr-2" />
            {t('admin.settings', 'Einstellungen')}
          </TabsTrigger>
        </TabsList>

        {/* Inventory Import Tab */}
        <TabsContent value="inventory">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
                <Upload className="w-5 h-5" />
                {t('admin.inventoryImport', 'Inventar Import')}
              </CardTitle>
              <p className="text-sm text-[#5E6470]">
                {t('admin.inventoryImportDesc', 'JSON-Datei mit Store-Daten und AMC-Werten importieren. Neue Länder werden automatisch erstellt.')}
              </p>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {/* Upload Area */}
                <div 
                  className="border-2 border-dashed border-[#E5E7EB] rounded-sm p-8 text-center hover:border-[#DF0000] transition-colors cursor-pointer"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.csv,.xlsx,.xls"
                    onChange={handleImport}
                    className="hidden"
                  />
                  {importing ? (
                    <div className="flex flex-col items-center gap-3">
                      <Loader2 className="w-12 h-12 animate-spin text-[#DF0000]" />
                      <p className="text-[#5E6470]">{t('admin.importing', 'Importiere Daten...')}</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <Upload className="w-12 h-12 text-[#5E6470]" />
                      <div>
                        <p className="font-medium">{t('admin.dropFileHere', 'Datei hier ablegen oder klicken')}</p>
                        <p className="text-sm text-[#5E6470]">JSON, CSV, Excel (max. 50MB)</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Import Result */}
                {importResult && (
                  <div className={`p-4 rounded-sm ${importResult.success ? 'bg-[#10B981]/10' : 'bg-[#EF4444]/10'}`}>
                    <div className="flex items-start gap-3">
                      {importResult.success ? (
                        <CheckCircle2 className="w-5 h-5 text-[#10B981] mt-0.5" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-[#EF4444] mt-0.5" />
                      )}
                      <div>
                        {importResult.success ? (
                          <>
                            <p className="font-medium text-[#10B981]">{t('admin.importSuccess', 'Import erfolgreich')}</p>
                            <ul className="text-sm text-[#5E6470] mt-1 space-y-1">
                              <li>{t('admin.storesCreated', 'Stores erstellt')}: {importResult.created}</li>
                              <li>{t('admin.storesUpdated', 'Stores aktualisiert')}: {importResult.updated}</li>
                              <li>{t('admin.totalProcessed', 'Gesamt verarbeitet')}: {importResult.total_processed}</li>
                              {importResult.countries_created?.length > 0 && (
                                <li>{t('admin.newCountries', 'Neue Länder')}: {importResult.countries_created.join(', ')}</li>
                              )}
                            </ul>
                          </>
                        ) : (
                          <>
                            <p className="font-medium text-[#EF4444]">{t('admin.importFailed', 'Import fehlgeschlagen')}</p>
                            <p className="text-sm text-[#5E6470] mt-1">{importResult.error}</p>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Current Stats */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="p-4 bg-[#F9FAFB] rounded-sm">
                    <p className="text-2xl font-bold text-[#DF0000]">{stores.length}</p>
                    <p className="text-sm text-[#5E6470]">{t('admin.totalStores', 'Stores gesamt')}</p>
                  </div>
                  <div className="p-4 bg-[#F9FAFB] rounded-sm">
                    <p className="text-2xl font-bold text-[#DF0000]">{countries.length}</p>
                    <p className="text-sm text-[#5E6470]">{t('admin.countries', 'Länder')}</p>
                  </div>
                  <div className="p-4 bg-[#F9FAFB] rounded-sm">
                    <p className="text-2xl font-bold text-[#DF0000]">
                      {stores.filter(s => s.amc_data && typeof s.amc_data === 'object' && Object.keys(s.amc_data).length > 0).length}
                    </p>
                    <p className="text-sm text-[#5E6470]">{t('admin.storesWithAmc', 'Stores mit AMC')}</p>
                  </div>
                </div>

                {/* Format Info */}
                <div className="p-4 bg-[#F9FAFB] rounded-sm">
                  <p className="font-medium mb-2">{t('admin.expectedJsonFormat', 'Erwartetes JSON-Format')}:</p>
                  <pre className="text-xs bg-white p-3 rounded-sm overflow-x-auto border border-[#E5E7EB]">
{`{
  "players": [
    {
      "id": "SP-001785-G7",
      "location": {
        "name": "MediaMarkt Berlin",
        "country_code": "DEU",
        "city": "Berlin",
        "zip": "10115"
      },
      "contacts": { "weekly": 50000 },
      "amc": {
        "1": [0, 0, ..., 15.5, 18.2, ...],  // Mo, 24h
        "2": [...],  // Di
        ...
        "7": [...]   // So
      },
      "requests_per_hour": 48
    }
  ]
}`}
                  </pre>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* CPM & Surcharges Tab */}
        <TabsContent value="pricing">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
                <Settings className="w-5 h-5" />
                {t('admin.cpmAutoSurcharges', 'CPM & Automatische Aufschläge')}
              </CardTitle>
              <p className="text-sm text-[#5E6470]">
                {t('admin.cpmAutoSurchargesDesc', 'Basis-CPM und automatische Aufschläge pro Land konfigurieren')}
              </p>
            </CardHeader>
            <CardContent>
              {/* Info Box */}
              <div className="mb-6 p-4 bg-[#FEF3C7] rounded-sm border border-[#F59E0B]/30">
                <p className="font-medium text-[#92400E] mb-2">Automatische Aufschläge:</p>
                <ul className="text-sm text-[#92400E] space-y-1">
                  <li><strong>Q4 (Okt-Dez):</strong> Basis CPM Q4 statt Q1-Q3</li>
                  <li><strong>Zeit-Aufschlag:</strong> Wenn nicht alle Stunden/Tage gebucht</li>
                  <li><strong>Store-Aufschlag:</strong> Wenn nicht alle Stores gebucht</li>
                </ul>
                <p className="text-sm text-[#92400E] mt-2">
                  Beispiel: Q4 + Zeit + Store = €11 + €1 + €1 = €13 CPM
                </p>
              </div>

              {countries.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <Globe2 className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Keine Länder vorhanden. Bitte zuerst Inventar importieren.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Land</th>
                        <th className="text-left py-3 px-2 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">
                          Basis Q1-Q3
                          <span className="block font-normal normal-case">(€/10s)</span>
                        </th>
                        <th className="text-left py-3 px-2 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">
                          Basis Q4
                          <span className="block font-normal normal-case">(€/10s)</span>
                        </th>
                        <th className="text-left py-3 px-2 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">
                          Zeit +
                          <span className="block font-normal normal-case">(€)</span>
                        </th>
                        <th className="text-left py-3 px-2 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">
                          Store +
                          <span className="block font-normal normal-case">(€)</span>
                        </th>
                        <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Aktion</th>
                      </tr>
                    </thead>
                    <tbody>
                      {countries.map((country) => {
                        const settings = cpmSettings.find(c => c.country_id === country.id);
                        return (
                          <CPMRow 
                            key={country.id} 
                            country={country} 
                            settings={settings}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Countries & Stores Tab */}
        <TabsContent value="countries">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
                <Globe2 className="w-5 h-5" />
                Länder & Stores (aus Inventar)
              </CardTitle>
              <p className="text-sm text-[#5E6470]">
                Übersicht der Länder und Stores aus dem Inventar-Import. Neue Länder werden automatisch beim Import erstellt.
              </p>
            </CardHeader>
            <CardContent>
              {countries.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <Globe2 className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Keine Länder vorhanden. Bitte Inventar importieren.</p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {countries.map((country) => {
                    const countryStores = stores.filter(s => s.country_id === country.id);
                    const storesWithAMC = countryStores.filter(s => s.amc_data && Object.keys(s.amc_data).length > 0);
                    const totalImpressions = countryStores.reduce((sum, s) => sum + (s.weekly_impressions || 0), 0);
                    
                    return (
                      <div key={country.id} className="p-4 border border-[#E5E7EB] rounded-sm">
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className="font-semibold text-lg">{country.name}</h3>
                            <p className="text-sm text-[#5E6470]">Code: {country.code}</p>
                          </div>
                          <div className="flex items-start gap-4">
                            <div className="text-right">
                              <p className="text-2xl font-bold text-[#DF0000]">{countryStores.length}</p>
                              <p className="text-xs text-[#5E6470]">Stores</p>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteCountry(country.id, country.name, countryStores.length)}
                              className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                              data-testid={`delete-country-${country.id}`}
                              title="Land löschen"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <div className="mt-4 grid grid-cols-3 gap-4 text-sm">
                          <div>
                            <p className="text-[#5E6470]">Mit AMC-Daten</p>
                            <p className="font-semibold">{storesWithAMC.length} / {countryStores.length}</p>
                          </div>
                          <div>
                            <p className="text-[#5E6470]">Wöchentl. Impressions</p>
                            <p className="font-semibold">{totalImpressions.toLocaleString()}</p>
                          </div>
                          <div>
                            <p className="text-[#5E6470]">Brands</p>
                            <p className="font-semibold">
                              {[...new Set(countryStores.map(s => s.brand))].filter(Boolean).join(', ') || '-'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Selectable Surcharges Tab */}
        <TabsContent value="surcharges">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
                    <Zap className="w-5 h-5" />
                    Wählbare Aufschläge
                  </CardTitle>
                  <p className="text-sm text-[#5E6470]">
                    Optionale Aufschläge, die im Campaign Builder ausgewählt werden können
                  </p>
                </div>
                <Button
                  onClick={() => {
                    setEditingSurcharge(null);
                    setSurchargeForm({ name: '', description: '', type: 'fixed', value: 1.0, active: true });
                    setShowSurchargeForm(true);
                  }}
                  className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                  data-testid="add-surcharge-btn"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Neuer Aufschlag
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {/* Surcharge Form */}
              {showSurchargeForm && (
                <div className="mb-6 p-4 border border-[#E5E7EB] rounded-sm bg-[#F9FAFB]">
                  <h3 className="font-semibold mb-4">
                    {editingSurcharge ? 'Aufschlag bearbeiten' : 'Neuer Aufschlag'}
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Name *</Label>
                      <Input
                        value={surchargeForm.name}
                        onChange={(e) => setSurchargeForm({...surchargeForm, name: e.target.value})}
                        placeholder="z.B. Weather Targeting"
                        className="mt-1"
                        data-testid="surcharge-name-input"
                      />
                    </div>
                    <div>
                      <Label>Beschreibung</Label>
                      <Input
                        value={surchargeForm.description}
                        onChange={(e) => setSurchargeForm({...surchargeForm, description: e.target.value})}
                        placeholder="Beschreibung für Kunden"
                        className="mt-1"
                        data-testid="surcharge-description-input"
                      />
                    </div>
                    <div>
                      <Label>Typ</Label>
                      <Select
                        value={surchargeForm.type}
                        onValueChange={(value) => setSurchargeForm({...surchargeForm, type: value})}
                      >
                        <SelectTrigger className="mt-1" data-testid="surcharge-type-select">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="fixed">CPM-Aufschlag (€ pro 1000 Imp.)</SelectItem>
                          <SelectItem value="percentage">Prozentual (% auf CPM)</SelectItem>
                          <SelectItem value="flat">Fester Betrag (€ auf Gesamtpreis)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Wert {surchargeForm.type === 'percentage' ? '(%)' : '(€)'}</Label>
                      <Input
                        type="number"
                        step="0.5"
                        value={surchargeForm.value}
                        onChange={(e) => setSurchargeForm({...surchargeForm, value: parseFloat(e.target.value) || 0})}
                        className="mt-1"
                        data-testid="surcharge-value-input"
                      />
                    </div>
                    <div className="flex items-center gap-2 mt-6">
                      <Switch
                        checked={surchargeForm.active}
                        onCheckedChange={(checked) => setSurchargeForm({...surchargeForm, active: checked})}
                        data-testid="surcharge-active-switch"
                      />
                      <Label>Aktiv</Label>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <Button
                      onClick={editingSurcharge ? handleUpdateSurcharge : handleCreateSurcharge}
                      disabled={!surchargeForm.name}
                      className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                      data-testid="save-surcharge-btn"
                    >
                      <Save className="w-4 h-4 mr-2" />
                      {editingSurcharge ? 'Aktualisieren' : 'Erstellen'}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={cancelSurchargeEdit}
                      className="rounded-sm"
                    >
                      Abbrechen
                    </Button>
                  </div>
                </div>
              )}

              {/* Surcharges List */}
              {surcharges.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <Zap className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Keine wählbaren Aufschläge vorhanden.</p>
                  <p className="text-sm">Erstellen Sie Aufschläge, die Kunden im Campaign Builder auswählen können.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {surcharges.map((surcharge) => (
                    <div 
                      key={surcharge.id}
                      className={`p-4 border rounded-sm ${surcharge.active ? 'border-[#E5E7EB]' : 'border-[#E5E7EB] bg-[#F9FAFB] opacity-60'}`}
                      data-testid={`surcharge-item-${surcharge.id}`}
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold">{surcharge.name}</h3>
                            {!surcharge.active && (
                              <span className="text-xs bg-[#E5E7EB] px-2 py-0.5 rounded">Inaktiv</span>
                            )}
                          </div>
                          {surcharge.description && (
                            <p className="text-sm text-[#5E6470] mt-1">{surcharge.description}</p>
                          )}
                          <div className="mt-2 flex items-center gap-4 text-sm">
                            <span className="font-medium text-[#DF0000]">
                              {surcharge.type === 'percentage' 
                                ? `+${surcharge.value}%` 
                                : `+€${surcharge.value.toFixed(2)}`}
                            </span>
                            <span className="text-[#5E6470]">
                              {surcharge.type === 'percentage' 
                                ? 'auf CPM' 
                                : surcharge.type === 'flat' 
                                  ? 'auf Gesamtpreis' 
                                  : 'pro 1000 Imp. (CPM)'}
                            </span>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => startEditSurcharge(surcharge)}
                            className="h-8 w-8 p-0"
                            data-testid={`edit-surcharge-${surcharge.id}`}
                          >
                            <Edit2 className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteSurcharge(surcharge.id)}
                            className="h-8 w-8 p-0 text-red-500 hover:text-red-700"
                            data-testid={`delete-surcharge-${surcharge.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Info Box */}
              <div className="mt-6 p-4 bg-[#FEF3C7] rounded-sm border border-[#F59E0B]/30">
                <p className="font-medium text-[#92400E] mb-2">Wie funktionieren wählbare Aufschläge?</p>
                <ul className="text-sm text-[#92400E] space-y-1">
                  <li>• Aufschläge erscheinen im Campaign Builder bei der Line Item Erstellung</li>
                  <li>• <strong>Fest (€):</strong> Wird direkt zum CPM addiert (z.B. CPM €10 + €2 = €12)</li>
                  <li>• <strong>Prozentual (%):</strong> Wird auf den aktuellen CPM berechnet (z.B. €10 + 15% = €11.50)</li>
                  <li>• Mehrere Aufschläge können kombiniert werden</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Networks Tab */}
        <TabsContent value="networks">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
                    <Network className="w-5 h-5" />
                    Netz-Verwaltung
                  </CardTitle>
                  <p className="text-sm text-[#5E6470] mt-1">
                    Verwalten Sie Netze (Sub Nets) und ordnen Sie Stores per CSV zu
                  </p>
                </div>
                <Button 
                  onClick={() => setShowNetworkForm(true)}
                  className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Neues Netz
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* New Network Form */}
              {showNetworkForm && (
                <div className="p-4 border border-[#E5E7EB] rounded-sm bg-[#F9FAFB] space-y-4">
                  <h4 className="font-medium">Neues Netz erstellen</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label>Netzname *</Label>
                      <Input
                        value={networkForm.name}
                        onChange={(e) => setNetworkForm({ ...networkForm, name: e.target.value })}
                        placeholder="z.B. TV Department"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Beschreibung</Label>
                      <Input
                        value={networkForm.description}
                        onChange={(e) => setNetworkForm({ ...networkForm, description: e.target.value })}
                        placeholder="Optional"
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={handleCreateNetwork} className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm">
                      <Save className="w-4 h-4 mr-2" />
                      Erstellen
                    </Button>
                    <Button variant="outline" onClick={() => setShowNetworkForm(false)} className="rounded-sm">
                      Abbrechen
                    </Button>
                  </div>
                </div>
              )}

              {/* CSV Upload for Network Assignment */}
              <div className="p-4 border border-[#E5E7EB] rounded-sm bg-white">
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <FileUp className="w-4 h-4" />
                  Stores per CSV zuordnen
                </h4>
                <p className="text-sm text-[#5E6470] mb-4">
                  Laden Sie eine CSV-Datei mit Store-IDs hoch (MMS-Format wie z.B. MMS-SP-004828-G20) 
                  und ordnen Sie diese einem Netz zu.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  <div>
                    <Label>CSV-Datei</Label>
                    <Input
                      type="file"
                      accept=".csv"
                      ref={networkFileInputRef}
                      onChange={(e) => setNetworkCsvFile(e.target.files[0])}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Ziel-Netz</Label>
                    <Select value={selectedNetworkForAssign} onValueChange={setSelectedNetworkForAssign}>
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Netz auswählen" />
                      </SelectTrigger>
                      <SelectContent>
                        {networks.map((network) => (
                          <SelectItem key={network.name} value={network.name}>
                            {network.name} ({network.store_count} Stores)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button 
                    onClick={handleNetworkCsvUpload}
                    disabled={!networkCsvFile || !selectedNetworkForAssign || networkAssigning}
                    className="bg-[#10B981] hover:bg-[#059669] text-white rounded-sm"
                  >
                    {networkAssigning ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Zuordnen...</>
                    ) : (
                      <><Upload className="w-4 h-4 mr-2" /> Zuordnen</>
                    )}
                  </Button>
                </div>
              </div>

              {/* Network List */}
              <div>
                <h4 className="font-medium mb-3">Vorhandene Netze</h4>
                {networks.length === 0 ? (
                  <p className="text-sm text-[#5E6470]">Keine Netze vorhanden. Erstellen Sie ein neues Netz oder importieren Sie Stores.</p>
                ) : (
                  <div className="space-y-2">
                    {networks.map((network) => (
                      <div 
                        key={network.name} 
                        className="flex items-center justify-between p-3 border border-[#E5E7EB] rounded-sm bg-white hover:bg-[#F9FAFB]"
                      >
                        {editingNetwork && editingNetwork.name === network.name ? (
                          // Edit mode
                          <div className="flex-1 flex items-center gap-3">
                            <div className="w-10 h-10 bg-[#F59E0B]/10 rounded-sm flex items-center justify-center">
                              <Edit2 className="w-5 h-5 text-[#F59E0B]" />
                            </div>
                            <div className="flex-1 space-y-2">
                              <Input
                                value={editNetworkForm.new_name}
                                onChange={(e) => setEditNetworkForm(prev => ({ ...prev, new_name: e.target.value }))}
                                placeholder="Neuer Netzname"
                                className="rounded-sm"
                                autoFocus
                                data-testid="edit-network-name-input"
                              />
                              <Input
                                value={editNetworkForm.description}
                                onChange={(e) => setEditNetworkForm(prev => ({ ...prev, description: e.target.value }))}
                                placeholder="Beschreibung (optional)"
                                className="rounded-sm text-sm"
                              />
                            </div>
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                className="bg-[#10B981] hover:bg-[#059669] text-white rounded-sm"
                                onClick={handleSaveNetworkEdit}
                                data-testid="save-network-edit-btn"
                              >
                                <Save className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditingNetwork(null);
                                  setEditNetworkForm({ new_name: '', description: '' });
                                }}
                              >
                                Abbrechen
                              </Button>
                            </div>
                          </div>
                        ) : (
                          // View mode
                          <>
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-[#F59E0B]/10 rounded-sm flex items-center justify-center">
                                <Network className="w-5 h-5 text-[#F59E0B]" />
                              </div>
                              <div>
                                <p className="font-medium">{network.name}</p>
                                <p className="text-sm text-[#5E6470]">
                                  {network.store_count} Stores
                                  {network.description && ` • ${network.description}`}
                                </p>
                              </div>
                            </div>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-[#0055FF] hover:bg-[#0055FF]/10"
                                onClick={() => handleEditNetwork(network)}
                                data-testid={`edit-network-${network.name.replace(/\s+/g, '-').toLowerCase()}`}
                              >
                                <Edit2 className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-[#EF4444] hover:bg-[#EF4444]/10"
                                onClick={() => handleDeleteNetwork(network.name)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Currencies Tab */}
        <TabsContent value="currencies">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
                    <Coins className="w-5 h-5" />
                    {t('currency.title')}
                  </CardTitle>
                  <p className="text-sm text-[#5E6470]">
                    {t('currency.subtitle')}
                  </p>
                </div>
                <Button
                  onClick={() => {
                    setCurrencyForm({
                      currency_code: '',
                      currency_name: '',
                      symbol: '',
                      exchange_rate_to_eur: 1.0,
                      base_cpm_10s: 10.0
                    });
                    setShowCurrencyForm(true);
                  }}
                  className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                  data-testid="add-currency-btn"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  {t('currency.addCurrency')}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {/* Quick Add Buttons */}
              <div className="mb-6">
                <Label className="text-xs text-[#5E6470]">{t('currency.quickAdd')}</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {[
                    { code: 'CHF', name: 'Schweizer Franken', symbol: 'CHF', rate: 0.93 },
                    { code: 'GBP', name: 'British Pound', symbol: '£', rate: 0.86 },
                    { code: 'PLN', name: 'Polish Zloty', symbol: 'zł', rate: 4.32 },
                    { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft', rate: 395.0 },
                    { code: 'TRY', name: 'Turkish Lira', symbol: '₺', rate: 34.5 },
                    { code: 'USD', name: 'US Dollar', symbol: '$', rate: 1.08 },
                  ].filter(c => !currencies.find(cur => cur.currency_code === c.code)).map(c => (
                    <Button
                      key={c.code}
                      variant="outline"
                      size="sm"
                      onClick={() => quickAddCurrency(c.code, c.name, c.symbol, c.rate)}
                      className="rounded-sm"
                    >
                      + {c.code}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Currency Form */}
              {showCurrencyForm && (
                <div className="mb-6 p-4 border border-[#E5E7EB] rounded-sm bg-[#F9FAFB]">
                  <h3 className="font-semibold mb-4">{t('currency.addCurrency')}</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <Label>{t('currency.code')} *</Label>
                      <Input
                        value={currencyForm.currency_code}
                        onChange={(e) => setCurrencyForm({...currencyForm, currency_code: e.target.value.toUpperCase()})}
                        placeholder="z.B. CHF"
                        maxLength={3}
                        className="mt-1"
                        data-testid="currency-code-input"
                      />
                    </div>
                    <div>
                      <Label>{t('currency.name')} *</Label>
                      <Input
                        value={currencyForm.currency_name}
                        onChange={(e) => setCurrencyForm({...currencyForm, currency_name: e.target.value})}
                        placeholder="z.B. Schweizer Franken"
                        className="mt-1"
                        data-testid="currency-name-input"
                      />
                    </div>
                    <div>
                      <Label>{t('currency.symbol')}</Label>
                      <Input
                        value={currencyForm.symbol}
                        onChange={(e) => setCurrencyForm({...currencyForm, symbol: e.target.value})}
                        placeholder="z.B. CHF oder Fr."
                        className="mt-1"
                        data-testid="currency-symbol-input"
                      />
                    </div>
                    <div>
                      <Label>{t('currency.exchangeRate')}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={currencyForm.exchange_rate_to_eur}
                        onChange={(e) => setCurrencyForm({...currencyForm, exchange_rate_to_eur: parseFloat(e.target.value) || 1})}
                        className="mt-1"
                        data-testid="currency-rate-input"
                      />
                    </div>
                    <div>
                      <Label>Basis CPM (10s)</Label>
                      <Input
                        type="number"
                        step="0.5"
                        value={currencyForm.base_cpm_10s}
                        onChange={(e) => setCurrencyForm({...currencyForm, base_cpm_10s: parseFloat(e.target.value) || 10})}
                        className="mt-1"
                        data-testid="currency-cpm-input"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <Button
                      onClick={handleCreateCurrency}
                      disabled={!currencyForm.currency_code || !currencyForm.currency_name}
                      className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                      data-testid="save-currency-btn"
                    >
                      <Save className="w-4 h-4 mr-2" />
                      {t('common.create')}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setShowCurrencyForm(false)}
                      className="rounded-sm"
                    >
                      {t('common.cancel')}
                    </Button>
                  </div>
                </div>
              )}

              {/* Default Currency Info */}
              <div className="mb-4 p-3 bg-[#F0FDF4] border border-[#22C55E]/30 rounded-sm">
                <p className="text-sm text-[#166534]">
                  <strong>{t('currency.defaultCurrency')}:</strong> EUR (€) - Alle CPM-Werte basieren auf Euro
                </p>
              </div>

              {/* Currencies List */}
              {currencies.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <Coins className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Keine Fremdwährungen angelegt.</p>
                  <p className="text-sm">EUR ist die Standardwährung.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E7EB]">
                        <th className="text-left py-3 px-2 font-semibold text-[#5E6470]">{t('currency.code')}</th>
                        <th className="text-left py-3 px-2 font-semibold text-[#5E6470]">{t('currency.name')}</th>
                        <th className="text-left py-3 px-2 font-semibold text-[#5E6470]">{t('currency.symbol')}</th>
                        <th className="text-right py-3 px-2 font-semibold text-[#5E6470]">{t('currency.exchangeRate')}</th>
                        <th className="text-right py-3 px-2 font-semibold text-[#5E6470]">Basis CPM</th>
                        <th className="text-right py-3 px-2 font-semibold text-[#5E6470]">{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currencies.map((currency) => (
                        <tr key={currency.currency_code} className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
                          <td className="py-3 px-2 font-mono font-semibold">{currency.currency_code}</td>
                          <td className="py-3 px-2">{currency.currency_name}</td>
                          <td className="py-3 px-2">{currency.symbol || currency.currency_code}</td>
                          <td className="py-3 px-2 text-right">{currency.exchange_rate_to_eur?.toFixed(2) || '1.00'}</td>
                          <td className="py-3 px-2 text-right font-semibold text-[#DF0000]">
                            {currency.symbol || currency.currency_code} {currency.base_cpm_10s?.toFixed(2) || '10.00'}
                          </td>
                          <td className="py-3 px-2 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteCurrency(currency.currency_code)}
                              className="h-8 w-8 p-0 text-red-500 hover:text-red-700"
                              data-testid={`delete-currency-${currency.currency_code}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* User Management Tab */}
        <TabsContent value="users">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
                <Users className="w-5 h-5" />
                {t('admin.userManagement', 'Benutzerverwaltung')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {users.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <Users className="w-12 h-12 mx-auto mb-4 opacity-30" />
                  <p>{t('admin.noUsersFound', 'Keine Benutzer gefunden')}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  {/* Role Legend */}
                  <div className="mb-4 p-3 bg-[#F9FAFB] rounded-sm border border-[#E5E7EB]">
                    <p className="text-xs font-semibold text-[#5E6470] mb-2">{t('admin.rolesOverview', 'Rollen-Übersicht')}:</p>
                    <div className="flex flex-wrap gap-4 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#E5E7EB] text-[#5E6470]">{t('users.roles.read', 'Nur Lesen')}</span>
                        <span className="text-[#5E6470]">= {t('users.roleDescription.read', 'Kann Daten ansehen, aber nichts bearbeiten')}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#0055FF] text-white">{t('users.roles.readwrite', 'Lesen & Schreiben')}</span>
                        <span className="text-[#5E6470]">= {t('users.roleDescription.readwrite', 'Kann Kampagnen erstellen und bearbeiten')}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#DF0000] text-white">{t('users.roles.admin', 'Admin')}</span>
                        <span className="text-[#5E6470]">= {t('users.roleDescription.admin', 'Voller Zugriff inkl. Admin-Bereich')}</span>
                      </div>
                    </div>
                  </div>
                  
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E7EB]">
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-wider text-[#5E6470] font-semibold">{t('users.name', 'Name')}</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-wider text-[#5E6470] font-semibold">{t('users.email', 'E-Mail')}</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-wider text-[#5E6470] font-semibold">{t('users.role', 'Rolle')}</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-wider text-[#5E6470] font-semibold">{t('users.createdAt', 'Erstellt')}</th>
                        <th className="text-right py-3 px-4 text-[10px] uppercase tracking-wider text-[#5E6470] font-semibold">{t('common.actions', 'Aktionen')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr key={user.id} className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
                          <td className="py-3 px-4 font-medium text-[#0A0A0A]">{user.name || '-'}</td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2 text-[#5E6470]">
                              <Mail className="w-4 h-4" />
                              {user.email}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <Select
                              value={user.role || 'read'}
                              onValueChange={(newRole) => handleUpdateUserRole(user.id, newRole)}
                            >
                              <SelectTrigger className="w-[160px] h-8 text-xs" data-testid={`role-select-${user.id}`}>
                                <div className="flex items-center gap-2">
                                  <Shield className="w-3.5 h-3.5" />
                                  <SelectValue />
                                </div>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="read">
                                  <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-[#5E6470]"></span>
                                    Nur Lesen
                                  </div>
                                </SelectItem>
                                <SelectItem value="readwrite">
                                  <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-[#0055FF]"></span>
                                    Lesen & Schreiben
                                  </div>
                                </SelectItem>
                                <SelectItem value="admin">
                                  <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-[#DF0000]"></span>
                                    Admin
                                  </div>
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="py-3 px-4 text-[#5E6470]">
                            {user.created_at ? new Date(user.created_at).toLocaleDateString('de-DE') : '-'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => handleDeleteUser(user.id, user.name || user.email)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              data-testid={`delete-user-${user.id}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* System Settings Tab */}
        <TabsContent value="settings">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
                <Settings className="w-5 h-5" />
                {t('admin.systemSettings', 'Systemeinstellungen')}
              </CardTitle>
              <p className="text-sm text-[#5E6470]">
                {t('admin.globalSettings', 'Globale Einstellungen für das DOOH Planungstool')}
              </p>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {/* Impression Reduction Setting */}
                <div className="p-4 border border-[#E5E7EB] rounded-sm">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-[#0A0A0A]">{t('admin.contactReduction', 'Kontaktreduktion')}</h3>
                      <p className="text-sm text-[#5E6470] mt-1">
                        {t('admin.contactReductionDesc', 'Prozentuale Reduktion der berechneten Kontakte (Impressions). Diese Anpassung wird automatisch auf alle Berechnungen angewendet.')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={systemSettings.impression_reduction_percent}
                        onChange={(e) => setSystemSettings({
                          ...systemSettings,
                          impression_reduction_percent: parseFloat(e.target.value) || 0
                        })}
                        className="w-24 border-[#E5E7EB] rounded-sm"
                        data-testid="impression-reduction-input"
                      />
                      <span className="text-[#5E6470]">%</span>
                    </div>
                    <Button
                      onClick={async () => {
                        try {
                          const userToken = localStorage.getItem('mms_token');
                          await updateSystemSettings({
                            impression_reduction_percent: systemSettings.impression_reduction_percent
                          }, userToken);
                          toast.success('Einstellung gespeichert');
                        } catch (error) {
                          toast.error('Fehler beim Speichern');
                        }
                      }}
                      className="bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm"
                      data-testid="save-impression-reduction"
                    >
                      <Save className="w-4 h-4 mr-2" />
                      Speichern
                    </Button>
                  </div>
                  <p className="text-xs text-[#5E6470] mt-2">
                    Aktuell: Bei {systemSettings.impression_reduction_percent}% Reduktion werden die Kontakte mit dem Faktor {(1 - systemSettings.impression_reduction_percent / 100).toFixed(3)} multipliziert.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AdminPage;
