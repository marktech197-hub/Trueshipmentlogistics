import { randomInt } from 'node:crypto';

export function generateTrackingNumber(prefix = 'TSL'): string {
  return `${prefix}${randomInt(1_000_000_000_000).toString().padStart(12, '0')}`;
}
