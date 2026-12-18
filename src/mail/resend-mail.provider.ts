import type { ConfigService } from '@nestjs/config';
import type { MailProvider, OutgoingEmail } from './mail-provider.js';

export class ResendMailProvider implements MailProvider {
  private readonly apiKey?: string;

  constructor(configService: ConfigService) {
    this.apiKey = configService.get<string>('RESEND_API_KEY');
  }

  async send(email: OutgoingEmail): Promise<void> {
    if (!this.apiKey) {
      throw new Error('RESEND_API_KEY must be configured');
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: email.from,
        to: [email.to],
        subject: email.subject,
        text: email.text,
        html: email.html,
      }),
    });

    if (!response.ok) {
      throw new Error(`Resend email request failed with status ${response.status}`);
    }
  }
}
