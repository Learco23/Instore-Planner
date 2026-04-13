import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Toaster } from './components/ui/sonner';
import LoginPage from './pages/LoginPage';
import PasswordResetPage from './pages/PasswordResetPage';
import DashboardPage from './pages/DashboardPage';
import CampaignsPage from './pages/CampaignsPage';
import CampaignBuilderPage from './pages/CampaignBuilderPage';
import StoresPage from './pages/StoresPage';
import AdminPage from './pages/AdminPage';
import ForecastPage from './pages/ForecastPage';
import Layout from './components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import { Input } from './components/ui/input';
import { Button } from './components/ui/button';
import { Lock, AlertCircle } from 'lucide-react';
import './App.css';
import './i18n';

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9FAFB]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000]"></div>
      </div>
    );
  }
  
  return isAuthenticated ? children : <Navigate to="/login" replace />;
};

// Admin Protected Route with separate password
const AdminProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const [adminAuthenticated, setAdminAuthenticated] = useState(
    sessionStorage.getItem('adminAuth') === 'true'
  );
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9FAFB]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000]"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!adminAuthenticated) {
    const handleAdminLogin = async (e) => {
      e.preventDefault();
      if (password === 'MMS-Admin-2024!') {
        try {
          // Get actual admin token from API
          const response = await axios.post(`${process.env.REACT_APP_BACKEND_URL}/api/admin/login`, { password });
          const token = response.data.access_token;
          localStorage.setItem('mms_admin_token', token);
          sessionStorage.setItem('adminAuth', 'true');
          setAdminAuthenticated(true);
          setError('');
        } catch (err) {
          setError('Admin-Login fehlgeschlagen');
        }
      } else {
        setError('Falsches Passwort');
      }
    };

    return (
      <Layout>
        <div className="max-w-md mx-auto mt-20">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="text-center pb-4">
              <div className="w-16 h-16 bg-[#DF0000]/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Lock className="w-8 h-8 text-[#DF0000]" />
              </div>
              <CardTitle className="text-xl font-semibold" style={{ fontFamily: 'Manrope' }}>
                Admin-Bereich
              </CardTitle>
              <p className="text-sm text-[#5E6470] mt-2">
                Bitte geben Sie das Admin-Passwort ein
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Admin-Passwort"
                    className="text-center"
                    data-testid="admin-password-input"
                    autoFocus
                  />
                </div>
                {error && (
                  <div className="flex items-center gap-2 text-red-500 text-sm justify-center">
                    <AlertCircle className="w-4 h-4" />
                    {error}
                  </div>
                )}
                <Button 
                  type="submit" 
                  className="w-full bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                  data-testid="admin-login-btn"
                >
                  Anmelden
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </Layout>
    );
  }

  return children;
};

const AppRoutes = () => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9FAFB]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#DF0000]"></div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/password-reset" element={<PasswordResetPage />} />
      <Route path="/" element={<ProtectedRoute><Layout><DashboardPage /></Layout></ProtectedRoute>} />
      <Route path="/campaigns" element={<ProtectedRoute><Layout><CampaignsPage /></Layout></ProtectedRoute>} />
      <Route path="/campaigns/new" element={<ProtectedRoute><Layout><CampaignBuilderPage /></Layout></ProtectedRoute>} />
      <Route path="/campaigns/:id" element={<ProtectedRoute><Layout><CampaignBuilderPage /></Layout></ProtectedRoute>} />
      <Route path="/stores" element={<ProtectedRoute><Layout><StoresPage /></Layout></ProtectedRoute>} />
      <Route path="/admin" element={<AdminProtectedRoute><Layout><AdminPage /></Layout></AdminProtectedRoute>} />
      <Route path="/forecast" element={<ProtectedRoute><Layout><ForecastPage /></Layout></ProtectedRoute>} />
      {/* Redirect old routes to admin */}
      <Route path="/import" element={<Navigate to="/admin" replace />} />
      <Route path="/inventory" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
        <Toaster position="top-right" />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
