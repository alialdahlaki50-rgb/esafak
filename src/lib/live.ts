import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

export type ConnState = 'connecting' | 'live' | 'offline';

interface Opts {
  /** ترتيب حسب عمود (تنازلي) */
  orderDesc?: string;
  limit?: number;
  /** فلتر Realtime بصيغة Supabase مثل center_id=eq.xxx (RLS يطبَّق على أي حال) */
  filter?: { column: string; value: string };
  enabled?: boolean;
}

/**
 * يجلب جدولاً ويبقيه محدثًا لحظيًا عبر Supabase Realtime.
 * عند انقطاع الاتصال وعودته يعيد الجلب الكامل حتى لا تفوت أي تغييرات.
 */
export function useLiveTable<T extends { id: string | number }>(table: string, opts: Opts = {}) {
  const { orderDesc, limit, filter, enabled = true } = opts;
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [conn, setConn] = useState<ConnState>('connecting');
  const mapRef = useRef(new Map<string | number, T>());

  useEffect(() => {
    if (!enabled) { setRows([]); setLoading(false); return; }
    let alive = true;
    const map = mapRef.current;
    map.clear();

    const publish = () => {
      let list = [...map.values()];
      if (orderDesc) list.sort((a, b) => String((b as Record<string, unknown>)[orderDesc]).localeCompare(String((a as Record<string, unknown>)[orderDesc])));
      setRows(list);
    };

    const fetchAll = async () => {
      let q = supabase.from(table).select('*');
      if (filter) q = q.eq(filter.column, filter.value);
      if (orderDesc) q = q.order(orderDesc, { ascending: false });
      if (limit) q = q.limit(limit);
      const { data, error } = await q;
      if (!alive) return;
      if (!error && data) {
        map.clear();
        for (const r of data as T[]) map.set(r.id, r);
        publish();
      }
      setLoading(false);
    };

    const ch = supabase
      .channel(`live-${table}-${filter ? filter.value : 'all'}-${Math.random().toString(36).slice(2, 7)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table, ...(filter ? { filter: `${filter.column}=eq.${filter.value}` } : {}) },
        (p) => {
          if (p.eventType === 'DELETE') map.delete((p.old as T).id);
          else map.set((p.new as T).id, p.new as T);
          publish();
        },
      )
      .subscribe((status) => {
        if (!alive) return;
        if (status === 'SUBSCRIBED') { setConn('live'); void fetchAll(); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') setConn('offline');
      });

    void fetchAll();
    const onVis = () => { if (document.visibilityState === 'visible') void fetchAll(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onVis);

    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onVis);
      void supabase.removeChannel(ch);
    };
  }, [table, orderDesc, limit, filter?.column, filter?.value, enabled]);

  return { rows, loading, conn };
}

/** ساعة تُحدّث المكوّن كل ثانية (للعدادات والتقدم) */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** تنفيذ دوري (مثلاً إنهاء مهلة الطلبات) */
export function useInterval(fn: () => void, ms: number, enabled = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return;
    ref.current();
    const t = setInterval(() => ref.current(), ms);
    return () => clearInterval(t);
  }, [ms, enabled]);
}
