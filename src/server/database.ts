import postgres from 'postgres';

let pool: ReturnType<typeof postgres> | undefined;
export function database() {
  if (pool) return pool;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Set DATABASE_URL for the venue database.');
  pool = postgres(url, {
    max: 8,
    idle_timeout: 20,
    connect_timeout: 6,
    connection: { application_name: 'sablefern-migration', statement_timeout: 12000 },
  });
  return pool;
}
