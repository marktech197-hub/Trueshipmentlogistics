import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInvoices1767225600004 implements MigrationInterface {
  name = 'CreateInvoices1767225600004';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "invoice_status" AS ENUM ('unpaid', 'paid', 'cancelled')`,
    );
    await queryRunner.query(`
      CREATE TABLE "invoice_counters" (
        "year" integer NOT NULL,
        "lastValue" integer NOT NULL,
        CONSTRAINT "PK_invoice_counters_year" PRIMARY KEY ("year")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "invoices" (
        "id" SERIAL NOT NULL,
        "invoiceNumber" character varying(32) NOT NULL,
        "shipmentId" integer NOT NULL,
        "issueDate" date NOT NULL,
        "dueDate" date NOT NULL,
        "currency" character varying(3) NOT NULL,
        "subtotal" numeric(12, 2) NOT NULL,
        "taxRate" numeric(5, 2) NOT NULL,
        "taxAmount" numeric(12, 2) NOT NULL,
        "total" numeric(12, 2) NOT NULL,
        "status" "invoice_status" NOT NULL DEFAULT 'unpaid',
        "notes" text,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_invoices_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_invoices_shipment_id" FOREIGN KEY ("shipmentId")
          REFERENCES "shipments"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "invoice_items" (
        "id" SERIAL NOT NULL,
        "invoiceId" integer NOT NULL,
        "description" character varying(500) NOT NULL,
        "quantity" integer NOT NULL,
        "unitPrice" numeric(12, 2) NOT NULL,
        CONSTRAINT "PK_invoice_items_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_invoice_items_invoice_id" FOREIGN KEY ("invoiceId")
          REFERENCES "invoices"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_invoices_number" ON "invoices" ("invoiceNumber")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_invoices_shipment_id" ON "invoices" ("shipmentId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_invoices_created_at" ON "invoices" ("createdAt")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_invoices_created_at"`);
    await queryRunner.query(`DROP INDEX "IDX_invoices_shipment_id"`);
    await queryRunner.query(`DROP INDEX "IDX_invoices_number"`);
    await queryRunner.query(`DROP TABLE "invoice_items"`);
    await queryRunner.query(`DROP TABLE "invoices"`);
    await queryRunner.query(`DROP TABLE "invoice_counters"`);
    await queryRunner.query(`DROP TYPE "invoice_status"`);
  }
}
