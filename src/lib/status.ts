import type { AmbulanceStatus, RequestStatus, Role } from './types';

export type Tone = 'g' | 'r' | 'a' | 'x';

export const AMB_STATUS: Record<AmbulanceStatus, [string, Tone]> = {
  AVAILABLE: ['متاحة', 'g'],
  RESERVED: ['محجوزة مؤقتًا', 'a'],
  ASSIGNED: ['مخصصة لمهمة', 'r'],
  BUSY: ['مشغولة', 'r'],
  OUT_OF_SERVICE: ['خارج الخدمة', 'x'],
  MAINTENANCE: ['تحت الصيانة', 'x'],
};

export const REQ_STATUS: Record<RequestStatus, [string, Tone]> = {
  PENDING: ['بانتظار الموافقة', 'a'],
  ACCEPTED: ['مقبول', 'g'],
  ACKNOWLEDGED: ['تم استلام المهمة', 'g'],
  EN_ROUTE: ['في الطريق', 'g'],
  ARRIVED: ['وصل إلى المريض', 'g'],
  TRANSPORTING: ['نقل المريض', 'g'],
  AT_HOSPITAL: ['في المستشفى', 'g'],
  COMPLETED: ['مكتمل', 'x'],
  REJECTED: ['مرفوض', 'r'],
  CANCELLED: ['ملغى', 'x'],
  EXPIRED: ['انتهت المهلة', 'r'],
};

export const ACTIVE: RequestStatus[] = [
  'PENDING', 'ACCEPTED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ARRIVED', 'TRANSPORTING', 'AT_HOSPITAL',
];
export const isActive = (s: RequestStatus) => ACTIVE.includes(s);

// الخطوة التالية للطاقم في كل مرحلة
export const CREW_NEXT: Partial<Record<RequestStatus, { to: RequestStatus; label: string }[]>> = {
  ACCEPTED: [{ to: 'ACKNOWLEDGED', label: 'تأكيد استلام المهمة' }],
  ACKNOWLEDGED: [{ to: 'EN_ROUTE', label: 'انطلقنا نحو المريض' }],
  EN_ROUTE: [{ to: 'ARRIVED', label: 'وصلنا إلى المريض' }],
  ARRIVED: [
    { to: 'TRANSPORTING', label: 'نقل المريض إلى المستشفى' },
    { to: 'COMPLETED', label: 'إنهاء المهمة دون نقل' },
  ],
  TRANSPORTING: [{ to: 'AT_HOSPITAL', label: 'وصلنا إلى المستشفى' }],
  AT_HOSPITAL: [{ to: 'COMPLETED', label: 'إنهاء المهمة' }],
};

export const ROLE_LABEL: Record<Role, string> = {
  citizen: 'مواطن',
  center_staff: 'موظف مركز صحي',
  crew: 'طاقم سيارة إسعاف',
  admin: 'الإدارة المركزية',
};

export const ROLE_HOME: Record<Role, string> = {
  citizen: '/citizen',
  center_staff: '/center',
  crew: '/crew',
  admin: '/admin',
};

export const REJECT_REASONS = [
  'السيارة غير جاهزة فعليًا',
  'الموقع خارج نطاق التغطية',
  'طلب مكرر أو غير جدي',
  'سبب آخر',
];
