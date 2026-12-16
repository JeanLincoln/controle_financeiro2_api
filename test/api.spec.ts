import { INestApplication } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import { DataSource } from "typeorm";
import * as request from "supertest";
import { ConfigModule } from "@nestjs/config";
import { BcryptCryptographyAdapter } from "@infra/integrations/cryptography/cryptography.integration";
import { CategoryRepository } from "@domain/repositories/category.repository";
import { OriginRepository } from "@domain/repositories/origin.repository";
import { SubCategoryRepository } from "@domain/repositories/sub-category.repository";
import { TransactionRepository } from "@domain/repositories/transaction.repository";
import { UserRepository } from "@domain/repositories/user.repository";
import { createHttpValidationPipe } from "@infra/config/http-validation";
import { SwaggerConfig } from "@infra/config/swagger/swagger.config";
import { TransactionModule } from "@infra/modules/transaction/transaction.module";
import { DashboardModule } from "@infra/modules/dashboard/dashboard.module";
import { DatabaseModule } from "@infra/modules/database/database.module";
import { HealthModule } from "@infra/modules/health/health.module";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { OriginRepositoryStub } from "@test/stubs/repositories/origin";
import { SubCategoryRepositoryStub } from "@test/stubs/repositories/sub-category.stub";
import { TransactionRepositoryStub } from "@test/stubs/repositories/transaction.stub";
import { UserRepositoryStub } from "@test/stubs/repositories/user.stub";
import { USER_MOCK } from "@test/mocks/user.mock";
import { USER_1_CATEGORIES_MOCK } from "@test/mocks/category.mock";
import { USER_1_SUB_CATEGORIES_MOCK } from "@test/mocks/sub-category.mock";
import { ORIGIN_MOCK } from "@test/mocks/origin.mock";
import { USER_1_TRANSACTIONS_MOCK } from "@test/mocks/transaction.mock";

const appearance = {
  name: "Supermercado",
  description: "Compras do mês",
  color: "#aabbcc",
  icon: "cart"
};
const user = {
  firstName: "Ana",
  lastName: "Silva",
  email: "ana@example.org",
  password: "Example123!",
  birthDate: "1995-01-01"
};

class TestDatabaseModule {}

describe("API routes", () => {
  const category = USER_1_CATEGORIES_MOCK[0];
  const subCategory = USER_1_SUB_CATEGORIES_MOCK[0];
  const transaction = USER_1_TRANSACTIONS_MOCK[0];
  const transactionInput = {
    name: "Compra",
    amount: 20,
    type: "EXPENSE",
    transactionDate: "2025-01-31",
    originId: ORIGIN_MOCK.id,
    categoriesIds: [category.id],
    subCategoriesIds: [subCategory.id]
  };

  async function setup() {
    const categories = new CategoryRepositoryStub();
    const origins = new OriginRepositoryStub();
    const subCategories = new SubCategoryRepositoryStub();
    const transactions = new TransactionRepositoryStub();
    const users: UserRepository = new UserRepositoryStub();
    jest.spyOn(categories, "findByIds").mockResolvedValue([category]);
    jest.spyOn(origins, "findById").mockResolvedValue(ORIGIN_MOCK);
    jest.spyOn(origins, "hasTransactions").mockResolvedValue(false);
    jest.spyOn(subCategories, "findByIds").mockResolvedValue([subCategory]);
    jest.spyOn(transactions, "findById").mockResolvedValue(transaction);
    jest.spyOn(users, "findById").mockResolvedValue(USER_MOCK);
    jest.spyOn(users, "findByEmail").mockResolvedValue(null);
    const passwordHash = await new BcryptCryptographyAdapter().hash(
      user.password
    );
    jest.spyOn(users, "findUserWithAllProps").mockResolvedValue({
      ...USER_MOCK,
      password: passwordHash
    });
    const database = {
      query: jest.fn().mockResolvedValue([{ "?column?": 1 }])
    };
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          ignoreEnvVars: true,
          load: [() => ({ JWT_SECRET: "test-signing-key-only" })]
        }),
        TransactionModule,
        DashboardModule,
        HealthModule
      ]
    })
      .overrideModule(DatabaseModule)
      .useModule({
        module: TestDatabaseModule,
        global: true,
        providers: [
          { provide: DataSource, useValue: database },
          { provide: CategoryRepository, useValue: categories },
          { provide: OriginRepository, useValue: origins },
          { provide: SubCategoryRepository, useValue: subCategories },
          { provide: TransactionRepository, useValue: transactions },
          { provide: UserRepository, useValue: users }
        ],
        exports: [
          DataSource,
          CategoryRepository,
          OriginRepository,
          SubCategoryRepository,
          TransactionRepository,
          UserRepository
        ]
      })
      .compile();

    const application = module.createNestApplication({ logger: false });
    application.useGlobalPipes(createHttpValidationPipe());
    SwaggerConfig.config(application);
    await application.init();
    return { application, database, transactions };
  }

  const context: {
    app?: INestApplication;
    fixtures?: Awaited<ReturnType<typeof setup>>;
    cookie?: string;
  } = {};

  beforeAll(async () => {
    context.fixtures = await setup();
    context.app = context.fixtures.application;
    const login = await request(context.app.getHttpServer())
      .post("/auth/login")
      .send({ email: user.email, password: user.password })
      .expect(200);
    const [authorization] = login.headers["set-cookie"] as unknown as string[];
    expect(authorization).toContain("HttpOnly");
    expect(authorization).toContain("Max-Age=172800");
    expect(login.body).not.toHaveProperty("password");
    context.cookie = authorization.split(";")[0];
    const token = decodeURIComponent(
      context.cookie.slice("Authorization=".length)
    );
    const { exp, iat } = new JwtService().decode<{ exp: number; iat: number }>(
      token
    );
    expect(exp - iat).toBe(172800);
  });

  afterAll(async () => {
    await context.app?.close();
  });

  it("exposes the health check and OpenAPI document", async () => {
    const client = request(context.app!.getHttpServer());
    await client.get("/health").expect(200, { status: "ok" });
    expect(context.fixtures!.database.query).toHaveBeenCalledWith("SELECT 1");
    context.fixtures!.database.query.mockRejectedValueOnce(
      new Error("offline")
    );
    await client.get("/health").expect(503, { status: "error" });
    const doc = await client.get("/api-json").expect(200);
    expect(doc.body.paths["/transaction"].post).toBeDefined();
  });

  it("returns the established errors for absent and invalid authentication", async () => {
    const client = request(context.app!.getHttpServer());
    await client.get("/transaction/1").expect(401, { message: "Unauthorized" });
    await client
      .get("/transaction/1")
      .set("Cookie", "Authorization=invalid")
      .expect(403, { message: "Invalid token" });
  });

  it.each(["2025-01-01T00:00:00Z", "2025-02-30"])(
    "rejects %s as a dashboard calendar day",
    async (startDate) => {
      await request(context.app!.getHttpServer())
        .get("/dashboard/transaction-graph")
        .set("Cookie", context.cookie!)
        .query({ startDate, endDate: "2025-03-01" })
        .expect(400);
    }
  );

  it("registers a user and clears the authorization cookie on logout", async () => {
    const client = request(context.app!.getHttpServer());
    const registration = await client.post("/users").send(user).expect(201);
    expect(registration.body.id).toBe(USER_MOCK.id);
    const logout = await client.post("/auth/logout").expect(200);
    expect(logout.headers["set-cookie"]?.[0]).toMatch(/^Authorization=;/);
  });

  const dateRange = "startDate=2025-01-01&endDate=2025-01-31";
  const sort = "sortBy=name&sortOrder=ASC";
  const endpoints = [
    ["post", "/categories", 201, appearance],
    ["get", `/categories?${sort}`, 200],
    ["get", "/categories/options?sortOrder=ASC", 200],
    ["get", `/categories/${category.id}`, 200],
    ["put", `/categories/${category.id}`, 200, appearance],
    ["delete", `/categories/${category.id}`, 204],
    ["post", "/origin", 201, appearance],
    ["get", `/origin?${sort}`, 200],
    ["get", "/origin/options?sortOrder=ASC", 200],
    ["get", `/origin/${ORIGIN_MOCK.id}`, 200],
    ["put", `/origin/${ORIGIN_MOCK.id}`, 200, appearance],
    ["delete", `/origin/${ORIGIN_MOCK.id}`, 204],
    ["post", `/sub-categories/${category.id}`, 201, appearance],
    ["get", `/sub-categories?${sort}&categoriesIds=${category.id}`, 200],
    ["get", "/sub-categories/options?sortOrder=ASC&categoriesIds=", 200],
    ["get", `/sub-categories/${category.id}/${subCategory.id}`, 200],
    [
      "put",
      `/sub-categories/${category.id}/${subCategory.id}`,
      200,
      appearance
    ],
    ["delete", `/sub-categories/${category.id}/${subCategory.id}`, 204],
    ["get", "/users?page=1&limit=10", 200],
    ["get", `/users/${USER_MOCK.id}`, 200],
    ["put", "/users", 200, { ...user, birthDate: null }],
    ["delete", "/users", 204],
    ["get", "/dashboard/balance", 200],
    ["get", "/dashboard/category-ranking?type=EXPENSE", 200],
    ["get", "/dashboard/sub-category-ranking?type=EXPENSE", 200],
    ["get", "/dashboard/transaction-ranking?type=EXPENSE", 200],
    ["get", "/dashboard/origin-ranking?type=EXPENSE", 200],
    ["get", `/dashboard/transaction-graph?${dateRange}`, 200],
    ["get", `/transaction?${sort}`, 200],
    ["get", `/transaction/${transaction.id}`, 200],
    ["get", "/transaction/installments/1", 404],
    ["put", `/transaction/${transaction.id}`, 200, transactionInput],
    ["delete", `/transaction/${transaction.id}`, 204]
  ] as const;

  it.each(endpoints)(
    "%s %s returns %i",
    async (method, url, status, body = undefined) => {
      const client = request(context.app!.getHttpServer());
      const call = client[method](url).set("Cookie", context.cookie!);
      if (body) call.send(body);
      await call.expect(status);
    }
  );

  it("forwards a validated installment creation to persistence", async () => {
    const client = request(context.app!.getHttpServer());
    const create = jest.spyOn(
      context.fixtures!.transactions,
      "createInstallments"
    );
    const idempotencyKey = "ae1e46b1-f118-465d-b348-26f223d92cc5";

    await client
      .post("/transaction")
      .set("Cookie", context.cookie!)
      .send({ ...transactionInput, idempotencyKey, installments: { count: 2 } })
      .expect(201, { groupId: 1, installmentsCount: 2 });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: USER_MOCK.id,
        request: expect.objectContaining({ key: idempotencyKey }),
        schedule: [
          {
            amount: 10,
            transactionDate: new Date("2025-01-31"),
            installmentNumber: 1
          },
          {
            amount: 10,
            transactionDate: new Date("2025-02-28"),
            installmentNumber: 2
          }
        ]
      })
    );
  });
});
