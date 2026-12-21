import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateShipmentLegs1767225600007 implements MigrationInterface {
  name = 'CreateShipmentLegs1767225600007';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "location_ping_source" AS ENUM ('reported', 'estimated')
    `);
    await queryRunner.query(`
      ALTER TABLE "location_pings"
      ADD COLUMN "source" "location_ping_source" NOT NULL DEFAULT 'reported'
    `);
    await queryRunner.query(`
      CREATE TYPE "shipment_leg_mode" AS ENUM ('road', 'air', 'sea', 'straight')
    `);
    await queryRunner.query(`
      CREATE TYPE "shipment_leg_status" AS ENUM ('active', 'completed', 'cancelled')
    `);
    await queryRunner.query(`
      CREATE TABLE "shipment_legs" (
        "id" SERIAL NOT NULL,
        "shipmentId" integer NOT NULL,
        "fromLat" double precision NOT NULL,
        "fromLng" double precision NOT NULL,
        "toLat" double precision NOT NULL,
        "toLng" double precision NOT NULL,
        "fromLabel" character varying(120),
        "toLabel" character varying(120),
        "startedAt" TIMESTAMPTZ NOT NULL,
        "arriveAt" TIMESTAMPTZ NOT NULL,
        "mode" "shipment_leg_mode" NOT NULL,
        "route" jsonb NOT NULL,
        "status" "shipment_leg_status" NOT NULL DEFAULT 'active',
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_shipment_legs_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_shipment_legs_shipment_id" FOREIGN KEY ("shipmentId")
          REFERENCES "shipments"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_shipment_legs_shipment_status"
      ON "shipment_legs" ("shipmentId", "status")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_shipment_legs_shipment_status"`);
    await queryRunner.query(`DROP TABLE "shipment_legs"`);
    await queryRunner.query(`DROP TYPE "shipment_leg_status"`);
    await queryRunner.query(`DROP TYPE "shipment_leg_mode"`);
    await queryRunner.query(
      `ALTER TABLE "location_pings" DROP COLUMN "source"`,
    );
    await queryRunner.query(`DROP TYPE "location_ping_source"`);
  }
}
