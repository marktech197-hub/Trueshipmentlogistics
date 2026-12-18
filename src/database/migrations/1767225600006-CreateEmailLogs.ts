import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateEmailLogs1767225600006 implements MigrationInterface {
  name = 'CreateEmailLogs1767225600006';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "shipments" ALTER COLUMN "shipperEmail" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "shipments" ALTER COLUMN "receiverEmail" DROP NOT NULL`,
    );
    await queryRunner.query(`
      CREATE TABLE "email_logs" (
        "id" SERIAL NOT NULL,
        "shipmentId" integer NOT NULL,
        "type" character varying(32) NOT NULL,
        "toAddress" character varying(320) NOT NULL,
        "subject" character varying(500) NOT NULL,
        "status" character varying(16) NOT NULL DEFAULT 'queued',
        "error" text,
        "attempts" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "sentAt" TIMESTAMPTZ,
        CONSTRAINT "PK_email_logs_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_email_logs_shipment_id" FOREIGN KEY ("shipmentId")
          REFERENCES "shipments"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_email_logs_shipment_created_at" ON "email_logs" ("shipmentId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_email_logs_status_created_at" ON "email_logs" ("status", "createdAt")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_email_logs_status_created_at"`);
    await queryRunner.query(`DROP INDEX "IDX_email_logs_shipment_created_at"`);
    await queryRunner.query(`DROP TABLE "email_logs"`);
    await queryRunner.query(`
      UPDATE "shipments"
      SET "shipperEmail" = COALESCE("shipperEmail", ''),
          "receiverEmail" = COALESCE("receiverEmail", '')
    `);
    await queryRunner.query(
      `ALTER TABLE "shipments" ALTER COLUMN "shipperEmail" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "shipments" ALTER COLUMN "receiverEmail" SET NOT NULL`,
    );
  }
}
