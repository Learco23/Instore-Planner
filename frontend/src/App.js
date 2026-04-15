import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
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
import { Card, CardHeader, CardTitle } from './components/ui/card';
import { Lock } from 'lucide-react';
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

// Admin Protected Route - now checks user role instead of separate password
const AdminProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();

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

  // Check if user has admin role
  const isAdmin = user?.role === 'admin';
  
  if (!isAdmin) {
    // Show access denied message for non-admins
    return (
      <Layout>
        <div className="max-w-md mx-auto mt-20">
          <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
            <CardHeader className="text-center pb-4">
              <div className="w-16 h-16 bg-[#DF0000]/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Lock className="w-8 h-8 text-[#DF0000]" />
              </div>
              <CardTitle className="text-xl font-semibold" style={{ fontFamily: 'Manrope' }}>
                Zugriff verweigert
              </CardTitle>
              <p className="text-sm text-[#5E6470] mt-2">
                Sie haben keine Berechtigung für den Admin-Bereich.
              </p>
              <p className="text-xs text-[#5E6470] mt-4">
                Ihre Rolle: <span className="font-semibold">{user?.role === 'read' ? 'Lesen' : user?.role === 'readwrite' ? 'Lesen & Schreiben' : user?.role || 'Unbekannt'}</span>
              </p>
            </CardHeader>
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
