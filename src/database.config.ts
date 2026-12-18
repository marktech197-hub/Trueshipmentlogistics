import type { DataSourceOptions } from 'typeorm';

export function createDatabaseOptions(
  env: Record<string, string | undefined> = process.env,
): DataSourceOptions {
  const useConnectionUrl = Boolean(env.DATABASE_URL);

  return {
    type: 'postgres',
    ...(useConnectionUrl
      ? {
          url: env.DATABASE_URL,
          ssl: { rejectUnauthorized: false },
        }
      : {
          host: env.DB_HOST ?? 'localhost',
          port: Number(env.DB_PORT ?? 5432),
          username: env.DB_USER ?? 'postgres',
          password: env.DB_PASSWORD ?? '',
          database: env.DB_NAME ?? 'logistics',
        }),
    synchronize: env.NODE_ENV !== 'production',
    entities: [`${import.meta.dirname}/**/*.entity{.ts,.js}`],
    migrations: [`${import.meta.dirname}/database/migrations/*{.ts,.js}`],
  };
}
