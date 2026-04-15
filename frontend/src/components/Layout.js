import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { languages } from '../i18n';
import { Button } from './ui/button';
import { 
  Popover,
  PopoverContent,
  PopoverTrigger,
} from './ui/popover';
import { 
  LayoutDashboard, 
  Megaphone, 
  MapPin, 
  Settings, 
  BarChart3, 
  LogOut,
  Monitor,
  User,
  Globe
} from 'lucide-react';

const Layout = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const [langOpen, setLangOpen] = useState(false);

  const currentLang = languages.find(l => l.code === i18n.language) || languages[0];
  
  // Check if user has admin role
  const isAdmin = user?.role === 'admin';
  const canWrite = user?.role === 'readwrite' || user?.role === 'admin';

  // Navigation items - Admin tab only visible for admin role
  const navigation = [
    { name: t('nav.dashboard'), href: '/', icon: LayoutDashboard, visible: true },
    { name: t('nav.campaigns'), href: '/campaigns', icon: Megaphone, visible: true },
    { name: t('nav.forecast'), href: '/forecast', icon: BarChart3, visible: true },
    { name: t('nav.stores'), href: '/stores', icon: MapPin, visible: true },
    { name: t('nav.admin'), href: '/admin', icon: Settings, visible: isAdmin },
  ].filter(item => item.visible);

  const isActive = (href) => {
    if (href === '/') return location.pathname === '/';
    return location.pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB]" data-testid="main-layout">
      {/* Header */}
      <header className="bg-white border-b border-[#E5E7EB] sticky top-0 z-50 h-16">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 h-full flex items-center justify-between">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2">
              <div className="w-8 h-8 bg-[#DF0000] rounded-sm flex items-center justify-center">
                <Monitor className="w-5 h-5 text-white" />
              </div>
              <span className="text-lg font-bold tracking-tight text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
                RM Instore Planner
              </span>
            </Link>
            
            <nav className="hidden md:flex items-center gap-1">
              {navigation.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`flex items-center gap-2 px-3 py-2 rounded-sm text-sm font-medium transition-colors duration-150 ${
                      active 
                        ? 'bg-[#F9FAFB] text-[#DF0000]' 
                        : 'text-[#5E6470] hover:text-[#0A0A0A] hover:bg-[#F9FAFB]'
                    }`}
                    data-testid={`nav-${item.name.toLowerCase().replace(' ', '-')}`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.name}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 text-sm text-[#5E6470]">
              <User className="w-4 h-4" />
              <span>{user?.name}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={logout}
              className="text-[#5E6470] hover:text-[#DF0000] hover:bg-[#F9FAFB] rounded-sm"
              data-testid="logout-btn"
            >
              <LogOut className="w-4 h-4" />
            </Button>

            {/* Language Selector */}
            <Popover open={langOpen} onOpenChange={setLangOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-[#5E6470] hover:text-[#DF0000] hover:bg-[#F9FAFB] rounded-sm gap-1.5"
                  data-testid="language-selector"
                >
                  <Globe className="w-4 h-4" />
                  <span className="text-sm">{currentLang.flag}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-48 p-1" align="end">
                <div className="space-y-0.5">
                  {languages.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => {
                        i18n.changeLanguage(lang.code);
                        setLangOpen(false);
                      }}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-sm transition-colors ${
                        i18n.language === lang.code
                          ? 'bg-[#DF0000] text-white'
                          : 'hover:bg-[#F9FAFB] text-[#5E6470]'
                      }`}
                      data-testid={`lang-${lang.code}`}
                    >
                      <span>{lang.flag}</span>
                      <span>{lang.name}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </header>

      {/* Mobile Navigation */}
      <nav className="md:hidden bg-white border-b border-[#E5E7EB] px-4 py-2 overflow-x-auto">
        <div className="flex items-center gap-2">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.name}
                to={item.href}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium whitespace-nowrap transition-colors ${
                  active 
                    ? 'bg-[#DF0000] text-white' 
                    : 'text-[#5E6470] hover:bg-[#F9FAFB]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.name}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Page Content */}
      <main className="max-w-[1600px] mx-auto px-4 md:px-8 py-6 pb-16">
        {children}
      </main>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 right-0 py-2 text-center">
        <p className="text-[10px] text-[#C0C0C0]" style={{ opacity: 0.6 }}>
          © Copyright by Learco Oestereich
        </p>
      </footer>
    </div>
  );
};

export default Layout;
