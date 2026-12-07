import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useLiveTable, type ConnState } from './live';
import type { Ambulance, Center, Hospital, Settings } from './types';
import { useAuth } from './auth';

interface RefData {
  centers: Center[];
  hospitals: Hospital[];
  ambulances: Ambulance[];
  settings: Settings | null;
  centerName: (id?: string | null) => string;
  conn: ConnState;
  loading: boolean;
}

const Ctx = createContext<RefData | null>(null);

/** بيانات مشتركة لكل الواجهات: المراكز والمستشفيات والسيارات (لحظية) والإعدادات */
export function DataProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const enabled = !!session;
  const centers = useLiveTable<Center>('centers', { enabled });
  const hospitals = useLiveTable<Hospital>('hospitals', { enabled });
  const ambulances = useLiveTable<Ambulance>('ambulances', { enabled });
  const settings = useLiveTable<Settings>('settings', { enabled });

  const value = useMemo<RefData>(() => {
    const names = new Map(centers.rows.map((c) => [c.id, c.name]));
    return {
      centers: centers.rows.filter((c) => c.active).sort((a, b) => a.name.localeCompare(b.name, 'ar')),
      hospitals: hospitals.rows.filter((h) => h.active),
      ambulances: [...ambulances.rows].sort((a, b) => a.code.localeCompare(b.code)),
      settings: settings.rows[0] ?? null,
      centerName: (id) => (id && names.get(id)) || '—',
      conn: ambulances.conn,
      loading: centers.loading || ambulances.loading,
    };
  }, [centers.rows, hospitals.rows, ambulances.rows, settings.rows, ambulances.conn, centers.loading, ambulances.loading]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData outside DataProvider');
  return v;
}
