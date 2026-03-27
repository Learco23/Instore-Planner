import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { toast } from 'sonner';
import { Monitor, TrendingUp, MapPin, BarChart3 } from 'lucide-react';

const LoginPage = () => {
  const { login, register } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: ''
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isLogin) {
        await login(formData.email, formData.password);
        toast.success('Welcome back!');
      } else {
        await register(formData.email, formData.password, formData.name);
        toast.success('Account created successfully!');
      }
    } catch (error) {
      const errorMessage = error.response?.data?.detail || 'Authentication failed';
      if (errorMessage.includes('already registered')) {
        toast.error('Diese E-Mail ist bereits registriert. Bitte einloggen.');
      } else {
        toast.error(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex" data-testid="login-page">
      {/* Left side - Branding */}
      <div className="hidden lg:flex lg:w-1/2 bg-[#0A0A0A] text-white p-12 flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 mb-16">
            <div className="w-10 h-10 bg-[#DF0000] rounded-sm flex items-center justify-center">
              <Monitor className="w-6 h-6" />
            </div>
            <span className="text-2xl font-bold tracking-tight" style={{ fontFamily: 'Manrope' }}>MMS Store Activator</span>
          </div>
          
          <h1 className="text-4xl font-bold mb-6 leading-tight" style={{ fontFamily: 'Manrope' }}>
            MediaMarktSaturn<br />In-Store Advertising
          </h1>
          
          <p className="text-lg text-gray-400 mb-12 max-w-md">
            Plan, price, and manage your DOOH campaigns across multiple markets with real-time inventory and dynamic pricing.
          </p>

          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-white/10 rounded-sm flex items-center justify-center">
                <MapPin className="w-6 h-6 text-[#DF0000]" />
              </div>
              <div>
                <h3 className="font-semibold">Multi-Market Coverage</h3>
                <p className="text-sm text-gray-400">Manage stores across DE, AT, CH, ES, TR</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-white/10 rounded-sm flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-[#DF0000]" />
              </div>
              <div>
                <h3 className="font-semibold">Dynamic Pricing</h3>
                <p className="text-sm text-gray-400">Real-time CPM calculations with targeting options</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-white/10 rounded-sm flex items-center justify-center">
                <BarChart3 className="w-6 h-6 text-[#DF0000]" />
              </div>
              <div>
                <h3 className="font-semibold">Forecast & Analytics</h3>
                <p className="text-sm text-gray-400">Track fill rates and revenue potential</p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-sm text-gray-500">© 2025 DOOH Planner. Internal Tool.</p>
      </div>

      {/* Right side - Login Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-[#F9FAFB]">
        <Card className="w-full max-w-md border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="space-y-1">
            <div className="lg:hidden flex items-center gap-2 mb-4">
              <div className="w-8 h-8 bg-[#DF0000] rounded-sm flex items-center justify-center">
                <Monitor className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold" style={{ fontFamily: 'Manrope' }}>MMS Store Activator</span>
            </div>
            <CardTitle className="text-2xl font-bold" style={{ fontFamily: 'Manrope' }}>
              {isLogin ? 'Welcome back' : 'Create account'}
            </CardTitle>
            <CardDescription className="text-[#5E6470]">
              {isLogin ? 'Enter your credentials to access your account' : 'Enter your details to get started'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div className="space-y-2">
                  <Label htmlFor="name" className="text-xs uppercase tracking-wide font-semibold text-[#5E6470]">Name</Label>
                  <Input
                    id="name"
                    data-testid="register-name-input"
                    placeholder="John Doe"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required={!isLogin}
                    className="rounded-sm border-[#E5E7EB] focus:ring-2 focus:ring-[#DF0000]/20 focus:border-[#DF0000]"
                  />
                </div>
              )}
              
              <div className="space-y-2">
                <Label htmlFor="email" className="text-xs uppercase tracking-wide font-semibold text-[#5E6470]">Email</Label>
                <Input
                  id="email"
                  type="email"
                  data-testid="login-email-input"
                  placeholder="name@company.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                  className="rounded-sm border-[#E5E7EB] focus:ring-2 focus:ring-[#DF0000]/20 focus:border-[#DF0000]"
                />
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-xs uppercase tracking-wide font-semibold text-[#5E6470]">Password</Label>
                  {isLogin && (
                    <Link to="/password-reset" className="text-xs text-[#DF0000] hover:underline" data-testid="forgot-password-link">
                      Passwort vergessen?
                    </Link>
                  )}
                </div>
                <Input
                  id="password"
                  type="password"
                  data-testid="login-password-input"
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                  className="rounded-sm border-[#E5E7EB] focus:ring-2 focus:ring-[#DF0000]/20 focus:border-[#DF0000]"
                />
              </div>

              <Button 
                type="submit" 
                className="w-full bg-[#DF0000] hover:bg-[#B30000] text-white rounded-sm h-10 font-semibold transition-colors duration-150"
                disabled={loading}
                data-testid="login-submit-btn"
              >
                {loading ? 'Please wait...' : (isLogin ? 'Sign in' : 'Create account')}
              </Button>
            </form>

            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setIsLogin(!isLogin)}
                className="text-sm text-[#5E6470] hover:text-[#0A0A0A] transition-colors"
                data-testid="toggle-auth-mode"
              >
                {isLogin ? "Don't have an account? " : 'Already have an account? '}
                <span className="text-[#DF0000] font-semibold">{isLogin ? 'Sign up' : 'Sign in'}</span>
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default LoginPage;
