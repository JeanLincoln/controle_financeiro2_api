import type { NestFactory } from "@nestjs/core";
import * as fs from "node:fs";

describe("API bootstrap", () => {
  afterEach(() => jest.restoreAllMocks());

  it.each(["DEV", "PROD"])(
    "configures database transport and HTTP in %s",
    async (env) => {
      const previousEnv = process.env;
      const app = {
        enableCors: jest.fn(),
        useGlobalPipes: jest.fn(),
        useGlobalInterceptors: jest.fn(),
        listen: jest.fn().mockResolvedValue(undefined)
      };

      try {
        await jest.isolateModulesAsync(async () => {
          const { ConfigModule: configModule } = await import("@nestjs/config");
          const { NestFactory: nestFactory } = await import("@nestjs/core");
          const { TypeOrmModule: typeOrm } = await import("@nestjs/typeorm");
          const { SwaggerModule: swagger } = await import("@nestjs/swagger");
          const { ValidationPipe: Pipe } = await import("@nestjs/common");
          process.env = {
            ...previousEnv,
            ENV: env,
            TZ: "America/Sao_Paulo",
            PORT: "3210",
            CORS_ORIGIN: "http://test.local"
          };

          jest
            .spyOn(configModule, "forRoot")
            .mockReturnValue(Promise.resolve({ module: configModule }));
          jest
            .spyOn(nestFactory, "create")
            .mockResolvedValue(
              app as unknown as Awaited<ReturnType<typeof NestFactory.create>>
            );
          const configureDatabase = jest
            .spyOn(typeOrm, "forRoot")
            .mockReturnValue({ module: typeOrm });
          jest.spyOn(swagger, "setup").mockImplementation(() => undefined);
          jest.spyOn(console, "log").mockImplementation(() => undefined);
          const read = fs.readFileSync;
          jest
            .spyOn(fs, "readFileSync")
            .mockImplementation(((path, options) =>
              path === "/etc/controle-financeiro-api/rds-global-bundle.pem"
                ? "test-ca"
                : read(path, options)) as typeof read);

          await import("./main");

          expect(process.env.TZ).toBe("UTC");
          const [options] = configureDatabase.mock.calls[0];
          expect(options).toMatchObject({
            type: "postgres",
            extra: { options: "-c timezone=UTC" },
            synchronize: false
          });
          if (env === "DEV") {
            expect(options).not.toHaveProperty("ssl");
          } else {
            expect(options).toHaveProperty("ssl", {
              ca: "test-ca",
              rejectUnauthorized: true
            });
          }
          expect(app.enableCors).toHaveBeenCalledWith(
            expect.objectContaining({
              origin: "http://test.local",
              credentials: true
            })
          );
          expect(app.useGlobalPipes).toHaveBeenCalledWith(expect.any(Pipe));
          expect(app.useGlobalInterceptors).toHaveBeenCalledTimes(1);
          expect(app.listen).toHaveBeenCalledWith("3210");
        });
      } finally {
        process.env = previousEnv;
      }
    }
  );
});
