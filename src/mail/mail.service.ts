import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ShipmentStatus } from '../common/enums.js';
import type { ShipmentEvent } from '../shipments/entities/shipment-event.entity.js';
import type { Shipment } from '../shipments/entities/shipment.entity.js';
import { MAIL_PROVIDER_TOKEN } from './mail-provider.js';
import type { MailProvider, OutgoingEmail } from './mail-provider.js';

const statusLabels: Record<ShipmentStatus, string> = {
  [ShipmentStatus.PENDING]: 'Pending',
  [ShipmentStatus.PICKED_UP]: 'Picked up',
  [ShipmentStatus.IN_TRANSIT]: 'In transit',
  [ShipmentStatus.AT_HUB]: 'At hub',
  [ShipmentStatus.CUSTOMS_REVIEW]: 'Customs review',
  [ShipmentStatus.OUT_FOR_DELIVERY]: 'Out for delivery',
  [ShipmentStatus.DELIVERED]: 'Delivered',
  [ShipmentStatus.ON_HOLD]: 'On hold',
};

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]!,
  );
}

@Injectable()
export class MailService {
  constructor(
    @Inject(MAIL_PROVIDER_TOKEN) private readonly provider: MailProvider,
    private readonly configService: ConfigService,
  ) {}

  async sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
    const safeResetUrl = escapeHtml(resetUrl);
    await this.send({
      to: email,
      subject: 'Reset your Trueshipmentlogistics password',
      text: `Use this link to reset your password. It expires in 30 minutes:\n${resetUrl}`,
      html: `<p>Use this link to reset your password. It expires in 30 minutes:</p><p><a href="${safeResetUrl}">Reset password</a></p>`,
    });
  }

  createShipmentNotification(
    email: string,
    shipment: Pick<
      Shipment,
      'trackingNumber' | 'origin' | 'destination' | 'expectedDelivery'
    >,
    event: Pick<ShipmentEvent, 'status' | 'location' | 'note'>,
  ): OutgoingEmail {
    const companyName =
      this.configService.get<string>('COMPANY_NAME') ?? 'Trueshipmentlogistics';
    const status = statusLabels[event.status];
    const location = event.location || 'Not provided';
    const note = event.note || 'No additional notes';
    const noteLabel =
      event.status === ShipmentStatus.ON_HOLD ? 'Reason' : 'Event note';
    const expectedDelivery = shipment.expectedDelivery
      ? new Intl.DateTimeFormat('en', {
          dateStyle: 'long',
          timeZone: 'UTC',
        }).format(shipment.expectedDelivery)
      : undefined;
    const trackingUrl = this.createTrackingUrl(shipment.trackingNumber);
    const subject = `${companyName}: ${status} — ${shipment.trackingNumber}`;
    const text = [
      companyName,
      `Shipment status: ${status}`,
      `Tracking number: ${shipment.trackingNumber}`,
      `Event location: ${location}`,
      `${noteLabel}: ${note}`,
      `Origin: ${shipment.origin}`,
      `Destination: ${shipment.destination}`,
      ...(expectedDelivery ? [`Expected delivery: ${expectedDelivery}`] : []),
      `Track your shipment: ${trackingUrl}`,
    ].join('\n');

    return {
      from: this.getMailFrom(),
      to: email,
      subject,
      text,
      html: this.renderShipmentNotification({
        companyName,
        status,
        trackingNumber: shipment.trackingNumber,
        location,
        note,
        noteLabel:
          event.status === ShipmentStatus.ON_HOLD ? 'Reason' : 'Update',
        origin: shipment.origin,
        destination: shipment.destination,
        expectedDelivery,
        trackingUrl,
      }),
    };
  }

  send(email: Omit<OutgoingEmail, 'from'> & { from?: string }): Promise<void> {
    return this.provider.send({
      ...email,
      from: email.from ?? this.getMailFrom(),
    });
  }

  private getMailFrom(): string {
    const mailFrom = this.configService.get<string>('MAIL_FROM');
    if (!mailFrom) {
      throw new ServiceUnavailableException('MAIL_FROM must be configured');
    }
    return mailFrom;
  }

  private createTrackingUrl(trackingNumber: string): string {
    const publicSiteUrl = this.configService.get<string>('PUBLIC_SITE_URL');
    if (!publicSiteUrl) {
      throw new Error('PUBLIC_SITE_URL must be configured');
    }

    let url: URL;
    try {
      url = new URL(publicSiteUrl);
    } catch {
      throw new Error('PUBLIC_SITE_URL must be a valid HTTP(S) URL');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('PUBLIC_SITE_URL must be a valid HTTP(S) URL');
    }

    url.pathname = `${url.pathname.replace(/\/+$/, '')}/track`;
    url.searchParams.set('tracking_number', trackingNumber);
    return url.toString();
  }

  private renderShipmentNotification(details: {
    companyName: string;
    status: string;
    trackingNumber: string;
    location: string;
    note: string;
    noteLabel: string;
    origin: string;
    destination: string;
    expectedDelivery?: string;
    trackingUrl: string;
  }): string {
    const expectedDelivery = details.expectedDelivery
      ? `<tr><td style="padding:8px 0;color:#526174">Expected delivery</td><td style="padding:8px 0;color:#152238">${escapeHtml(details.expectedDelivery)}</td></tr>`
      : '';
    return `<!doctype html>
<html lang="en">
  <head><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="utf-8"><title>${escapeHtml(details.companyName)} shipment update</title></head>
  <body style="margin:0;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#152238">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f6fa;padding:24px 12px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border-radius:12px;padding:32px">
          <tr><td style="font-size:20px;font-weight:bold;padding-bottom:24px">${escapeHtml(details.companyName)}</td></tr>
          <tr><td style="font-size:14px;color:#526174;padding-bottom:8px">Shipment status</td></tr>
          <tr><td style="font-size:28px;font-weight:bold;padding-bottom:20px">${escapeHtml(details.status)}</td></tr>
          <tr><td style="font-size:14px;color:#526174;padding-bottom:24px">Tracking number: <strong style="color:#152238">${escapeHtml(details.trackingNumber)}</strong></td></tr>
          <tr><td>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #e5eaf0;border-bottom:1px solid #e5eaf0">
              <tr><td style="padding:8px 0;color:#526174">Location</td><td style="padding:8px 0;color:#152238">${escapeHtml(details.location)}</td></tr>
              <tr><td style="padding:8px 0;color:#526174">${escapeHtml(details.noteLabel)}</td><td style="padding:8px 0;color:#152238">${escapeHtml(details.note)}</td></tr>
              <tr><td style="padding:8px 0;color:#526174">Origin</td><td style="padding:8px 0;color:#152238">${escapeHtml(details.origin)}</td></tr>
              <tr><td style="padding:8px 0;color:#526174">Destination</td><td style="padding:8px 0;color:#152238">${escapeHtml(details.destination)}</td></tr>
              ${expectedDelivery}
            </table>
          </td></tr>
          <tr><td align="center" style="padding:28px 0 16px">
            <a href="${escapeHtml(details.trackingUrl)}" style="display:inline-block;background:#1769aa;color:#fff;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:6px">Track shipment</a>
          </td></tr>
          <tr><td style="font-size:12px;color:#6b7788;text-align:center">If the button does not work, copy this link: ${escapeHtml(details.trackingUrl)}</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
  }
}
