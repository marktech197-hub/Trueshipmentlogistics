import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOnHoldShipmentStatus1767225600008 implements MigrationInterface {
  name = 'AddOnHoldShipmentStatus1767225600008';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Both shipments.status and shipment_events.status use shipment_status.
    await queryRunner.query(
      `ALTER TYPE "shipment_status" ADD VALUE IF NOT EXISTS 'on_hold'`,
    );
  }

  async down(): Promise<void> {
    // PostgreSQL cannot drop enum values; leave the added value in place.
  }
}
