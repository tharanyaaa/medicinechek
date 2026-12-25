import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ShieldCheck,
  Home,
  ScanLine,
  History,
  MapPin,
  ShieldAlert,
  Info,
  WifiOff,
  FlaskConical,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { SUPPORTED_LANGUAGES } from '../i18n/index.js';

export default function Layout({ children }) {
  const { t } = useTranslation();
  const location = useLocation();
  const { isOffline, apiOnline, demoMode, setDemoMode, voiceFirst, setVoiceFirst, lang, setLang } = useApp();

  const navItems = [
    { to: '/', icon: Home, label: t('nav.home') },
    { to: '/scan', icon: ScanLine, label: t('nav.scan') },
    { to: '/history', icon: History, label: t('nav.history') },
    { to: '/map', icon: MapPin, label: t('nav.map') },
    { to: '/inspector', icon: ShieldAlert, label: t('nav.inspector') },
    { to: '/about', icon: Info, label: t('nav.about') },
  ];

  const isActive = (to) =>
    to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top sticky header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-brand-700 text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-lg tracking-tight text-brand-900">{t('appName')}</span>
                <span className="hidden sm:inline-block text-[10px] font-semibold uppercase tracking-wide bg-brand-50 text-brand-700 border border-brand-200 px-1.5 py-0.5 rounded">
                  SDG 3.8
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-none hidden sm:block">{t('sdgBadge')}</p>
            </div>
          </Link>

          {/* Desktop navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                    active
                      ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Quick controls: Demo toggle, Voice-first, Language */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDemoMode(!demoMode)}
              title="Toggle Stage Demo Mode"
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                demoMode
                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{demoMode ? t('home.demoModeOn') : t('home.demoMode')}</span>
            </button>

            <button
              type="button"
              onClick={() => setVoiceFirst(!voiceFirst)}
              title={t('home.voiceFirst')}
              aria-pressed={voiceFirst}
              className={`p-2 rounded-lg border transition ${
                voiceFirst
                  ? 'bg-brand-700 border-brand-700 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Volume2 className="w-4 h-4" />
            </button>

            <select
              aria-label="Language"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="text-xs font-semibold bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-slate-700 focus:border-brand-600"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Offline banner */}
        {isOffline && (
          <div className="bg-amber-50 border-t border-amber-200 text-amber-900 px-4 py-1.5 text-xs font-medium flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>{t('offlineBanner')}</span>
          </div>
        )}

        {/* Demo mode active strip */}
        {demoMode && (
          <div className="bg-brand-900 text-brand-50 px-4 py-1 text-xs font-medium flex items-center justify-center gap-2">
            <FlaskConical className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Demo Mode active — prepared fake sample cases ready for reliable presentation.</span>
          </div>
        )}
      </header>

      {/* Main content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 pt-5 pb-24 md:pb-10">
        {children}
      </main>

      {/* Footer disclaimer */}
      <footer className="hidden md:block border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className={`inline-block w-2 h-2 rounded-full ${apiOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span>{apiOnline ? t('apiOnline') : 'Local Fallback Active'}</span>
            <span>·</span>
            <span>{t('disclaimer')}</span>
          </div>
          <span>All sample brands & recalls are clearly-labelled fictional DEMO data.</span>
        </div>
      </footer>

      {/* Mobile bottom tab bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 px-1 pb-safe">
        <div className="grid grid-cols-5 h-16">
          {navItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                  active ? 'text-brand-700' : 'text-slate-500'
                }`}
              >
                <div className={`px-3 py-1 rounded-full ${active ? 'bg-brand-50' : ''}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="truncate max-w-[64px]">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
