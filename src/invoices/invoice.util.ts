import { BadRequestException } from '@nestjs/common';
import type { InvoiceItemDto } from './dto/invoice-item.dto.js';

const MAX_MONEY_MINOR_UNITS = 999_999_999_999n;

export interface InvoiceTotals {
  subtotal: string;
  taxRate: string;
  taxAmount: string;
  total: string;
}

export function calculateInvoiceTotals(
  items: InvoiceItemDto[],
  taxRate: number,
): InvoiceTotals {
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
    throw new BadRequestException('taxRate must be between 0 and 100');
  }

  let subtotalMinor = 0n;
  for (const item of items) {
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      !Number.isFinite(item.unitPrice) ||
      item.unitPrice < 0
    ) {
      throw new BadRequestException('Invoice item values are invalid');
    }

    const unitPriceMinor = BigInt(Math.round(item.unitPrice * 100));
    subtotalMinor += unitPriceMinor * BigInt(item.quantity);
    if (subtotalMinor > MAX_MONEY_MINOR_UNITS) {
      throw new BadRequestException(
        'Invoice subtotal exceeds the allowed limit',
      );
    }
  }

  const taxRateBasisPoints = BigInt(Math.round(taxRate * 100));
  const taxAmountMinor = (subtotalMinor * taxRateBasisPoints + 5000n) / 10_000n;
  const totalMinor = subtotalMinor + taxAmountMinor;
  if (totalMinor > MAX_MONEY_MINOR_UNITS) {
    throw new BadRequestException('Invoice total exceeds the allowed limit');
  }

  return {
    subtotal: formatMinorUnits(subtotalMinor),
    taxRate: taxRate.toFixed(2),
    taxAmount: formatMinorUnits(taxAmountMinor),
    total: formatMinorUnits(totalMinor),
  };
}

export function formatInvoiceNumber(year: number, sequence: number): string {
  return `TSL-INV-${year}-${String(sequence).padStart(4, '0')}`;
}

function formatMinorUnits(amount: bigint): string {
  return `${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`;
}
