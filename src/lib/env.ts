export const env = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
  googleMapsKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined,
  googleMapId: (import.meta.env.VITE_GOOGLE_MAP_ID as string | undefined) || 'DEMO_MAP_ID',
  phoneOtp: import.meta.env.VITE_ENABLE_PHONE_OTP === 'true',
};

export const isConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
