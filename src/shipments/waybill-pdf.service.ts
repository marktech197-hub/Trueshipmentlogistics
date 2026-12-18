import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import PDFDocument from 'pdfkit';
import bwipjs from 'bwip-js';
import type { Shipment } from './entities/shipment.entity.js';

@Injectable()
export class WaybillPdfService {
  constructor(private readonly configService: ConfigService) {}

  async generate(shipment: Shipment): Promise<Buffer> {
    const trackingUrl = this.createTrackingUrl(shipment.trackingNumber);
    const [barcode, qrCode] = await Promise.all([
      bwipjs.toBuffer({
        bcid: 'code128',
        text: shipment.trackingNumber,
        scale: 2,
        height: 14,
        includetext: true,
        textxalign: 'center',
      }),
      bwipjs.toBuffer({
        bcid: 'qrcode',
        text: trackingUrl,
        scale: 4,
      }),
    ]);

    return new Promise((resolve, reject) => {
      const document = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];

      document.on('data', (chunk: Buffer) => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);

      try {
        this.writeWaybill(document, shipment, barcode, qrCode);
        document.end();
      } catch (error) {
        document.destroy(
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    });
  }

  private createTrackingUrl(trackingNumber: string): string {
    const publicSiteUrl = this.configService.get<string>('PUBLIC_SITE_URL');
    if (!publicSiteUrl) {
      throw new InternalServerErrorException(
        'PUBLIC_SITE_URL must be configured to generate waybills',
      );
    }

    let url: URL;
    try {
      url = new URL(publicSiteUrl);
    } catch {
      throw new InternalServerErrorException(
        'PUBLIC_SITE_URL must be a valid URL to generate waybills',
      );
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new InternalServerErrorException(
        'PUBLIC_SITE_URL must use HTTP or HTTPS to generate waybills',
      );
    }
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/track`;
    url.searchParams.set('tracking_number', trackingNumber);
    return url.toString();
  }

  private writeWaybill(
    document: PDFKit.PDFDocument,
    shipment: Shipment,
    barcode: Buffer,
    qrCode: Buffer,
  ): void {
    const companyName =
      this.configService.get<string>('COMPANY_NAME') ?? 'Trueshipmentlogistics';
    const companyDetails = [
      this.configService.get<string>('COMPANY_ADDRESS'),
      this.configService.get<string>('COMPANY_PHONE'),
      this.configService.get<string>('COMPANY_EMAIL'),
    ].filter((value): value is string => Boolean(value));

    document.info.Title = `Waybill ${shipment.trackingNumber}`;
    document.info.Author = companyName;
    document
      .font('Helvetica-Bold')
      .fontSize(18)
      .text(companyName, 40, 35, { width: 310 });
    document
      .font('Helvetica')
      .fontSize(8)
      .text(companyDetails.join('\n'), 40, 60, { width: 300 });
    document
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('WAYBILL', 365, 35, { width: 190, align: 'right' });
    document
      .font('Helvetica')
      .fontSize(9)
      .text(`Shipment date: ${formatDate(shipment.createdAt)}`, 365, 64, {
        width: 190,
        align: 'right',
      });

    document.image(barcode, 40, 95, { fit: [320, 70] });
    document.image(qrCode, 455, 95, { fit: [100, 100], align: 'center' });
    document
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(`Tracking: ${shipment.trackingNumber}`, 40, 167, { width: 320 });

    const routeY = 205;
    this.drawSectionTitle(document, 'ORIGIN', 40, routeY);
    this.drawSectionTitle(document, 'DESTINATION', 310, routeY);
    document
      .font('Helvetica')
      .fontSize(10)
      .text(shipment.origin, 40, routeY + 18, { width: 240 })
      .text(
        `Coordinates: ${shipment.originLat}, ${shipment.originLng}`,
        40,
        routeY + 35,
        { width: 240 },
      )
      .text(shipment.destination, 310, routeY + 18, { width: 240 })
      .text(
        `Coordinates: ${shipment.destLat}, ${shipment.destLng}`,
        310,
        routeY + 35,
        { width: 240 },
      );

    const partyY = 275;
    this.drawParty(document, 'SHIPPER', 40, partyY, [
      shipment.shipperName,
      shipment.shipperAddress,
      shipment.shipperPhone,
      shipment.shipperEmail,
    ]);
    this.drawParty(document, 'RECEIVER', 310, partyY, [
      shipment.receiverName,
      shipment.receiverAddress,
      shipment.receiverPhone,
      shipment.receiverEmail,
    ]);

    document
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('SERVICE', 40, 375)
      .text('SHIPMENT TYPE', 220, 375)
      .text('TRANSPORT MODE', 400, 375);
    document
      .font('Helvetica')
      .fontSize(10)
      .text(titleCase(shipment.serviceType), 40, 391, { width: 160 })
      .text(shipment.shipmentType ?? '-', 220, 391, { width: 160 })
      .text(shipment.transportMode ?? '-', 400, 391, { width: 155 });

    document.y = 430;
    this.drawPackageHeader(document);
    for (const shipmentPackage of shipment.packages) {
      const descriptionHeight = document.heightOfString(
        shipmentPackage.description,
        { width: 300 },
      );
      const rowHeight = Math.max(20, descriptionHeight + 8);
      const pageBottom =
        document.page.height - document.page.margins.bottom - 55;
      if (document.y + rowHeight > pageBottom) {
        document.addPage();
        document
          .font('Helvetica-Bold')
          .fontSize(11)
          .text(`WAYBILL — ${shipment.trackingNumber}`, 40, 40);
        document.y = 75;
        this.drawPackageHeader(document);
      }

      const rowY = document.y;
      document
        .font('Helvetica')
        .fontSize(9)
        .text(shipmentPackage.description, 40, rowY, { width: 300 })
        .text(String(shipmentPackage.quantity), 365, rowY, {
          width: 50,
          align: 'right',
        })
        .text(`${shipmentPackage.weightKg} kg`, 430, rowY, {
          width: 125,
          align: 'right',
        });
      document.y = rowY + rowHeight;
    }

    if (document.y > document.page.height - document.page.margins.bottom - 70) {
      document.addPage();
    }
    const signatureY = Math.max(
      document.y + 35,
      document.page.height - document.page.margins.bottom - 45,
    );
    document
      .moveTo(40, signatureY)
      .lineTo(245, signatureY)
      .moveTo(330, signatureY)
      .lineTo(535, signatureY)
      .strokeColor('#555555')
      .stroke();
    document
      .font('Helvetica')
      .fontSize(9)
      .text('Shipper signature', 40, signatureY + 7, { width: 205 })
      .text('Receiver signature', 330, signatureY + 7, { width: 205 });
  }

  private drawSectionTitle(
    document: PDFKit.PDFDocument,
    title: string,
    x: number,
    y: number,
  ): void {
    document
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(title, x, y, { width: 240 });
    document
      .moveTo(x, y + 14)
      .lineTo(x + 240, y + 14)
      .strokeColor('#777777')
      .stroke();
  }

  private drawParty(
    document: PDFKit.PDFDocument,
    title: string,
    x: number,
    y: number,
    details: Array<string | null>,
  ): void {
    this.drawSectionTitle(document, title, x, y);
    document.font('Helvetica').fontSize(9);
    let detailY = y + 18;
    for (const detail of details) {
      if (detail === null) {
        continue;
      }
      document.text(detail, x, detailY, { width: 240 });
      detailY += document.heightOfString(detail, { width: 240 }) + 2;
    }
  }

  private drawPackageHeader(document: PDFKit.PDFDocument): void {
    const y = document.y + 4;
    document
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('PACKAGES', 40, y)
      .fontSize(9)
      .text('Description', 40, y + 18, { width: 300 })
      .text('Qty', 365, y + 18, { width: 50, align: 'right' })
      .text('Weight', 430, y + 18, { width: 125, align: 'right' });
    document
      .moveTo(40, y + 34)
      .lineTo(555, y + 34)
      .strokeColor('#555555')
      .stroke();
    document.y = y + 42;
  }
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(value);
}

function titleCase(value: string): string {
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
