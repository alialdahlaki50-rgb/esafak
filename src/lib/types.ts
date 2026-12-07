export type Role = 'citizen' | 'center_staff' | 'crew' | 'admin';

export type AmbulanceStatus =
  | 'AVAILABLE' | 'RESERVED' | 'ASSIGNED' | 'BUSY' | 'OUT_OF_SERVICE' | 'MAINTENANCE';

export type RequestStatus =
  | 'PENDING' | 'ACCEPTED' | 'ACKNOWLEDGED' | 'EN_ROUTE' | 'ARRIVED'
  | 'TRANSPORTING' | 'AT_HOSPITAL' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';

export interface LatLng { lat: number; lng: number }

export interface Center extends LatLng {
  id: string; name: string; phone: string | null; active: boolean; created_at: string;
}

export interface Hospital extends LatLng {
  id: string; name: string; active: boolean; created_at: string;
}

export interface Ambulance extends LatLng {
  id: string;
  code: string;
  plate: string | null;
  kind: string;
  center_id: string;
  status: AmbulanceStatus;
  awaiting_ready: boolean;
  medic_name: string | null;
  driver_name: string | null;
  location_updated_at: string | null;
  current_request_id: string | null;
  updated_at: string;
  created_at: string;
}

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  role: Role;
  center_id: string | null;
  ambulance_id: string | null;
  created_at: string;
}

export interface EmergencyRequest extends LatLng {
  id: string;
  no: string;
  requester_id: string;
  contact_name: string;
  phone: string;
  for_other: boolean;
  patient_name: string | null;
  note: string | null;
  address: string | null;
  ambulance_id: string;
  center_id: string;
  choice: 'center' | 'nearest';
  status: RequestStatus;
  status_times: Partial<Record<RequestStatus, string>>;
  accepted_by: string | null;
  accepted_by_label: string | null;
  reject_reason: string | null;
  hospital_id: string | null;
  seen_center_at: string | null;
  seen_crew_at: string | null;
  feedback: string | null;
  feedback_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Settings { id: number; request_timeout_sec: number; updated_at: string }
