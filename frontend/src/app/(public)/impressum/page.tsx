import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { FictionNote, Prose } from '@/components/prose';

export const metadata: Metadata = { title: 'Impressum' };

export default async function Impressum() {
  const de = (await getLocale()) === 'de';
  return (
    <Prose title={de ? 'Impressum' : 'Legal notice'}>
      <FictionNote de={de} />
      <h2>{de ? 'Angaben gemäß § 5 DDG' : 'Information according to § 5 DDG'}</h2>
      <p>
        PraxisTermin Software GmbH ({de ? 'fiktiv' : 'fictitious'})
        <br />
        Musterstraße 1
        <br />
        30159 Hannover
      </p>
      <p>
        {de ? 'Vertreten durch die Geschäftsführung' : 'Represented by the management'}: Dr. Clara Sommer ({de ? 'fiktiv' : 'fictitious'})
        <br />
        {de ? 'Registergericht' : 'Register court'}: Amtsgericht Hannover, HRB 000000 ({de ? 'fiktiv' : 'fictitious'})
      </p>
      <h2>{de ? 'Kontakt' : 'Contact'}</h2>
      <p>E-Mail: kontakt@praxistermin.example</p>
      <h2>{de ? 'Verantwortlich für das Portfolio-Projekt' : 'Responsible for the portfolio project'}</h2>
      <p>
        {de
          ? 'Portfolio-Projekt zur Softwareentwicklung. Der Quellcode ist öffentlich auf GitHub einsehbar; Kontaktangaben stehen im dortigen Profil.'
          : 'Software development portfolio project. The source code is public on GitHub; contact details are in the profile there.'}
      </p>
      <h2>{de ? 'Haftung für Inhalte' : 'Liability for content'}</h2>
      <p>
        {de
          ? 'Diese Demo dient ausschließlich der Vorführung. Über sie werden keine echten Termine vereinbart und keine medizinischen Leistungen erbracht. Nachrichten an Patientinnen und Patienten werden nicht versendet, sondern nur in der Oberfläche angezeigt.'
          : 'This demo is for demonstration only. No real appointments are made and no medical services are provided. Messages to patients are not sent; they are only shown in the interface.'}
      </p>
    </Prose>
  );
}
