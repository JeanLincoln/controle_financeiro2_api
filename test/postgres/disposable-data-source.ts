import { realpathSync } from "node:fs";
import { join } from "node:path";
import { DataSource } from "typeorm";

export const migrationsDirectory = join(__dirname, "../../typeorm/migrations");

export async function openDisposableDataSource() {
  const host = process.env.C02A_POSTGRES_SOCKET;
  if (!host || !/^\/tmp\/controle-financeiro-pg\.[a-zA-Z0-9]{6}$/.test(host)) {
    throw new Error("Execute os testes com pnpm test:postgres.");
  }

  const dataDirectory = realpathSync(join(host, "data"));
  const database = "controle_financeiro_test";
  const username = "controle_financeiro_runner";
  const dataSource = new DataSource({
    type: "postgres",
    host,
    port: 55432,
    database,
    username,
    ssl: false,
    synchronize: false,
    installExtensions: false,
    poolSize: 4,
    connectTimeoutMS: 5000,
    extra: { options: "-c timezone=UTC -c statement_timeout=12000" },
    entities: [join(__dirname, "../../src/domain/entities/*.entity.ts")],
    migrations: [join(migrationsDirectory, "*.ts")]
  });

  await dataSource.initialize();
  try {
    const [server] = await dataSource.query<
      { database: string; data_directory: string; version: string }[]
    >(
      `SELECT current_database() AS database,
              current_setting('data_directory') AS data_directory,
              current_setting('server_version') AS version`
    );
    if (
      server.database !== database ||
      realpathSync(server.data_directory) !== dataDirectory
    ) {
      throw new Error("PostgreSQL fora da instância descartável do teste.");
    }
    return { dataSource, version: server.version };
  } catch (error) {
    await dataSource.destroy();
    throw error;
  }
}
