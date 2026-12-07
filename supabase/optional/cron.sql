-- اختياري: إنهاء مهلة الطلبات المعلقة على الخادم كل 30 ثانية حتى لو لم تكن أي لوحة مفتوحة.
-- فعّل أولاً: Supabase → Database → Extensions → pg_cron
select cron.schedule('esafak-expire-requests', '30 seconds', $$select public.expire_stale_requests()$$);
-- للإيقاف: select cron.unschedule('esafak-expire-requests');
