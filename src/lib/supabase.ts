import { createClient } from '@supabase/supabase-js';
import { env, isConfigured } from './env';

// عند غياب الإعداد نعرض شاشة إرشاد بدل الانهيار (انظر App.tsx)
export const supabase = createClient(
  env.supabaseUrl || 'http://localhost:54321',
  env.supabaseAnonKey || 'missing-key',
  {
    auth: { persistSession: isConfigured, autoRefreshToken: isConfigured, detectSessionInUrl: true },
    realtime: { params: { eventsPerSecond: 10 } },
  },
);
