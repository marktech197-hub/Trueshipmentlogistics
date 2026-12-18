import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserRole1767225600001 implements MigrationInterface {
  name = 'AddUserRole1767225600001';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT`,
    );
    await queryRunner.query(`ALTER TYPE "user_role" RENAME TO "user_role_old"`);
    await queryRunner.query(
      `CREATE TYPE "user_role" AS ENUM ('admin', 'user')`,
    );
    await queryRunner.query(`
      ALTER TABLE "users"
      ALTER COLUMN "role" TYPE "user_role"
      USING "role"::text::"user_role"
    `);
    await queryRunner.query(`DROP TYPE "user_role_old"`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count }] = (await queryRunner.query(
      `SELECT COUNT(*)::int AS "count" FROM "users" WHERE "role" = 'user'`,
    )) as [{ count: number }];
    if (count > 0) {
      throw new Error(
        'Cannot remove the user role while user accounts still exist',
      );
    }

    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT`,
    );
    await queryRunner.query(`ALTER TYPE "user_role" RENAME TO "user_role_old"`);
    await queryRunner.query(`CREATE TYPE "user_role" AS ENUM ('admin')`);
    await queryRunner.query(`
      ALTER TABLE "users"
      ALTER COLUMN "role" TYPE "user_role"
      USING "role"::text::"user_role"
    `);
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'admin'`,
    );
    await queryRunner.query(`DROP TYPE "user_role_old"`);
  }
}
