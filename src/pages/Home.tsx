import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ROLE_HOME } from '../lib/status';

export function Home() {
  const { session, profile, loading, profileError, refreshProfile, signOut } = useAuth();
  const loc = useLocation();
  // رابط دخول منتهي أو غير صالح يعيد Supabase إلى هنا مع خطأ في الرابط
  if (!session && loc.hash.includes('error_description')) return <Navigate to={{ pathname: '/login', hash: loc.hash }} replace />;
  if (session && profile) return <Navigate to={ROLE_HOME[profile.role]} replace />;
  if (session && !profile) {
    return (
      <div className="narrow"><div className="card">
        {loading || !profileError ? <p>جارٍ تحميل حسابك…</p> : (
          <>
            <p className="err">تعذّر تحميل بيانات حسابك. حاول مجددًا، وإذا تكرر الخطأ أبلغ الإدارة.</p>
            <div className="row">
              <button className="bg" onClick={() => void refreshProfile()}>إعادة المحاولة</button>
              <button className="bo" onClick={() => void signOut()}>تسجيل الخروج</button>
            </div>
          </>
        )}
      </div></div>
    );
  }
  return (
    <div className="home">
      <section className="hero">
        <div>
          <h1>إسعافك</h1>
          <p>منصة تربط المواطن بالمركز الصحي وسيارة الإسعاف: يحدد المواطن موقعه على الخريطة ويختار سيارة جاهزة، فيصل الإنذار للمركز والسيارة معًا، ثم يتابع السيارة لحظة بلحظة حتى الوصول.</p>
          <p className="muted">المنصة لا تغني عن رقم الطوارئ الرسمي. في الحالات الحرجة اتصل بـ <a href="tel:122">122</a>.</p>
          <Link to="/login"><button className="br big">اطلب سيارة إسعاف</button></Link>
        </div>
      </section>
      <div className="roles">
        <div className="rc"><h3>المواطن</h3><p>تحديد موقع المريض، اختيار أقرب سيارة متاحة، إرسال الطلب والتتبع المباشر.</p></div>
        <div className="rc"><h3>المركز الصحي</h3><p>استقبال الطلبات بإنذار صوتي، القبول أو الرفض بسبب، إدارة حالة السيارات.</p></div>
        <div className="rc"><h3>طاقم الإسعاف</h3><p>إنذار المهمة، مراحل الانطلاق والوصول والنقل، ومشاركة موقع السيارة بالـ GPS.</p></div>
        <div className="rc"><h3>الإدارة المركزية</h3><p>متابعة كل المراكز والسيارات والطلبات المصعّدة، وإدارة المستخدمين والإعدادات.</p></div>
      </div>
      <p className="muted" style={{ marginTop: 16 }}>موظفو المراكز والطواقم: سجّلوا الدخول ثم تعيّن الإدارة أدواركم.</p>
    </div>
  );
}
