-- مشاريع Supabase الجديدة لا تمنح أدوار الواجهة (authenticated) صلاحيات على الجداول تلقائيًا.
-- نمنح فقط ما يحتاجه التطبيق؛ سياسات RLS تبقى هي التي تحدد أي صفوف يراها أو يعدّلها كل مستخدم.
grant select on public.centers, public.hospitals, public.ambulances, public.profiles,
  public.requests, public.request_events, public.settings to authenticated;
grant insert, update, delete on public.centers, public.hospitals, public.ambulances to authenticated;
grant update on public.profiles, public.settings to authenticated;
