import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { DataSource } from "typeorm";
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
import { installmentSchedule } from "@utils/transaction/installment-schedule";
import {
  migrationsDirectory,
  openDisposableDataSource
} from "./disposable-data-source";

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

describe("private transactions on PostgreSQL", () => {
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

  it("filters private installments and lists only the owner's rows", async () => {
    const owner = await createPurchaseFixture({ dataSource });
    const other = await createPurchaseFixture({ dataSource });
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
