import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import { Preferences } from '@capacitor/preferences';
import { App } from '@capacitor/app';
import { env, isConfigured } from './env';
import { isNative } from './native';

// في تطبيق الهاتف نحفظ جلسة الدخول في تخزين التطبيق الدائم (لا يمسحه النظام مثل ذاكرة المتصفح)
// حتى يبقى المستخدم مسجّلًا دخوله إلى أن يضغط «خروج».
const nativeStorage: SupportedStorage = {
  getItem: async (key) => (await Preferences.get({ key })).value,
  setItem: async (key, value) => { await Preferences.set({ key, value }); },
  removeItem: async (key) => { await Preferences.remove({ key }); },
};

// عند غياب الإعداد نعرض شاشة إرشاد بدل الانهيار (انظر App.tsx)
export const supabase = createClient(
  env.supabaseUrl || 'http://localhost:54321',
  env.supabaseAnonKey || 'missing-key',
  {
    auth: {
      persistSession: isConfigured,
      autoRefreshToken: isConfigured,
      detectSessionInUrl: !isNative,
      ...(isNative ? { storage: nativeStorage } : {}),
    },
    realtime: { params: { eventsPerSecond: 10 } },
  },
);

// في الهاتف: نجدد الجلسة عند فتح التطبيق ونوقف التجديد وهو في الخلفية.
if (isNative && isConfigured) {
  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
