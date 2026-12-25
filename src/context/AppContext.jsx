import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { checkHealth } from '../lib/api.js';
import { getPref, setPref } from '../lib/storage.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const { i18n } = useTranslation();
  const [apiOnline, setApiOnline] = useState(true);
  const [geminiEnabled, setGeminiEnabled] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [voiceFirst, setVoiceFirstState] = useState(() => getPref('voiceFirst', false));
  const [demoMode, setDemoModeState] = useState(() => getPref('demoMode', false));
  const [lang, setLangState] = useState(() => getPref('lang', 'en'));
  const [liveRefreshTick, setLiveRefreshTick] = useState(0);

  const refreshHealth = useCallback(async () => {
    const h = await checkHealth();
    setApiOnline(h.online);
    setGeminiEnabled(Boolean(h.geminiEnabled));
  }, []);

  useEffect(() => {
    refreshHealth();
    const interval = setInterval(refreshHealth, 25000);
    const onOnline = () => {
      setBrowserOnline(true);
      refreshHealth();
    };
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshHealth]);

  useEffect(() => {
    document.documentElement.classList.toggle('voice-first', Boolean(voiceFirst));
  }, [voiceFirst]);

  const setVoiceFirst = (val) => {
    setVoiceFirstState(val);
    setPref('voiceFirst', val);
  };

  const setDemoMode = (val) => {
    setDemoModeState(val);
    setPref('demoMode', val);
  };

  const setLang = (code) => {
    setLangState(code);
    setPref('lang', code);
    i18n.changeLanguage(code);
  };

  const bumpLiveRefresh = () => setLiveRefreshTick((t) => t + 1);

  return (
    <AppContext.Provider
      value={{
        apiOnline,
        geminiEnabled,
        browserOnline,
        isOffline: !browserOnline || !apiOnline,
        voiceFirst,
        setVoiceFirst,
        demoMode,
        setDemoMode,
        lang,
        setLang,
        liveRefreshTick,
        bumpLiveRefresh,
        refreshHealth,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
