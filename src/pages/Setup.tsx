export function SetupScreen() {
  return (
    <div className="home">
      <h1 style={{ color: 'var(--g)' }}>إسعافك</h1>
      <div className="card">
        <h3>المنصة تحتاج إعداد الاتصال بقاعدة البيانات</h3>
        <p>لم يُعثر على المتغيرين <code dir="ltr">VITE_SUPABASE_URL</code> و <code dir="ltr">VITE_SUPABASE_ANON_KEY</code>.</p>
        <ol>
          <li>أنشئ مشروعًا في Supabase وشغّل ملف قاعدة البيانات من مجلد <code dir="ltr">supabase/migrations</code>.</li>
          <li>انسخ القيمتين من Supabase → Project Settings → API.</li>
          <li>ضعهما في Vercel → Settings → Environment Variables (أو في ملف <code dir="ltr">.env.local</code> على جهازك)، ثم أعد النشر.</li>
        </ol>
        <p className="muted">التفاصيل الكاملة في ملف README داخل المستودع.</p>
      </div>
    </div>
  );
}
