import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateShipments1767225600002 implements MigrationInterface {
  name = 'CreateShipments1767225600002';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "service_type" AS ENUM ('road', 'air', 'sea', 'courier')`,
    );
    await queryRunner.query(`
      CREATE TYPE "shipment_status" AS ENUM (
        'pending', 'picked_up', 'in_transit', 'at_hub',
        'customs_review', 'out_for_delivery', 'delivered'
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "shipments" (
        "id" SERIAL NOT NULL,
        "trackingNumber" character varying(64) NOT NULL,
        "status" "shipment_status" NOT NULL DEFAULT 'pending',
        "serviceType" "service_type" NOT NULL,
        "shipperName" character varying(200) NOT NULL,
        "shipperAddress" character varying(500) NOT NULL,
        "shipperPhone" character varying(32) NOT NULL,
        "shipperEmail" character varying(320) NOT NULL,
        "receiverName" character varying(200) NOT NULL,
        "receiverAddress" character varying(500) NOT NULL,
        "receiverPhone" character varying(32) NOT NULL,
        "receiverEmail" character varying(320) NOT NULL,
        "origin" character varying(200) NOT NULL,
        "originLat" double precision NOT NULL,
        "originLng" double precision NOT NULL,
        "destination" character varying(200) NOT NULL,
        "destLat" double precision NOT NULL,
        "destLng" double precision NOT NULL,
        "shipmentType" character varying(100),
        "transportMode" character varying(100),
        "expectedDelivery" TIMESTAMPTZ,
        "declaredValue" numeric(12, 2),
        "currency" character varying(3),
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_shipments_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "shipment_packages" (
        "id" SERIAL NOT NULL,
        "shipmentId" integer NOT NULL,
        "description" character varying(500) NOT NULL,
        "quantity" integer NOT NULL,
        "weightKg" double precision NOT NULL,
        "lengthCm" double precision,
        "widthCm" double precision,
        "heightCm" double precision,
        CONSTRAINT "PK_shipment_packages_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_shipment_packages_shipment_id" FOREIGN KEY ("shipmentId")
          REFERENCES "shipments"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "shipment_events" (
        "id" SERIAL NOT NULL,
        "shipmentId" integer NOT NULL,
        "status" "shipment_status" NOT NULL,
        "location" character varying(200),
        "note" text,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_shipment_events_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_shipment_events_shipment_id" FOREIGN KEY ("shipmentId")
          REFERENCES "shipments"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_shipments_tracking_number" ON "shipments" ("trackingNumber")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_shipments_created_at" ON "shipments" ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_shipments_status" ON "shipments" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_shipments_service_type" ON "shipments" ("serviceType")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_shipment_events_shipment_created_at" ON "shipment_events" ("shipmentId", "createdAt")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "IDX_shipment_events_shipment_created_at"`,
    );
    await queryRunner.query(`DROP INDEX "IDX_shipments_service_type"`);
    await queryRunner.query(`DROP INDEX "IDX_shipments_status"`);
    await queryRunner.query(`DROP INDEX "IDX_shipments_created_at"`);
    await queryRunner.query(`DROP INDEX "IDX_shipments_tracking_number"`);
    await queryRunner.query(`DROP TABLE "shipment_events"`);
    await queryRunner.query(`DROP TABLE "shipment_packages"`);
    await queryRunner.query(`DROP TABLE "shipments"`);
    await queryRunner.query(`DROP TYPE "shipment_status"`);
    await queryRunner.query(`DROP TYPE "service_type"`);
  }
}
