import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { DataSource } from "typeorm";
import { PlatformPermission } from "@domain/entities/platform-permission";
import { SortOrderEnum } from "@domain/entities/common/sort.entity";
import { Origin } from "@domain/entities/origin.entity";
import { TransactionInstallmentGroup } from "@domain/entities/transaction-installment-group.entity";
import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import { User } from "@domain/entities/user.entity";
import {
  CreateInstallmentsParams,
  TransactionCreationConflictError,
  TransactionsSortableFieldsEnum
} from "@domain/repositories/transaction.repository";
import { TypeOrmTransactionRepository } from "@infra/repositories/transaction/transaction.repository";
import { TypeOrmUserRepository } from "@infra/repositories/user/user.repository";
import { installmentSchedule } from "@utils/transaction/installment-schedule";
import {
  migrationsDirectory,
  openDisposableDataSource
} from "./disposable-data-source";
import { CreateAuthorizationCatalog1797852012522 } from "../../typeorm/migrations/1797852012522-create-authorization-catalog";

const firstDate = "2025-01-31";
const amount = 10.01;

async function createPurchaseFixture({
  dataSource
}: {
  dataSource: DataSource;
}): Promise<CreateInstallmentsParams> {
  const user = await dataSource.getRepository(User).save({
    firstName: "Conta",
    lastName: "De Teste",
    email: `owner-${randomUUID()}@example.test`,
    password: "fixture"
  });
  const origin = await dataSource.getRepository(Origin).save({
    name: "Carteira de teste",
    user
  });
  return {
    userId: user.id,
    relations: { origin, categories: [], subCategories: [] },
    data: {
      name: "Compra de teste",
      type: TransactionType.EXPENSE,
      amount,
      transactionDate: new Date(firstDate)
    },
    request: { key: randomUUID(), payloadHash: "purchase-fixture" },
    schedule: installmentSchedule({ total: amount, count: 2, firstDate })
  };
}

function registrationFixture() {
  return {
    firstName: "Conta",
    lastName: "De Teste",
    email: `registration-${randomUUID()}@example.test`,
    password: "fixture"
  };
}

async function countPurchaseRows({
  dataSource,
  userId
}: {
  dataSource: DataSource;
  userId: number;
}) {
  const [counts] = await dataSource.query<
    { purchases: number; installments: number; receipts: number }[]
  >(
    `SELECT
       (SELECT COUNT(*) FROM transaction_installment_groups WHERE user_id = $1)::int AS purchases,
       (SELECT COUNT(*) FROM transactions WHERE user_id = $1)::int AS installments,
       (SELECT COUNT(*) FROM transaction_creation_requests WHERE user_id = $1)::int AS receipts`,
    [userId]
  );
  return counts;
}

async function waitForConcurrentClients({
  dataSource
}: {
  dataSource: DataSource;
}) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const [{ waiting }] = await dataSource.query<{ waiting: number }[]>(
      `SELECT COUNT(DISTINCT pid)::int AS waiting
       FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`
    );
    if (waiting === 2) return;
    await delay(20);
  }
  throw new Error(
    "As duas conexões não aguardaram o bloqueio de idempotência."
  );
}

describe("application schema on PostgreSQL", () => {
  let dataSource: DataSource;
  let repository: TypeOrmTransactionRepository;
  let appliedTimestamps: number[];

  beforeAll(async () => {
    const connection = await openDisposableDataSource();
    dataSource = connection.dataSource;
    process.stdout.write(`PostgreSQL descartável: ${connection.version}\n`);
    expect(
      await dataSource.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
      )
    ).toEqual([]);
    const applied = await dataSource.runMigrations({ transaction: "all" });
    appliedTimestamps = applied.map(({ timestamp }) => timestamp);
    expect(await dataSource.query("SELECT user_id FROM user_roles")).toEqual(
      []
    );
    repository = new TypeOrmTransactionRepository(
      dataSource.getRepository(Transaction)
    );
  }, 20000);

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  it("applies every versioned migration from an empty database", async () => {
    const expected = readdirSync(migrationsDirectory)
      .filter((file) => /^\d+-.*\.ts$/.test(file))
      .map((file) => Number(file.split("-")[0]))
      .sort((first, second) => first - second);
    expect(expected.length).toBeGreaterThan(0);
    expect(appliedTimestamps).toEqual(expected);
    await expect(dataSource.showMigrations()).resolves.toBe(false);
    await expect(
      dataSource.query(
        `SELECT column_name, data_type FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'transactions'
           AND column_name IN ('transaction_date', 'created_at', 'updated_at')
         ORDER BY column_name`
      )
    ).resolves.toEqual([
      { column_name: "created_at", data_type: "timestamp with time zone" },
      {
        column_name: "transaction_date",
        data_type: "timestamp with time zone"
      },
      { column_name: "updated_at", data_type: "timestamp with time zone" }
    ]);
  });

  it("loads the approved role catalog and preserves its IDs and grants when seeded again", async () => {
    const readCatalog = () =>
      dataSource.query<
        { id: number; code: string; scope: string; permissions: string[] }[]
      >(
        `SELECT role.id, role.code, role.scope,
                array_agg(permission.code ORDER BY permission.code) AS permissions
         FROM roles role
         JOIN role_permissions grant_link ON grant_link.role_id = role.id
         JOIN permissions permission ON permission.id = grant_link.permission_id
         GROUP BY role.id
         ORDER BY role.code`
      );
    const before = await readCatalog();
    expect(before).toEqual([
      {
        id: expect.any(Number),
        code: "GROUP_ADMIN",
        scope: "GROUP",
        permissions: [
          "group.expenses.correct_others",
          "group.expenses.create",
          "group.expenses.update_own",
          "group.guests.manage",
          "group.members.invite",
          "group.members.remove_common",
          "group.read",
          "group.settings.update"
        ]
      },
      {
        id: expect.any(Number),
        code: "GROUP_MEMBER",
        scope: "GROUP",
        permissions: [
          "group.expenses.create",
          "group.expenses.update_own",
          "group.read"
        ]
      },
      {
        id: expect.any(Number),
        code: "GROUP_OWNER",
        scope: "GROUP",
        permissions: [
          "group.administrators.manage",
          "group.archive",
          "group.expenses.correct_others",
          "group.expenses.create",
          "group.expenses.update_own",
          "group.guests.manage",
          "group.members.invite",
          "group.members.remove_common",
          "group.ownership.transfer",
          "group.read",
          "group.settings.update"
        ]
      },
      ...["PLATFORM_ADMIN", "PLATFORM_USER"].map((code) => ({
        id: expect.any(Number),
        code,
        scope: "PLATFORM",
        permissions: [
          "platform.profile.read_own",
          "platform.profile.update_own"
        ]
      }))
    ]);
    const runner = dataSource.createQueryRunner();
    try {
      await new CreateAuthorizationCatalog1797852012522().seedCatalog(runner);
    } finally {
      await runner.release();
    }
    await expect(readCatalog()).resolves.toEqual(before);
  });

  it.each([
    ["PLATFORM", "fk_role_permissions_permission_scope"],
    ["GROUP", "fk_role_permissions_role_scope"]
  ])(
    "rejects a mixed-scope grant declared as %s",
    async (scope, constraint) => {
      await expect(
        dataSource.query(
          `INSERT INTO role_permissions (role_id, permission_id, scope)
         SELECT role.id, permission.id, $1
         FROM roles role CROSS JOIN permissions permission
         WHERE role.code = 'PLATFORM_ADMIN' AND permission.code = 'group.read'`,
          [scope]
        )
      ).rejects.toMatchObject({ driverError: { code: "23503", constraint } });
    }
  );

  it("rejects duplicate catalog codes and grants", async () => {
    await expect(
      dataSource.query(
        "INSERT INTO roles (code, scope) VALUES ('PLATFORM_USER', 'PLATFORM')"
      )
    ).rejects.toMatchObject({
      driverError: { code: "23505", constraint: "uq_roles_code" }
    });
    await expect(
      dataSource.query(
        "INSERT INTO permissions (code, scope) VALUES ('group.read', 'GROUP')"
      )
    ).rejects.toMatchObject({
      driverError: { code: "23505", constraint: "uq_permissions_code" }
    });
    await expect(
      dataSource.query(
        `INSERT INTO role_permissions (role_id, permission_id, scope)
         SELECT role.id, permission.id, 'GROUP'
         FROM roles role CROSS JOIN permissions permission
         WHERE role.code = 'GROUP_MEMBER' AND permission.code = 'group.read'`
      )
    ).rejects.toMatchObject({
      driverError: { code: "23505", constraint: "pk_role_permissions" }
    });
  });

  it("accepts only platform roles in global user assignments and rejects duplicates", async () => {
    const { userId } = await createPurchaseFixture({ dataSource });
    const assignRole = (roleCode: string) =>
      dataSource.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1, id FROM roles WHERE code = $2 RETURNING scope`,
        [userId, roleCode]
      );

    await expect(assignRole("PLATFORM_USER")).resolves.toEqual([
      { scope: "PLATFORM" }
    ]);
    await expect(assignRole("PLATFORM_USER")).rejects.toMatchObject({
      driverError: { code: "23505", constraint: "pk_user_roles" }
    });
    await expect(assignRole("GROUP_OWNER")).rejects.toMatchObject({
      driverError: { code: "23503", constraint: "fk_user_roles_role_scope" }
    });
    await expect(
      dataSource.query(
        `INSERT INTO user_roles (user_id, role_id, scope)
         SELECT $1, id, 'GROUP' FROM roles WHERE code = 'GROUP_OWNER'`,
        [userId]
      )
    ).rejects.toMatchObject({
      driverError: { code: "23514", constraint: "ck_user_roles_platform_scope" }
    });
  });

  it("registers only the basic platform role and reflects grant changes on the next read", async () => {
    const users = new TypeOrmUserRepository(dataSource.getRepository(User));
    const input = registrationFixture();
    await users.createWithPlatformUserRole(input);

    const { id: userId } = await dataSource
      .getRepository(User)
      .findOneByOrFail({ email: input.email });
    await expect(
      dataSource.query(
        `SELECT roles.code, user_roles.scope
       FROM user_roles JOIN roles ON roles.id = user_roles.role_id
       WHERE user_roles.user_id = $1`,
        [userId]
      )
    ).resolves.toEqual([{ code: "PLATFORM_USER", scope: "PLATFORM" }]);

    const permissions = [
      PlatformPermission.READ_OWN_PROFILE,
      PlatformPermission.UPDATE_OWN_PROFILE
    ];
    await expect(users.findPlatformPermissions({ userId })).resolves.toEqual(
      permissions
    );
    await dataSource.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE code = 'PLATFORM_ADMIN'`,
      [userId]
    );
    await expect(users.findPlatformPermissions({ userId })).resolves.toEqual(
      permissions
    );
    await dataSource.query("DELETE FROM user_roles WHERE user_id = $1", [
      userId
    ]);
    await expect(users.findPlatformPermissions({ userId })).resolves.toEqual(
      []
    );
  });

  it("rolls back the new user if assigning its role fails", async () => {
    const runner = dataSource.createQueryRunner();
    await runner.startTransaction();
    try {
      await runner.query(
        "ALTER TABLE user_roles ADD CONSTRAINT c02c_test_no_grants CHECK (false) NOT VALID"
      );
      const users = new TypeOrmUserRepository(
        runner.manager.getRepository(User)
      );
      const input = registrationFixture();
      await expect(
        users.createWithPlatformUserRole(input)
      ).rejects.toMatchObject({
        driverError: { code: "23514", constraint: "c02c_test_no_grants" }
      });
      await expect(users.findByEmail(input.email)).resolves.toBeNull();
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });

  it("filters private installments by owner even when the other user is a platform administrator", async () => {
    const owner = await createPurchaseFixture({ dataSource });
    const other = await createPurchaseFixture({ dataSource });
    await dataSource.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE code = 'PLATFORM_ADMIN'`,
      [other.userId]
    );
    const { groupId } = await repository.createInstallments(owner);
    await repository.createInstallments(other);

    const filtered = await repository.findAll({
      userId: owner.userId,
      queryParams: {
        skip: 0,
        take: 1,
        sortBy: TransactionsSortableFieldsEnum.transactionDate,
        sortOrder: SortOrderEnum.ASC,
        transactionDate: new Date("2025-02-28")
      }
    });

    expect(filtered).toMatchObject({
      total: 1,
      data: [
        {
          userId: owner.userId,
          installmentGroupId: groupId,
          installmentNumber: 2,
          amount: 5
        }
      ]
    });
    await expect(
      repository.findInstallmentGroup({
        userId: other.userId,
        groupId,
        skip: 0,
        take: 2
      })
    ).resolves.toBeNull();
  });

  it("enforces installment context, paired fields and unique installment numbers", async () => {
    const owner = await createPurchaseFixture({ dataSource });
    const other = await createPurchaseFixture({ dataSource });
    const { groupId } = await repository.createInstallments(owner);
    const [{ id: transactionId }] = await dataSource
      .getRepository(Transaction)
      .findBy({
        installmentGroupId: groupId,
        installmentNumber: 1
      });

    await expect(
      dataSource.query("UPDATE transactions SET user_id = $1 WHERE id = $2", [
        other.userId,
        transactionId
      ])
    ).rejects.toMatchObject({
      driverError: {
        code: "23503",
        constraint: "FK_transaction_installment_owner"
      }
    });
    await expect(
      dataSource.query(
        "UPDATE transactions SET installment_number = NULL WHERE id = $1",
        [transactionId]
      )
    ).rejects.toMatchObject({
      driverError: { code: "23514", constraint: "CHK_transaction_installment" }
    });
    await expect(
      dataSource.query(
        "UPDATE transactions SET installment_number = 2 WHERE id = $1",
        [transactionId]
      )
    ).rejects.toMatchObject({
      driverError: { code: "23505", constraint: "UQ_transaction_installment" }
    });
    await expect(
      dataSource
        .getRepository(Transaction)
        .findOneByOrFail({ id: transactionId })
    ).resolves.toMatchObject({
      userId: owner.userId,
      installmentNumber: 1
    });
  });

  it("rolls back the purchase, installments and receipt after a constraint failure", async () => {
    const purchase = await createPurchaseFixture({ dataSource });
    const [first, second] = purchase.schedule;

    await expect(
      repository.createInstallments({
        ...purchase,
        schedule: [
          first,
          { ...second, installmentNumber: first.installmentNumber }
        ]
      })
    ).rejects.toMatchObject({
      driverError: { code: "23505", constraint: "UQ_transaction_installment" }
    });

    await expect(
      countPurchaseRows({ dataSource, userId: purchase.userId })
    ).resolves.toEqual({
      purchases: 0,
      installments: 0,
      receipts: 0
    });

    await expect(
      repository.createInstallments(purchase)
    ).resolves.toMatchObject({
      installmentsCount: 2
    });
    await expect(
      countPurchaseRows({ dataSource, userId: purchase.userId })
    ).resolves.toEqual({
      purchases: 1,
      installments: 2,
      receipts: 1
    });
  });

  it("serializes two clients retrying the same purchase and returns one receipt", async () => {
    const purchase = await createPurchaseFixture({ dataSource });
    const gate = dataSource.createQueryRunner();
    await gate.startTransaction();
    const results = await (async () => {
      try {
        await gate.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [
          purchase.userId,
          purchase.request.key
        ]);
        const attempts = Promise.allSettled([
          repository.createInstallments(purchase),
          repository.createInstallments(purchase)
        ]);
        try {
          await waitForConcurrentClients({ dataSource });
        } finally {
          await gate.rollbackTransaction();
          await attempts;
        }

        return attempts;
      } finally {
        if (gate.isTransactionActive) await gate.rollbackTransaction();
        await gate.release();
      }
    })();

    const group = await dataSource
      .getRepository(TransactionInstallmentGroup)
      .findOneByOrFail({
        userId: purchase.userId
      });
    const expected = { groupId: group.id, installmentsCount: 2 };
    expect(results).toEqual([
      { status: "fulfilled", value: expected },
      { status: "fulfilled", value: expected }
    ]);
    await expect(
      repository.createInstallments({
        ...purchase,
        request: { ...purchase.request, payloadHash: "different-intent" }
      })
    ).rejects.toBeInstanceOf(TransactionCreationConflictError);
    await expect(
      countPurchaseRows({ dataSource, userId: purchase.userId })
    ).resolves.toEqual({
      purchases: 1,
      installments: 2,
      receipts: 1
    });
  }, 20000);
});
