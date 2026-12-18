import type { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { MailProvider, OutgoingEmail } from './mail-provider.js';

export class SmtpMailProvider implements MailProvider {
  private readonly transporter?: Transporter;

  constructor(configService: ConfigService) {
    const host = configService.get<string>('SMTP_HOST');
    const port = Number(configService.get<string>('SMTP_PORT', '587'));
    const user = configService.get<string>('SMTP_USER');
    const password = configService.get<string>('SMTP_PASS');

    if (Boolean(user) !== Boolean(password)) {
      throw new Error('SMTP_USER and SMTP_PASS must be configured together');
    }
    if (host && Number.isInteger(port) && port > 0) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        ...(user && password ? { auth: { user, pass: password } } : {}),
      });
    }
  }

  async send(email: OutgoingEmail): Promise<void> {
    if (!this.transporter) {
      throw new Error('SMTP delivery is not configured');
    }
    await this.transporter.sendMail(email);
  }
}
