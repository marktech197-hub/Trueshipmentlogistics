import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import PDFDocument from 'pdfkit';
import type { Invoice } from './entities/invoice.entity.js';

@Injectable()
export class InvoicePdfService {
  constructor(private readonly configService: ConfigService) {}

  generate(invoice: Invoice): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const document = new PDFDocument({ size: 'A4', margin: 48 });
      const chunks: Buffer[] = [];

      document.on('data', (chunk: Buffer) => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);

      try {
        this.writeInvoice(document, invoice);
        document.end();
      } catch (error) {
        document.destroy(
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    });
  }

  private writeInvoice(document: PDFKit.PDFDocument, invoice: Invoice): void {
    const companyName =
      this.configService.get<string>('COMPANY_NAME') ?? 'Trueshipmentlogistics';
    const companyDetails = [
      this.configService.get<string>('COMPANY_ADDRESS'),
      this.configService.get<string>('COMPANY_PHONE'),
      this.configService.get<string>('COMPANY_EMAIL'),
    ].filter((value): value is string => Boolean(value));

    document.info.Title = `Invoice ${invoice.invoiceNumber}`;
    document.info.Author = companyName;
    document.font('Helvetica-Bold').fontSize(20).text(companyName, 48, 48, {
      width: 250,
    });
    document
      .font('Helvetica')
      .fontSize(9)
      .text(companyDetails.join('\n'), 48, 78, { width: 250 });
    document
      .font('Helvetica-Bold')
      .fontSize(24)
      .text('INVOICE', 330, 48, { width: 210, align: 'right' });
    document
      .font('Helvetica')
      .fontSize(10)
      .text(`Invoice no: ${invoice.invoiceNumber}`, 330, 82, {
        width: 210,
        align: 'right',
      })
      .text(`Issue date: ${formatDate(invoice.issueDate)}`, 330, 98, {
        width: 210,
        align: 'right',
      })
      .text(`Due date: ${formatDate(invoice.dueDate)}`, 330, 114, {
        width: 210,
        align: 'right',
      })
      .text(`Status: ${invoice.status.toUpperCase()}`, 330, 130, {
        width: 210,
        align: 'right',
      });

    document.font('Helvetica-Bold').fontSize(11).text('Billed to', 48, 155);
    document.font('Helvetica').fontSize(10);
    document.text(invoice.shipment.shipperName, 48, 172, { width: 250 });
    document.text(invoice.shipment.shipperAddress, 48, document.y, {
      width: 250,
    });
    if (invoice.shipment.shipperEmail !== null) {
      document.text(invoice.shipment.shipperEmail, 48, document.y, {
        width: 250,
      });
    }
    document
      .font('Helvetica-Bold')
      .text('Shipment tracking number', 330, 155, { width: 210 });
    document
      .font('Helvetica')
      .text(invoice.shipment.trackingNumber, 330, 172, { width: 210 });

    document.y = Math.max(document.y, 210);
    this.drawItemsHeader(document);
    for (const item of invoice.items) {
      this.drawItemRow(
        document,
        item.description,
        item.quantity,
        item.unitPrice,
        invoice.currency,
      );
    }

    const totalsY = document.y + 16;
    document
      .moveTo(330, totalsY)
      .lineTo(547, totalsY)
      .strokeColor('#999999')
      .stroke();
    document.y = totalsY + 10;
    this.drawTotal(document, 'Subtotal', invoice.subtotal, invoice.currency);
    this.drawTotal(
      document,
      `Tax (${Number(invoice.taxRate).toFixed(2)}%)`,
      invoice.taxAmount,
      invoice.currency,
    );
    document
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(
        `Total: ${formatCurrency(invoice.total, invoice.currency)}`,
        330,
        document.y + 5,
        { width: 217, align: 'right' },
      );
    document.y += 28;

    if (invoice.notes) {
      document.font('Helvetica-Bold').fontSize(10).text('Notes');
      document.font('Helvetica').fontSize(9).text(invoice.notes, {
        width: 499,
      });
      document.moveDown(0.8);
    }

    document.font('Helvetica-Bold').fontSize(10).text('Payment details');
    document
      .font('Helvetica')
      .fontSize(9)
      .text(
        this.configService.get<string>('COMPANY_PAYMENT_DETAILS') ??
          'Please contact us for payment instructions.',
        { width: 499 },
      );
  }

  private drawItemsHeader(document: PDFKit.PDFDocument): void {
    const y = document.y + 8;
    document
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('Description', 48, y, { width: 280 })
      .text('Qty', 340, y, { width: 40, align: 'right' })
      .text('Unit price', 390, y, { width: 75, align: 'right' })
      .text('Amount', 475, y, { width: 72, align: 'right' });
    document
      .moveTo(48, y + 16)
      .lineTo(547, y + 16)
      .strokeColor('#555555')
      .stroke();
    document.y = y + 23;
  }

  private drawItemRow(
    document: PDFKit.PDFDocument,
    description: string,
    quantity: number,
    unitPrice: string,
    currency: string,
  ): void {
    const descriptionWidth = 280;
    const rowHeight = Math.max(
      18,
      document.heightOfString(description, { width: descriptionWidth }),
    );
    const pageBottom = document.page.height - document.page.margins.bottom - 70;
    if (document.y + rowHeight > pageBottom) {
      document.addPage();
      this.drawItemsHeader(document);
    }

    const y = document.y;
    document
      .font('Helvetica')
      .fontSize(9)
      .text(description, 48, y, { width: descriptionWidth })
      .text(String(quantity), 340, y, { width: 40, align: 'right' })
      .text(formatCurrency(unitPrice, currency), 390, y, {
        width: 75,
        align: 'right',
      })
      .text(
        formatCurrency((Number(unitPrice) * quantity).toFixed(2), currency),
        475,
        y,
        { width: 72, align: 'right' },
      );
    document.y = y + rowHeight + 6;
  }

  private drawTotal(
    document: PDFKit.PDFDocument,
    label: string,
    value: string,
    currency: string,
  ): void {
    document
      .font('Helvetica')
      .fontSize(10)
      .text(label, 330, document.y, { width: 100 })
      .text(formatCurrency(value, currency), 430, document.y, {
        width: 117,
        align: 'right',
      });
    document.y += 16;
  }
}

function formatCurrency(value: string, currency: string): string {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
  }).format(Number(value));
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
}
