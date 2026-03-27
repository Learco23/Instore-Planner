import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { 
  getCountries, 
  createCountry,
  deleteCountry,
  getCPMSettings,
  createCPMSettings,
  getSurcharges,
  createSurcharge,
  updateSurcharge,
  deleteSurcharge,
  getSeasonRules,
  createSeasonRule,
  deleteSeasonRule,
  getLoopSettings,
  createLoopSettings,
  getCurrencySettings,
  createCurrencySettings,
  updateCurrencySettings,
  deleteCurrencySettings
} from '../services/api';
import { toast } from 'sonner';
import { 
  Globe2, 
  DollarSign, 
  Percent, 
  Calendar, 
  Clock,
  Plus,
  Trash2,
  Edit2,
  Settings,
  Save,
  Coins
} from 'lucide-react';

const AdminPage = () => {
  const [countries, setCountries] = useState([]);
  const [cpmSettings, setCpmSettings] = useState([]);
  const [surcharges, setSurcharges] = useState([]);
  const [seasonRules, setSeasonRules] = useState([]);
  const [loopSettings, setLoopSettings] = useState([]);
  const [currencySettings, setCurrencySettings] = useState([]);
  const [loading, setLoading] = useState(true);

  // Dialog states
  const [showCountryDialog, setShowCountryDialog] = useState(false);
  const [showSurchargeDialog, setShowSurchargeDialog] = useState(false);
  const [showSeasonDialog, setShowSeasonDialog] = useState(false);
  const [showCurrencyDialog, setShowCurrencyDialog] = useState(false);
  
  // Form states
  const [countryForm, setCountryForm] = useState({ name: '', code: '', currency: 'EUR' });
  const [surchargeForm, setSurchargeForm] = useState({
    country_id: '',
    name: '',
    type: 'fixed_cpm',
    value: 0,
    condition_type: 'time',
    active: true
  });
  const [seasonForm, setSeasonForm] = useState({
    country_id: '',
    name: '',
    start_month: 1,
    end_month: 12,
    multiplier: 1.0
  });
  const [currencyForm, setCurrencyForm] = useState({
    currency_code: '',
    currency_name: '',
    symbol: '',
    exchange_rate_to_eur: 1.0,
    base_cpm_10s: 23.0
  });
  const [editingSurcharge, setEditingSurcharge] = useState(null);
  const [editingCurrency, setEditingCurrency] = useState(null);

  useEffect(() => {
    fetchAllData();
  }, []);

  const fetchAllData = async () => {
    try {
      const [countriesRes, cpmRes, surchargesRes, seasonRes, loopRes, currencyRes] = await Promise.all([
        getCountries(),
        getCPMSettings(),
        getSurcharges(),
        getSeasonRules(),
        getLoopSettings(),
        getCurrencySettings()
      ]);
      setCountries(countriesRes.data);
      setCpmSettings(cpmRes.data);
      setSurcharges(surchargesRes.data);
      setSeasonRules(seasonRes.data);
      setLoopSettings(loopRes.data);
      setCurrencySettings(currencyRes.data);
    } catch (error) {
      toast.error('Admin-Daten konnten nicht geladen werden');
    } finally {
      setLoading(false);
    }
  };

  // Country handlers
  const handleCreateCountry = async () => {
    if (!countryForm.name || !countryForm.code) {
      toast.error('Name and code are required');
      return;
    }
    try {
      const response = await createCountry(countryForm);
      setCountries([...countries, response.data]);
      setShowCountryDialog(false);
      setCountryForm({ name: '', code: '', currency: 'EUR' });
      toast.success('Country created');
    } catch (error) {
      toast.error('Failed to create country');
    }
  };

  const handleDeleteCountry = async (id) => {
    if (!window.confirm('Delete this country and all related settings?')) return;
    try {
      await deleteCountry(id);
      setCountries(countries.filter(c => c.id !== id));
      toast.success('Country deleted');
    } catch (error) {
      toast.error('Failed to delete country');
    }
  };

  // CPM handlers - now supports EUR + local currency
  const handleSaveCPM = async (countryId, cpmEur, cpmLocal, localCurrency) => {
    try {
      const response = await createCPMSettings({ 
        country_id: countryId, 
        base_cpm_10s_eur: parseFloat(cpmEur),
        base_cpm_10s_local: parseFloat(cpmLocal),
        local_currency: localCurrency
      });
      const existing = cpmSettings.find(c => c.country_id === countryId);
      if (existing) {
        setCpmSettings(cpmSettings.map(c => c.country_id === countryId ? response.data : c));
      } else {
        setCpmSettings([...cpmSettings, response.data]);
      }
      toast.success('CPM-Einstellungen gespeichert');
    } catch (error) {
      toast.error('Speichern fehlgeschlagen');
    }
  };

  // Loop settings handlers
  const handleSaveLoopSettings = async (countryId, loopLength, adShare) => {
    try {
      const response = await createLoopSettings({
        country_id: countryId,
        loop_length_seconds: parseInt(loopLength),
        ad_share_percentage: parseFloat(adShare)
      });
      const existing = loopSettings.find(l => l.country_id === countryId);
      if (existing) {
        setLoopSettings(loopSettings.map(l => l.country_id === countryId ? response.data : l));
      } else {
        setLoopSettings([...loopSettings, response.data]);
      }
      toast.success('Loop settings saved');
    } catch (error) {
      toast.error('Failed to save loop settings');
    }
  };

  // Surcharge handlers
  const handleCreateSurcharge = async () => {
    if (!surchargeForm.country_id || !surchargeForm.name) {
      toast.error('Country and name are required');
      return;
    }
    try {
      if (editingSurcharge) {
        const response = await updateSurcharge(editingSurcharge.id, surchargeForm);
        setSurcharges(surcharges.map(s => s.id === editingSurcharge.id ? response.data : s));
        toast.success('Surcharge updated');
      } else {
        const response = await createSurcharge(surchargeForm);
        setSurcharges([...surcharges, response.data]);
        toast.success('Surcharge created');
      }
      setShowSurchargeDialog(false);
      resetSurchargeForm();
    } catch (error) {
      toast.error('Failed to save surcharge');
    }
  };

  const handleDeleteSurcharge = async (id) => {
    if (!window.confirm('Delete this surcharge?')) return;
    try {
      await deleteSurcharge(id);
      setSurcharges(surcharges.filter(s => s.id !== id));
      toast.success('Surcharge deleted');
    } catch (error) {
      toast.error('Failed to delete surcharge');
    }
  };

  const resetSurchargeForm = () => {
    setEditingSurcharge(null);
    setSurchargeForm({
      country_id: '',
      name: '',
      type: 'fixed_cpm',
      value: 0,
      condition_type: 'time',
      active: true
    });
  };

  // Season rule handlers
  const handleCreateSeasonRule = async () => {
    if (!seasonForm.country_id || !seasonForm.name) {
      toast.error('Country and name are required');
      return;
    }
    try {
      const response = await createSeasonRule(seasonForm);
      setSeasonRules([...seasonRules, response.data]);
      setShowSeasonDialog(false);
      setSeasonForm({ country_id: '', name: '', start_month: 1, end_month: 12, multiplier: 1.0 });
      toast.success('Season rule created');
    } catch (error) {
      toast.error('Failed to create season rule');
    }
  };

  const handleDeleteSeasonRule = async (id) => {
    if (!window.confirm('Delete this season rule?')) return;
    try {
      await deleteSeasonRule(id);
      setSeasonRules(seasonRules.filter(r => r.id !== id));
      toast.success('Season rule deleted');
    } catch (error) {
      toast.error('Failed to delete season rule');
    }
  };

  const getCountryName = (id) => countries.find(c => c.id === id)?.name || 'Unknown';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Currency handlers
  const handleSaveCurrency = async () => {
    if (!currencyForm.currency_code || !currencyForm.currency_name) {
      toast.error('Währungscode und Name erforderlich');
      return;
    }
    try {
      if (editingCurrency) {
        await updateCurrencySettings(editingCurrency, currencyForm);
        setCurrencySettings(currencySettings.map(c => 
          c.currency_code === editingCurrency ? { ...c, ...currencyForm } : c
        ));
        toast.success('Währung aktualisiert');
      } else {
        const response = await createCurrencySettings(currencyForm);
        setCurrencySettings([...currencySettings, response.data]);
        toast.success('Währung erstellt');
      }
      setShowCurrencyDialog(false);
      setEditingCurrency(null);
      setCurrencyForm({ currency_code: '', currency_name: '', symbol: '', exchange_rate_to_eur: 1.0, base_cpm_10s: 23.0 });
    } catch (error) {
      toast.error('Speichern fehlgeschlagen');
    }
  };

  const handleEditCurrency = (currency) => {
    setEditingCurrency(currency.currency_code);
    setCurrencyForm({
      currency_code: currency.currency_code,
      currency_name: currency.currency_name,
      symbol: currency.symbol,
      exchange_rate_to_eur: currency.exchange_rate_to_eur,
      base_cpm_10s: currency.base_cpm_10s
    });
    setShowCurrencyDialog(true);
  };

  const handleDeleteCurrency = async (code) => {
    if (code === 'EUR') {
      toast.error('EUR kann nicht gelöscht werden');
      return;
    }
    if (!window.confirm('Währung löschen?')) return;
    try {
      await deleteCurrencySettings(code);
      setCurrencySettings(currencySettings.filter(c => c.currency_code !== code));
      toast.success('Währung gelöscht');
    } catch (error) {
      toast.error('Löschen fehlgeschlagen');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000]"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="admin-page">
      {/* Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          Admin Panel
        </h1>
        <p className="text-sm text-[#5E6470] mt-1">Manage pricing, countries, and system settings</p>
      </div>

      <Tabs defaultValue="countries" className="space-y-6">
        <TabsList className="bg-white border border-[#E5E7EB] rounded-sm p-1 flex-wrap">
          <TabsTrigger value="countries" className="rounded-sm data-[state=active]:bg-[#DF0000] data-[state=active]:text-white">
            <Globe2 className="w-4 h-4 mr-2" />
            Länder
          </TabsTrigger>
          <TabsTrigger value="currencies" className="rounded-sm data-[state=active]:bg-[#DF0000] data-[state=active]:text-white">
            <Coins className="w-4 h-4 mr-2" />
            Währungen & CPM
          </TabsTrigger>
          <TabsTrigger value="pricing" className="rounded-sm data-[state=active]:bg-[#DF0000] data-[state=active]:text-white">
            <DollarSign className="w-4 h-4 mr-2" />
            CPM pro Land
          </TabsTrigger>
          <TabsTrigger value="surcharges" className="rounded-sm data-[state=active]:bg-[#DF0000] data-[state=active]:text-white">
            <Percent className="w-4 h-4 mr-2" />
            Zuschläge
          </TabsTrigger>
          <TabsTrigger value="seasons" className="rounded-sm data-[state=active]:bg-[#DF0000] data-[state=active]:text-white">
            <Calendar className="w-4 h-4 mr-2" />
            Saisonalität
          </TabsTrigger>
          <TabsTrigger value="loop" className="rounded-sm data-[state=active]:bg-[#DF0000] data-[state=active]:text-white">
            <Clock className="w-4 h-4 mr-2" />
            Loop-Einstellungen
          </TabsTrigger>
        </TabsList>

        {/* Currencies Tab - NEW */}
        <TabsContent value="currencies">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <div>
                <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
                  Währungen & CPM-Einstellungen
                </CardTitle>
                <p className="text-sm text-[#5E6470] mt-1">Fixe CPM-Werte pro Währung festlegen</p>
              </div>
              <Button 
                onClick={() => { 
                  setEditingCurrency(null);
                  setCurrencyForm({ currency_code: '', currency_name: '', symbol: '', exchange_rate_to_eur: 1.0, base_cpm_10s: 23.0 });
                  setShowCurrencyDialog(true);
                }}
                className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                data-testid="add-currency-btn"
              >
                <Plus className="w-4 h-4 mr-2" />
                Währung hinzufügen
              </Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                      <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Code</th>
                      <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Währung</th>
                      <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Symbol</th>
                      <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Wechselkurs (zu EUR)</th>
                      <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">CPM (10s)</th>
                      <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Aktionen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currencySettings.map((currency) => (
                      <tr key={currency.currency_code} className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
                        <td className="py-3 px-4 font-medium">{currency.currency_code}</td>
                        <td className="py-3 px-4">{currency.currency_name}</td>
                        <td className="py-3 px-4 text-lg">{currency.symbol}</td>
                        <td className="py-3 px-4">
                          {currency.currency_code === 'EUR' ? '1.00 (Base)' : currency.exchange_rate_to_eur?.toFixed(4)}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#DF0000]">
                          {currency.symbol}{currency.base_cpm_10s?.toFixed(2)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 rounded-sm hover:bg-[#F9FAFB]"
                              onClick={() => handleEditCurrency(currency)}
                            >
                              <Edit2 className="w-4 h-4 text-[#5E6470]" />
                            </Button>
                            {currency.currency_code !== 'EUR' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 rounded-sm hover:bg-[#EF4444]/10"
                                onClick={() => handleDeleteCurrency(currency.currency_code)}
                              >
                                <Trash2 className="w-4 h-4 text-[#EF4444]" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              {/* Quick Add Common Currencies */}
              <div className="mt-6 p-4 bg-[#F9FAFB] rounded-sm">
                <p className="text-sm font-medium mb-3">Schnell hinzufügen:</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { code: 'TRY', name: 'Türkische Lira', symbol: '₺', rate: 35.0, cpm: 800.0 },
                    { code: 'CHF', name: 'Schweizer Franken', symbol: 'CHF', rate: 0.94, cpm: 25.0 },
                    { code: 'PLN', name: 'Polnischer Zloty', symbol: 'zł', rate: 4.3, cpm: 95.0 },
                    { code: 'HUF', name: 'Ungarischer Forint', symbol: 'Ft', rate: 395.0, cpm: 9000.0 },
                    { code: 'GBP', name: 'Britisches Pfund', symbol: '£', rate: 0.86, cpm: 20.0 }
                  ].filter(c => !currencySettings.find(cs => cs.currency_code === c.code)).map((preset) => (
                    <Button
                      key={preset.code}
                      variant="outline"
                      size="sm"
                      className="rounded-sm"
                      onClick={async () => {
                        try {
                          const response = await createCurrencySettings({
                            currency_code: preset.code,
                            currency_name: preset.name,
                            symbol: preset.symbol,
                            exchange_rate_to_eur: preset.rate,
                            base_cpm_10s: preset.cpm
                          });
                          setCurrencySettings([...currencySettings, response.data]);
                          toast.success(`${preset.code} hinzugefügt`);
                        } catch (error) {
                          toast.error('Fehler beim Hinzufügen');
                        }
                      }}
                    >
                      + {preset.code} ({preset.symbol})
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Countries Tab */}
        <TabsContent value="countries">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Countries</CardTitle>
              <Button 
                size="sm" 
                onClick={() => setShowCountryDialog(true)}
                className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                data-testid="add-country-btn"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Country
              </Button>
            </CardHeader>
            <CardContent>
              {countries.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <Globe2 className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No countries configured</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Country</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Code</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Currency</th>
                        <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {countries.map((country) => (
                        <tr key={country.id} className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
                          <td className="py-3 px-4 font-medium">{country.name}</td>
                          <td className="py-3 px-4 text-[#5E6470]">{country.code}</td>
                          <td className="py-3 px-4 text-[#5E6470]">{country.currency}</td>
                          <td className="py-3 px-4 text-right">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="h-8 w-8 p-0 text-[#EF4444] hover:bg-[#EF4444]/10"
                              onClick={() => handleDeleteCountry(country.id)}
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

        {/* CPM per Country Tab - EUR + Local Currency */}
        <TabsContent value="pricing">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>CPM pro Land</CardTitle>
              <p className="text-sm text-[#5E6470]">Fixe CPM-Werte in EUR und Landeswährung (keine Umrechnung)</p>
            </CardHeader>
            <CardContent>
              {countries.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <p>Zuerst Länder hinzufügen, um CPM zu konfigurieren</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Land</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">CPM in EUR (10s)</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Landeswährung</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">CPM in Lokal (10s)</th>
                        <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Speichern</th>
                      </tr>
                    </thead>
                    <tbody>
                      {countries.map((country) => {
                        const settings = cpmSettings.find(c => c.country_id === country.id);
                        return (
                          <CPMRowDual 
                            key={country.id} 
                            country={country} 
                            settings={settings}
                            currencySettings={currencySettings}
                            onSave={handleSaveCPM}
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

        {/* Surcharges Tab */}
        <TabsContent value="surcharges">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <div>
                <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Surcharges</CardTitle>
                <p className="text-sm text-[#5E6470]">Configure targeting and seasonal surcharges</p>
              </div>
              <Button 
                size="sm" 
                onClick={() => { resetSurchargeForm(); setShowSurchargeDialog(true); }}
                className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                data-testid="add-surcharge-btn"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Surcharge
              </Button>
            </CardHeader>
            <CardContent>
              {surcharges.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <Percent className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No surcharges configured</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Country</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Name</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Type</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Condition</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Value</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Status</th>
                        <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {surcharges.map((surcharge) => (
                        <tr key={surcharge.id} className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
                          <td className="py-3 px-4">{getCountryName(surcharge.country_id)}</td>
                          <td className="py-3 px-4 font-medium">{surcharge.name}</td>
                          <td className="py-3 px-4 text-[#5E6470]">{surcharge.type}</td>
                          <td className="py-3 px-4 text-[#5E6470]">{surcharge.condition_type}</td>
                          <td className="py-3 px-4">
                            {surcharge.type === 'fixed_cpm' ? `€${surcharge.value}` : `${surcharge.value}%`}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`text-xs px-2 py-1 rounded-sm ${
                              surcharge.active ? 'bg-[#10B981]/10 text-[#10B981]' : 'bg-[#5E6470]/10 text-[#5E6470]'
                            }`}>
                              {surcharge.active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-8 w-8 p-0"
                                onClick={() => {
                                  setEditingSurcharge(surcharge);
                                  setSurchargeForm(surcharge);
                                  setShowSurchargeDialog(true);
                                }}
                              >
                                <Edit2 className="w-4 h-4" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-8 w-8 p-0 text-[#EF4444] hover:bg-[#EF4444]/10"
                                onClick={() => handleDeleteSurcharge(surcharge.id)}
                              >
                                <Trash2 className="w-4 h-4" />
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
        </TabsContent>

        {/* Seasonality Tab */}
        <TabsContent value="seasons">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <div>
                <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Season Rules</CardTitle>
                <p className="text-sm text-[#5E6470]">Configure seasonal pricing multipliers</p>
              </div>
              <Button 
                size="sm" 
                onClick={() => setShowSeasonDialog(true)}
                className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                data-testid="add-season-btn"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Season Rule
              </Button>
            </CardHeader>
            <CardContent>
              {seasonRules.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <Calendar className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No season rules configured</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Country</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Name</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Period</th>
                        <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Multiplier</th>
                        <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {seasonRules.map((rule) => (
                        <tr key={rule.id} className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
                          <td className="py-3 px-4">{getCountryName(rule.country_id)}</td>
                          <td className="py-3 px-4 font-medium">{rule.name}</td>
                          <td className="py-3 px-4 text-[#5E6470]">
                            {months[rule.start_month - 1]} — {months[rule.end_month - 1]}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`font-medium ${rule.multiplier > 1 ? 'text-[#DF0000]' : 'text-[#10B981]'}`}>
                              {rule.multiplier}x
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="h-8 w-8 p-0 text-[#EF4444] hover:bg-[#EF4444]/10"
                              onClick={() => handleDeleteSeasonRule(rule.id)}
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

        {/* Loop Settings Tab */}
        <TabsContent value="loop">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>Loop Settings</CardTitle>
              <p className="text-sm text-[#5E6470]">Configure loop length and ad share percentage per country</p>
            </CardHeader>
            <CardContent>
              {countries.length === 0 ? (
                <div className="text-center py-8 text-[#5E6470]">
                  <p>Add countries first to configure loop settings</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {countries.map((country) => {
                    const settings = loopSettings.find(l => l.country_id === country.id);
                    return (
                      <LoopSettingsRow 
                        key={country.id}
                        country={country}
                        currentSettings={settings}
                        onSave={(loopLength, adShare) => handleSaveLoopSettings(country.id, loopLength, adShare)}
                      />
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Add Country Dialog */}
      <Dialog open={showCountryDialog} onOpenChange={setShowCountryDialog}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: 'Manrope' }}>Add Country</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Country Name *</Label>
              <Input
                value={countryForm.name}
                onChange={(e) => setCountryForm({ ...countryForm, name: e.target.value })}
                placeholder="Germany"
                className="rounded-sm"
                data-testid="country-name-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Code *</Label>
                <Input
                  value={countryForm.code}
                  onChange={(e) => setCountryForm({ ...countryForm, code: e.target.value.toUpperCase() })}
                  placeholder="DE"
                  maxLength={2}
                  className="rounded-sm"
                  data-testid="country-code-input"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Currency</Label>
                <Select value={countryForm.currency} onValueChange={(v) => setCountryForm({ ...countryForm, currency: v })}>
                  <SelectTrigger className="rounded-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="CHF">CHF (Fr.)</SelectItem>
                    <SelectItem value="TRY">TRY (₺)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="GBP">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowCountryDialog(false)} className="rounded-sm">Cancel</Button>
              <Button onClick={handleCreateCountry} className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm" data-testid="save-country-btn">
                Add Country
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Surcharge Dialog */}
      <Dialog open={showSurchargeDialog} onOpenChange={setShowSurchargeDialog}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: 'Manrope' }}>
              {editingSurcharge ? 'Edit Surcharge' : 'Add Surcharge'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Country *</Label>
              <Select value={surchargeForm.country_id} onValueChange={(v) => setSurchargeForm({ ...surchargeForm, country_id: v })}>
                <SelectTrigger className="rounded-sm" data-testid="surcharge-country-select">
                  <SelectValue placeholder="Select country" />
                </SelectTrigger>
                <SelectContent>
                  {countries.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Name *</Label>
              <Input
                value={surchargeForm.name}
                onChange={(e) => setSurchargeForm({ ...surchargeForm, name: e.target.value })}
                placeholder="Time Targeting Surcharge"
                className="rounded-sm"
                data-testid="surcharge-name-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Type</Label>
                <Select value={surchargeForm.type} onValueChange={(v) => setSurchargeForm({ ...surchargeForm, type: v })}>
                  <SelectTrigger className="rounded-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed_cpm">Fixed CPM (€)</SelectItem>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Value</Label>
                <Input
                  type="number"
                  value={surchargeForm.value}
                  onChange={(e) => setSurchargeForm({ ...surchargeForm, value: parseFloat(e.target.value) || 0 })}
                  className="rounded-sm"
                  data-testid="surcharge-value-input"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Condition</Label>
              <Select value={surchargeForm.condition_type} onValueChange={(v) => setSurchargeForm({ ...surchargeForm, condition_type: v })}>
                <SelectTrigger className="rounded-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="time">Time Targeting</SelectItem>
                  <SelectItem value="geo">Geo Targeting</SelectItem>
                  <SelectItem value="season">Seasonal</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <Label className="text-sm">Active</Label>
              <Switch
                checked={surchargeForm.active}
                onCheckedChange={(v) => setSurchargeForm({ ...surchargeForm, active: v })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowSurchargeDialog(false)} className="rounded-sm">Cancel</Button>
              <Button onClick={handleCreateSurcharge} className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm" data-testid="save-surcharge-btn">
                {editingSurcharge ? 'Update' : 'Add'} Surcharge
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Season Rule Dialog */}
      <Dialog open={showSeasonDialog} onOpenChange={setShowSeasonDialog}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: 'Manrope' }}>Add Season Rule</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Country *</Label>
              <Select value={seasonForm.country_id} onValueChange={(v) => setSeasonForm({ ...seasonForm, country_id: v })}>
                <SelectTrigger className="rounded-sm">
                  <SelectValue placeholder="Select country" />
                </SelectTrigger>
                <SelectContent>
                  {countries.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Name *</Label>
              <Input
                value={seasonForm.name}
                onChange={(e) => setSeasonForm({ ...seasonForm, name: e.target.value })}
                placeholder="Christmas Season"
                className="rounded-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Start Month</Label>
                <Select value={seasonForm.start_month.toString()} onValueChange={(v) => setSeasonForm({ ...seasonForm, start_month: parseInt(v) })}>
                  <SelectTrigger className="rounded-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {months.map((m, i) => (
                      <SelectItem key={i} value={(i + 1).toString()}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">End Month</Label>
                <Select value={seasonForm.end_month.toString()} onValueChange={(v) => setSeasonForm({ ...seasonForm, end_month: parseInt(v) })}>
                  <SelectTrigger className="rounded-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {months.map((m, i) => (
                      <SelectItem key={i} value={(i + 1).toString()}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Multiplier</Label>
              <Input
                type="number"
                step="0.1"
                value={seasonForm.multiplier}
                onChange={(e) => setSeasonForm({ ...seasonForm, multiplier: parseFloat(e.target.value) || 1 })}
                className="rounded-sm"
              />
              <p className="text-xs text-[#5E6470]">1.0 = normal price, 1.5 = 50% increase</p>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowSeasonDialog(false)} className="rounded-sm">Cancel</Button>
              <Button onClick={handleCreateSeasonRule} className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm">
                Add Season Rule
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Currency Dialog */}
      <Dialog open={showCurrencyDialog} onOpenChange={setShowCurrencyDialog}>
        <DialogContent className="sm:max-w-[500px] bg-white">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: 'Manrope' }}>
              {editingCurrency ? 'Währung bearbeiten' : 'Neue Währung'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Währungscode *</Label>
                <Input
                  value={currencyForm.currency_code}
                  onChange={(e) => setCurrencyForm({ ...currencyForm, currency_code: e.target.value.toUpperCase() })}
                  placeholder="z.B. TRY"
                  className="rounded-sm"
                  maxLength={3}
                  disabled={editingCurrency}
                />
              </div>
              <div className="space-y-2">
                <Label>Symbol *</Label>
                <Input
                  value={currencyForm.symbol}
                  onChange={(e) => setCurrencyForm({ ...currencyForm, symbol: e.target.value })}
                  placeholder="z.B. ₺"
                  className="rounded-sm"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Währungsname *</Label>
              <Input
                value={currencyForm.currency_name}
                onChange={(e) => setCurrencyForm({ ...currencyForm, currency_name: e.target.value })}
                placeholder="z.B. Türkische Lira"
                className="rounded-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Wechselkurs zu EUR</Label>
                <Input
                  type="number"
                  step="0.0001"
                  value={currencyForm.exchange_rate_to_eur}
                  onChange={(e) => setCurrencyForm({ ...currencyForm, exchange_rate_to_eur: parseFloat(e.target.value) || 1 })}
                  className="rounded-sm"
                />
                <p className="text-xs text-[#5E6470]">Wie viele Einheiten = 1 EUR</p>
              </div>
              <div className="space-y-2">
                <Label>CPM (10 Sekunden) *</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E6470]">{currencyForm.symbol || '$'}</span>
                  <Input
                    type="number"
                    step="0.01"
                    value={currencyForm.base_cpm_10s}
                    onChange={(e) => setCurrencyForm({ ...currencyForm, base_cpm_10s: parseFloat(e.target.value) || 0 })}
                    className="rounded-sm pl-8"
                  />
                </div>
                <p className="text-xs text-[#5E6470]">Fixer CPM in dieser Währung</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowCurrencyDialog(false)} className="rounded-sm">Abbrechen</Button>
              <Button onClick={handleSaveCurrency} className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm">
                {editingCurrency ? 'Aktualisieren' : 'Hinzufügen'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// CPM Row Component
// CPM Row Component with EUR + Local Currency (NO conversion, fixed values)
const CPMRowDual = ({ country, settings, currencySettings, onSave }) => {
  const [cpmEur, setCpmEur] = useState(settings?.base_cpm_10s_eur || 23.0);
  const [cpmLocal, setCpmLocal] = useState(settings?.base_cpm_10s_local || 23.0);
  const [localCurrency, setLocalCurrency] = useState(settings?.local_currency || country.currency || 'EUR');
  const [saving, setSaving] = useState(false);

  // Get currency symbol
  const getCurrencySymbol = (code) => {
    const curr = currencySettings?.find(c => c.currency_code === code);
    if (curr) return curr.symbol;
    const symbols = { EUR: '€', TRY: '₺', CHF: 'CHF', PLN: 'zł', HUF: 'Ft', GBP: '£', USD: '$' };
    return symbols[code] || code;
  };

  const handleSave = async () => {
    setSaving(true);
    await onSave(country.id, cpmEur, cpmLocal, localCurrency);
    setSaving(false);
  };

  const isEuroCountry = localCurrency === 'EUR';

  return (
    <tr className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
      <td className="py-3 px-4">
        <p className="font-medium">{country.name}</p>
        <p className="text-xs text-[#5E6470]">{country.code}</p>
      </td>
      <td className="py-3 px-4">
        <div className="relative w-28">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E6470]">€</span>
          <Input
            type="number"
            step="0.01"
            value={cpmEur}
            onChange={(e) => setCpmEur(parseFloat(e.target.value) || 0)}
            className="pl-7 rounded-sm h-9"
          />
        </div>
      </td>
      <td className="py-3 px-4">
        <Select value={localCurrency} onValueChange={setLocalCurrency}>
          <SelectTrigger className="w-28 rounded-sm h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="EUR">EUR (€)</SelectItem>
            <SelectItem value="TRY">TRY (₺)</SelectItem>
            <SelectItem value="CHF">CHF</SelectItem>
            <SelectItem value="PLN">PLN (zł)</SelectItem>
            <SelectItem value="HUF">HUF (Ft)</SelectItem>
            <SelectItem value="GBP">GBP (£)</SelectItem>
          </SelectContent>
        </Select>
      </td>
      <td className="py-3 px-4">
        {isEuroCountry ? (
          <span className="text-sm text-[#5E6470]">= EUR</span>
        ) : (
          <div className="relative w-28">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E6470]">{getCurrencySymbol(localCurrency)}</span>
            <Input
              type="number"
              step="0.01"
              value={cpmLocal}
              onChange={(e) => setCpmLocal(parseFloat(e.target.value) || 0)}
              className="pl-8 rounded-sm h-9"
            />
          </div>
        )}
      </td>
      <td className="py-3 px-4 text-right">
        <Button 
          size="sm" 
          onClick={handleSave}
          disabled={saving}
          className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm h-9"
        >
          <Save className="w-4 h-4" />
        </Button>
      </td>
    </tr>
  );
};

const CPMRow = ({ country, currentCpm, onSave }) => {
  const [cpm, setCpm] = useState(currentCpm);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onSave(cpm);
    setSaving(false);
  };

  return (
    <div className="flex items-center gap-4 p-4 border border-[#E5E7EB] rounded-sm">
      <div className="flex-1">
        <p className="font-medium">{country.name}</p>
        <p className="text-xs text-[#5E6470]">{country.code} · {country.currency}</p>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E6470]">€</span>
          <Input
            type="number"
            step="0.01"
            value={cpm}
            onChange={(e) => setCpm(e.target.value)}
            className="w-24 pl-7 rounded-sm"
          />
        </div>
        <span className="text-xs text-[#5E6470]">/ 10s</span>
        <Button 
          size="sm" 
          onClick={handleSave}
          disabled={saving}
          className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm h-9"
        >
          <Save className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};

// Loop Settings Row Component
const LoopSettingsRow = ({ country, currentSettings, onSave }) => {
  const [loopLength, setLoopLength] = useState(currentSettings?.loop_length_seconds || 600);
  const [adShare, setAdShare] = useState(currentSettings?.ad_share_percentage || 20);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onSave(loopLength, adShare);
    setSaving(false);
  };

  return (
    <div className="flex items-center gap-4 p-4 border border-[#E5E7EB] rounded-sm">
      <div className="flex-1">
        <p className="font-medium">{country.name}</p>
        <p className="text-xs text-[#5E6470]">{country.code}</p>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <Input
            type="number"
            value={loopLength}
            onChange={(e) => setLoopLength(e.target.value)}
            className="w-20 rounded-sm"
          />
          <span className="text-xs text-[#5E6470]">sec</span>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            step="0.1"
            value={adShare}
            onChange={(e) => setAdShare(e.target.value)}
            className="w-20 rounded-sm"
          />
          <span className="text-xs text-[#5E6470]">% ads</span>
        </div>
        <Button 
          size="sm" 
          onClick={handleSave}
          disabled={saving}
          className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm h-9"
        >
          <Save className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};

export default AdminPage;
