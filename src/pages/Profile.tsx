import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { ROLE_LABEL } from '../lib/status';
import { useData } from '../lib/data';

/** إكمال أو تعديل الاسم ورقم الهاتف */
export function ProfilePage({ first }: { first?: boolean }) {
  const { profile, refreshProfile } = useAuth();
  const { centerName, ambulances } = useData();
  const nav = useNavigate();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!profile) return null;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    const { error } = await supabase.from('profiles')
      .update({ full_name: name.trim(), phone: phone.trim() || null }).eq('id', profile!.id);
    setBusy(false);
    if (error) { setErr('تعذّر الحفظ: ' + error.message); return; }
    await refreshProfile();
    if (!first) nav(-1);
  }

  const amb = ambulances.find((a) => a.id === profile.ambulance_id);
  return (
    <div className="narrow">
      <h2>{first ? 'أكمل بياناتك' : 'حسابي'}</h2>
      <form className="card" onSubmit={save}>
        {first && <p className="muted">نحتاج اسمك ورقم هاتفك ليتواصل معك المسعفون عند الطلب.</p>}
        <label htmlFor="pn">الاسم الكامل</label>
        <input id="pn" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <label htmlFor="pp">رقم الهاتف</label>
        <input id="pp" dir="ltr" inputMode="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07xx xxx xxxx" />
        <button className="bg big" disabled={busy}>حفظ</button>
        {err && <p className="err">{err}</p>}
      </form>
      <dl className="kv card">
        <dt>الدور</dt><dd>{ROLE_LABEL[profile.role]}</dd>
        {profile.center_id && <><dt>المركز</dt><dd>{centerName(profile.center_id)}</dd></>}
        {amb && <><dt>السيارة</dt><dd>{amb.code}</dd></>}
        <dt>الدخول عبر</dt><dd dir="ltr">{profile.email || profile.phone}</dd>
      </dl>
      {profile.role === 'citizen' && <p className="muted">إذا كنت موظف مركز أو مسعفًا، اطلب من الإدارة تعيين دورك في المنصة.</p>}
    </div>
  );
}
