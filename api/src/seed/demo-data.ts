/** Static description of the two fictional practices. Everything else is generated from a fixed seed. */
export interface PracticeSpec {
  slug: string;
  name: string;
  specialty: string;
  state: string;
  street: string;
  zip: string;
  city: string;
  phone: string;
  email: string;
  domain: string;
  patients: number;
  locations: { key: string; name: string; street: string; zip: string; city: string; phone: string; main?: boolean }[];
  rooms: { name: string; kind: string; loc: string }[];
  devices: { name: string; kind: string; loc: string }[];
  practitioners: { key: string; title: string; firstName: string; lastName: string; specialty: string; color: string; loc: string; hours: [number, string, string][] }[];
  types: {
    code: string; name: string; nameEn: string; category: string; duration: number; color: string; description: string;
    roomKind?: string; deviceKind?: string; insurance?: string[]; recallMonths?: number; weight: number;
    rule: { online: boolean; newP: boolean; existingP: boolean; lead: number; maxDays: number; cancel: number; buffer?: number };
    quota?: number; doctors: string[];
  }[];
  staff: { email: string; firstName: string; lastName: string; role: 'admin' | 'mfa' | 'arzt'; doctor?: string }[];
  demo: { email: string; firstName: string; lastName: string; role: 'admin' | 'mfa' | 'arzt'; doctor?: string }[];
}

const weekdays = (days: number[], from: string, to: string): [number, string, string][] => days.map((d) => [d, from, to]);

export const PRACTICES: PracticeSpec[] = [
  {
    slug: 'lindenhof',
    name: 'Hausarztpraxis am Lindenhof',
    specialty: 'Allgemeinmedizin · Innere Medizin',
    state: 'NI',
    street: 'Lindenhofstraße 12',
    zip: '30449',
    city: 'Hannover',
    phone: '0511 000 4410',
    email: 'praxis@praxis-lindenhof.example',
    domain: 'praxis-lindenhof.example',
    patients: 350,
    locations: [{ key: 'main', name: 'Praxis Linden-Mitte', street: 'Lindenhofstraße 12', zip: '30449', city: 'Hannover', phone: '0511 000 4410', main: true }],
    rooms: [
      { name: 'Sprechzimmer 1', kind: 'behandlung', loc: 'main' },
      { name: 'Sprechzimmer 2', kind: 'behandlung', loc: 'main' },
      { name: 'Sprechzimmer 3', kind: 'behandlung', loc: 'main' },
      { name: 'Sprechzimmer 4', kind: 'behandlung', loc: 'main' },
      { name: 'Labor', kind: 'labor', loc: 'main' },
      { name: 'Funktionsraum', kind: 'diagnostik', loc: 'main' },
    ],
    devices: [
      { name: 'EKG-Gerät', kind: 'ekg', loc: 'main' },
      { name: 'Sonographiegerät', kind: 'ultraschall', loc: 'main' },
      { name: 'Spirometer', kind: 'lungenfunktion', loc: 'main' },
    ],
    practitioners: [
      { key: 'lindner', title: 'Dr. med.', firstName: 'Anna', lastName: 'Lindner', specialty: 'Fachärztin für Allgemeinmedizin', color: '#2563eb', loc: 'main', hours: [...weekdays([1, 2, 3, 4, 5], '08:00', '12:00'), ...weekdays([1, 2, 4], '14:00', '18:00')] },
      { key: 'hartmann', title: 'Dr. med.', firstName: 'Jonas', lastName: 'Hartmann', specialty: 'Facharzt für Innere Medizin', color: '#0d9488', loc: 'main', hours: [...weekdays([1, 2, 3, 4, 5], '08:00', '12:30'), ...weekdays([2, 4], '15:00', '18:00')] },
      { key: 'krueger', title: 'Dr. med.', firstName: 'Sabine', lastName: 'Krüger', specialty: 'Fachärztin für Allgemeinmedizin', color: '#9333ea', loc: 'main', hours: [...weekdays([1, 3, 5], '08:00', '13:00'), ...weekdays([3], '14:00', '17:00')] },
      { key: 'aydin', title: '', firstName: 'Mehmet', lastName: 'Aydın', specialty: 'Arzt in Weiterbildung Allgemeinmedizin', color: '#ea580c', loc: 'main', hours: [...weekdays([2, 3, 4, 5], '09:00', '13:00'), ...weekdays([1], '14:00', '18:00')] },
    ],
    types: [
      { code: 'AKUT', name: 'Akutsprechstunde', nameEn: 'Same-day consultation', category: 'akut', duration: 10, color: '#dc2626', description: 'Für akute Beschwerden am selben oder nächsten Tag.', weight: 30, rule: { online: true, newP: true, existingP: true, lead: 30, maxDays: 2, cancel: 2 }, quota: 24, doctors: ['lindner', 'hartmann', 'krueger', 'aydin'] },
      { code: 'KONT', name: 'Kontrolltermin', nameEn: 'Follow-up appointment', category: 'kontrolle', duration: 15, color: '#2563eb', description: 'Regelmäßige Kontrolle bei bekannten Erkrankungen.', weight: 22, recallMonths: 3, rule: { online: true, newP: false, existingP: true, lead: 120, maxDays: 60, cancel: 24 }, doctors: ['lindner', 'hartmann', 'krueger', 'aydin'] },
      { code: 'CHECK', name: 'Gesundheits-Check-up', nameEn: 'Health check-up', category: 'vorsorge', duration: 30, color: '#16a34a', description: 'Vorsorgeuntersuchung für Erwachsene, mit Beratung.', roomKind: 'behandlung', weight: 10, recallMonths: 36, rule: { online: true, newP: true, existingP: true, lead: 1440, maxDays: 90, cancel: 24 }, doctors: ['lindner', 'krueger'] },
      { code: 'IMPF', name: 'Impfung', nameEn: 'Vaccination', category: 'impfung', duration: 10, color: '#0891b2', description: 'Schutzimpfungen nach STIKO-Empfehlung.', weight: 12, recallMonths: 12, rule: { online: true, newP: true, existingP: true, lead: 120, maxDays: 45, cancel: 12 }, doctors: ['lindner', 'hartmann', 'krueger', 'aydin'] },
      { code: 'ERST', name: 'Erstgespräch neue Patienten', nameEn: 'First visit for new patients', category: 'erstgespraech', duration: 30, color: '#7c3aed', description: 'Kennenlernen, Vorgeschichte und Aufnahme in die Praxis.', weight: 6, rule: { online: true, newP: true, existingP: false, lead: 1440, maxDays: 45, cancel: 24, buffer: 5 }, doctors: ['lindner', 'aydin'] },
      { code: 'LABOR', name: 'Blutabnahme', nameEn: 'Blood test', category: 'kontrolle', duration: 10, color: '#be123c', description: 'Blutentnahme im Labor, bitte nüchtern kommen, wenn nicht anders besprochen.', roomKind: 'labor', weight: 14, rule: { online: true, newP: false, existingP: true, lead: 240, maxDays: 30, cancel: 12 }, doctors: ['hartmann', 'aydin'] },
      { code: 'EKG', name: 'Belastungs-EKG', nameEn: 'Exercise ECG', category: 'kontrolle', duration: 30, color: '#ca8a04', description: 'Nur nach ärztlicher Rücksprache.', roomKind: 'diagnostik', deviceKind: 'ekg', weight: 4, rule: { online: false, newP: false, existingP: true, lead: 0, maxDays: 90, cancel: 24 }, doctors: ['hartmann'] },
      { code: 'SONO', name: 'Ultraschall Bauch', nameEn: 'Abdominal ultrasound', category: 'kontrolle', duration: 20, color: '#64748b', description: 'Nur nach ärztlicher Rücksprache.', roomKind: 'diagnostik', deviceKind: 'ultraschall', weight: 4, rule: { online: false, newP: false, existingP: true, lead: 0, maxDays: 90, cancel: 24 }, doctors: ['hartmann', 'krueger'] },
      { code: 'HKS', name: 'Hautkrebs-Screening', nameEn: 'Skin cancer screening', category: 'vorsorge', duration: 15, color: '#d946ef', description: 'Ab 35 Jahren alle zwei Jahre.', weight: 5, recallMonths: 24, rule: { online: true, newP: true, existingP: true, lead: 1440, maxDays: 90, cancel: 24 }, doctors: ['lindner', 'krueger'] },
    ],
    staff: [
      { email: 'verwaltung@praxis-lindenhof.example', firstName: 'Claudia', lastName: 'Brandt', role: 'admin' },
      { email: 'julia.meyer@praxis-lindenhof.example', firstName: 'Julia', lastName: 'Meyer', role: 'mfa' },
      { email: 'laura.schmidt@praxis-lindenhof.example', firstName: 'Laura', lastName: 'Schmidt', role: 'mfa' },
      { email: 'nina.hoffmann@praxis-lindenhof.example', firstName: 'Nina', lastName: 'Hoffmann', role: 'mfa' },
      { email: 'a.lindner@praxis-lindenhof.example', firstName: 'Anna', lastName: 'Lindner', role: 'arzt', doctor: 'lindner' },
      { email: 'j.hartmann@praxis-lindenhof.example', firstName: 'Jonas', lastName: 'Hartmann', role: 'arzt', doctor: 'hartmann' },
      { email: 's.krueger@praxis-lindenhof.example', firstName: 'Sabine', lastName: 'Krüger', role: 'arzt', doctor: 'krueger' },
      { email: 'm.aydin@praxis-lindenhof.example', firstName: 'Mehmet', lastName: 'Aydın', role: 'arzt', doctor: 'aydin' },
    ],
    demo: [
      { email: 'demo.verwaltung@praxis-lindenhof.example', firstName: 'Demo', lastName: 'Praxismanagement', role: 'admin' },
      { email: 'demo.empfang@praxis-lindenhof.example', firstName: 'Demo', lastName: 'Empfang', role: 'mfa' },
      { email: 'demo.arzt@praxis-lindenhof.example', firstName: 'Demo', lastName: 'Ärztin (Dr. Lindner)', role: 'arzt', doctor: 'lindner' },
    ],
  },
  {
    slug: 'ortho-nordstadt',
    name: 'Orthopädie Zentrum Nordstadt',
    specialty: 'Orthopädie · Unfallchirurgie · Sportmedizin',
    state: 'NI',
    street: 'Engelbosteler Damm 70',
    zip: '30167',
    city: 'Hannover',
    phone: '0511 000 7720',
    email: 'info@ortho-nordstadt.example',
    domain: 'ortho-nordstadt.example',
    patients: 250,
    locations: [
      { key: 'nord', name: 'Standort Nordstadt', street: 'Engelbosteler Damm 70', zip: '30167', city: 'Hannover', phone: '0511 000 7720', main: true },
      { key: 'list', name: 'Standort List', street: 'Podbielskistraße 140', zip: '30177', city: 'Hannover', phone: '0511 000 7730' },
    ],
    rooms: [
      { name: 'Behandlung N1', kind: 'behandlung', loc: 'nord' },
      { name: 'Behandlung N2', kind: 'behandlung', loc: 'nord' },
      { name: 'Röntgen Nordstadt', kind: 'diagnostik', loc: 'nord' },
      { name: 'Therapieraum', kind: 'eingriff', loc: 'nord' },
      { name: 'Behandlung L1', kind: 'behandlung', loc: 'list' },
      { name: 'Behandlung L2', kind: 'behandlung', loc: 'list' },
      { name: 'Sono List', kind: 'diagnostik', loc: 'list' },
    ],
    devices: [
      { name: 'Röntgenanlage', kind: 'roentgen', loc: 'nord' },
      { name: 'Stoßwellengerät', kind: 'labor', loc: 'nord' },
      { name: 'Ultraschall List', kind: 'ultraschall', loc: 'list' },
    ],
    practitioners: [
      { key: 'becker', title: 'Dr. med.', firstName: 'Thomas', lastName: 'Becker', specialty: 'Facharzt für Orthopädie und Unfallchirurgie', color: '#1d4ed8', loc: 'nord', hours: [...weekdays([1, 2, 3, 4, 5], '08:00', '13:00'), ...weekdays([1, 4], '14:00', '18:00')] },
      { key: 'wolf', title: 'Dr. med.', firstName: 'Katharina', lastName: 'Wolf', specialty: 'Fachärztin für Orthopädie, Sportmedizin', color: '#059669', loc: 'nord', hours: [...weekdays([2, 3, 4, 5], '08:00', '12:00'), ...weekdays([2], '14:00', '18:00')] },
      { key: 'neumann', title: 'Dr. med.', firstName: 'Stefan', lastName: 'Neumann', specialty: 'Facharzt für Orthopädie', color: '#b45309', loc: 'list', hours: weekdays([1, 2, 3, 4], '08:00', '13:00') },
      { key: 'schulz', title: 'Dr. med.', firstName: 'Leonie', lastName: 'Schulz', specialty: 'Fachärztin für Orthopädie, Osteologie', color: '#c026d3', loc: 'list', hours: [...weekdays([1, 3, 5], '08:00', '12:00'), ...weekdays([3], '14:00', '17:00')] },
    ],
    types: [
      { code: 'ERSTU', name: 'Erstuntersuchung', nameEn: 'Initial examination', category: 'erstgespraech', duration: 30, color: '#7c3aed', description: 'Ausführliche Untersuchung bei neuen Beschwerden.', roomKind: 'behandlung', weight: 18, rule: { online: true, newP: true, existingP: true, lead: 1440, maxDays: 60, cancel: 24, buffer: 5 }, doctors: ['becker', 'wolf', 'neumann', 'schulz'] },
      { code: 'KONTR', name: 'Kontrolle', nameEn: 'Follow-up', category: 'kontrolle', duration: 15, color: '#2563eb', description: 'Verlaufskontrolle nach Behandlung.', roomKind: 'behandlung', weight: 30, recallMonths: 6, rule: { online: true, newP: false, existingP: true, lead: 240, maxDays: 60, cancel: 24 }, doctors: ['becker', 'wolf', 'neumann', 'schulz'] },
      { code: 'AKUTO', name: 'Akuttermin', nameEn: 'Urgent appointment', category: 'akut', duration: 15, color: '#dc2626', description: 'Bei akuten Schmerzen oder nach Unfällen.', roomKind: 'behandlung', weight: 16, rule: { online: true, newP: true, existingP: true, lead: 60, maxDays: 3, cancel: 2 }, quota: 10, doctors: ['becker', 'neumann'] },
      { code: 'ROE', name: 'Röntgen', nameEn: 'X-ray', category: 'kontrolle', duration: 15, color: '#64748b', description: 'Nur mit Überweisung oder nach ärztlicher Anordnung.', roomKind: 'diagnostik', deviceKind: 'roentgen', weight: 8, rule: { online: false, newP: true, existingP: true, lead: 0, maxDays: 60, cancel: 24 }, doctors: ['becker', 'wolf'] },
      { code: 'SPORT', name: 'Sportmedizinische Untersuchung', nameEn: 'Sports medical check', category: 'vorsorge', duration: 45, color: '#16a34a', description: 'Leistungsdiagnostik und Beratung (Selbstzahler/privat).', roomKind: 'behandlung', insurance: ['pkv', 'selbst'], weight: 4, recallMonths: 12, rule: { online: true, newP: true, existingP: true, lead: 2880, maxDays: 90, cancel: 48 }, doctors: ['wolf'] },
      { code: 'ESWT', name: 'Stoßwellentherapie', nameEn: 'Shock wave therapy', category: 'eingriff', duration: 20, color: '#ea580c', description: 'Behandlungsserie, Termine werden in der Praxis vergeben.', roomKind: 'eingriff', deviceKind: 'labor', insurance: ['pkv', 'selbst'], weight: 6, rule: { online: false, newP: false, existingP: true, lead: 0, maxDays: 120, cancel: 24 }, doctors: ['becker', 'wolf'] },
      { code: 'OSTEO', name: 'Osteoporose-Vorsorge', nameEn: 'Osteoporosis screening', category: 'vorsorge', duration: 30, color: '#0891b2', description: 'Beratung und Untersuchung zur Knochengesundheit.', roomKind: 'behandlung', weight: 6, recallMonths: 24, rule: { online: true, newP: true, existingP: true, lead: 1440, maxDays: 90, cancel: 24 }, doctors: ['schulz'] },
      { code: 'SONOO', name: 'Gelenk-Ultraschall', nameEn: 'Joint ultrasound', category: 'kontrolle', duration: 20, color: '#ca8a04', description: 'Ultraschall von Schulter, Knie oder Hüfte.', roomKind: 'diagnostik', deviceKind: 'ultraschall', weight: 6, rule: { online: true, newP: false, existingP: true, lead: 1440, maxDays: 60, cancel: 24 }, doctors: ['neumann', 'schulz'] },
    ],
    staff: [
      { email: 'verwaltung@ortho-nordstadt.example', firstName: 'Frank', lastName: 'Albers', role: 'admin' },
      { email: 'sarah.koch@ortho-nordstadt.example', firstName: 'Sarah', lastName: 'Koch', role: 'mfa' },
      { email: 'melanie.weber@ortho-nordstadt.example', firstName: 'Melanie', lastName: 'Weber', role: 'mfa' },
      { email: 't.becker@ortho-nordstadt.example', firstName: 'Thomas', lastName: 'Becker', role: 'arzt', doctor: 'becker' },
      { email: 'k.wolf@ortho-nordstadt.example', firstName: 'Katharina', lastName: 'Wolf', role: 'arzt', doctor: 'wolf' },
      { email: 's.neumann@ortho-nordstadt.example', firstName: 'Stefan', lastName: 'Neumann', role: 'arzt', doctor: 'neumann' },
      { email: 'l.schulz@ortho-nordstadt.example', firstName: 'Leonie', lastName: 'Schulz', role: 'arzt', doctor: 'schulz' },
    ],
    demo: [
      { email: 'demo.verwaltung@ortho-nordstadt.example', firstName: 'Demo', lastName: 'Praxismanagement', role: 'admin' },
      { email: 'demo.empfang@ortho-nordstadt.example', firstName: 'Demo', lastName: 'Empfang', role: 'mfa' },
      { email: 'demo.arzt@ortho-nordstadt.example', firstName: 'Demo', lastName: 'Arzt (Dr. Becker)', role: 'arzt', doctor: 'becker' },
    ],
  },
];

export const CONSENT_TEXTS = [
  { purpose: 'privacy_notice' as const, channel: null, body: 'Ich habe die Datenschutzhinweise der Praxis zur Kenntnis genommen. Meine Angaben werden nur zur Organisation des Termins verarbeitet (Art. 6 Abs. 1 lit. b DSGVO).', bodyEn: 'I have read the practice privacy notice. My details are only processed to organise the appointment (Art. 6(1)(b) GDPR).' },
  { purpose: 'reminder' as const, channel: 'email' as const, body: 'Ich möchte vor meinen Terminen per E-Mail erinnert werden. Die Erinnerung enthält nur Datum, Uhrzeit und Adresse. Ich kann die Einwilligung jederzeit widerrufen.', bodyEn: 'I would like e-mail reminders before my appointments. A reminder only contains date, time and address. I can withdraw this consent at any time.' },
  { purpose: 'reminder' as const, channel: 'sms' as const, body: 'Ich möchte vor meinen Terminen per SMS erinnert werden. Die SMS enthält nur Datum, Uhrzeit und Praxisname. Ich kann die Einwilligung jederzeit widerrufen.', bodyEn: 'I would like SMS reminders before my appointments. An SMS only contains date, time and practice name. I can withdraw this consent at any time.' },
  { purpose: 'recall' as const, channel: 'email' as const, body: 'Ich möchte per E-Mail an fällige Vorsorge-, Impf- und Kontrolltermine erinnert werden (Recall). Diese Einwilligung ist freiwillig und unabhängig von Terminerinnerungen; ich kann sie jederzeit widerrufen.', bodyEn: 'I would like e-mail invitations for due check-ups, vaccinations and follow-ups (recall). This consent is voluntary, separate from appointment reminders, and can be withdrawn at any time.' },
  { purpose: 'recall' as const, channel: 'sms' as const, body: 'Ich möchte per SMS an fällige Vorsorge-, Impf- und Kontrolltermine erinnert werden (Recall). Ich kann die Einwilligung jederzeit widerrufen.', bodyEn: 'I would like SMS invitations for due check-ups, vaccinations and follow-ups (recall). I can withdraw this consent at any time.' },
];
