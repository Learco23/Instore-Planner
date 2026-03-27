import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { 
  getAdminInventory, 
  updateInventory, 
  clearInventory, 
  getInventoryStats,
  adminLogin,
  getCountries,
  importStores
} from '../services/api';
import { toast } from 'sonner';
import { 
  Lock, 
  Database, 
  Edit2, 
  Trash2, 
  Upload, 
  BarChart3,
  Store,
  RefreshCw,
  Save,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

const InventoryManagementPage = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminToken, setAdminToken] = useState(localStorage.getItem('mms_admin_token') || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const [stores, setStores] = useState([]);
  const [countries, setCountries] = useState([]);
  const [stats, setStats] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filterCountry, setFilterCountry] = useState('all');

  const [editingStore, setEditingStore] = useState(null);
  const [showEditDialog, setShowEditDialog] = useState(false);

  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (adminToken) {
      verifyToken();
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
    }
  }, [isAuthenticated, page, filterCountry]);

  const verifyToken = async () => {
    try {
      await getInventoryStats(adminToken);
      setIsAuthenticated(true);
      fetchCountries();
    } catch (error) {
      localStorage.removeItem('mms_admin_token');
      setAdminToken('');
      setIsAuthenticated(false);
    }
  };

  const handleLogin = async () => {
    if (!password) {
      toast.error('Passwort erforderlich');
      return;
    }
    setLoading(true);
    try {
      const response = await adminLogin(password);
      const token = response.data.access_token;
      localStorage.setItem('mms_admin_token', token);
      setAdminToken(token);
      setIsAuthenticated(true);
      fetchCountries();
      toast.success('Admin Login erfolgreich');
    } catch (error) {
      toast.error('Falsches Admin-Passwort');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('mms_admin_token');
    setAdminToken('');
    setIsAuthenticated(false);
    setPassword('');
  };

  const fetchCountries = async () => {
    try {
      // Use a temporary user token for countries (or make it public)
      const response = await getCountries();
      setCountries(response.data);
    } catch (error) {
      console.error('Countries fetch error');
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = { page, limit: 20 };
      if (filterCountry && filterCountry !== 'all') {
        params.country_id = filterCountry;
      }
      
      const [inventoryRes, statsRes] = await Promise.all([
        getAdminInventory(params, adminToken),
        getInventoryStats(adminToken)
      ]);
      
      setStores(inventoryRes.data.stores);
      setTotalPages(inventoryRes.data.pages);
      setStats(statsRes.data);
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        handleLogout();
        toast.error('Session abgelaufen. Bitte erneut anmelden.');
      } else {
        toast.error('Daten konnten nicht geladen werden');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStore = async () => {
    if (!editingStore) return;
    
    try {
      await updateInventory(editingStore.id, {
        weekly_impressions: editingStore.weekly_impressions,
        active: editingStore.active,
        screen_count: editingStore.screen_count,
        brand: editingStore.brand,
        state: editingStore.state
      }, adminToken);
      
      toast.success('Store aktualisiert');
      setShowEditDialog(false);
      setEditingStore(null);
      fetchData();
    } catch (error) {
      toast.error('Aktualisierung fehlgeschlagen');
    }
  };

  const handleClearInventory = async () => {
    if (!window.confirm('WARNUNG: Alle Store-Daten werden gelöscht! Fortfahren?')) return;
    if (!window.confirm('Bist du wirklich sicher? Dies kann nicht rückgängig gemacht werden!')) return;
    
    try {
      const response = await clearInventory(adminToken);
      toast.success(`${response.data.deleted} Stores gelöscht`);
      fetchData();
    } catch (error) {
      toast.error('Löschen fehlgeschlagen');
    }
  };

  const handleImport = async () => {
    if (!importFile) {
      toast.error('Bitte Datei auswählen');
      return;
    }
    
    setImporting(true);
    try {
      const response = await importStores(importFile);
      toast.success(`${response.data.created} Stores importiert, ${response.data.updated} aktualisiert`);
      setImportFile(null);
      fetchData();
    } catch (error) {
      toast.error('Import fehlgeschlagen: ' + (error.response?.data?.detail || 'Unbekannter Fehler'));
    } finally {
      setImporting(false);
    }
  };

  const getCountryName = (id) => countries.find(c => c.id === id)?.name || 'Unbekannt';

  // Login Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center" data-testid="inventory-login">
        <Card className="w-full max-w-md border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="text-center">
            <div className="w-16 h-16 bg-[#DF0000]/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <Lock className="w-8 h-8 text-[#DF0000]" />
            </div>
            <CardTitle className="text-xl font-bold" style={{ fontFamily: 'Manrope' }}>
              Inventory Management
            </CardTitle>
            <p className="text-sm text-[#5E6470]">Admin-Zugang erforderlich</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Admin Passwort</Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleLogin()}
                placeholder="••••••••"
                className="rounded-sm"
                data-testid="admin-password-input"
              />
            </div>
            <Button 
              onClick={handleLogin} 
              disabled={loading}
              className="w-full bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
              data-testid="admin-login-btn"
            >
              {loading ? 'Anmelden...' : 'Anmelden'}
            </Button>
            <p className="text-xs text-center text-[#5E6470]">
              Standard-Passwort: MMS-Admin-2024!
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Admin Dashboard
  return (
    <div className="space-y-6" data-testid="inventory-management">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
            Inventory Management
          </h1>
          <p className="text-sm text-[#5E6470] mt-1">Store-Daten und AMC verwalten</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={fetchData} className="rounded-sm" disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Aktualisieren
          </Button>
          <Button variant="outline" onClick={handleLogout} className="rounded-sm text-[#5E6470]">
            <Lock className="w-4 h-4 mr-2" /> Abmelden
          </Button>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="border-[#E5E7EB] rounded-sm">
            <CardContent className="p-4">
              <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Stores Gesamt</p>
              <p className="text-2xl font-bold text-[#0A0A0A]">{stats.total_stores}</p>
            </CardContent>
          </Card>
          <Card className="border-[#E5E7EB] rounded-sm">
            <CardContent className="p-4">
              <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">MediaMarkt</p>
              <p className="text-2xl font-bold text-[#DF0000]">{stats.by_brand?.MediaMarkt || 0}</p>
            </CardContent>
          </Card>
          <Card className="border-[#E5E7EB] rounded-sm">
            <CardContent className="p-4">
              <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Saturn</p>
              <p className="text-2xl font-bold text-[#0055FF]">{stats.by_brand?.Saturn || 0}</p>
            </CardContent>
          </Card>
          <Card className="border-[#E5E7EB] rounded-sm">
            <CardContent className="p-4">
              <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Aktiv</p>
              <p className="text-2xl font-bold text-[#10B981]">{stats.active_stores}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Import Section */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
            <Upload className="w-5 h-5 inline mr-2" /> Inventory Import
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-end">
            <div className="flex-1">
              <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470] mb-2 block">
                JSON Datei auswählen
              </Label>
              <Input
                type="file"
                accept=".json"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="rounded-sm"
              />
              <p className="text-xs text-[#5E6470] mt-1">
                Unterstützt: MMS Inventory Export JSON Format
              </p>
            </div>
            <div className="flex gap-2">
              <Button 
                onClick={handleImport} 
                disabled={!importFile || importing}
                className="bg-[#10B981] hover:bg-[#059669] rounded-sm"
              >
                {importing ? 'Importiere...' : 'Importieren'}
              </Button>
              <Button 
                variant="outline" 
                onClick={handleClearInventory}
                className="rounded-sm text-[#EF4444] border-[#EF4444] hover:bg-[#EF4444]/10"
              >
                <Trash2 className="w-4 h-4 mr-2" /> Alle löschen
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Filters & Table */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
              <Database className="w-5 h-5 inline mr-2" /> Store Inventory
            </CardTitle>
            <Select value={filterCountry} onValueChange={(v) => { setFilterCountry(v); setPage(1); }}>
              <SelectTrigger className="w-[180px] rounded-sm">
                <SelectValue placeholder="Alle Länder" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Alle Länder</SelectItem>
                {countries.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading && stores.length === 0 ? (
            <div className="p-8 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000] mx-auto"></div>
            </div>
          ) : stores.length === 0 ? (
            <div className="p-8 text-center text-[#5E6470]">
              <Store className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>Keine Stores gefunden. Bitte Inventory importieren.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                      <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Store</th>
                      <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Stadt</th>
                      <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Marke</th>
                      <th className="text-left py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Klasse</th>
                      <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Imp/Woche</th>
                      <th className="text-center py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Status</th>
                      <th className="text-right py-3 px-4 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Aktion</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stores.map((store) => (
                      <tr key={store.id} className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
                        <td className="py-3 px-4">
                          <div>
                            <p className="font-medium text-[#0A0A0A] text-sm">{store.name}</p>
                            <p className="text-xs text-[#5E6470]">{store.external_id}</p>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-sm text-[#5E6470]">{store.city}</td>
                        <td className="py-3 px-4">
                          <span className={`text-xs px-2 py-1 rounded ${
                            store.brand === 'Saturn' ? 'bg-[#0055FF]/10 text-[#0055FF]' : 'bg-[#DF0000]/10 text-[#DF0000]'
                          }`}>
                            {store.brand || 'MediaMarkt'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm">Class {store.contact_class || 4}</td>
                        <td className="py-3 px-4 text-sm text-right font-mono">
                          {(store.weekly_impressions || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`w-2 h-2 rounded-full inline-block ${
                            store.active !== false ? 'bg-[#10B981]' : 'bg-[#EF4444]'
                          }`}></span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-8 w-8 p-0"
                            onClick={() => { setEditingStore({...store}); setShowEditDialog(true); }}
                          >
                            <Edit2 className="w-4 h-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between p-4 border-t border-[#E5E7EB]">
                <p className="text-sm text-[#5E6470]">
                  Seite {page} von {totalPages}
                </p>
                <div className="flex gap-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="rounded-sm"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    className="rounded-sm"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Country Stats */}
      {stats?.by_country && stats.by_country.length > 0 && (
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
              <BarChart3 className="w-5 h-5 inline mr-2" /> Länder-Übersicht
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {stats.by_country.map((country) => (
                <div key={country.code} className="p-4 bg-[#F9FAFB] rounded-sm">
                  <p className="text-xs font-semibold text-[#5E6470]">{country.country}</p>
                  <p className="text-xl font-bold text-[#0A0A0A]">{country.stores}</p>
                  <p className="text-xs text-[#5E6470]">{(country.weekly_impressions || 0).toLocaleString()} Imp/W</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Edit Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: 'Manrope' }}>Store bearbeiten</DialogTitle>
          </DialogHeader>
          {editingStore && (
            <div className="space-y-4 pt-4">
              <div className="p-3 bg-[#F9FAFB] rounded-sm">
                <p className="font-medium">{editingStore.name}</p>
                <p className="text-sm text-[#5E6470]">{editingStore.city}, {editingStore.zip}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Marke</Label>
                  <Select value={editingStore.brand || 'MediaMarkt'} onValueChange={(v) => setEditingStore({...editingStore, brand: v})}>
                    <SelectTrigger className="rounded-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MediaMarkt">MediaMarkt</SelectItem>
                      <SelectItem value="Saturn">Saturn</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Bundesland</Label>
                  <Input 
                    value={editingStore.state || ''} 
                    onChange={(e) => setEditingStore({...editingStore, state: e.target.value})}
                    className="rounded-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Imp/Woche</Label>
                  <Input 
                    type="number"
                    value={editingStore.weekly_impressions || 0} 
                    onChange={(e) => setEditingStore({...editingStore, weekly_impressions: parseInt(e.target.value) || 0})}
                    className="rounded-sm"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.1em] font-semibold text-[#5E6470]">Screens</Label>
                  <Input 
                    type="number"
                    value={editingStore.screen_count || 1} 
                    onChange={(e) => setEditingStore({...editingStore, screen_count: parseInt(e.target.value) || 1})}
                    className="rounded-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 bg-[#F9FAFB] rounded-sm">
                <span className="text-sm">Store aktiv</span>
                <input
                  type="checkbox"
                  checked={editingStore.active !== false}
                  onChange={(e) => setEditingStore({...editingStore, active: e.target.checked})}
                  className="w-4 h-4"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <Button variant="outline" onClick={() => setShowEditDialog(false)} className="rounded-sm">Abbrechen</Button>
                <Button onClick={handleUpdateStore} className="bg-[#DF0000] hover:bg-[#B30000] rounded-sm">
                  <Save className="w-4 h-4 mr-2" /> Speichern
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default InventoryManagementPage;
