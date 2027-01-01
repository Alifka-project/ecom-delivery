import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { configureCurrency } from '@/lib/format';
import type { AppConfig, Module } from '@/lib/types';

const ConfigContext = createContext<AppConfig | null>(null);

/** Loads /api/config once before rendering the app (settings, modules, zones). */
export function ConfigProvider({ children }: { children: ReactNode }) {
  const q = useQuery({ queryKey: ['config'], queryFn: () => api.get<AppConfig>('/config'), staleTime: 5 * 60_000, retry: 1 });
  useEffect(() => {
    if (q.data) {
      configureCurrency(q.data.settings);
      document.title = `${q.data.settings.businessName} — ${q.data.settings.businessTagline}`;
    }
  }, [q.data]);
  if (q.data) configureCurrency(q.data.settings);

  if (q.isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white">
        <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/30">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 7h12l-1 13H7L6 7Z" />
            <path d="M9 7a3 3 0 0 1 6 0" />
          </svg>
        </div>
      </div>
    );
  }
  if (!q.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-white p-6 text-center">
        <h1 className="text-lg font-bold">We can't reach the server</h1>
        <p className="max-w-sm text-sm text-muted">Make sure the API is running (npm run dev) and that this device can reach it.</p>
        <button onClick={() => q.refetch()} className="mt-2 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white">
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  }
  return <ConfigContext.Provider value={q.data}>{children}</ConfigContext.Provider>;
}

export function useAppConfig(): AppConfig {
  const c = useContext(ConfigContext);
  if (!c) throw new Error('useAppConfig must be used inside <ConfigProvider>');
  return c;
}

export const useSettings = () => useAppConfig().settings;

export function useModules(): Module[] {
  return useAppConfig().modules;
}

export function useModuleBySlug(slug?: string) {
  return useAppConfig().modules.find((m) => m.slug === slug);
}

export function useModuleById(id?: number | null) {
  return useAppConfig().modules.find((m) => m.id === id);
}
