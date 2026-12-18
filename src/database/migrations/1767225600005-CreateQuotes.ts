import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateQuotes1767225600005 implements MigrationInterface {
  name = 'CreateQuotes1767225600005';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "quote_status" AS ENUM ('new', 'contacted', 'closed')`,
    );
    await queryRunner.query(`
      CREATE TABLE "quotes" (
        "id" SERIAL NOT NULL,
        "name" character varying(200) NOT NULL,
        "email" character varying(320) NOT NULL,
        "phone" character varying(32) NOT NULL,
        "serviceType" "service_type" NOT NULL,
        "message" text NOT NULL,
        "status" "quote_status" NOT NULL DEFAULT 'new',
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_quotes_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_quotes_created_at" ON "quotes" ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_quotes_status" ON "quotes" ("status")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_quotes_status"`);
    await queryRunner.query(`DROP INDEX "IDX_quotes_created_at"`);
    await queryRunner.query(`DROP TABLE "quotes"`);
    await queryRunner.query(`DROP TYPE "quote_status"`);
  }
}
