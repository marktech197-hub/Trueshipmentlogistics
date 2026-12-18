import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateLocationPings1767225600003 implements MigrationInterface {
  name = 'CreateLocationPings1767225600003';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "location_pings" (
        "id" SERIAL NOT NULL,
        "shipmentId" integer NOT NULL,
        "lat" double precision NOT NULL,
        "lng" double precision NOT NULL,
        "recordedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_location_pings_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_location_pings_shipment_id" FOREIGN KEY ("shipmentId")
          REFERENCES "shipments"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_location_pings_shipment_recorded_at"
      ON "location_pings" ("shipmentId", "recordedAt")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "IDX_location_pings_shipment_recorded_at"`,
    );
    await queryRunner.query(`DROP TABLE "location_pings"`);
  }
}
