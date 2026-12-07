import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env.js';

export interface OutgoingMessage {
  channel: 'email' | 'sms';
  to: string;
  subject: string;
  body: string;
  ics?: string;
}

/**
 * E-mail goes through SMTP when MAIL_TRANSPORT=smtp. In the demo ("outbox") nothing leaves the
 * server: messages stay in the notifications table and are shown in the UI. SMS is behind the same
 * interface and is always simulated here, so a real provider can be plugged in later.
 */
@Injectable()
export class MessageTransport {
  private readonly log = new Logger('Transport');
  private smtp?: Transporter;

  async deliver(m: OutgoingMessage): Promise<'sent' | 'simulated'> {
    if (m.channel === 'sms' || env().mailTransport === 'outbox') return 'simulated';
    this.smtp ??= nodemailer.createTransport(env().smtpUrl);
    await this.smtp.sendMail({
      from: env().mailFrom,
      to: m.to,
      subject: m.subject,
      text: m.body,
      icalEvent: m.ics ? { method: 'PUBLISH', content: m.ics } : undefined,
    });
    this.log.log(`mail sent (${m.subject.length} chars subject)`);
    return 'sent';
  }
}
