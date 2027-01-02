import { INestApplication } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import { DataSource, QueryFailedError, type Repository } from "typeorm";
import * as request from "supertest";
import { ConfigModule } from "@nestjs/config";
import { BcryptCryptographyAdapter } from "@infra/integrations/cryptography/cryptography.integration";
import { PaymentMethod } from "@domain/entities/payment-method.entity";
import { PlatformPermission } from "@domain/entities/platform-permission";
import { TransactionType } from "@domain/entities/transaction.entity";
import {
  CategoryRepository,
  CategoryTreeError
} from "@domain/repositories/category.repository";
import { OriginRepository } from "@domain/repositories/origin.repository";
import { PaymentMethodRepository } from "@domain/repositories/payment-method.repository";
import { SubCategoryRepository } from "@domain/repositories/sub-category.repository";
import { TransactionRepository } from "@domain/repositories/transaction.repository";
import { UserRepository } from "@domain/repositories/user.repository";
import { createHttpValidationPipe } from "@infra/config/http-validation";
import { SwaggerConfig } from "@infra/config/swagger/swagger.config";
import { TransactionModule } from "@infra/modules/transaction/transaction.module";
import { DashboardModule } from "@infra/modules/dashboard/dashboard.module";
import { DatabaseModule } from "@infra/modules/database/database.module";
import { HealthModule } from "@infra/modules/health/health.module";
import { PaymentMethodModule } from "@infra/modules/payment-method/payment-method.module";
import { SubCategoryModule } from "@infra/modules/sub-category/sub-category.module";
import { TypeOrmPaymentMethodRepository } from "@infra/repositories/payment-method/payment-method.repository";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { OriginRepositoryStub } from "@test/stubs/repositories/origin";
import { SubCategoryRepositoryStub } from "@test/stubs/repositories/sub-category.stub";
import { TransactionRepositoryStub } from "@test/stubs/repositories/transaction.stub";
import { UserRepositoryStub } from "@test/stubs/repositories/user.stub";
import { BASE_USER_MOCK, USER_MOCK, USER_MOCK_2 } from "@test/mocks/user.mock";
import {
  USER_1_CATEGORIES_MOCK,
  USER_2_CATEGORIES_MOCK
} from "@test/mocks/category.mock";
import {
  USER_1_SUB_CATEGORIES_MOCK,
  USER_2_SUB_CATEGORIES_MOCK
} from "@test/mocks/sub-category.mock";
import {
  OTHER_PAYMENT_METHOD_MOCK,
  PAYMENT_METHOD_MOCK
} from "@test/mocks/payment-method.mock";
import { ORIGIN_MOCK, ORIGIN_MOCK_2 } from "@test/mocks/origin.mock";
import {
  USER_1_TRANSACTIONS_MOCK,
  USER_2_TRANSACTIONS_MOCK
} from "@test/mocks/transaction.mock";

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
const profilePermissions = [
  PlatformPermission.READ_OWN_PROFILE,
  PlatformPermission.UPDATE_OWN_PROFILE
];

class TestDatabaseModule {}

describe("API routes", () => {
  const category = USER_1_CATEGORIES_MOCK[0];
  const subCategory = USER_1_SUB_CATEGORIES_MOCK[0];
  const transaction = USER_1_TRANSACTIONS_MOCK[0];
  const otherTransaction = USER_2_TRANSACTIONS_MOCK[0];
  const otherCategory = USER_2_CATEGORIES_MOCK[0];
  const otherSubCategory = USER_2_SUB_CATEGORIES_MOCK[0];
  const idempotencyKey = "ae1e46b1-f118-465d-b348-26f223d92cc5";
  const transactionPath = `/transaction/${transaction.id}`;
  const transactionRelations = {
    origin: ORIGIN_MOCK,
    categoryIds: [category.id]
  };
  const transactionInput = {
    name: "Compra",
    amount: 20,
    type: "EXPENSE",
    transactionDate: "2025-01-31",
    originId: ORIGIN_MOCK.id,
    paymentMethodId: PAYMENT_METHOD_MOCK.id,
    categoryIds: [category.id]
  };
  const transactionData = {
    name: transactionInput.name,
    amount: transactionInput.amount,
    type: TransactionType.EXPENSE,
    transactionDate: new Date("2025-01-31")
  };

  async function setup() {
    const categories: CategoryRepository = new CategoryRepositoryStub();
    const origins: OriginRepository = new OriginRepositoryStub();
    const subCategories: SubCategoryRepository =
      new SubCategoryRepositoryStub();
    const transactions: TransactionRepository = new TransactionRepositoryStub();
    const users: UserRepository = new UserRepositoryStub();
    const paymentMethodOrm = {
      findAndCount: jest.fn(),
      findOne: jest.fn(async (options) => {
        const match = [PAYMENT_METHOD_MOCK, OTHER_PAYMENT_METHOD_MOCK].find(
          ({ id, userId }) =>
            options.where.id === id && options.where.userId === userId
        );
        return match
          ? { id: match.id, name: match.name, isActive: match.isActive }
          : null;
      }),
      save: jest.fn(),
      update: jest.fn(),
      existsBy: jest.fn()
    };
    const paymentMethods = new TypeOrmPaymentMethodRepository(
      paymentMethodOrm as unknown as Repository<PaymentMethod>
    );
    jest
      .spyOn(categories, "findByIds")
      .mockImplementation(async (ids) =>
        [category, otherCategory].filter(({ id }) => ids.includes(id))
      );
    jest
      .spyOn(origins, "findById")
      .mockImplementation(
        async (id) =>
          [ORIGIN_MOCK, ORIGIN_MOCK_2].find((origin) => origin.id === id) ??
          null
      );
    jest.spyOn(origins, "hasTransactions").mockResolvedValue(false);
    jest
      .spyOn(subCategories, "findByIds")
      .mockImplementation(async (ids) =>
        [subCategory, otherSubCategory].filter(({ id }) => ids.includes(id))
      );
    jest
      .spyOn(transactions, "findById")
      .mockImplementation(
        async ({ transactionId }) =>
          [transaction, otherTransaction].find(
            ({ id }) => id === transactionId
          ) ?? null
      );
    jest.spyOn(users, "findById").mockResolvedValue(BASE_USER_MOCK);
    jest.spyOn(users, "findByEmail").mockResolvedValue(null);
    jest
      .spyOn(users, "findPlatformPermissions")
      .mockResolvedValue(profilePermissions);
    const passwordHash = await new BcryptCryptographyAdapter().hash(
      user.password
    );
    const registeredUsers = [
      { ...USER_MOCK, email: user.email, password: passwordHash },
      { ...USER_MOCK_2, password: passwordHash }
    ];
    jest
      .spyOn(users, "findUserWithAllProps")
      .mockImplementation(
        async ({ id, email }) =>
          registeredUsers.find((account) =>
            id === undefined ? account.email === email : account.id === id
          ) ?? null
      );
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
        SubCategoryModule,
        PaymentMethodModule,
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
          { provide: PaymentMethodRepository, useValue: paymentMethods },
          { provide: SubCategoryRepository, useValue: subCategories },
          { provide: TransactionRepository, useValue: transactions },
          { provide: UserRepository, useValue: users }
        ],
        exports: [
          DataSource,
          CategoryRepository,
          OriginRepository,
          PaymentMethodRepository,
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
    return {
      application,
      database,
      transactions,
      categories,
      subCategories,
      origins,
      paymentMethodOrm,
      users
    };
  }

  const context: {
    app?: INestApplication;
    fixtures?: Awaited<ReturnType<typeof setup>>;
    cookie?: string;
    otherCookie?: string;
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
    expect(login.body.permissions).toEqual(profilePermissions);
    context.cookie = authorization.split(";")[0];
    const token = decodeURIComponent(
      context.cookie.slice("Authorization=".length)
    );
    const { exp, iat } = new JwtService().decode<{ exp: number; iat: number }>(
      token
    );
    expect(exp - iat).toBe(172800);

    const otherLogin = await request(context.app.getHttpServer())
      .post("/auth/login")
      .send({ email: USER_MOCK_2.email, password: user.password })
      .expect(200);
    expect(otherLogin.body.id).toBe(USER_MOCK_2.id);
    const [otherAuthorization] = otherLogin.headers[
      "set-cookie"
    ] as unknown as string[];
    context.otherCookie = otherAuthorization.split(";")[0];
  });

  beforeEach(() => {
    jest.clearAllMocks();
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
    expect(doc.body.paths["/payment-methods"].post).toBeDefined();
    expect(
      doc.body.paths["/payment-methods/{paymentMethodId}"].put.responses["200"]
    ).toBeDefined();
    expect(doc.body.paths["/auth/me"].get).toBeDefined();
    expect(doc.body.paths["/users"].get).toBeUndefined();
    expect(doc.body.paths["/categories"].get).toBeDefined();
    expect(doc.body.paths["/categories/tree"]).toBeUndefined();
    expect(doc.body.paths["/categories/options"]).toBeUndefined();
    expect(
      doc.body.paths["/categories/{categoryId}/removal-preview"].get
    ).toBeDefined();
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
    const create = jest.spyOn(
      context.fixtures!.users,
      "createWithPlatformUserRole"
    );
    const registration = await client.post("/users").send(user).expect(201);
    expect(registration.body.id).toBe(USER_MOCK.id);
    expect(registration.body).not.toHaveProperty("password");
    expect(registration.body.permissions).toEqual(profilePermissions);
    expect(registration.headers["set-cookie"]?.[0]).toMatch(/^Authorization=/);
    expect(create).toHaveBeenCalledWith({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      password: expect.any(String),
      birthDate: new Date(user.birthDate)
    });
    expect(create.mock.calls[0][0].password).not.toBe(user.password);
    const logout = await client.post("/auth/logout").expect(200);
    expect(logout.headers["set-cookie"]?.[0]).toMatch(/^Authorization=;/);
  });

  it("loads the current session from the authenticated actor with a fresh permission read", async () => {
    const client = request(context.app!.getHttpServer());
    await client.get("/auth/me").expect(401);
    const response = await client
      .get("/auth/me")
      .set("Cookie", context.otherCookie!)
      .expect("Cache-Control", "no-store")
      .expect(200);

    expect(response.body).toMatchObject({
      id: USER_MOCK_2.id,
      email: USER_MOCK_2.email,
      permissions: profilePermissions
    });
    expect(response.body).not.toHaveProperty("password");
    expect(
      context.fixtures!.users.findPlatformPermissions
    ).toHaveBeenCalledWith({ userId: USER_MOCK_2.id });
  });

  it("allows the owner's profile and blocks other accounts without looking them up", async () => {
    const client = request(context.app!.getHttpServer());
    const { users } = context.fixtures!;
    const own = await client
      .get(`/users/${USER_MOCK.id}`)
      .set("Cookie", context.cookie!)
      .expect(200);
    expect(own.body.id).toBe(USER_MOCK.id);
    expect(own.body).not.toHaveProperty("password");
    const findProfile = jest.spyOn(users, "findById");
    findProfile.mockClear();

    await client
      .get(`/users/${USER_MOCK.id}`)
      .set("Cookie", context.otherCookie!)
      .expect(403);
    await client
      .get("/users/999999")
      .set("Cookie", context.otherCookie!)
      .expect(403);
    await client
      .get("/users?page=1&limit=10")
      .set("Cookie", context.otherCookie!)
      .expect(404);
    expect(findProfile).not.toHaveBeenCalled();
  });

  it("enforces revoked permissions with the same valid cookie", async () => {
    const client = request(context.app!.getHttpServer());
    const { users } = context.fixtures!;
    const lookup = jest.spyOn(users, "findPlatformPermissions");
    const cookie = context.cookie!;
    const profile = `/users/${USER_MOCK.id}`;

    await client.get("/auth/me").set("Cookie", cookie).expect(200);

    lookup.mockResolvedValueOnce([PlatformPermission.READ_OWN_PROFILE]);
    await client.put("/users").set("Cookie", cookie).send(user).expect(403);
    expect(jest.spyOn(users, "update")).not.toHaveBeenCalled();

    lookup.mockResolvedValueOnce([]);
    await client.get(profile).set("Cookie", cookie).expect(403);

    lookup.mockResolvedValueOnce([]);
    await client.get("/auth/me").set("Cookie", cookie).expect(200, {
      id: USER_MOCK.id,
      permissions: []
    });
  });

  it.each([null, undefined])(
    "updates the authenticated profile with birthDate %s",
    async (birthDate) => {
      const update = jest.spyOn(context.fixtures!.users, "update");
      const profile = { ...user, firstName: "Beatriz", birthDate };

      await request(context.app!.getHttpServer())
        .put("/users")
        .set("Cookie", context.otherCookie!)
        .send(profile)
        .expect(200, "");

      expect(update).toHaveBeenCalledWith(USER_MOCK_2.id, {
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: profile.email,
        password: expect.any(String),
        birthDate
      });
      expect(update.mock.calls[0][1].password).not.toBe(profile.password);
    }
  );

  it.each([
    ["id", USER_MOCK_2.id],
    ["roles", ["PLATFORM_ADMIN"]],
    ["friendCode", "test-code"],
    ["preferences", { theme: "dark" }]
  ] as const)(
    "rejects %s in registration and profile writes",
    async (field, value) => {
      const client = request(context.app!.getHttpServer());
      const { users } = context.fixtures!;
      const create = jest.spyOn(users, "createWithPlatformUserRole");
      const update = jest.spyOn(users, "update");
      const body = { ...user, [field]: value };

      const registration = await client.post("/users").send(body).expect(400);
      expect(registration.body.message).toContain(
        `property ${field} should not exist`
      );
      expect(registration.headers["set-cookie"]).toBeUndefined();

      const profile = await client
        .put("/users")
        .set("Cookie", context.cookie!)
        .send(body)
        .expect(400);
      expect(profile.body.message).toContain(
        `property ${field} should not exist`
      );
      expect(create).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
      expect(users.findByEmail).not.toHaveBeenCalled();
    }
  );

  const paymentMethodsUrl = "/payment-methods";
  const paymentAppearance = { color: "#06b6d4", icon: "QrCode" };
  const paymentMethod = {
    id: 12,
    name: "Pix",
    ...paymentAppearance,
    isActive: true
  };
  const paymentMethodUrl = `${paymentMethodsUrl}/${paymentMethod.id}`;

  it("lists only the authenticated user's active methods by default and can include archived methods", async () => {
    const client = request(context.app!.getHttpServer());
    const { findAndCount } = context.fixtures!.paymentMethodOrm;
    const archived = {
      id: 13,
      name: "Boleto",
      ...paymentAppearance,
      isActive: false
    };
    await client.get(paymentMethodsUrl).expect(401);

    findAndCount.mockResolvedValueOnce([[paymentMethod], 3]);
    const activePage = await client
      .get(paymentMethodsUrl)
      .set("Cookie", context.cookie!)
      .query({ page: 2, limit: 1 })
      .expect(200);
    expect(activePage.body).toMatchObject({
      data: [paymentMethod],
      pagination: { page: 2, limit: 1, total: 3 }
    });
    expect(findAndCount).toHaveBeenLastCalledWith({
      where: { userId: USER_MOCK.id, isActive: true },
      select: { id: true, name: true, color: true, icon: true, isActive: true },
      order: { name: "ASC", id: "ASC" },
      skip: 1,
      take: 1
    });

    findAndCount.mockResolvedValueOnce([[archived, paymentMethod], 2]);
    const fullPage = await client
      .get(paymentMethodsUrl)
      .set("Cookie", context.cookie!)
      .query({ includeArchived: "true" })
      .expect(200);
    expect(fullPage.body.data).toEqual([archived, paymentMethod]);
    expect(findAndCount).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { userId: USER_MOCK.id }
      })
    );

    findAndCount.mockResolvedValueOnce([[], 0]);
    await client
      .get(paymentMethodsUrl)
      .set("Cookie", context.otherCookie!)
      .query({ includeArchived: "false" })
      .expect(200);
    expect(findAndCount).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { userId: USER_MOCK_2.id, isActive: true }
      })
    );

    await client
      .get(paymentMethodsUrl)
      .set("Cookie", context.cookie!)
      .query({ includeArchived: "yes" })
      .expect(400);
    expect(findAndCount).toHaveBeenCalledTimes(3);
  });

  it("creates a private method with its appearance and reads it by ID, including after archive", async () => {
    const client = request(context.app!.getHttpServer());
    const { save, findOne } = context.fixtures!.paymentMethodOrm;
    save.mockResolvedValueOnce({
      ...paymentMethod,
      userId: USER_MOCK.id,
      defaultCode: null
    });

    await client
      .post(paymentMethodsUrl)
      .set("Cookie", context.cookie!)
      .send({ name: "  Pix  ", ...paymentAppearance })
      .expect(201, paymentMethod);
    expect(save).toHaveBeenCalledWith({
      name: "Pix",
      userId: USER_MOCK.id,
      ...paymentAppearance
    });

    const archived = { ...paymentMethod, isActive: false };
    findOne.mockResolvedValueOnce(archived);
    await client
      .get(paymentMethodUrl)
      .set("Cookie", context.cookie!)
      .expect(200, archived);
    expect(findOne).toHaveBeenCalledWith({
      where: { id: paymentMethod.id, userId: USER_MOCK.id },
      select: { id: true, name: true, color: true, icon: true, isActive: true }
    });
  });

  it.each([
    {},
    { ...paymentAppearance, name: null },
    { ...paymentAppearance, name: "  " },
    { ...paymentAppearance, name: 5 },
    { ...paymentAppearance, name: "a".repeat(101) },
    { name: "Pix", icon: "QrCode" },
    { name: "Pix", color: "#06b6d4" },
    { ...paymentAppearance, name: "Pix", color: "#abc" },
    { ...paymentAppearance, name: "Pix", color: "invalid" },
    { ...paymentAppearance, name: "Pix", icon: "" },
    { ...paymentAppearance, name: "Pix", icon: " " },
    { ...paymentAppearance, name: "Pix", icon: true },
    { ...paymentAppearance, name: "Pix", icon: "a".repeat(256) },
    { ...paymentAppearance, name: "Pix", userId: USER_MOCK_2.id },
    { ...paymentAppearance, name: "Pix", isActive: false },
    { ...paymentAppearance, name: "Pix", defaultCode: "PIX" }
  ])("rejects invalid create and update method fields: %o", async (body) => {
    const client = request(context.app!.getHttpServer());
    await client
      .post(paymentMethodsUrl)
      .set("Cookie", context.cookie!)
      .send(body)
      .expect(400);
    await client
      .put(paymentMethodUrl)
      .set("Cookie", context.cookie!)
      .send(body)
      .expect(400);
    const { save, update } = context.fixtures!.paymentMethodOrm;
    expect(save).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("updates an active method and returns a conflict for an occupied name", async () => {
    const client = request(context.app!.getHttpServer());
    const { save, update } = context.fixtures!.paymentMethodOrm;
    const duplicateName = new QueryFailedError(
      "write method",
      [],
      Object.assign(new Error("duplicate payment method name"), {
        code: "23505",
        constraint: "uq_payment_methods_active_name"
      })
    );
    update
      .mockResolvedValueOnce({ affected: 1 })
      .mockRejectedValueOnce(duplicateName);
    save.mockRejectedValueOnce(duplicateName);
    const updated = { name: "Transferência", color: "#8b5cf6", icon: "Wallet" };

    await client
      .put(paymentMethodUrl)
      .set("Cookie", context.cookie!)
      .send(updated)
      .expect(200, "");
    expect(update).toHaveBeenCalledWith(
      { id: paymentMethod.id, userId: USER_MOCK.id, isActive: true },
      updated
    );
    await client
      .put(paymentMethodUrl)
      .set("Cookie", context.cookie!)
      .send({ name: "Cartão de crédito", ...paymentAppearance })
      .expect(409);
    await client
      .post(paymentMethodsUrl)
      .set("Cookie", context.cookie!)
      .send({ name: "Pix", ...paymentAppearance })
      .expect(409);

    save.mockRejectedValueOnce(new Error("database unavailable"));
    await client
      .post(paymentMethodsUrl)
      .set("Cookie", context.cookie!)
      .send({ name: "Boleto", ...paymentAppearance })
      .expect(500);
  });

  it("archives an owned method with a repeatable response and prevents editing an archived method", async () => {
    const client = request(context.app!.getHttpServer());
    const { update, existsBy } = context.fixtures!.paymentMethodOrm;
    update
      .mockResolvedValueOnce({ affected: 1 })
      .mockResolvedValueOnce({ affected: 0 })
      .mockResolvedValueOnce({ affected: 0 });
    existsBy.mockResolvedValueOnce(true);

    await client
      .delete(paymentMethodUrl)
      .set("Cookie", context.cookie!)
      .expect(204);
    expect(update).toHaveBeenCalledWith(
      { id: paymentMethod.id, userId: USER_MOCK.id, isActive: true },
      { isActive: false }
    );
    await client
      .delete(paymentMethodUrl)
      .set("Cookie", context.cookie!)
      .expect(204);
    expect(existsBy).toHaveBeenCalledWith({
      id: paymentMethod.id,
      userId: USER_MOCK.id
    });
    await client
      .put(paymentMethodUrl)
      .set("Cookie", context.cookie!)
      .send({ name: "Outro nome", ...paymentAppearance })
      .expect(404);
  });

  it("returns 404 for another user's method on read, rename or archive", async () => {
    const client = request(context.app!.getHttpServer());
    const { findOne, update, existsBy } = context.fixtures!.paymentMethodOrm;
    findOne.mockResolvedValueOnce(null);
    update
      .mockResolvedValueOnce({ affected: 0 })
      .mockResolvedValueOnce({ affected: 0 });
    existsBy.mockResolvedValueOnce(false);
    const otherMethod = { id: paymentMethod.id, userId: USER_MOCK_2.id };
    const otherActiveMethod = { ...otherMethod, isActive: true };

    await client
      .get(paymentMethodUrl)
      .set("Cookie", context.otherCookie!)
      .expect(404);
    await client
      .put(paymentMethodUrl)
      .set("Cookie", context.otherCookie!)
      .send({ name: "Cartão", ...paymentAppearance })
      .expect(404);
    await client
      .delete(paymentMethodUrl)
      .set("Cookie", context.otherCookie!)
      .expect(404);
    expect(findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: otherMethod })
    );
    expect(update).toHaveBeenNthCalledWith(1, otherActiveMethod, {
      name: "Cartão",
      ...paymentAppearance
    });
    expect(update).toHaveBeenNthCalledWith(2, otherActiveMethod, {
      isActive: false
    });
    expect(existsBy).toHaveBeenCalledWith(otherMethod);

    await client
      .get(`${paymentMethodsUrl}/0`)
      .set("Cookie", context.cookie!)
      .expect(400);
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  const dateRange = "startDate=2025-01-01&endDate=2025-01-31";
  const sort = "sortBy=name&sortOrder=ASC";
  const endpoints = [
    ["post", "/categories", 201, appearance],
    ["get", "/categories", 200],
    ["get", `/categories/${category.id}`, 200],
    ["get", `/categories/${category.id}/removal-preview`, 200],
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

  it("returns a page of categories and separate ancestors for the authenticated user", async () => {
    const { categories } = context.fixtures!;
    const root = {
      id: category.id,
      name: "Alimentação",
      parentId: null,
      isArchived: false,
      description: null,
      color: null,
      icon: null
    };
    const leaf = {
      ...root,
      id: root.id + 100,
      parentId: root.id,
      name: "Café"
    };
    const result = jest.spyOn(categories, "findAll").mockResolvedValueOnce({
      data: [leaf],
      ancestors: [root],
      total: 2
    });
    const client = request(context.app!.getHttpServer());
    await client.get("/categories").expect(401);
    await client
      .get("/categories?search=cafe&page=2&limit=1")
      .set("Cookie", context.cookie!)
      .expect(200, {
        data: [leaf],
        ancestors: [root],
        pagination: {
          page: 2,
          limit: 1,
          total: 2,
          totalPages: 2,
          firstPage: 1,
          lastPage: 2,
          hasNext: false,
          hasPrevious: true,
          from: 2,
          to: 2
        }
      });
    expect(result).toHaveBeenLastCalledWith({
      userId: USER_MOCK.id,
      search: "cafe",
      skip: 1,
      take: 1
    });
    await client
      .get("/categories?page=2147483648")
      .set("Cookie", context.cookie!)
      .expect(400);
  });

  it("exposes an owner-scoped category removal preview without performing deletion", async () => {
    const { categories } = context.fixtures!;
    const preview = {
      categoryId: category.id,
      parentId: null,
      children: [{ id: category.id + 100, name: "Manutenção" }],
      action: "archive" as const
    };
    const lookup = jest
      .spyOn(categories, "previewRemoval")
      .mockResolvedValueOnce(preview)
      .mockRejectedValueOnce(new CategoryTreeError("category_not_found"));
    const remove = jest.spyOn(categories, "delete");
    const client = request(context.app!.getHttpServer());
    const path = `/categories/${category.id}/removal-preview`;
    await client.get(path).expect(401);
    await client.get(path).set("Cookie", context.cookie!).expect(200, preview);
    await client.get(path).set("Cookie", context.otherCookie!).expect(404);
    expect(lookup).toHaveBeenNthCalledWith(1, {
      id: category.id,
      userId: USER_MOCK.id
    });
    expect(lookup).toHaveBeenNthCalledWith(2, {
      id: category.id,
      userId: USER_MOCK_2.id
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it("accepts an ID when setting a category parent and null when moving it to the root", async () => {
    const { categories } = context.fixtures!;
    const create = jest.spyOn(categories, "create");
    const update = jest.spyOn(categories, "update");
    const client = request(context.app!.getHttpServer());
    await client
      .post("/categories")
      .set("Cookie", context.cookie!)
      .send({ ...appearance, parentId: category.id })
      .expect(201);
    await client
      .put(`/categories/${category.id}`)
      .set("Cookie", context.cookie!)
      .send({ ...appearance, parentId: null })
      .expect(200);

    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: USER_MOCK.id }),
      expect.objectContaining({ parentId: category.id })
    );
    expect(update).toHaveBeenLastCalledWith(
      USER_MOCK.id,
      category.id,
      expect.objectContaining({ parentId: null })
    );
  });

  it.each([true, "2", 1.5, 0, 2_147_483_648])(
    "rejects parentId %p before writing a category",
    async (parentId) => {
      const { categories } = context.fixtures!;
      const create = jest.spyOn(categories, "create");
      const update = jest.spyOn(categories, "update");
      const client = request(context.app!.getHttpServer());
      await client
        .post("/categories")
        .set("Cookie", context.cookie!)
        .send({ ...appearance, parentId })
        .expect(400);
      await client
        .put(`/categories/${category.id}`)
        .set("Cookie", context.cookie!)
        .send({ ...appearance, parentId })
        .expect(400);

      expect(create).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    }
  );

  it("returns domain failures without exposing category ownership or database details", async () => {
    const { categories } = context.fixtures!;
    jest
      .spyOn(categories, "create")
      .mockRejectedValueOnce(new CategoryTreeError("parent_not_found"));
    jest
      .spyOn(categories, "update")
      .mockRejectedValueOnce(new CategoryTreeError("duplicate_name"));
    jest
      .spyOn(categories, "delete")
      .mockRejectedValueOnce(new CategoryTreeError("category_in_use"));
    jest
      .spyOn(categories, "findAll")
      .mockRejectedValueOnce(new CategoryTreeError("cycle"))
      .mockRejectedValueOnce(new Error("private database details"));
    const client = request(context.app!.getHttpServer());
    const create = await client
      .post("/categories")
      .set("Cookie", context.cookie!)
      .send({ ...appearance, parentId: otherCategory.id })
      .expect(404);
    expect(create.body.message).toBe("Parent category not found");
    await client
      .put(`/categories/${category.id}`)
      .set("Cookie", context.cookie!)
      .send(appearance)
      .expect(409);
    await client
      .delete(`/categories/${category.id}`)
      .set("Cookie", context.cookie!)
      .expect(409);
    await client.get("/categories").set("Cookie", context.cookie!).expect(409);
    const unexpected = await client
      .get("/categories")
      .set("Cookie", context.cookie!)
      .expect(500);
    expect(unexpected.body.message).toMatch(/^internal server error$/i);
  });

  const catalogWrites = [
    ["categories", "/categories", `/categories/${category.id}`],
    ["origins", "/origin", `/origin/${ORIGIN_MOCK.id}`],
    [
      "subCategories",
      `/sub-categories/${category.id}`,
      `/sub-categories/${category.id}/${subCategory.id}`
    ]
  ] as const;

  it.each(catalogWrites)(
    "rejects unknown fields and invalid values before writing %s",
    async (catalog, createPath, updatePath) => {
      const repository = context.fixtures![catalog];
      const create = jest.spyOn(repository, "create");
      const update = jest.spyOn(repository, "update");
      const client = request(context.app!.getHttpServer());
      const invalidFields = [
        { id: 2, userId: USER_MOCK_2.id },
        { user: { id: USER_MOCK_2.id } },
        { categoryId: otherCategory.id, category: { id: otherCategory.id } },
        { transactions: [] },
        { name: 123 },
        { name: "a".repeat(101) },
        { description: { text: "Descrição" } },
        { color: undefined },
        { color: null },
        { color: "" },
        { color: false },
        { color: "#aabbccdd" },
        { icon: undefined },
        { icon: null },
        { icon: "" },
        { icon: 123 },
        { icon: "a".repeat(256) }
      ];

      for (const fields of invalidFields) {
        const body = { ...appearance, ...fields };
        await client
          .post(createPath)
          .set("Cookie", context.cookie!)
          .send(body)
          .expect(400);
        await client
          .put(updatePath)
          .set("Cookie", context.cookie!)
          .send(body)
          .expect(400);
      }

      expect(create).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    }
  );

  it.each(catalogWrites)(
    "accepts the form fields and a nullable description when writing %s",
    async (catalog, createPath, updatePath) => {
      const repository = context.fixtures![catalog];
      const create = jest.spyOn(repository, "create");
      const update = jest.spyOn(repository, "update");
      const client = request(context.app!.getHttpServer());
      const formBody = { ...appearance, description: "" };
      const updatedBody = { ...appearance, description: null };

      await client
        .post(createPath)
        .set("Cookie", context.cookie!)
        .send(formBody)
        .expect(201);
      await client
        .put(updatePath)
        .set("Cookie", context.cookie!)
        .send(updatedBody)
        .expect(200);

      expect(create.mock.lastCall?.at(-1)).toEqual(formBody);
      expect(update.mock.lastCall?.at(-1)).toEqual(updatedBody);
    }
  );

  it("uses the category from the path and rejects a destination owned by someone else", async () => {
    const client = request(context.app!.getHttpServer());
    const { subCategories } = context.fixtures!;
    const create = jest.spyOn(subCategories, "create");
    const update = jest.spyOn(subCategories, "update");

    await client
      .post(`/sub-categories/${otherCategory.id}`)
      .set("Cookie", context.cookie!)
      .send(appearance)
      .expect(403);
    await client
      .put(`/sub-categories/${otherCategory.id}/${subCategory.id}`)
      .set("Cookie", context.cookie!)
      .send(appearance)
      .expect(403);
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();

    await client
      .put(`/sub-categories/${category.id}/${subCategory.id}`)
      .set("Cookie", context.cookie!)
      .send(appearance)
      .expect(200);
    expect(update).toHaveBeenCalledWith(
      subCategory.id,
      category.id,
      appearance
    );
  });

  it("accepts cent-sized installments and rejects a total below one cent per installment", async () => {
    const client = request(context.app!.getHttpServer());
    const create = jest.spyOn(
      context.fixtures!.transactions,
      "createInstallments"
    );
    await client
      .post("/transaction")
      .set("Cookie", context.cookie!)
      .send({
        ...transactionInput,
        amount: 0.02,
        idempotencyKey,
        installments: { count: 2 }
      })
      .expect(201, { groupId: 1, installmentsCount: 2 });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: USER_MOCK.id,
        request: expect.objectContaining({ key: idempotencyKey }),
        schedule: [
          {
            amount: 0.01,
            transactionDate: new Date("2025-01-31"),
            installmentNumber: 1
          },
          {
            amount: 0.01,
            transactionDate: new Date("2025-02-28"),
            installmentNumber: 2
          }
        ]
      })
    );
    await client
      .post("/transaction")
      .set("Cookie", context.cookie!)
      .send({
        ...transactionInput,
        amount: 0.01,
        idempotencyKey,
        installments: { count: 2 }
      })
      .expect(400);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("creates an ordinary expense with the authenticated owner and selected catalogs", async () => {
    const create = jest.spyOn(context.fixtures!.transactions, "create");

    await request(context.app!.getHttpServer())
      .post("/transaction")
      .set("Cookie", context.cookie!)
      .send({ ...transactionInput, idempotencyKey })
      .expect(201, "");

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      relations: transactionRelations,
      paymentMethodId: PAYMENT_METHOD_MOCK.id,
      request: expect.objectContaining({ key: idempotencyKey }),
      data: transactionData
    });
  });

  it("uses an empty category list on creation and preserves category assignments on a neutral edit", async () => {
    const { transactions } = context.fixtures!;
    const create = jest.spyOn(transactions, "create");
    const update = jest.spyOn(transactions, "update");
    const client = request(context.app!.getHttpServer());
    const body = { ...transactionInput, categoryIds: undefined };

    await client
      .post("/transaction")
      .set("Cookie", context.cookie!)
      .send({ ...body, idempotencyKey })
      .expect(201);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        relations: { origin: ORIGIN_MOCK, categoryIds: [] }
      })
    );

    await client
      .put(transactionPath)
      .set("Cookie", context.cookie!)
      .send(body)
      .expect(200);
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        relations: { origin: ORIGIN_MOCK, categoryIds: undefined }
      })
    );
    await client
      .put(transactionPath)
      .set("Cookie", context.cookie!)
      .send({ ...body, categoryIds: [] })
      .expect(200);
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        relations: { origin: ORIGIN_MOCK, categoryIds: [] }
      })
    );
  });

  it("requires a payment method on creation and hides methods owned by another user", async () => {
    const client = request(context.app!.getHttpServer());
    const create = jest.spyOn(context.fixtures!.transactions, "create");

    await client
      .post("/transaction")
      .set("Cookie", context.cookie!)
      .send({ ...transactionInput, idempotencyKey, paymentMethodId: undefined })
      .expect(400);
    await client
      .post("/transaction")
      .set("Cookie", context.cookie!)
      .send({
        ...transactionInput,
        idempotencyKey,
        paymentMethodId: OTHER_PAYMENT_METHOD_MOCK.id
      })
      .expect(404);

    expect(create).not.toHaveBeenCalled();
  });

  it("reads, edits and deletes an expense owned by the authenticated user", async () => {
    const client = request(context.app!.getHttpServer());
    const update = jest.spyOn(context.fixtures!.transactions, "update");
    const remove = jest.spyOn(context.fixtures!.transactions, "delete");
    const detail = await client
      .get(transactionPath)
      .set("Cookie", context.cookie!)
      .expect(200);
    expect(detail.body).toMatchObject({
      id: transaction.id,
      userId: USER_MOCK.id,
      amount: transaction.amount
    });
    await client
      .put(transactionPath)
      .set("Cookie", context.cookie!)
      .send({ ...transactionInput, amount: 20.35 })
      .expect(200);
    expect(update).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      transaction,
      relations: transactionRelations,
      paymentMethodId: PAYMENT_METHOD_MOCK.id,
      data: { ...transactionData, amount: 20.35 }
    });

    await client
      .delete(transactionPath)
      .set("Cookie", context.cookie!)
      .expect(204);
    expect(remove).toHaveBeenCalledWith({ transaction });
  });

  it("edits a complete purchase through the group route and rejects editing its individual parcel", async () => {
    const { transactions } = context.fixtures!;
    const installment = { ...transaction, installmentGroupId: 17 };
    jest.spyOn(transactions, "findById").mockResolvedValueOnce(installment);
    const update = jest.spyOn(transactions, "updateInstallments");
    const updateSingle = jest.spyOn(transactions, "update");
    const client = request(context.app!.getHttpServer());
    const payload = {
      ...transactionInput,
      paymentMethodId: undefined,
      description: null
    };
    const groupPath = "/transaction/installments/17";

    await client
      .put(transactionPath)
      .set("Cookie", context.cookie!)
      .send(payload)
      .expect(409, { message: "Edite a compra parcelada pelo parcelamento." });
    expect(updateSingle).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    await client
      .put(groupPath)
      .set("Cookie", context.cookie!)
      .send({ ...payload, scope: "SINGLE" })
      .expect(400);
    await client
      .put(groupPath)
      .set("Cookie", context.cookie!)
      .send(payload)
      .expect(200);
    expect(update).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      groupId: 17,
      relations: transactionRelations,
      data: { ...transactionData, description: null }
    });
  });

  it.each([
    { userId: USER_MOCK_2.id },
    { originId: true },
    { paymentMethodId: null },
    { paymentMethodId: "101" },
    { paymentMethodId: 0 },
    { paymentMethodId: 2_147_483_648 },
    { categoryIds: [true] },
    { categoryIds: null },
    { categoriesIds: [1] },
    { subCategoriesIds: [] },
    { name: 123 }
  ])("rejects invalid transaction body %o before writing", async (fields) => {
    const client = request(context.app!.getHttpServer());
    const { transactions } = context.fixtures!;
    const create = jest.spyOn(transactions, "create");
    const update = jest.spyOn(transactions, "update");
    const body = { ...transactionInput, ...fields };

    await client
      .post("/transaction")
      .set("Cookie", context.cookie!)
      .send({ ...body, idempotencyKey })
      .expect(400);
    await client
      .put(transactionPath)
      .set("Cookie", context.cookie!)
      .send(body)
      .expect(400);
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it.each(["get", "put", "delete"] as const)(
    "denies %s on another owner's expense without writing",
    async (method) => {
      const { transactions } = context.fixtures!;
      const update = jest.spyOn(transactions, "update");
      const remove = jest.spyOn(transactions, "delete");
      const client = request(context.app!.getHttpServer());
      const call = client[method](transactionPath).set(
        "Cookie",
        context.otherCookie!
      );
      if (method === "put") call.send(transactionInput);

      await call.expect(403, {
        message:
          "You are not allowed to access one or more of these transactions"
      });
      expect(update).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["origin", { originId: ORIGIN_MOCK_2.id }],
    ["category", { categoryIds: [otherCategory.id] }]
  ] as const)(
    "rejects another owner's %s before writing",
    async (_, relation) => {
      const client = request(context.app!.getHttpServer());
      const { transactions } = context.fixtures!;
      const create = jest.spyOn(transactions, "create");
      const update = jest.spyOn(transactions, "update");
      const body = { ...transactionInput, ...relation };

      await client
        .post("/transaction")
        .set("Cookie", context.cookie!)
        .send({ ...body, idempotencyKey })
        .expect(403);
      await client
        .put(transactionPath)
        .set("Cookie", context.cookie!)
        .send(body)
        .expect(403);

      expect(create).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    }
  );

  it("passes owner-scoped filters and pagination from the list request", async () => {
    const { transactions } = context.fixtures!;
    const findAll = jest
      .spyOn(transactions, "findAll")
      .mockResolvedValueOnce({ data: [transaction], total: 3 });
    const query = {
      originId: ORIGIN_MOCK.id,
      categoryIds: [category.id],
      transactionDate: "2025-01-31",
      limit: 1,
      page: 2,
      sortBy: "name",
      sortOrder: "ASC"
    };
    const client = request(context.app!.getHttpServer());

    const page = await client
      .get("/transaction")
      .set("Cookie", context.cookie!)
      .query(query)
      .expect(200);
    expect(page.body).toMatchObject({
      data: [{ id: transaction.id, userId: USER_MOCK.id }],
      pagination: {
        page: 2,
        limit: 1,
        total: 3,
        totalPages: 3,
        from: 2,
        to: 2,
        hasNext: true,
        hasPrevious: true
      }
    });
    expect(findAll).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      queryParams: expect.objectContaining({
        originId: query.originId,
        categoryIds: query.categoryIds,
        transactionDate: new Date("2025-01-31"),
        skip: 1,
        take: 1,
        sortBy: "name",
        sortOrder: "ASC"
      })
    });

    await client
      .get("/transaction")
      .set("Cookie", context.otherCookie!)
      .query(query)
      .expect(403);
    expect(findAll).toHaveBeenCalledTimes(1);
  });

  it("uses the current session for private balance and rankings", async () => {
    const { transactions, categories, subCategories, origins } =
      context.fixtures!;
    const balance = jest.spyOn(transactions, "getCurrentBalance");
    const transactionRanking = jest.spyOn(
      transactions,
      "getCurrentMonthTopFiveTransactions"
    );
    const categoryRanking = jest.spyOn(
      categories,
      "getCurrentMonthTopFiveCategories"
    );
    const subCategoryRanking = jest.spyOn(
      subCategories,
      "getCurrentMonthTopFiveSubCategories"
    );
    const originRanking = jest.spyOn(origins, "getCurrentMonthTopFiveOrigins");
    const emptyMonth = {
      expensesInCents: 0,
      incomesInCents: 0,
      transactionCount: 0
    };
    balance.mockResolvedValueOnce({
      lastMonth: emptyMonth,
      currentMonth: {
        expensesInCents: 2050,
        incomesInCents: 5030,
        transactionCount: 2
      }
    });
    const client = request(context.app!.getHttpServer());
    const result = await client
      .get("/dashboard/balance")
      .set("Cookie", context.otherCookie!)
      .expect(200);
    expect(result.body.currentMonth).toEqual({
      totalExpenses: 20.5,
      totalIncomes: 50.3,
      totalBalance: 29.8,
      totalTransactions: 2
    });
    expect(balance).toHaveBeenCalledWith({ userId: USER_MOCK_2.id });

    for (const ranking of [
      "transaction",
      "category",
      "sub-category",
      "origin"
    ]) {
      await client
        .get(`/dashboard/${ranking}-ranking`)
        .set("Cookie", context.otherCookie!)
        .query({ type: TransactionType.EXPENSE })
        .expect(200);
    }
    expect(transactionRanking).toHaveBeenCalledWith({
      userId: USER_MOCK_2.id,
      type: TransactionType.EXPENSE
    });
    expect(categoryRanking).toHaveBeenCalledWith(
      USER_MOCK_2.id,
      TransactionType.EXPENSE
    );
    expect(subCategoryRanking).toHaveBeenCalledWith(
      USER_MOCK_2.id,
      TransactionType.EXPENSE
    );
    expect(originRanking).toHaveBeenCalledWith(
      USER_MOCK_2.id,
      TransactionType.EXPENSE
    );
  });
});
