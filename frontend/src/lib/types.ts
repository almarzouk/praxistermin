/** Response shapes used by the UI. Request bodies are generated from the API's OpenAPI document (lib/api-schema.d.ts). */
export type Role = 'admin' | 'mfa' | 'arzt';
export type AppointmentStatus = 'pending' | 'confirmed' | 'arrived' | 'in_room' | 'done' | 'no_show' | 'cancelled';
export type Insurance = 'gkv' | 'pkv' | 'selbst';

export interface Me {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isDemo: boolean;
  role: Role;
  practiceId: string;
  practitionerId: string | null;
  practice: { practiceId: string; name: string; slug: string; role: Role } | null;
  memberships: { practiceId: string; name: string; slug: string; role: Role }[];
}

export interface Practitioner {
  id: string;
  title: string;
  firstName: string;
  lastName: string;
  specialty: string;
  color: string;
  locationId: string;
  acceptsOnline: boolean;
  isActive: boolean;
}

export interface Location {
  id: string;
  name: string;
  street: string;
  zip: string;
  city: string;
  phone: string | null;
  isMain: boolean;
}

export interface Room {
  id: string;
  name: string;
  kind: string;
  locationId: string;
  isActive: boolean;
}

export interface AppointmentType {
  id: string;
  code: string;
  name: string;
  nameEn: string;
  description: string;
  category: string;
  durationMinutes: number;
  color: string;
  roomKind: string | null;
  deviceKind: string | null;
  insuranceTypes: Insurance[];
  recallMonths: number | null;
  isActive: boolean;
  rule: {
    onlineBookable: boolean;
    allowNewPatients: boolean;
    allowExistingPatients: boolean;
    minLeadMinutes: number;
    maxDaysAhead: number;
    cancelDeadlineHours: number;
    bufferMinutes: number;
  } | null;
  quotas: { id: string; weekday: number | null; maxPerDay: number }[];
  practitionerIds: string[];
}

export interface Slot {
  start: string;
  end: string;
  practitionerId: string;
  locationId: string;
  roomId: string | null;
}

export interface CalendarAppointment {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  source: string;
  practitionerId: string;
  roomId: string | null;
  patientId: string | null;
  typeName: string;
  typeColor: string;
  patientName: string;
  insuranceType: Insurance | null;
  seriesId: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PatientRow {
  id: string;
  patientNumber: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  insuranceType: Insurance;
  lastVisitAt: string | null;
  email: string | null;
  mobile: string | null;
  nextAppointment: string | null;
}

export interface QueueItem {
  appointmentId: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  practitionerId: string;
  practitionerName: string;
  locationId: string;
  typeName: string;
  typeColor: string;
  patientName: string;
  queueId: string | null;
  callNumber: number | null;
  queueStatus: 'waiting' | 'called' | 'in_room' | 'done' | 'left' | null;
  arrivedAt: string | null;
  calledAt: string | null;
  roomName: string | null;
  waitMinutes: number | null;
}

export interface Board {
  date: string;
  items: QueueItem[];
  stats: { expected: number; waiting: number; inRoom: number; done: number; noShow: number; avgWaitMinutes: number | null; longestWaitMinutes: number };
}

export interface DemoMessage {
  subject: string;
  body: string;
}
