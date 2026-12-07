import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { ROLE_LABEL } from '../lib/status';
import { Logo } from './icons';

export function Layout() {
  const { session, profile, signOut } = useAuth();
  const { conn } = useData();
  return (
    <>
      <header className="top">
        <Link className="brand" to="/"><Logo /> إسعافك</Link>
        {profile && <span className="role">{ROLE_LABEL[profile.role]}</span>}
        <span className="sp" />
        {session && (
          <span className={`conn conn-${conn}`} title="حالة الاتصال اللحظي">
            {conn === 'live' ? 'متصل' : conn === 'offline' ? 'غير متصل – البيانات قد لا تكون محدثة' : 'جارٍ الاتصال…'}
          </span>
        )}
        <a className="e122" href="tel:122" title="رقم الطوارئ الرسمي">طوارئ 122</a>
        {session && (
          <span className="who">
            <Link to="/profile">{profile?.full_name || 'حسابي'}</Link>
            <button className="mini bo" onClick={() => void signOut()}>خروج</button>
          </span>
        )}
      </header>
      {conn === 'offline' && session && (
        <div className="warn">انقطع الاتصال اللحظي بالخادم. ستُحدَّث البيانات تلقائيًا عند عودة الاتصال، وفي الطوارئ اتصل بـ 122.</div>
      )}
      <main id="view"><Outlet /></main>
    </>
  );
}
