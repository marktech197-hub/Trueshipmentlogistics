import { createDatabaseOptions } from './database.config.js';

describe('createDatabaseOptions', () => {
  it('uses the hosted connection URL with SSL in production', () => {
    expect(
      createDatabaseOptions({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgres://user:password@host/database',
      }),
    ).toMatchObject({
      type: 'postgres',
      url: 'postgres://user:password@host/database',
      ssl: { rejectUnauthorized: false },
      synchronize: false,
    });
  });

  it('uses discrete local database settings outside production', () => {
    expect(
      createDatabaseOptions({
        NODE_ENV: 'development',
        DB_HOST: 'localhost',
        DB_PORT: '5433',
        DB_USER: 'local-user',
        DB_PASSWORD: 'local-password',
        DB_NAME: 'local-database',
      }),
    ).toMatchObject({
      type: 'postgres',
      host: 'localhost',
      port: 5433,
      username: 'local-user',
      password: 'local-password',
      database: 'local-database',
      synchronize: true,
    });
  });
});
