/**
 * Default message texts. They never name the appointment type or the doctor's specialty,
 * because that would disclose health information to anyone who reads the message.
 * Allowed variables: patientName, practiceName, date, time, address, link, phone.
 */
export const DEFAULT_TEMPLATES: Record<string, { subject: string; body: string; sms: string }> = {
  confirm_request: {
    subject: 'Bitte bestätigen Sie Ihren Termin bei {{practiceName}}',
    body: 'Guten Tag {{patientName}},\n\nbitte bestätigen Sie Ihren Termin am {{date}} um {{time}} Uhr über diesen Link:\n{{link}}\n\nOhne Bestätigung wird die Reservierung nach 2 Stunden wieder freigegeben.\n\nIhr Team von {{practiceName}}\n{{address}} · {{phone}}',
    sms: '{{practiceName}}: Bitte Termin am {{date}} {{time}} bestätigen: {{link}}',
  },
  booking_confirmation: {
    subject: 'Ihr Termin bei {{practiceName}} ist bestätigt',
    body: 'Guten Tag {{patientName}},\n\nIhr Termin am {{date}} um {{time}} Uhr ist bestätigt.\nAdresse: {{address}}\n\nTermin verwalten oder absagen:\n{{link}}\n\nIhr Team von {{practiceName}}',
    sms: '{{practiceName}}: Termin am {{date}} {{time}} bestätigt. Verwalten: {{link}}',
  },
  reminder: {
    subject: 'Erinnerung an Ihren Termin bei {{practiceName}}',
    body: 'Guten Tag {{patientName}},\n\nwir erinnern Sie an Ihren Termin am {{date}} um {{time}} Uhr.\nFalls Sie nicht kommen können, sagen Sie bitte ab:\n{{link}}\n\nIhr Team von {{practiceName}}',
    sms: '{{practiceName}}: Erinnerung an Ihren Termin am {{date}} um {{time}}. Absagen: {{link}}',
  },
  change: {
    subject: 'Ihr Termin bei {{practiceName}} wurde geändert',
    body: 'Guten Tag {{patientName}},\n\nIhr Termin wurde verlegt auf {{date}} um {{time}} Uhr.\nDetails und Absage:\n{{link}}\n\nBei Fragen erreichen Sie uns unter {{phone}}.\nIhr Team von {{practiceName}}',
    sms: '{{practiceName}}: Ihr Termin wurde verlegt auf {{date}} {{time}}. Details: {{link}}',
  },
  cancellation: {
    subject: 'Ihr Termin bei {{practiceName}} wurde abgesagt',
    body: 'Guten Tag {{patientName}},\n\nIhr Termin am {{date}} um {{time}} Uhr wurde abgesagt.\nEinen neuen Termin können Sie hier buchen:\n{{link}}\n\nIhr Team von {{practiceName}}',
    sms: '{{practiceName}}: Ihr Termin am {{date}} {{time}} wurde abgesagt. Neu buchen: {{link}}',
  },
  waitlist_offer: {
    subject: 'Ein früherer Termin bei {{practiceName}} ist frei geworden',
    body: 'Guten Tag {{patientName}},\n\nein Termin am {{date}} um {{time}} Uhr ist frei geworden. Sie stehen auf unserer Warteliste.\nDas Angebot gilt 2 Stunden:\n{{link}}\n\nIhr Team von {{practiceName}}',
    sms: '{{practiceName}}: Freier Termin am {{date}} {{time}}. 2 Std. gültig: {{link}}',
  },
  recall_invite: {
    subject: 'Zeit für Ihren nächsten Termin bei {{practiceName}}',
    body: 'Guten Tag {{patientName}},\n\nIhr letzter Besuch liegt schon eine Weile zurück. Sie haben uns erlaubt, Sie daran zu erinnern.\nHier können Sie direkt einen Termin buchen:\n{{link}}\n\nKeine Erinnerungen mehr? Abmelden über denselben Link.\nIhr Team von {{practiceName}}',
    sms: '{{practiceName}}: Zeit für Ihren nächsten Termin. Buchen oder abmelden: {{link}}',
  },
};

export const TEMPLATE_KINDS = Object.keys(DEFAULT_TEMPLATES);

export function render(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
}
