import { validate } from 'class-validator';
import { ShipmentStatus } from '../../common/enums.js';
import { CreateShipmentEventDto } from './create-shipment-event.dto.js';

describe('CreateShipmentEventDto', () => {
  it('requires an on-hold reason between 5 and 500 characters', async () => {
    const missing = Object.assign(new CreateShipmentEventDto(), {
      status: ShipmentStatus.ON_HOLD,
    });
    const tooShort = Object.assign(new CreateShipmentEventDto(), {
      status: ShipmentStatus.ON_HOLD,
      note: 'Wait',
    });
    const tooLong = Object.assign(new CreateShipmentEventDto(), {
      status: ShipmentStatus.ON_HOLD,
      note: 'x'.repeat(501),
    });
    const valid = Object.assign(new CreateShipmentEventDto(), {
      status: ShipmentStatus.ON_HOLD,
      note: 'Waiting for customs clearance',
    });

    for (const invalid of [missing, tooShort, tooLong]) {
      const errors = await validate(invalid);
      expect(
        errors.flatMap((error) => Object.values(error.constraints ?? {})),
      ).toContain('Please give the reason for the hold');
    }
    await expect(validate(valid)).resolves.toHaveLength(0);
  });

  it('keeps the note optional for other statuses', async () => {
    const dto = Object.assign(new CreateShipmentEventDto(), {
      status: ShipmentStatus.IN_TRANSIT,
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });
});
