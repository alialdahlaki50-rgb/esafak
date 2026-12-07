import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { env } from '../lib/env';
import { useAuth } from '../lib/auth';
import { isNative, WEB_URL } from '../lib/native';

export function Login() {
  const { session } = useAuth();
  const loc = useLocation();
  const [method, setMethod] = useState<'email' | 'phone'>(env.phoneOtp ? 'phone' : 'email');
  const [id, setId] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const linkErr = new URLSearchParams(window.location.hash.slice(1)).get('error_description');
  if (session) return <Navigate to={(loc.state as { from?: string })?.from || '/'} replace />;

  const normPhone = (p: string) => {
    const d = p.replace(/[^\d+]/g, '');
    if (d.startsWith('+')) return d;
    if (d.startsWith('00')) return '+' + d.slice(2);
    if (d.startsWith('0')) return '+964' + d.slice(1); // رقم عراقي محلي 07xx
    return '+964' + d;
  };

  async function send(e: FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    const { error } = method === 'email'
      ? await supabase.auth.signInWithOtp({ email: id.trim(), options: { emailRedirectTo: isNative ? WEB_URL : window.location.origin } })
      : await supabase.auth.signInWithOtp({ phone: normPhone(id) });
    setBusy(false);
    if (error) setErr(/rate/i.test(error.message) ? 'طلبات كثيرة، انتظر دقيقة ثم أعد المحاولة.' : 'تعذّر إرسال الرمز: ' + error.message);
    else setSent(true);
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    const { error } = method === 'email'
      ? await supabase.auth.verifyOtp({ email: id.trim(), token: code.trim(), type: 'email' })
      : await supabase.auth.verifyOtp({ phone: normPhone(id), token: code.trim(), type: 'sms' });
    setBusy(false);
    if (error) setErr('الرمز غير صحيح أو منتهي الصلاحية.');
  }

  return (
    <div className="narrow">
      <h2>تسجيل الدخول</h2>
      <div className="card">
        {env.phoneOtp && !sent && (
          <div className="tabs" role="tablist">
            <button className={method === 'phone' ? 'on' : ''} onClick={() => setMethod('phone')}>رقم الهاتف</button>
            <button className={method === 'email' ? 'on' : ''} onClick={() => setMethod('email')}>البريد الإلكتروني</button>
          </div>
        )}
        {!sent ? (
          <form onSubmit={send}>
            <label htmlFor="lid">{method === 'email' ? 'البريد الإلكتروني' : 'رقم الهاتف'}</label>
            <input id="lid" dir="ltr" required autoFocus value={id} onChange={(e) => setId(e.target.value)}
              type={method === 'email' ? 'email' : 'tel'} inputMode={method === 'email' ? 'email' : 'tel'}
              placeholder={method === 'email' ? 'name@example.com' : '07xx xxx xxxx'} />
            <button className="bg big" disabled={busy}>{busy ? 'جارٍ الإرسال…' : 'أرسل رمز الدخول'}</button>
          </form>
        ) : (
          <form onSubmit={verify}>
            {method === 'email' ? (
              <>
                <p>أرسلنا رسالة دخول إلى <b dir="ltr">{id}</b>.</p>
                {isNative ? (
                  <p><b>اكتب هنا الرمز المكوّن من 6 أرقام</b> الموجود في الرسالة. إذا لم تجدها فتحقق من مجلد Spam.</p>
                ) : (
                  <>
                    <p><b>افتح الرسالة واضغط الرابط</b> فتدخل مباشرة. افتحها على نفس الجهاز والمتصفح إن أمكن، وإذا لم تجدها فتحقق من مجلد Spam.</p>
                    <p className="muted">إذا كانت الرسالة تحتوي رمزًا من 6 أرقام يمكنك كتابته هنا بدل الرابط:</p>
                  </>
                )}
              </>
            ) : <p>أرسلنا رمز دخول إلى <b dir="ltr">{id}</b>.</p>}
            <label htmlFor="lcode">رمز التحقق</label>
            <input id="lcode" dir="ltr" inputMode="numeric" autoComplete="one-time-code" required autoFocus
              value={code} onChange={(e) => setCode(e.target.value)} maxLength={10} />
            <button className="bg big" disabled={busy}>{busy ? 'جارٍ التحقق…' : 'دخول'}</button>
            <button type="button" className="bo big" onClick={() => { setSent(false); setCode(''); }}>تغيير {method === 'email' ? 'البريد' : 'الرقم'}</button>
          </form>
        )}
        {err && <p className="err">{err}</p>}
        {!err && linkErr && !sent && <p className="err">رابط الدخول غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.</p>}
      </div>
      <p className="muted">في حالة طوارئ لا تنتظر التسجيل: اتصل فورًا بالرقم <a href="tel:122">122</a>.</p>
    </div>
  );
}
