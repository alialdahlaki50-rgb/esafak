import { supabase } from './supabase';
import { REQ_STATUS } from './status';
import type { Ambulance, AmbulanceStatus, Center, EmergencyRequest, RequestStatus } from './types';

/** خطأ برسالة عربية جاهزة للعرض */
export class AppError extends Error {}

const MESSAGES: Record<string, string> = {
  AUTH_REQUIRED: 'يجب تسجيل الدخول أولاً.',
  PHONE_REQUIRED: 'أدخل رقم هاتف صحيح للتواصل.',
  INVALID_LOCATION: 'الموقع غير صالح. حدّد الموقع على الخريطة.',
  ACTIVE_REQUEST_EXISTS: 'لديك طلب نشط بالفعل. تابعه أو ألغِه قبل طلب جديد.',
  RATE_LIMITED: 'تجاوزت عدد الطلبات المسموح خلال ساعة. في الطوارئ اتصل بـ 122.',
  AMBULANCE_NOT_FOUND: 'السيارة غير موجودة.',
  AMBULANCE_NOT_AVAILABLE: 'لم تعد هذه السيارة متاحة (حُجزت أو تغيّرت حالتها). اختر بديلًا من القائمة.',
  REQUEST_NOT_FOUND: 'الطلب غير موجود.',
  FORBIDDEN: 'ليست لديك صلاحية لهذا الإجراء.',
  INVALID_TRANSITION: 'لا يمكن تنفيذ هذا الإجراء في الحالة الحالية للطلب.',
  REASON_REQUIRED: 'اختر سبب الرفض.',
  AMBULANCE_ON_MISSION: 'السيارة في مهمة حاليًا.',
  INVALID_STATUS: 'حالة غير مسموحة.',
  EMPTY: 'النص فارغ.',
};

function toAppError(e: { message?: string; details?: string | null } | null): AppError {
  const code = e?.message ?? '';
  if (code === 'ALREADY_HANDLED') {
    const [st, by] = (e?.details ?? '').split('|');
    const label = REQ_STATUS[st as RequestStatus]?.[0] ?? st;
    return new AppError(`تم التعامل مع الطلب مسبقًا: ${label}${by ? ` (${by})` : ''}. لم يُسجَّل قبول ثانٍ.`);
  }
  if (MESSAGES[code]) return new AppError(MESSAGES[code]);
  if (/fetch|network/i.test(code)) return new AppError('تعذّر الاتصال بالخادم. تحقق من الإنترنت، وفي الطوارئ اتصل بـ 122.');
  return new AppError('تعذّر تنفيذ العملية: ' + (code || 'خطأ غير معروف'));
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export const api = {
  book: (p: {
    ambulanceId: string; lat: number; lng: number; phone: string; contactName?: string;
    address?: string; forOther?: boolean; patientName?: string; note?: string; choice: 'center' | 'nearest';
  }) =>
    rpc<EmergencyRequest>('book_ambulance', {
      p_ambulance_id: p.ambulanceId, p_lat: p.lat, p_lng: p.lng, p_phone: p.phone,
      p_contact_name: p.contactName ?? null, p_address: p.address ?? null, p_for_other: !!p.forOther,
      p_patient_name: p.patientName ?? null, p_note: p.note ?? null, p_choice: p.choice,
    }),
  advance: (requestId: string, to: RequestStatus, reason?: string, hospitalId?: string) =>
    rpc<EmergencyRequest>('advance_request', {
      p_request_id: requestId, p_to: to, p_reason: reason ?? null, p_hospital_id: hospitalId ?? null,
    }),
  expireStale: () => rpc<number>('expire_stale_requests'),
  markSeen: (requestId: string) => rpc<void>('mark_request_seen', { p_request_id: requestId }),
  markReady: (ambulanceId: string) => rpc<Ambulance>('mark_ambulance_ready', { p_ambulance_id: ambulanceId }),
  setAmbulanceStatus: (ambulanceId: string, status: AmbulanceStatus) =>
    rpc<Ambulance>('set_ambulance_status', { p_ambulance_id: ambulanceId, p_status: status }),
  updateLocation: (lat: number, lng: number) => rpc<void>('update_ambulance_location', { p_lat: lat, p_lng: lng }),
  feedback: (requestId: string, text: string) => rpc<void>('submit_feedback', { p_request_id: requestId, p_text: text }),
  nearestCenter: (lat: number, lng: number) => rpc<Center | null>('nearest_center', { p_lat: lat, p_lng: lng }),
};

/** كتابة مباشرة في الجداول (مسموحة للإدارة فقط عبر RLS) */
export async function adminWrite<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw toAppError(error);
  return data;
}

export const errMsg = (e: unknown) => (e instanceof AppError ? e.message : toAppError(e as Error).message);
