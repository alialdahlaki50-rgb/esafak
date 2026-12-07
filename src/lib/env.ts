export const env = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
  googleMapsKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined,
  googleMapId: (import.meta.env.VITE_GOOGLE_MAP_ID as string | undefined) || 'DEMO_MAP_ID',
  // OpenStreetMap (تُستخدم عند غياب مفتاح Google). يمكن استبدالها بمزود مدفوع لاحقًا عند زيادة الاستخدام
  tileUrl: (import.meta.env.VITE_TILE_URL as string | undefined) || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  tileAttribution: (import.meta.env.VITE_TILE_ATTRIBUTION as string | undefined) || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  osrmUrl: (import.meta.env.VITE_OSRM_URL as string | undefined) || 'https://router.project-osrm.org',
  geocoderUrl: (import.meta.env.VITE_GEOCODER_URL as string | undefined) || 'https://nominatim.openstreetmap.org',
  phoneOtp: import.meta.env.VITE_ENABLE_PHONE_OTP === 'true',
};

export const isConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
