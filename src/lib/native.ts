import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

// هل نعمل داخل تطبيق الهاتف (Android / iOS) وليس في المتصفح؟
export const isNative = Capacitor.isNativePlatform();

// رابط المنصة على الإنترنت: روابط الدخول في البريد تفتح هنا لأن التطبيق لا يستقبل الروابط.
export const WEB_URL = 'https://esafak.vercel.app';

// زر الرجوع في Android: يرجع صفحة، وإذا لم يبقَ شيء يغلق التطبيق.
export function setupNative() {
  if (!isNative) return;
  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else App.exitApp();
  });
}
