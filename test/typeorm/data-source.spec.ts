import * as fs from "node:fs";
import { DataSource } from "typeorm";
import { UserSeed1750016564337 } from "../../typeorm/seed/1750016564337-user.seed";
import { BcryptCryptographyAdapter } from "@infra/integrations/cryptography/cryptography.integration";

describe("TypeORM data source", () => {
  afterEach(() => jest.restoreAllMocks());

  it.each(["DEV", "PROD"])("loads migration settings in %s", async (env) => {
    const previousEnv = process.env;

    try {
      await jest.isolateModulesAsync(async () => {
        process.env = { ...previousEnv, ENV: env, POSTGRES_PORT: "5439" };
        const config = await import("dotenv");
        jest.spyOn(config, "config").mockReturnValue({});
        const read = fs.readFileSync;
        jest
          .spyOn(fs, "readFileSync")
          .mockImplementation(((path, options) =>
            path === "/etc/controle-financeiro-api/rds-global-bundle.pem"
              ? "test-ca"
              : read(path, options)) as typeof read);

        const { AppDataSource } = await import("../../typeorm/data-source");
        expect(AppDataSource.options).toMatchObject({
          type: "postgres",
          port: 5439,
          extra: { options: "-c timezone=UTC" },
          synchronize: false,
          migrations: [expect.stringContaining("migrations/*")]
        });
        if (env === "DEV") {
          expect(AppDataSource.options).not.toHaveProperty("ssl");
        } else {
          expect(AppDataSource.options).toHaveProperty("ssl", {
            ca: "test-ca",
            rejectUnauthorized: true
          });
        }
      });
    } finally {
      process.env = previousEnv;
    }
  });
});

it("stores a hashed password for the seed account", async () => {
  const create = jest.fn((input) => input);
  const save = jest.fn().mockResolvedValue(undefined);
  const dataSource = { getRepository: () => ({ create, save }) };
  await new UserSeed1750016564337().run(dataSource as unknown as DataSource);

  const [seed] = create.mock.calls[0];
  expect(save).toHaveBeenCalledWith(seed);
  expect(seed.email).toBe("john.doe@example.com");
  await expect(
    new BcryptCryptographyAdapter().compare("Password123!", seed.password)
  ).resolves.toBe(true);
});
