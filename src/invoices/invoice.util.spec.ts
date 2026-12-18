import { BadRequestException } from '@nestjs/common';
import { calculateInvoiceTotals, formatInvoiceNumber } from './invoice.util.js';

describe('invoice utilities', () => {
  it('calculates tax and totals with cent-accurate rounding', () => {
    expect(
      calculateInvoiceTotals(
        [
          { description: 'Line one', quantity: 2, unitPrice: 19.99 },
          { description: 'Line two', quantity: 1, unitPrice: 5.01 },
        ],
        7.5,
      ),
    ).toEqual({
      subtotal: '44.99',
      taxRate: '7.50',
      taxAmount: '3.37',
      total: '48.36',
    });
  });

  it('rejects totals that exceed the database precision', () => {
    expect(() =>
      calculateInvoiceTotals(
        [
          {
            description: 'Large line',
            quantity: 10_000,
            unitPrice: 9_999_999_999.99,
          },
        ],
        0,
      ),
    ).toThrow(BadRequestException);
  });

  it('formats sequential invoice numbers by year', () => {
    expect(formatInvoiceNumber(2026, 1)).toBe('TSL-INV-2026-0001');
    expect(formatInvoiceNumber(2026, 10_000)).toBe('TSL-INV-2026-10000');
  });
});
