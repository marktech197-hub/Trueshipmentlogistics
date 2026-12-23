import { ConfigService } from '@nestjs/config';
import { ShipmentStatus } from '../common/enums.js';
import { MailService } from './mail.service.js';
import type { MailProvider } from './mail-provider.js';

describe('MailService', () => {
  it('includes the on-hold label and reason in plain-text and HTML emails', () => {
    const provider: MailProvider = { send: vi.fn() };
    const configService = {
      get: vi.fn((key: string) => {
        const values: Record<string, string> = {
          COMPANY_NAME: 'Trueshipmentlogistics',
          MAIL_FROM: 'updates@example.com',
          PUBLIC_SITE_URL: 'https://example.com',
        };
        return values[key];
      }),
    } as unknown as ConfigService;
    const service = new MailService(provider, configService);

    const email = service.createShipmentNotification(
      'receiver@example.com',
      {
        trackingNumber: 'TSL123456789012',
        origin: 'Accra',
        destination: 'Kumasi',
        expectedDelivery: null,
      },
      {
        status: ShipmentStatus.ON_HOLD,
        location: 'Customs facility',
        note: 'Awaiting customs documentation',
      },
    );

    expect(email.subject).toContain('On hold');
    expect(email.text).toContain('Shipment status: On hold');
    expect(email.text).toContain('Reason: Awaiting customs documentation');
    expect(email.html).toContain('On hold');
    expect(email.html).toContain('Reason');
    expect(email.html).toContain('Awaiting customs documentation');
  });
});
