import type { CapacitorConfig } from '@capacitor/cli';

// إعداد تطبيق الهاتف (Android / iOS) من نفس كود المنصة.
// الخطوات في README تحت «تطبيق الهاتف».
const config: CapacitorConfig = {
  appId: 'iq.esafak.app',
  appName: 'إسعافك',
  webDir: 'dist',
  android: { allowMixedContent: false },
};

export default config;
