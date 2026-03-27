import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { requestPasswordReset, confirmPasswordReset, verifyResetToken } from '../services/api';
import { toast } from 'sonner';
import { Mail, Lock, ArrowLeft, CheckCircle } from 'lucide-react';

const PasswordResetPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  
  const [step, setStep] = useState(token ? 'reset' : 'request'); // 'request', 'sent', 'reset', 'success'
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetToken, setResetToken] = useState(token || '');
  const [tokenEmail, setTokenEmail] = useState('');

  useEffect(() => {
    if (token) {
      verifyToken(token);
    }
  }, [token]);

  const verifyToken = async (t) => {
    try {
      const response = await verifyResetToken(t);
      setTokenEmail(response.data.email);
      setStep('reset');
    } catch (error) {
      toast.error('Ungültiger oder abgelaufener Link');
      setStep('request');
    }
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    if (!email) {
      toast.error('Bitte E-Mail eingeben');
      return;
    }
    
    setLoading(true);
    try {
      const response = await requestPasswordReset(email);
      // For demo purposes, show the token (remove in production)
      if (response.data.reset_token) {
        setResetToken(response.data.reset_token);
      }
      setStep('sent');
      toast.success('Reset-Link wurde generiert');
    } catch (error) {
      toast.error('Fehler beim Senden des Reset-Links');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    
    if (!newPassword || newPassword.length < 6) {
      toast.error('Passwort muss mindestens 6 Zeichen haben');
      return;
    }
    
    if (newPassword !== confirmPassword) {
      toast.error('Passwörter stimmen nicht überein');
      return;
    }
    
    setLoading(true);
    try {
      await confirmPasswordReset(resetToken, newPassword);
      setStep('success');
      toast.success('Passwort erfolgreich geändert');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Fehler beim Zurücksetzen');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-[#E5E7EB] shadow-sm rounded-sm">
        <CardHeader className="text-center pb-2">
          <div className="w-12 h-12 bg-[#DF0000] rounded-sm mx-auto mb-4 flex items-center justify-center">
            <span className="text-white text-2xl font-bold">M</span>
          </div>
          <CardTitle className="text-xl font-bold" style={{ fontFamily: 'Manrope' }}>
            {step === 'request' && 'Passwort zurücksetzen'}
            {step === 'sent' && 'Link gesendet'}
            {step === 'reset' && 'Neues Passwort'}
            {step === 'success' && 'Erfolgreich!'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          
          {/* Step 1: Request Reset */}
          {step === 'request' && (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <p className="text-sm text-[#5E6470] text-center">
                Geben Sie Ihre E-Mail-Adresse ein, um einen Reset-Link zu erhalten.
              </p>
              <div className="space-y-2">
                <Label htmlFor="email">E-Mail</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6470]" />
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ihre@email.de"
                    className="pl-10 rounded-sm"
                    data-testid="reset-email-input"
                  />
                </div>
              </div>
              <Button 
                type="submit" 
                className="w-full bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                disabled={loading}
                data-testid="request-reset-btn"
              >
                {loading ? 'Senden...' : 'Reset-Link anfordern'}
              </Button>
              <Link to="/login" className="flex items-center justify-center text-sm text-[#5E6470] hover:text-[#DF0000]">
                <ArrowLeft className="w-4 h-4 mr-1" />
                Zurück zum Login
              </Link>
            </form>
          )}

          {/* Step 2: Link Sent (Demo - shows token) */}
          {step === 'sent' && (
            <div className="space-y-4 text-center">
              <div className="w-16 h-16 bg-[#10B981]/10 rounded-full mx-auto flex items-center justify-center">
                <Mail className="w-8 h-8 text-[#10B981]" />
              </div>
              <p className="text-sm text-[#5E6470]">
                Ein Reset-Link wurde an <strong>{email}</strong> gesendet.
              </p>
              
              {/* Demo: Show token and link (remove in production) */}
              <div className="p-4 bg-[#FEF3C7] border border-[#F59E0B] rounded-sm text-left">
                <p className="text-xs font-semibold text-[#92400E] mb-2">Demo-Modus:</p>
                <p className="text-xs text-[#92400E] mb-2">
                  In der Produktion würde ein E-Mail gesendet werden. Für diesen Test klicken Sie hier:
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full rounded-sm"
                  onClick={() => {
                    setStep('reset');
                  }}
                  data-testid="demo-reset-link"
                >
                  Passwort jetzt zurücksetzen
                </Button>
              </div>
              
              <Link to="/login" className="flex items-center justify-center text-sm text-[#5E6470] hover:text-[#DF0000]">
                <ArrowLeft className="w-4 h-4 mr-1" />
                Zurück zum Login
              </Link>
            </div>
          )}

          {/* Step 3: Reset Password */}
          {step === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <p className="text-sm text-[#5E6470] text-center">
                {tokenEmail ? `Neues Passwort für ${tokenEmail}` : 'Geben Sie Ihr neues Passwort ein.'}
              </p>
              <div className="space-y-2">
                <Label htmlFor="newPassword">Neues Passwort</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6470]" />
                  <Input
                    id="newPassword"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mindestens 6 Zeichen"
                    className="pl-10 rounded-sm"
                    data-testid="new-password-input"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Passwort bestätigen</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6470]" />
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Passwort wiederholen"
                    className="pl-10 rounded-sm"
                    data-testid="confirm-password-input"
                  />
                </div>
              </div>
              <Button 
                type="submit" 
                className="w-full bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                disabled={loading}
                data-testid="reset-password-btn"
              >
                {loading ? 'Speichern...' : 'Passwort speichern'}
              </Button>
            </form>
          )}

          {/* Step 4: Success */}
          {step === 'success' && (
            <div className="space-y-4 text-center">
              <div className="w-16 h-16 bg-[#10B981]/10 rounded-full mx-auto flex items-center justify-center">
                <CheckCircle className="w-8 h-8 text-[#10B981]" />
              </div>
              <p className="text-sm text-[#5E6470]">
                Ihr Passwort wurde erfolgreich geändert.
              </p>
              <Button 
                onClick={() => navigate('/login')}
                className="w-full bg-[#DF0000] hover:bg-[#B30000] rounded-sm"
                data-testid="goto-login-btn"
              >
                Zum Login
              </Button>
            </div>
          )}
          
        </CardContent>
      </Card>
    </div>
  );
};

export default PasswordResetPage;
