import { sql } from 'drizzle-orm';
import {
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/** PostgreSQL tstzrange, written as '[start,end)'. Used for double-booking protection. */
const tstzrange = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'tstzrange';
  },
});
const citext = customType<{ data: string }>({
  dataType() {
    return 'citext';
  },
});

const id = () => uuid('id').primaryKey().defaultRandom();
const practiceId = () => uuid('practice_id').notNull().references(() => practices.id, { onDelete: 'cascade' });
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const ts = (name: string) => timestamp(name, { withTimezone: true });

export const roleEnum = pgEnum('member_role', ['admin', 'mfa', 'arzt']);
export const appointmentStatusEnum = pgEnum('appointment_status', [
  'pending',
  'confirmed',
  'arrived',
  'in_room',
  'done',
  'no_show',
  'cancelled',
]);
export const bookingSourceEnum = pgEnum('booking_source', ['online', 'phone', 'walk_in', 'recall', 'waitlist']);
export const insuranceEnum = pgEnum('insurance_type', ['gkv', 'pkv', 'selbst']);
export const channelEnum = pgEnum('channel', ['email', 'sms']);
export const consentPurposeEnum = pgEnum('consent_purpose', ['reminder', 'recall', 'privacy_notice']);
export const resourceKindEnum = pgEnum('resource_kind', ['practitioner', 'room', 'device']);
export const queueStatusEnum = pgEnum('queue_status', ['waiting', 'called', 'in_room', 'done', 'left']);
export const notificationStatusEnum = pgEnum('notification_status', ['queued', 'sent', 'skipped', 'failed']);

// ---------- Core ----------
export const practices = pgTable('practices', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  specialty: text('specialty').notNull(),
  state: text('state').notNull(), // Bundesland code, e.g. NI
  street: text('street').notNull(),
  zip: text('zip').notNull(),
  city: text('city').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  website: text('website'),
  slotStepMinutes: smallint('slot_step_minutes').notNull().default(10),
  bookingEnabled: boolean('booking_enabled').notNull().default(true),
  createdAt: createdAt(),
});

export const locations = pgTable('locations', {
  id: id(),
  practiceId: practiceId(),
  name: text('name').notNull(),
  street: text('street').notNull(),
  zip: text('zip').notNull(),
  city: text('city').notNull(),
  phone: text('phone'),
  isMain: boolean('is_main').notNull().default(false),
  createdAt: createdAt(),
});

export const users = pgTable('users', {
  id: id(),
  email: citext('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  locale: text('locale').notNull().default('de'),
  isDemo: boolean('is_demo').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: ts('last_login_at'),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  'memberships',
  {
    id: id(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    practiceId: practiceId(),
    role: roleEnum('role').notNull(),
    practitionerId: uuid('practitioner_id'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('memberships_user_practice').on(t.userId, t.practiceId)],
);

export const refreshTokens = pgTable('refresh_tokens', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  practiceId: uuid('practice_id').notNull(),
  familyId: uuid('family_id').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: ts('expires_at').notNull(),
  revokedAt: ts('revoked_at'),
  createdAt: createdAt(),
});

export const auditEvents = pgTable(
  'audit_events',
  {
    id: id(),
    practiceId: practiceId(),
    userId: uuid('user_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    ip: text('ip'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index('audit_practice_created').on(t.practiceId, t.createdAt)],
);

// ---------- Resources ----------
export const practitioners = pgTable('practitioners', {
  id: id(),
  practiceId: practiceId(),
  locationId: uuid('location_id').notNull().references(() => locations.id),
  title: text('title').notNull().default(''),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  specialty: text('specialty').notNull(),
  color: text('color').notNull().default('#2563eb'),
  acceptsOnline: boolean('accepts_online').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const rooms = pgTable('rooms', {
  id: id(),
  practiceId: practiceId(),
  locationId: uuid('location_id').notNull().references(() => locations.id),
  name: text('name').notNull(),
  kind: text('kind').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const devices = pgTable('devices', {
  id: id(),
  practiceId: practiceId(),
  locationId: uuid('location_id').notNull().references(() => locations.id),
  name: text('name').notNull(),
  kind: text('kind').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const workingHours = pgTable(
  'working_hours',
  {
    id: id(),
    practiceId: practiceId(),
    practitionerId: uuid('practitioner_id').notNull().references(() => practitioners.id, { onDelete: 'cascade' }),
    locationId: uuid('location_id').notNull().references(() => locations.id),
    weekday: smallint('weekday').notNull(), // 1 = Monday … 7 = Sunday (ISO)
    startTime: text('start_time').notNull(), // HH:MM local practice time
    endTime: text('end_time').notNull(),
    validFrom: date('valid_from'),
    validTo: date('valid_to'),
  },
  (t) => [index('wh_practitioner').on(t.practitionerId, t.weekday)],
);

export const absences = pgTable('absences', {
  id: id(),
  practiceId: practiceId(),
  practitionerId: uuid('practitioner_id').notNull().references(() => practitioners.id, { onDelete: 'cascade' }),
  startsAt: ts('starts_at').notNull(),
  endsAt: ts('ends_at').notNull(),
  reason: text('reason').notNull(), // urlaub | krank | fortbildung | sonstiges
  note: text('note'),
  createdAt: createdAt(),
});

/** Global reference data: one calendar per Bundesland. Not tenant data, so no RLS. */
export const holidayCalendars = pgTable('holiday_calendars', {
  id: id(),
  state: text('state').notNull().unique(),
  name: text('name').notNull(),
});

export const publicHolidays = pgTable(
  'public_holidays',
  {
    id: id(),
    calendarId: uuid('calendar_id').notNull().references(() => holidayCalendars.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    name: text('name').notNull(),
  },
  (t) => [uniqueIndex('holiday_calendar_date').on(t.calendarId, t.date)],
);

// ---------- Appointments ----------
export const appointmentTypes = pgTable('appointment_types', {
  id: id(),
  practiceId: practiceId(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  nameEn: text('name_en').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull(), // akut | vorsorge | kontrolle | impfung | erstgespraech | eingriff | sprechstunde
  durationMinutes: smallint('duration_minutes').notNull(),
  color: text('color').notNull().default('#0ea5e9'),
  roomKind: text('room_kind'),
  deviceKind: text('device_kind'),
  insuranceTypes: text('insurance_types').array().notNull().default(sql`'{gkv,pkv,selbst}'`),
  recallMonths: smallint('recall_months'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const appointmentTypePractitioners = pgTable(
  'appointment_type_practitioners',
  {
    practiceId: practiceId(),
    appointmentTypeId: uuid('appointment_type_id').notNull().references(() => appointmentTypes.id, { onDelete: 'cascade' }),
    practitionerId: uuid('practitioner_id').notNull().references(() => practitioners.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.appointmentTypeId, t.practitionerId] })],
);

export const bookingRules = pgTable('booking_rules', {
  id: id(),
  practiceId: practiceId(),
  appointmentTypeId: uuid('appointment_type_id').notNull().unique().references(() => appointmentTypes.id, { onDelete: 'cascade' }),
  onlineBookable: boolean('online_bookable').notNull().default(true),
  allowNewPatients: boolean('allow_new_patients').notNull().default(true),
  allowExistingPatients: boolean('allow_existing_patients').notNull().default(true),
  minLeadMinutes: integer('min_lead_minutes').notNull().default(120),
  maxDaysAhead: integer('max_days_ahead').notNull().default(60),
  cancelDeadlineHours: integer('cancel_deadline_hours').notNull().default(24),
  bufferMinutes: smallint('buffer_minutes').notNull().default(0),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const dailyQuotas = pgTable('daily_quotas', {
  id: id(),
  practiceId: practiceId(),
  appointmentTypeId: uuid('appointment_type_id').notNull().references(() => appointmentTypes.id, { onDelete: 'cascade' }),
  weekday: smallint('weekday'), // null = every day
  maxPerDay: smallint('max_per_day').notNull(),
});

export const patients = pgTable(
  'patients',
  {
    id: id(),
    practiceId: practiceId(),
    patientNumber: text('patient_number').notNull(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    birthDate: date('birth_date').notNull(),
    insuranceType: insuranceEnum('insurance_type').notNull(),
    lastVisitAt: ts('last_visit_at'),
    mergedIntoId: uuid('merged_into_id'),
    anonymizedAt: ts('anonymized_at'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('patients_number').on(t.practiceId, t.patientNumber),
    index('patients_name').on(t.practiceId, t.lastName, t.firstName),
  ],
);

export const patientContacts = pgTable('patient_contacts', {
  id: id(),
  practiceId: practiceId(),
  patientId: uuid('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // email | mobile | phone
  value: text('value').notNull(),
  isPrimary: boolean('is_primary').notNull().default(true),
  createdAt: createdAt(),
});

export const appointmentSeries = pgTable('appointment_series', {
  id: id(),
  practiceId: practiceId(),
  patientId: uuid('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
  appointmentTypeId: uuid('appointment_type_id').notNull().references(() => appointmentTypes.id),
  title: text('title').notNull(),
  count: smallint('count').notNull(),
  intervalDays: smallint('interval_days').notNull(),
  createdBy: uuid('created_by'),
  createdAt: createdAt(),
});

export const appointments = pgTable(
  'appointments',
  {
    id: id(),
    practiceId: practiceId(),
    locationId: uuid('location_id').notNull().references(() => locations.id),
    appointmentTypeId: uuid('appointment_type_id').notNull().references(() => appointmentTypes.id),
    practitionerId: uuid('practitioner_id').notNull().references(() => practitioners.id),
    roomId: uuid('room_id').references(() => rooms.id),
    deviceId: uuid('device_id').references(() => devices.id),
    patientId: uuid('patient_id').references(() => patients.id, { onDelete: 'set null' }),
    seriesId: uuid('series_id').references(() => appointmentSeries.id, { onDelete: 'set null' }),
    startsAt: ts('starts_at').notNull(),
    endsAt: ts('ends_at').notNull(),
    status: appointmentStatusEnum('status').notNull().default('confirmed'),
    source: bookingSourceEnum('source').notNull(),
    insuranceType: insuranceEnum('insurance_type'),
    orgNote: text('org_note'),
    reminderSentAt: ts('reminder_sent_at'),
    cancelledAt: ts('cancelled_at'),
    cancelReason: text('cancel_reason'),
    createdBy: uuid('created_by'),
    anonymizedAt: ts('anonymized_at'),
    createdAt: createdAt(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('appointments_practice_start').on(t.practiceId, t.startsAt),
    index('appointments_practitioner_start').on(t.practitionerId, t.startsAt),
    index('appointments_patient').on(t.patientId),
  ],
);

export const blocks = pgTable('blocks', {
  id: id(),
  practiceId: practiceId(),
  practitionerId: uuid('practitioner_id').references(() => practitioners.id, { onDelete: 'cascade' }),
  roomId: uuid('room_id').references(() => rooms.id, { onDelete: 'cascade' }),
  startsAt: ts('starts_at').notNull(),
  endsAt: ts('ends_at').notNull(),
  reason: text('reason').notNull(),
  createdBy: uuid('created_by'),
  createdAt: createdAt(),
});

/**
 * One row per resource an appointment (or block) occupies. The EXCLUDE constraint added in the
 * custom migration makes overlapping active periods for the same resource impossible.
 */
export const appointmentResources = pgTable(
  'appointment_resources',
  {
    id: id(),
    practiceId: practiceId(),
    appointmentId: uuid('appointment_id').references(() => appointments.id, { onDelete: 'cascade' }),
    blockId: uuid('block_id').references(() => blocks.id, { onDelete: 'cascade' }),
    resourceKind: resourceKindEnum('resource_kind').notNull(),
    resourceId: uuid('resource_id').notNull(),
    period: tstzrange('period').notNull(),
    active: boolean('active').notNull().default(true),
  },
  (t) => [index('ar_appointment').on(t.appointmentId)],
);

export const appointmentStatusEvents = pgTable(
  'appointment_status_events',
  {
    id: id(),
    practiceId: practiceId(),
    appointmentId: uuid('appointment_id').notNull().references(() => appointments.id, { onDelete: 'cascade' }),
    fromStatus: appointmentStatusEnum('from_status'),
    toStatus: appointmentStatusEnum('to_status').notNull(),
    actorUserId: uuid('actor_user_id'),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('ase_appointment').on(t.appointmentId)],
);

export const waitlistEntries = pgTable('waitlist_entries', {
  id: id(),
  practiceId: practiceId(),
  patientId: uuid('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
  appointmentTypeId: uuid('appointment_type_id').notNull().references(() => appointmentTypes.id),
  practitionerId: uuid('practitioner_id').references(() => practitioners.id),
  earliestDate: date('earliest_date').notNull(),
  latestDate: date('latest_date').notNull(),
  status: text('status').notNull().default('waiting'), // waiting | offered | booked | expired | cancelled
  offerTokenHash: text('offer_token_hash'),
  offerStartsAt: ts('offer_starts_at'),
  offerPractitionerId: uuid('offer_practitioner_id'),
  offerExpiresAt: ts('offer_expires_at'),
  bookedAppointmentId: uuid('booked_appointment_id'),
  createdAt: createdAt(),
});

export const bookingTokens = pgTable('booking_tokens', {
  id: id(),
  practiceId: practiceId(),
  appointmentId: uuid('appointment_id').notNull().references(() => appointments.id, { onDelete: 'cascade' }),
  purpose: text('purpose').notNull(), // confirm | manage
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  createdAt: createdAt(),
});

// ---------- Consents ----------
export const consentTexts = pgTable('consent_texts', {
  id: id(),
  practiceId: practiceId(),
  purpose: consentPurposeEnum('purpose').notNull(),
  channel: channelEnum('channel'),
  version: smallint('version').notNull(),
  body: text('body').notNull(),
  bodyEn: text('body_en').notNull(),
  isCurrent: boolean('is_current').notNull().default(true),
  createdAt: createdAt(),
});

export const consents = pgTable(
  'consents',
  {
    id: id(),
    practiceId: practiceId(),
    patientId: uuid('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    consentTextId: uuid('consent_text_id').notNull().references(() => consentTexts.id),
    purpose: consentPurposeEnum('purpose').notNull(),
    channel: channelEnum('channel'),
    grantedAt: ts('granted_at').notNull().defaultNow(),
    withdrawnAt: ts('withdrawn_at'),
    source: text('source').notNull(), // online | reception | link
  },
  (t) => [index('consents_patient').on(t.patientId, t.purpose)],
);

export const patientNotes = pgTable('patient_notes', {
  id: id(),
  practiceId: practiceId(),
  patientId: uuid('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
  authorUserId: uuid('author_user_id'),
  body: text('body').notNull(),
  createdAt: createdAt(),
});

// ---------- Waiting room ----------
export const checkIns = pgTable('check_ins', {
  id: id(),
  practiceId: practiceId(),
  appointmentId: uuid('appointment_id').notNull().unique().references(() => appointments.id, { onDelete: 'cascade' }),
  method: text('method').notNull(), // reception | qr
  checkedInAt: ts('checked_in_at').notNull().defaultNow(),
  byUserId: uuid('by_user_id'),
});

export const callNumbers = pgTable(
  'call_numbers',
  {
    practiceId: practiceId(),
    locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'cascade' }),
    serviceDate: date('service_date').notNull(),
    lastNumber: integer('last_number').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.locationId, t.serviceDate] })],
);

export const queueEntries = pgTable(
  'queue_entries',
  {
    id: id(),
    practiceId: practiceId(),
    locationId: uuid('location_id').notNull().references(() => locations.id),
    appointmentId: uuid('appointment_id').notNull().unique().references(() => appointments.id, { onDelete: 'cascade' }),
    serviceDate: date('service_date').notNull(),
    callNumber: integer('call_number').notNull(),
    status: queueStatusEnum('status').notNull().default('waiting'),
    roomId: uuid('room_id').references(() => rooms.id),
    arrivedAt: ts('arrived_at').notNull().defaultNow(),
    calledAt: ts('called_at'),
    startedAt: ts('started_at'),
    finishedAt: ts('finished_at'),
  },
  (t) => [uniqueIndex('queue_number').on(t.locationId, t.serviceDate, t.callNumber)],
);

export const displayScreens = pgTable('display_screens', {
  id: id(),
  practiceId: practiceId(),
  locationId: uuid('location_id').notNull().references(() => locations.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  publicKey: text('public_key').notNull().unique(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

// ---------- Communication ----------
export const notificationTemplates = pgTable(
  'notification_templates',
  {
    id: id(),
    practiceId: practiceId(),
    kind: text('kind').notNull(),
    channel: channelEnum('channel').notNull(),
    language: text('language').notNull().default('de'),
    subject: text('subject').notNull(),
    body: text('body').notNull(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('template_kind').on(t.practiceId, t.kind, t.channel, t.language)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    practiceId: practiceId(),
    patientId: uuid('patient_id').references(() => patients.id, { onDelete: 'set null' }),
    appointmentId: uuid('appointment_id').references(() => appointments.id, { onDelete: 'set null' }),
    kind: text('kind').notNull(),
    channel: channelEnum('channel').notNull(),
    recipient: text('recipient').notNull(),
    subject: text('subject').notNull(),
    body: text('body').notNull(),
    status: notificationStatusEnum('status').notNull().default('queued'),
    skipReason: text('skip_reason'),
    sentAt: ts('sent_at'),
    createdAt: createdAt(),
  },
  (t) => [index('notifications_practice_created').on(t.practiceId, t.createdAt)],
);

export const reminderRules = pgTable('reminder_rules', {
  id: id(),
  practiceId: practiceId(),
  channel: channelEnum('channel').notNull(),
  hoursBefore: smallint('hours_before').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const recallCampaigns = pgTable('recall_campaigns', {
  id: id(),
  practiceId: practiceId(),
  name: text('name').notNull(),
  category: text('category').notNull(), // vorsorge | impfung | kontrolle
  appointmentTypeId: uuid('appointment_type_id').notNull().references(() => appointmentTypes.id),
  monthsSinceLastVisit: smallint('months_since_last_visit').notNull(),
  channel: channelEnum('channel').notNull(),
  status: text('status').notNull().default('draft'), // draft | sending | sent
  createdBy: uuid('created_by'),
  sentAt: ts('sent_at'),
  createdAt: createdAt(),
});

export const recallTargets = pgTable(
  'recall_targets',
  {
    id: id(),
    practiceId: practiceId(),
    campaignId: uuid('campaign_id').notNull().references(() => recallCampaigns.id, { onDelete: 'cascade' }),
    patientId: uuid('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('pending'), // pending | sent | skipped | booked | opted_out
    tokenHash: text('token_hash'),
    sentAt: ts('sent_at'),
    bookedAppointmentId: uuid('booked_appointment_id'),
  },
  (t) => [uniqueIndex('recall_target_unique').on(t.campaignId, t.patientId)],
);

export const recallEvents = pgTable('recall_events', {
  id: id(),
  practiceId: practiceId(),
  campaignId: uuid('campaign_id').notNull().references(() => recallCampaigns.id, { onDelete: 'cascade' }),
  targetId: uuid('target_id').references(() => recallTargets.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // sent | skipped_no_consent | booked | consent_withdrawn
  createdAt: createdAt(),
});

// ---------- Data protection ----------
export const retentionRules = pgTable(
  'retention_rules',
  {
    id: id(),
    practiceId: practiceId(),
    entity: text('entity').notNull(), // appointments | notifications | waitlist | audit_events
    keepDays: integer('keep_days').notNull(),
    action: text('action').notNull(), // anonymize | delete
  },
  (t) => [uniqueIndex('retention_entity').on(t.practiceId, t.entity)],
);

export const dataRequests = pgTable('data_requests', {
  id: id(),
  practiceId: practiceId(),
  patientId: uuid('patient_id').references(() => patients.id, { onDelete: 'set null' }),
  kind: text('kind').notNull(), // export | erasure
  status: text('status').notNull().default('open'), // open | done | rejected
  note: text('note'),
  handledBy: uuid('handled_by'),
  result: jsonb('result').$type<Record<string, unknown>>(),
  requestedAt: ts('requested_at').notNull().defaultNow(),
  completedAt: ts('completed_at'),
});

export const deletionRuns = pgTable('deletion_runs', {
  id: id(),
  practiceId: practiceId(),
  entity: text('entity').notNull(),
  action: text('action').notNull(),
  affected: integer('affected').notNull(),
  triggeredBy: text('triggered_by').notNull(), // job | user id
  ranAt: ts('ran_at').notNull().defaultNow(),
});

export const dailyStats = pgTable(
  'daily_stats',
  {
    id: id(),
    practiceId: practiceId(),
    date: date('date').notNull(),
    total: integer('total').notNull(),
    done: integer('done').notNull(),
    noShows: integer('no_shows').notNull(),
    cancelled: integer('cancelled').notNull(),
    online: integer('online').notNull(),
    phone: integer('phone').notNull(),
    reminded: integer('reminded').notNull(),
    remindedNoShows: integer('reminded_no_shows').notNull(),
    avgWaitMinutes: integer('avg_wait_minutes'),
    bookedMinutes: integer('booked_minutes').notNull(),
    capacityMinutes: integer('capacity_minutes').notNull(),
  },
  (t) => [uniqueIndex('daily_stats_day').on(t.practiceId, t.date)],
);

/** Tables that carry practice_id and are protected by row level security. */
export const TENANT_TABLES = [
  'locations', 'audit_events', 'practitioners', 'rooms', 'devices', 'working_hours', 'absences',
  'appointment_types', 'appointment_type_practitioners', 'booking_rules', 'daily_quotas', 'patients',
  'patient_contacts', 'appointment_series', 'appointments', 'blocks', 'appointment_resources',
  'appointment_status_events', 'waitlist_entries', 'booking_tokens', 'consent_texts', 'consents',
  'patient_notes', 'check_ins', 'call_numbers', 'queue_entries', 'display_screens',
  'notification_templates', 'notifications', 'reminder_rules', 'recall_campaigns', 'recall_targets',
  'recall_events', 'retention_rules', 'data_requests', 'deletion_runs', 'daily_stats',
] as const;
