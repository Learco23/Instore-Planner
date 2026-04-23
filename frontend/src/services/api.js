import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const token = localStorage.getItem('mms_token');
if (token) {
  axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
}

// Auth
export const login = (data) => axios.post(`${API}/auth/login`, data);
export const register = (data) => axios.post(`${API}/auth/register`, data);
export const getMe = () => axios.get(`${API}/auth/me`);
export const requestPasswordReset = (email) => axios.post(`${API}/auth/password-reset/request`, { email });
export const confirmPasswordReset = (token, new_password) => axios.post(`${API}/auth/password-reset/confirm`, { token, new_password });
export const verifyResetToken = (token) => axios.get(`${API}/auth/password-reset/verify/${token}`);

// Countries
export const getCountries = () => axios.get(`${API}/countries`);
export const createCountry = (data) => axios.post(`${API}/countries`, data);
export const deleteCountry = (id, force = false) => axios.delete(`${API}/countries/${id}?force=${force}`);

// Stores
export const getStores = (params) => axios.get(`${API}/stores`, { params });
export const createStore = (data) => axios.post(`${API}/stores`, data);
export const deleteStore = (id) => axios.delete(`${API}/stores/${id}`);
export const filterStores = (data) => axios.post(`${API}/stores/filter`, data);
export const getStoreOptions = (params) => axios.get(`${API}/stores/options`, { params });
export const filterStoresByPOI = (data) => axios.post(`${API}/stores/filter-by-poi`, data);

// Networks (Public - for line item selection)
export const getPublicNetworks = () => axios.get(`${API}/networks`);

// Customers
export const getCustomers = () => axios.get(`${API}/customers`);
export const createCustomer = (data) => axios.post(`${API}/customers`, data);
export const deleteCustomer = (id) => axios.delete(`${API}/customers/${id}`);

// Campaigns
export const getCampaigns = (params) => axios.get(`${API}/campaigns`, { params });
export const getArchivedCampaigns = () => axios.get(`${API}/campaigns/archived`);
export const getCampaign = (id) => axios.get(`${API}/campaigns/${id}`);
export const createCampaign = (data) => axios.post(`${API}/campaigns`, data);
export const updateCampaign = (id, data) => axios.put(`${API}/campaigns/${id}`, data);
export const deleteCampaign = (id) => axios.delete(`${API}/campaigns/${id}`);
export const archiveCampaign = (id) => axios.post(`${API}/campaigns/${id}/archive`);
export const restoreCampaign = (id) => axios.post(`${API}/campaigns/${id}/restore`);
export const duplicateCampaign = (id) => axios.post(`${API}/campaigns/${id}/duplicate`);
export const updateCampaignStatus = (id, status) => axios.put(`${API}/campaigns/${id}/status?status=${status}`);

// Line Items
export const getLineItems = (params) => axios.get(`${API}/line-items`, { params });
export const getLineItem = (id) => axios.get(`${API}/line-items/${id}`);
export const createLineItem = (data) => axios.post(`${API}/line-items`, data);
export const updateLineItem = (id, data) => axios.put(`${API}/line-items/${id}`, data);
export const deleteLineItem = (id) => axios.delete(`${API}/line-items/${id}`);
export const duplicateLineItem = (id) => axios.post(`${API}/line-items/${id}/duplicate`);

// CPM Settings
export const getCPMSettings = () => axios.get(`${API}/cpm-settings`);
export const createCPMSettings = (data) => axios.post(`${API}/cpm-settings`, data);

// Currency Settings
export const getCurrencySettings = () => axios.get(`${API}/currency-settings`);
export const createCurrencySettings = (data) => axios.post(`${API}/currency-settings`, data);
export const updateCurrencySettings = (code, data) => axios.put(`${API}/currency-settings/${code}`, data);
export const deleteCurrencySettings = (code) => axios.delete(`${API}/currency-settings/${code}`);

// Surcharges
export const getSurcharges = (params) => axios.get(`${API}/surcharges`, { params });
export const createSurcharge = (data) => axios.post(`${API}/surcharges`, data);
export const updateSurcharge = (id, data) => axios.put(`${API}/surcharges/${id}`, data);
export const deleteSurcharge = (id) => axios.delete(`${API}/surcharges/${id}`);

// Screen Packages (Store Bundles)
export const getScreenPackages = () => axios.get(`${API}/screen-packages`);
export const getScreenPackage = (id) => axios.get(`${API}/screen-packages/${id}`);
export const createScreenPackage = (data) => axios.post(`${API}/screen-packages`, data);
export const updateScreenPackage = (id, data) => axios.put(`${API}/screen-packages/${id}`, data);
export const deleteScreenPackage = (id) => axios.delete(`${API}/screen-packages/${id}`);

// Season Rules
export const getSeasonRules = (params) => axios.get(`${API}/season-rules`, { params });
export const createSeasonRule = (data) => axios.post(`${API}/season-rules`, data);
export const deleteSeasonRule = (id) => axios.delete(`${API}/season-rules/${id}`);

// Loop Settings
export const getLoopSettings = () => axios.get(`${API}/loop-settings`);
export const createLoopSettings = (data) => axios.post(`${API}/loop-settings`, data);

// Pricing Preview
export const previewPricing = (data) => axios.post(`${API}/pricing/preview`, data);

// Forecast
export const getForecastSummary = (params) => axios.get(`${API}/forecast/summary`, { params });
export const getForecastTimeSeries = (params) => axios.get(`${API}/forecast/time-series`, { params });
export const getForecastHeatmap = (params) => axios.get(`${API}/forecast/heatmap`, { params });
export const getCountryComparison = () => axios.get(`${API}/forecast/country-comparison`);
export const getForecastFilterOptions = (params) => axios.get(`${API}/forecast/filter-options`, { params });

// Import
export const importStores = (file) => {
  const formData = new FormData();
  formData.append('file', file);
  return axios.post(`${API}/import/stores`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
};

export const importStoresCsvSelection = (file) => {
  const formData = new FormData();
  formData.append('file', file);
  return axios.post(`${API}/import/stores-csv-selection`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
};

export const importMultipliers = (file) => {
  const formData = new FormData();
  formData.append('file', file);
  return axios.post(`${API}/import/multipliers`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
};

// Export
export const exportCampaign = (campaignId) => 
  axios.get(`${API}/export/campaign/${campaignId}`, { responseType: 'blob' });

export const exportInventory = (params) => 
  axios.get(`${API}/inventory/export`, { params });

// Salesforce
export const syncToSalesforce = (campaignId) => 
  axios.post(`${API}/salesforce/sync`, null, { params: { campaign_id: campaignId } });

// Admin Login & Inventory
export const adminLogin = (password) => axios.post(`${API}/admin/login`, { password });
export const getAdminInventory = (params, token) => axios.get(`${API}/admin/inventory`, { 
  params, 
  headers: { Authorization: `Bearer ${token}` }
});
export const updateInventory = (storeId, data, token) => axios.put(`${API}/admin/inventory/${storeId}`, data, {
  headers: { Authorization: `Bearer ${token}` }
});
export const clearInventory = (token) => axios.delete(`${API}/admin/inventory/clear`, {
  headers: { Authorization: `Bearer ${token}` }
});
export const getInventoryStats = (token) => axios.get(`${API}/admin/inventory/stats`, {
  headers: { Authorization: `Bearer ${token}` }
});

// User Management (Admin)
export const getAdminUsers = (token) => axios.get(`${API}/admin/users`, {
  headers: { Authorization: `Bearer ${token}` }
});
export const deleteAdminUser = (userId, token) => axios.delete(`${API}/admin/users/${userId}`, {
  headers: { Authorization: `Bearer ${token}` }
});

// System Settings (Admin)
export const getSystemSettings = (token) => axios.get(`${API}/admin/system-settings`, {
  headers: { Authorization: `Bearer ${token}` }
});
export const updateSystemSettings = (data, token) => axios.put(`${API}/admin/system-settings`, data, {
  headers: { Authorization: `Bearer ${token}` }
});

// Network Management (Admin)
export const getNetworks = (token) => axios.get(`${API}/admin/networks`, {
  headers: { Authorization: `Bearer ${token}` }
});
export const createNetwork = (data, token) => axios.post(`${API}/admin/networks`, data, {
  headers: { Authorization: `Bearer ${token}` }
});
export const deleteNetwork = (networkName, token) => axios.delete(`${API}/admin/networks/${encodeURIComponent(networkName)}`, {
  headers: { Authorization: `Bearer ${token}` }
});
export const renameNetwork = (oldName, data, token) => axios.put(`${API}/admin/networks/${encodeURIComponent(oldName)}`, data, {
  headers: { Authorization: `Bearer ${token}` }
});
export const assignStoresToNetwork = (data, token) => axios.post(`${API}/admin/networks/assign`, data, {
  headers: { Authorization: `Bearer ${token}` }
});
export const assignStoresToNetworkCsv = (file, networkName, token) => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('network_name', networkName);
  return axios.post(`${API}/admin/networks/assign-csv`, formData, {
    headers: { 
      Authorization: `Bearer ${token}`,
      'Content-Type': 'multipart/form-data'
    }
  });
};

// User Role Management (Admin)
export const updateUserRole = (userId, role, token) => axios.put(`${API}/admin/users/${userId}/role`, { role }, {
  headers: { Authorization: `Bearer ${token}` }
});

// Stats
export const getStatsOverview = () => axios.get(`${API}/stats/overview`);

// Holidays
export const getHolidays = (countryCode, year, region) => {
  let url = `${API}/holidays/${countryCode}?year=${year}`;
  if (region) url += `&region=${region}`;
  return axios.get(url);
};
export const getHolidaysInRange = (countryCode, startDate, endDate, region) => {
  let url = `${API}/holidays/${countryCode}/range?start_date=${startDate}&end_date=${endDate}`;
  if (region) url += `&region=${region}`;
  return axios.get(url);
};
export const getHolidayRegions = (countryCode) => axios.get(`${API}/holidays/regions/${countryCode}`);

export default {
  login, register, getMe,
  getCountries, createCountry, deleteCountry,
  getStores, createStore, deleteStore, filterStores, getStoreOptions, filterStoresByPOI,
  getCustomers, createCustomer, deleteCustomer,
  getCampaigns, getCampaign, createCampaign, updateCampaign, deleteCampaign,
  getLineItems, getLineItem, createLineItem, updateLineItem, deleteLineItem,
  getCPMSettings, createCPMSettings,
  getSurcharges, createSurcharge, updateSurcharge, deleteSurcharge,
  getSeasonRules, createSeasonRule, deleteSeasonRule,
  getLoopSettings, createLoopSettings,
  previewPricing,
  getForecastSummary, getForecastTimeSeries, getForecastHeatmap, getCountryComparison, getForecastFilterOptions,
  importStores, importStoresCsvSelection,
  exportCampaign, exportInventory,
  syncToSalesforce,
  getAdminInventory, updateInventory, clearInventory,
  getStatsOverview,
  getNetworks, createNetwork, deleteNetwork, renameNetwork, assignStoresToNetwork, assignStoresToNetworkCsv,
  updateUserRole,
  getHolidays, getHolidaysInRange, getHolidayRegions
};
