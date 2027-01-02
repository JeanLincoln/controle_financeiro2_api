import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { JwtService } from "@nestjs/jwt";
import { DataSource, EntityManager } from "typeorm";
import { Category } from "@domain/entities/category.entity";
import { PlatformPermission } from "@domain/entities/platform-permission";
import { SortOrderEnum } from "@domain/entities/common/sort.entity";
import { Origin } from "@domain/entities/origin.entity";
import { PaymentMethod } from "@domain/entities/payment-method.entity";
import { TransactionInstallmentGroup } from "@domain/entities/transaction-installment-group.entity";
import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import { User } from "@domain/entities/user.entity";
import { FinancialCommandConflictError } from "@domain/repositories/financial-command-receipt";
import { executeWithFinancialReceipt } from "@infra/repositories/common/financial-command-receipt";
import {
  CreateInstallmentsParams,
  TransactionDuplicateConfirmationError,
  TransactionsSortableFieldsEnum
} from "@domain/repositories/transaction.repository";
import { TypeOrmCategoryRepository } from "@infra/repositories/category/category.repository";
import { FIND_CATEGORY_RANKING } from "@infra/repositories/category/category-tree.queries";
import { TypeOrmPaymentMethodRepository } from "@infra/repositories/payment-method/payment-method.repository";
import { provisionDefaultPaymentMethods } from "@infra/repositories/payment-method/provision-default-payment-methods";
import { TypeOrmTransactionRepository } from "@infra/repositories/transaction/transaction.repository";
import { FIND_TRANSACTION_IDS_IN_CATEGORY_SUBTREES } from "@infra/repositories/transaction/transaction-category.queries";
import { TypeOrmUserRepository } from "@infra/repositories/user/user.repository";
import { JwtIntegration } from "@infra/integrations/jwt/jwt.integration";
import {
  AuthenticatedRequest,
  RouteAuthUseCase
} from "@use-cases/auth/route-auth/route-auth.use-case";
import { SessionUseCase } from "@use-cases/auth/session/session.use-case";
import { installmentSchedule } from "@utils/transaction/installment-schedule";
import { getLastAndCurrentDates } from "@utils/time/get-last-and-current-dates";
import {
  migrationsDirectory,
  openDisposableDataSource
} from "./disposable-data-source";
import { CreateAuthorizationCatalog1797852012522 } from "../../typeorm/migrations/1797852012522-create-authorization-catalog";
import { RenameFinancialCommandReceipts1798489962037 } from "../../typeorm/migrations/1798489962037-rename-financial-command-receipts";

import { RequireTransactionPaymentMethod1798557271273 } from "../../typeorm/migrations/1798557271273-require-transaction-payment-method";

import { AddPaymentMethodAppearance1798566200523 } from "../../typeorm/migrations/1798566200523-add-payment-method-appearance";
import { AddPrivateCategoryHierarchy1798583541366 } from "../../typeorm/migrations/1798583541366-add-private-category-hierarchy";

const fallbackPaymentAppearance = { color: "#6b7280", icon: "Wallet" };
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
  const method = await dataSource.getRepository(PaymentMethod).save({
    name: "Pix de teste",
    userId: user.id
  });
  return {
    userId: user.id,
    paymentMethodId: method.id,
    relations: { origin, categoryIds: [] },
    data: {
      name: "Compra de teste",
      type: TransactionType.EXPENSE,
      amount,
      transactionDate: new Date(firstDate)
    },
    request: {
      key: randomUUID(),
      normalizedPayload: JSON.stringify({
        amount,
        firstDate,
        paymentMethodId: method.id
      })
    },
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

function changePlatformAdmin({
  manager,
  targetId,
  grant
}: {
  manager: EntityManager;
  targetId: number;
  grant: boolean;
}) {
  return manager.query<{ changed: boolean }[]>(
    "SELECT public.set_platform_admin($1, $2) AS changed",
    [targetId, grant]
  );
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
       (SELECT COUNT(*) FROM financial_command_receipts WHERE user_id = $1)::int AS receipts`,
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

async function waitForCategoryWriteLock({
  dataSource,
  clause
}: {
  dataSource: DataSource;
  clause: "FOR UPDATE" | "FOR KEY SHARE";
}) {
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    const [activity] = await dataSource.query<{ waiting: boolean }[]>(
      `SELECT EXISTS (
        SELECT FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'
          AND query LIKE '%categories%' AND query LIKE $1
      ) AS waiting`,
      [`%${clause}%`]
    );
    if (activity.waiting) return;
    await delay(20);
  }
  throw new Error("A gravação não aguardou o bloqueio da categoria.");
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

  it("adds the hierarchy over existing categories without changing legacy links", async () => {
    const purchase = await createPurchaseFixture({ dataSource });
    const { groupId } = await repository.createInstallments(purchase);
    const { id: transactionId } = await dataSource
      .getRepository(Transaction)
      .findOneByOrFail({ installmentGroupId: groupId, installmentNumber: 1 });
    const runner = dataSource.createQueryRunner();
    const migration = new AddPrivateCategoryHierarchy1798583541366();
    await runner.startTransaction();
    try {
      await migration.down(runner);
      const [category] = await runner.manager.query<{ id: number }[]>(
        `INSERT INTO categories (user_id, name, description)
         VALUES ($1, '  Saúde   da Família  ', 'Descrição original')
         RETURNING id`,
        [purchase.userId]
      );
      await runner.query(
        "INSERT INTO sub_categories (category_id, name) VALUES ($1, 'Consultas')",
        [category.id]
      );
      await runner.query(
        "INSERT INTO transactions_categories (transaction_id, category_id) VALUES ($1, $2)",
        [transactionId, category.id]
      );
      await migration.up(runner);

      await expect(
        runner.manager.getRepository(Category).findOneOrFail({
          where: { id: category.id },
          select: {
            id: true,
            name: true,
            description: true,
            normalizedName: true,
            parentId: true,
            archivedAt: true
          },
          relations: { subCategories: true, transactions: true }
        })
      ).resolves.toMatchObject({
        name: "  Saúde   da Família  ",
        description: "Descrição original",
        normalizedName: "saude da familia",
        parentId: null,
        archivedAt: null,
        subCategories: [{ name: "Consultas" }],
        transactions: [{ id: transactionId }]
      });
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });

  it("enforces normalized names only among active roots or active siblings of the same owner", async () => {
    const users = dataSource.getRepository(User);
    const owner = await users.save(registrationFixture());
    const otherOwner = await users.save(registrationFixture());
    const categories = dataSource.getRepository(Category);
    const root = await categories.save({
      userId: owner.id,
      name: "Café da manhã"
    });
    const otherRoot = await categories.save({
      userId: owner.id,
      name: "Trabalho"
    });
    const equivalent = "  CAFE  DA MANHA  ";

    await expect(
      categories.save({ userId: owner.id, name: equivalent })
    ).rejects.toMatchObject({
      driverError: {
        code: "23505",
        constraint: "uq_categories_active_root_name"
      }
    });
    await expect(
      categories.save({ userId: otherOwner.id, name: equivalent })
    ).resolves.toMatchObject({ name: equivalent });
    const child = await categories.save({
      userId: owner.id,
      name: "Merceária",
      parentId: root.id
    });
    const sameName = { userId: owner.id, name: "mercearia" };
    await expect(
      categories.save({ ...sameName, parentId: root.id })
    ).rejects.toMatchObject({
      driverError: {
        code: "23505",
        constraint: "uq_categories_active_sibling_name"
      }
    });
    await expect(
      categories.save({ ...sameName, parentId: otherRoot.id })
    ).resolves.toMatchObject({
      parentId: otherRoot.id
    });
    await expect(
      categories.update(child.id, {
        normalizedName: "outro",
        name: " MERCEARIA "
      })
    ).resolves.toMatchObject({ affected: 1 });

    await categories.update(child.id, { archivedAt: new Date(firstDate) });
    await categories.save({ ...sameName, parentId: root.id });
    await expect(
      categories.update(child.id, { archivedAt: null })
    ).rejects.toMatchObject({
      driverError: {
        code: "23505",
        constraint: "uq_categories_active_sibling_name"
      }
    });
  });

  it("supports multiple levels and rejects a parent from another owner or the category itself", async () => {
    const users = dataSource.getRepository(User);
    const owner = await users.save(registrationFixture());
    const otherOwner = await users.save(registrationFixture());
    const categories = dataSource.getRepository(Category);
    const root = await categories.save({ userId: owner.id, name: "Saúde" });
    const child = await categories.save({
      userId: owner.id,
      parentId: root.id,
      name: "Consultas"
    });
    const grandchild = await categories.save({
      userId: owner.id,
      parentId: child.id,
      name: "Clínicas"
    });
    const leaf = await categories.save({
      userId: owner.id,
      parentId: grandchild.id,
      name: "Retorno"
    });

    await expect(
      categories.findOneOrFail({
        where: { id: leaf.id },
        relations: { parent: { parent: { parent: true } } }
      })
    ).resolves.toMatchObject({
      parent: {
        id: grandchild.id,
        parent: { id: child.id, parent: { id: root.id } }
      }
    });
    await expect(
      categories.update(root.id, { parentId: root.id })
    ).rejects.toMatchObject({
      driverError: {
        code: "23514",
        constraint: "ck_categories_parent_not_self"
      }
    });
    await expect(
      categories.save({
        userId: otherOwner.id,
        parentId: leaf.id,
        name: "Outra conta"
      })
    ).rejects.toMatchObject({
      driverError: { code: "23503", constraint: "fk_categories_parent_owner" }
    });
    await expect(categories.delete(root.id)).rejects.toMatchObject({
      driverError: { code: "23503", constraint: "fk_categories_parent_owner" }
    });
  });

  it("rejects duplicate category links and protects linked categories when deleting", async () => {
    const purchase = await createPurchaseFixture({ dataSource });
    const categories = dataSource.getRepository(Category);
    const category = await categories.save({
      userId: purchase.userId,
      name: "Compras"
    });
    const { groupId } = await repository.createInstallments({
      ...purchase,
      relations: { ...purchase.relations, categoryIds: [category.id] }
    });
    const transactions = dataSource.getRepository(Transaction);
    const installments = await transactions.findBy({
      installmentGroupId: groupId
    });
    await expect(
      dataSource.query(
        "INSERT INTO transactions_categories (transaction_id, category_id) VALUES ($1, $2)",
        [installments[0].id, category.id]
      )
    ).rejects.toMatchObject({
      driverError: {
        code: "23505",
        constraint: "uq_transactions_categories_pair"
      }
    });
    await expect(categories.delete(category.id)).rejects.toMatchObject({
      driverError: { code: "23503", table: "transactions_categories" }
    });
    await transactions.delete({ installmentGroupId: groupId });
    await expect(categories.delete(category.id)).resolves.toMatchObject({
      affected: 1
    });
  });

  it("preserves private account deletion with categories linked to transactions", async () => {
    const purchase = await createPurchaseFixture({ dataSource });
    const categories = dataSource.getRepository(Category);
    const root = await categories.save({
      userId: purchase.userId,
      name: "Casa"
    });
    const child = await categories.save({
      userId: purchase.userId,
      parentId: root.id,
      name: "Contas"
    });
    const { groupId } = await repository.createInstallments({
      ...purchase,
      relations: { ...purchase.relations, categoryIds: [child.id] }
    });
    const users = new TypeOrmUserRepository(dataSource.getRepository(User));

    await users.delete(purchase.userId);

    await expect(users.findById(purchase.userId)).resolves.toBeNull();
    await expect(categories.countBy({ userId: purchase.userId })).resolves.toBe(
      0
    );
    await expect(
      dataSource
        .getRepository(Transaction)
        .countBy({ installmentGroupId: groupId })
    ).resolves.toBe(0);
  });

  it("preserves an omitted category description and clears it on explicit null", async () => {
    const user = await dataSource
      .getRepository(User)
      .save(registrationFixture());
    const categories = dataSource.getRepository(Category);
    const categoryRepository = new TypeOrmCategoryRepository(categories);
    const appearance = {
      color: "#aabbcc",
      icon: "cart"
    };
    const created = await categoryRepository.create(user, {
      name: "Mercado",
      description: "Compras do mês",
      ...appearance
    });
    const id = created!.id;

    await categoryRepository.update(id, user.id, {
      name: "Supermercado",
      ...appearance
    });
    await expect(categories.findOneByOrFail({ id })).resolves.toMatchObject({
      name: "Supermercado",
      description: "Compras do mês",
      ...appearance
    });

    await categoryRepository.update(id, user.id, {
      name: "Supermercado",
      description: null,
      ...appearance
    });
    await expect(categories.findOneByOrFail({ id })).resolves.toMatchObject({
      description: null,
      ...appearance
    });
  });

  describe("private category hierarchy", () => {
    const appearance = { color: "#aabbcc", icon: "cart" };
    let user: User;
    let categories: TypeOrmCategoryRepository;

    beforeEach(async () => {
      user = await dataSource.getRepository(User).save(registrationFixture());
      categories = new TypeOrmCategoryRepository(
        dataSource.getRepository(Category)
      );
    });

    it("returns stable search matches and their out-of-page ancestors within the owner's catalog", async () => {
      const { id: root } = await categories.create(user, {
        name: "Consumo",
        ...appearance
      });
      const { id: branch } = await categories.create(user, {
        name: "Presentes",
        parentId: root,
        ...appearance
      });
      const { id: first } = await categories.create(user, {
        name: "Café",
        parentId: branch,
        ...appearance
      });
      const { id: second } = await categories.create(user, {
        name: "Cafe",
        ...appearance
      });
      const { id: third } = await categories.create(user, {
        name: "Café Especial",
        parentId: branch,
        ...appearance
      });
      const otherUser = await dataSource
        .getRepository(User)
        .save(registrationFixture());
      await categories.create(otherUser, { name: "Café", ...appearance });
      await dataSource
        .getRepository(Category)
        .update(second, { archivedAt: new Date() });

      const search = { userId: user.id, search: "  CAFÉ  ", take: 1 };
      await expect(categories.findAll({ ...search, skip: 0 })).resolves.toEqual(
        {
          data: [
            {
              id: first,
              name: "Café",
              parentId: branch,
              isArchived: false,
              description: null,
              ...appearance
            }
          ],
          ancestors: [
            {
              id: root,
              name: "Consumo",
              parentId: null,
              isArchived: false,
              description: null,
              ...appearance
            },
            {
              id: branch,
              name: "Presentes",
              parentId: root,
              isArchived: false,
              description: null,
              ...appearance
            }
          ],
          total: 3
        }
      );
      await expect(
        categories.findAll({ ...search, skip: 1 })
      ).resolves.toMatchObject({
        data: [{ id: second, parentId: null, isArchived: true }],
        ancestors: [],
        total: 3
      });
      await expect(
        categories.findAll({ ...search, take: 3, skip: 0 })
      ).resolves.toMatchObject({
        data: [{ id: first }, { id: second }, { id: third }],
        ancestors: [{ id: root }, { id: branch }]
      });
      await expect(categories.findAll({ ...search, skip: 3 })).resolves.toEqual(
        {
          data: [],
          ancestors: [],
          total: 3
        }
      );
      await expect(
        categories.findAll({ userId: user.id, take: 10, skip: 0 })
      ).resolves.toMatchObject({
        ancestors: [],
        total: 5
      });
      await expect(
        categories.findAll({ ...search, search: "%", skip: 0 })
      ).resolves.toEqual({
        data: [],
        ancestors: [],
        total: 0
      });
      await expect(
        categories.create(user, {
          name: "Filha",
          parentId: second,
          ...appearance
        })
      ).rejects.toMatchObject({ reason: "parent_not_found" });
    });

    it("moves a branch to the root, preserving descendants, direct transaction links and omitted parents", async () => {
      const purchase = await createPurchaseFixture({ dataSource });
      const owner = await dataSource
        .getRepository(User)
        .findOneByOrFail({ id: purchase.userId });
      const { id: root } = await categories.create(owner, {
        name: "Moradia",
        ...appearance
      });
      const { id: branch } = await categories.create(owner, {
        name: "Manutenção",
        parentId: root,
        ...appearance
      });
      const { id: child } = await categories.create(owner, {
        name: "Elétrica",
        parentId: branch,
        ...appearance
      });
      const childEntity = await dataSource
        .getRepository(Category)
        .findOneByOrFail({ id: child });
      const { groupId } = await repository.createInstallments({
        ...purchase,
        relations: { ...purchase.relations, categoryIds: [childEntity.id] }
      });
      const searchBranch = () =>
        categories.findAll({
          userId: owner.id,
          search: "Elétrica",
          take: 10,
          skip: 0
        });
      await categories.update(branch, owner.id, {
        name: "Manutenção Predial",
        ...appearance
      });
      await expect(searchBranch()).resolves.toMatchObject({
        ancestors: [
          { id: branch, parentId: root },
          { id: root, parentId: null }
        ]
      });
      await categories.update(branch, owner.id, {
        name: "Manutenção Predial",
        parentId: null,
        ...appearance
      });
      await expect(searchBranch()).resolves.toMatchObject({
        data: [{ id: child, parentId: branch }],
        ancestors: [{ id: branch, parentId: null }]
      });
      const installments = await dataSource.getRepository(Transaction).find({
        where: { installmentGroupId: groupId },
        relations: { categories: true }
      });
      expect(
        installments.map(({ categories: assigned }) =>
          assigned.map(({ id }) => id)
        )
      ).toEqual([[child], [child]]);
      await expect(
        categories.previewRemoval({ id: branch, userId: owner.id })
      ).resolves.toMatchObject({
        action: "delete"
      });
      await expect(
        categories.previewRemoval({ id: child, userId: owner.id })
      ).resolves.toMatchObject({
        action: "archive"
      });
    });

    it("rejects foreign and missing parents, self-parenting and duplicate names atomically", async () => {
      const { id: root } = await categories.create(user, {
        name: "Poupança",
        ...appearance
      });
      const { id: branch } = await categories.create(user, {
        name: "Reserva",
        ...appearance
      });
      const { id: child } = await categories.create(user, {
        name: "Poupança",
        parentId: branch,
        ...appearance
      });
      const otherUser = await dataSource
        .getRepository(User)
        .save(registrationFixture());
      const { id: foreignParent } = await categories.create(otherUser, {
        name: "Outra conta",
        ...appearance
      });

      for (const parentId of [foreignParent, 2_147_483_647]) {
        await expect(
          categories.create(user, {
            name: "Nova categoria",
            parentId,
            ...appearance
          })
        ).rejects.toMatchObject({ reason: "parent_not_found" });
        await expect(
          categories.update(child, user.id, {
            name: "Poupança",
            parentId,
            ...appearance
          })
        ).rejects.toMatchObject({ reason: "parent_not_found" });
      }
      await expect(
        categories.update(root, user.id, {
          name: "Poupança",
          parentId: root,
          ...appearance
        })
      ).rejects.toMatchObject({ reason: "cycle" });
      await expect(
        categories.update(branch, user.id, {
          name: "Reserva",
          parentId: child,
          ...appearance
        })
      ).rejects.toMatchObject({ reason: "cycle" });
      await expect(
        categories.create(user, {
          name: "POUPANCA",
          parentId: branch,
          ...appearance
        })
      ).rejects.toMatchObject({ reason: "duplicate_name" });
      await expect(
        categories.update(child, user.id, {
          name: "POUPANCA",
          parentId: null,
          ...appearance
        })
      ).rejects.toMatchObject({ reason: "duplicate_name" });
      await expect(
        categories.findAll({
          userId: user.id,
          search: "Poupança",
          take: 10,
          skip: 0
        })
      ).resolves.toMatchObject({
        data: [
          { id: root, parentId: null },
          { id: child, parentId: branch, name: "Poupança" }
        ]
      });
    });

    it("serializes simultaneous moves in opposite directions", async () => {
      const { id: first } = await categories.create(user, {
        name: "Casa",
        ...appearance
      });
      const { id: second } = await categories.create(user, {
        name: "Carro",
        ...appearance
      });
      const otherUser = await dataSource
        .getRepository(User)
        .save(registrationFixture());
      let moves: Promise<PromiseSettledResult<void>[]> | undefined;

      await dataSource.transaction(async (manager) => {
        await manager.query(
          "SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE",
          [user.id]
        );

        moves = Promise.allSettled([
          categories.update(first, user.id, {
            name: "Casa",
            parentId: second,
            ...appearance
          }),
          categories.update(second, user.id, {
            name: "Carro",
            parentId: first,
            ...appearance
          })
        ]);
        const deadline = Date.now() + 3000;
        let waiting = 0;
        while (waiting < 2 && Date.now() < deadline) {
          const [activity] = await dataSource.query<{ waiting: number }[]>(
            `SELECT COUNT(*)::int AS waiting FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'
               AND query LIKE '%FOR NO KEY UPDATE%'`
          );
          waiting = activity.waiting;
          if (waiting < 2) await delay(20);
        }
        expect(waiting).toBe(2);
        await expect(
          categories.create(otherUser, { name: "Outra conta", ...appearance })
        ).resolves.toHaveProperty("id");
      });

      const results = await moves;
      expect(results).toEqual(
        expect.arrayContaining([
          { status: "fulfilled", value: undefined },
          {
            status: "rejected",
            reason: expect.objectContaining({ reason: "cycle" })
          }
        ])
      );
      const tree = await categories.findAll({
        userId: user.id,
        take: 10,
        skip: 0
      });
      const roots = tree.data.filter(({ parentId }) => parentId === null);
      expect(roots).toHaveLength(1);
      expect(
        tree.data.find(({ parentId }) => parentId === roots[0].id)
      ).toBeDefined();
    });

    it("detects a stored cycle on reads and writes, and allows detaching to break it", async () => {
      const { id: root } = await categories.create(user, {
        name: "Saúde",
        ...appearance
      });
      const { id: child } = await categories.create(user, {
        name: "Exames",
        parentId: root,
        ...appearance
      });
      await dataSource
        .getRepository(Category)
        .update(root, { parentId: child });
      const query = { userId: user.id, take: 10, skip: 0 };

      await expect(categories.findAll(query)).rejects.toMatchObject({
        reason: "cycle"
      });
      await expect(
        categories.create(user, {
          name: "Vacinas",
          parentId: child,
          ...appearance
        })
      ).rejects.toMatchObject({ reason: "cycle" });
      await categories.update(root, user.id, {
        name: "Saúde",
        parentId: null,
        ...appearance
      });
      await expect(categories.findAll(query)).resolves.toMatchObject({
        data: [
          { id: child, parentId: root },
          { id: root, parentId: null }
        ]
      });
    });
  });

  describe("category removal", () => {
    const appearance = { color: "#aabbcc", icon: "cart" };
    let categories: TypeOrmCategoryRepository;
    let owner: User;
    let purchase: CreateInstallmentsParams;

    beforeEach(async () => {
      purchase = await createPurchaseFixture({ dataSource });
      owner = await dataSource
        .getRepository(User)
        .findOneByOrFail({ id: purchase.userId });
      categories = new TypeOrmCategoryRepository(
        dataSource.getRepository(Category)
      );
    });

    async function createCategory({
      name,
      parentId
    }: {
      name: string;
      parentId?: number;
    }) {
      const { id } = await categories.create(owner, {
        name,
        parentId,
        ...appearance
      });
      return dataSource.getRepository(Category).findOneByOrFail({ id });
    }

    function findCategories() {
      return categories.findAll({ userId: owner.id, skip: 0, take: 20 });
    }

    it("previews and promotes only direct children to the root, including a child named like its parent", async () => {
      const root = await createCategory({ name: "Casa" });
      const child = await createCategory({ name: "Casa", parentId: root.id });
      const grandchild = await createCategory({
        name: "Horta",
        parentId: child.id
      });
      const target = { id: root.id, userId: owner.id };

      await expect(categories.previewRemoval(target)).resolves.toEqual({
        categoryId: root.id,
        parentId: null,
        children: [{ id: child.id, name: "Casa" }],
        action: "delete"
      });
      await expect(findCategories()).resolves.toMatchObject({ total: 3 });
      await categories.delete(target);
      await expect(findCategories()).resolves.toMatchObject({
        data: [
          { id: child.id, name: "Casa", parentId: null },
          { id: grandchild.id, name: "Horta", parentId: child.id }
        ],
        total: 2
      });
    });

    it("archives a linked category, promotes children to its parent and keeps installment links", async () => {
      const root = await createCategory({ name: "Casa" });
      const branch = await createCategory({
        name: "Manutenção",
        parentId: root.id
      });
      const child = await createCategory({
        name: "Reparos",
        parentId: branch.id
      });
      const original = {
        ...purchase,
        relations: { ...purchase.relations, categoryIds: [branch.id] }
      };
      const { groupId } = await repository.createInstallments(original);
      const target = { id: branch.id, userId: owner.id };

      await expect(categories.previewRemoval(target)).resolves.toEqual({
        categoryId: branch.id,
        parentId: root.id,
        children: [{ id: child.id, name: "Reparos" }],
        action: "archive"
      });
      await categories.delete(target);
      await expect(findCategories()).resolves.toMatchObject({
        data: [
          { id: root.id },
          { id: branch.id, parentId: root.id, isArchived: true },
          { id: child.id, parentId: root.id, isArchived: false }
        ]
      });
      await expect(
        repository.createInstallments(original)
      ).resolves.toMatchObject({ groupId });
      await expect(
        repository.create({
          ...original,
          request: { ...original.request, key: randomUUID() }
        })
      ).rejects.toMatchObject({ kind: "badRequest" });

      const transactions = dataSource.getRepository(Transaction);
      await repository.updateInstallments({
        ...original,
        groupId,
        data: { ...original.data, name: "Revisão" }
      });
      const updated = await transactions.find({
        where: { installmentGroupId: groupId },
        relations: { categories: true }
      });
      expect(
        updated.map(({ name, categories: linked }) => [
          name,
          linked.map(({ id }) => id)
        ])
      ).toEqual([
        ["Revisão", [branch.id]],
        ["Revisão", [branch.id]]
      ]);

      await expect(categories.delete(target)).rejects.toMatchObject({
        reason: "category_not_found"
      });
    });

    it("leaves every row intact when promotion would collide with a normalized active name", async () => {
      const destination = await createCategory({ name: "Moradia" });
      const branch = await createCategory({
        name: "Manutenção",
        parentId: destination.id
      });
      await createCategory({ name: "Elétrica", parentId: branch.id });
      await createCategory({ name: "Pintura", parentId: branch.id });
      await createCategory({ name: "ELETRICA", parentId: destination.id });
      const before = await findCategories();
      const target = { id: branch.id, userId: owner.id };
      await expect(categories.previewRemoval(target)).resolves.toMatchObject({
        action: "blocked",
        reason: "duplicate_name"
      });
      await expect(categories.delete(target)).rejects.toMatchObject({
        reason: "duplicate_name"
      });
      await expect(findCategories()).resolves.toEqual(before);
    });

    it("protects archived children and categories owned by another user", async () => {
      const parent = await createCategory({ name: "Histórico" });
      const child = await createCategory({
        name: "Obras",
        parentId: parent.id
      });
      await repository.create({
        ...purchase,
        relations: { ...purchase.relations, categoryIds: [child.id] }
      });
      await categories.delete({ id: child.id, userId: owner.id });
      await expect(
        categories.delete({ id: parent.id, userId: owner.id })
      ).rejects.toMatchObject({ reason: "archived_children" });

      const otherOwner = await dataSource
        .getRepository(User)
        .save(registrationFixture());
      const foreign = { id: parent.id, userId: otherOwner.id };
      await expect(categories.previewRemoval(foreign)).rejects.toMatchObject({
        reason: "category_not_found"
      });
      await expect(categories.delete(foreign)).rejects.toMatchObject({
        reason: "category_not_found"
      });
    });

    it("archives instead of deleting when a concurrent transaction assigns the category first", async () => {
      const target = await createCategory({ name: "Concorrência" });
      const { removed } = await dataSource.transaction(async (manager) => {
        const writer = new TypeOrmTransactionRepository(
          manager.getRepository(Transaction)
        );
        await writer.create({
          ...purchase,
          relations: { ...purchase.relations, categoryIds: [target.id] }
        });
        const removed = Promise.allSettled([
          categories.delete({ id: target.id, userId: owner.id })
        ]);
        await waitForCategoryWriteLock({ dataSource, clause: "FOR UPDATE" });
        return { removed };
      });
      await expect(removed).resolves.toEqual([
        { status: "fulfilled", value: undefined }
      ]);
      await expect(findCategories()).resolves.toMatchObject({
        data: [{ id: target.id, isArchived: true }]
      });
      await expect(
        dataSource.getRepository(Transaction).countBy({ userId: owner.id })
      ).resolves.toBe(1);
    });

    it("rejects concurrent assignment if deletion commits first, without saving a transaction or receipt", async () => {
      const target = await createCategory({ name: "Concorrência" });
      const { written } = await dataSource.transaction(async (manager) => {
        const categoriesInTransaction = new TypeOrmCategoryRepository(
          manager.getRepository(Category)
        );
        await categoriesInTransaction.delete({
          id: target.id,
          userId: owner.id
        });
        const written = Promise.allSettled([
          repository.create({
            ...purchase,
            relations: { ...purchase.relations, categoryIds: [target.id] }
          })
        ]);
        await waitForCategoryWriteLock({ dataSource, clause: "FOR KEY SHARE" });
        return { written };
      });
      await expect(written).resolves.toMatchObject([
        { status: "rejected", reason: { kind: "notFound" } }
      ]);
      await expect(
        countPurchaseRows({ dataSource, userId: owner.id })
      ).resolves.toEqual({
        purchases: 0,
        installments: 0,
        receipts: 0
      });
    });
  });

  describe("direct transaction categories", () => {
    const appearance = { color: "#aabbcc", icon: "cart" };
    let purchase: CreateInstallmentsParams;
    let owner: User;
    let catalog: TypeOrmCategoryRepository;

    beforeEach(async () => {
      purchase = await createPurchaseFixture({ dataSource });
      owner = await dataSource
        .getRepository(User)
        .findOneByOrFail({ id: purchase.userId });
      catalog = new TypeOrmCategoryRepository(
        dataSource.getRepository(Category)
      );
    });

    async function category({
      name,
      parentId
    }: {
      name: string;
      parentId?: number;
    }) {
      const { id } = await catalog.create(owner, {
        name,
        parentId,
        ...appearance
      });
      return id;
    }

    async function savedTransaction({
      name = purchase.data.name
    }: { name?: string } = {}) {
      return dataSource
        .getRepository(Transaction)
        .findOneByOrFail({ userId: owner.id, name });
    }

    it("persists a parent alone or the requested leaves, with current ancestors computed on reads", async () => {
      const root = await category({ name: "Moradia" });
      const branch = await category({ name: "Manutenção", parentId: root });
      const first = await category({ name: "Elétrica", parentId: branch });
      const second = await category({ name: "Pintura", parentId: branch });
      const original = {
        ...purchase,
        relations: {
          ...purchase.relations,
          categoryIds: [root, branch, second, first, first]
        }
      };
      await repository.create(original);
      const { id } = await savedTransaction();
      const detail = await repository.findById({ transactionId: id });
      expect(detail).toMatchObject({
        categoryIds: [first, second],
        categories: [
          { id: first, parentId: branch },
          { id: second, parentId: branch }
        ],
        categoryAncestors: [
          { id: root, parentId: null },
          { id: branch, parentId: root }
        ]
      });
      expect(detail).not.toHaveProperty("subCategories");
      await expect(
        repository.findAll({
          userId: owner.id,
          queryParams: {
            take: 1,
            skip: 0,
            sortBy: TransactionsSortableFieldsEnum.name,
            sortOrder: SortOrderEnum.ASC,
            categoryIds: [first]
          }
        })
      ).resolves.toMatchObject({
        total: 1,
        data: [
          {
            id,
            categoryIds: [first, second],
            categoryAncestors: [{ id: root }, { id: branch }]
          }
        ]
      });

      const parentOnly = "Só o pai";
      await repository.create({
        ...purchase,
        relations: { ...purchase.relations, categoryIds: [root] },
        data: { ...purchase.data, name: parentOnly },
        request: { key: randomUUID(), normalizedPayload: parentOnly }
      });
      const other = await savedTransaction({ name: parentOnly });
      await expect(
        repository.findById({ transactionId: other.id })
      ).resolves.toMatchObject({
        categoryIds: [root],
        categoryAncestors: []
      });
    });

    it("preserves historical direct links when two categories are joined and separated again", async () => {
      const first = await category({ name: "Casa" });
      const second = await category({ name: "Oficina" });
      const relations = { ...purchase.relations, categoryIds: [first, second] };
      await repository.create({ ...purchase, relations });
      const transaction = await savedTransaction();

      await catalog.update(second, owner.id, {
        name: "Oficina",
        parentId: first,
        ...appearance
      });
      await repository.update({
        ...purchase,
        transaction,
        relations: { origin: relations.origin },
        data: { ...purchase.data, description: "Edição neutra" }
      });
      await repository.update({ ...purchase, transaction, relations });
      await expect(
        repository.findById({ transactionId: transaction.id })
      ).resolves.toMatchObject({
        categoryIds: [first, second],
        categoryAncestors: []
      });
      await catalog.update(second, owner.id, {
        name: "Oficina",
        parentId: null,
        ...appearance
      });
      await expect(
        repository.findById({ transactionId: transaction.id })
      ).resolves.toMatchObject({
        categoryIds: [first, second],
        categories: [
          { id: first, parentId: null },
          { id: second, parentId: null }
        ]
      });
    });

    it("filters overlapping subtrees without duplicating pages or losing direct assignments", async () => {
      const root = await category({ name: "Moradia" });
      const branch = await category({ name: "Manutenção", parentId: root });
      const first = await category({ name: "Elétrica", parentId: branch });
      const second = await category({ name: "Pintura", parentId: branch });
      const unrelated = await category({ name: "Transporte" });
      await repository.create({
        ...purchase,
        relations: {
          ...purchase.relations,
          categoryIds: [first, second, unrelated]
        }
      });
      const { id } = await savedTransaction();
      await repository.create({
        ...purchase,
        data: { ...purchase.data, name: "Outra despesa" },
        relations: { ...purchase.relations, categoryIds: [root] },
        request: { key: randomUUID(), normalizedPayload: "Outra despesa" }
      });
      const other = await createPurchaseFixture({ dataSource });
      const otherOwner = await dataSource
        .getRepository(User)
        .findOneByOrFail({ id: other.userId });
      const { id: foreignCategory } = await catalog.create(otherOwner, {
        name: "Categoria alheia",
        ...appearance
      });
      await dataSource.query(
        `INSERT INTO transactions_categories (transaction_id, category_id) VALUES ($1, $2)`,
        [id, foreignCategory]
      );
      const queryParams = {
        skip: 0,
        take: 1,
        sortBy: TransactionsSortableFieldsEnum.name,
        sortOrder: SortOrderEnum.ASC,
        categoryIds: [root, branch, first, first]
      };

      await expect(
        repository.findAll({ userId: owner.id, queryParams })
      ).resolves.toMatchObject({
        total: 2,
        data: [
          {
            id,
            categoryIds: [first, second, unrelated],
            categoryAncestors: [{ id: root }, { id: branch }]
          }
        ]
      });
      await expect(
        repository.findAll({
          userId: owner.id,
          queryParams: { ...queryParams, skip: 1 }
        })
      ).resolves.toMatchObject({
        total: 2,
        data: [{ name: "Outra despesa", categoryIds: [root] }]
      });
      await expect(
        repository.findAll({
          userId: owner.id,
          queryParams: { ...queryParams, categoryIds: [foreignCategory] }
        })
      ).resolves.toEqual({
        total: 0,
        data: []
      });

      const [subtree, parameters] = dataSource.driver.escapeQueryWithParameters(
        FIND_TRANSACTION_IDS_IN_CATEGORY_SUBTREES,
        { categoryOwnerId: owner.id, categoryIds: queryParams.categoryIds },
        {}
      );
      const [explain] = await dataSource.query(
        `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
         SELECT id FROM transactions
         WHERE user_id = $${parameters.length + 1} AND id IN (${subtree})`,
        [...parameters, owner.id]
      );
      expect(explain["QUERY PLAN"][0].Plan["Actual Rows"]).toBe(2);
    });

    it("ranks each transaction once per ancestor and keeps the overall balance independent", async () => {
      const { currentMonthStart, currentMonthEnd, lastMonthStart } =
        getLastAndCurrentDates();
      const root = await category({ name: "Moradia" });
      const branch = await category({ name: "Manutenção", parentId: root });
      const first = await category({ name: "Elétrica", parentId: branch });
      const second = await category({ name: "Pintura", parentId: branch });
      const type = TransactionType.EXPENSE;

      for (const fixture of [
        { name: "Compra A", categoryIds: [first, second], amount: 12.35 },
        { name: "Compra B", categoryIds: [first], amount: 12.35 },
        {
          name: "Receita",
          categoryIds: [second],
          amount: 31.12,
          type: TransactionType.INCOME
        },
        {
          name: "Mês anterior",
          categoryIds: [second],
          amount: 90,
          transactionDate: lastMonthStart
        }
      ]) {
        const { name, categoryIds, ...data } = fixture;
        await repository.create({
          ...purchase,
          data: {
            ...purchase.data,
            name,
            transactionDate: currentMonthStart,
            ...data
          },
          relations: { ...purchase.relations, categoryIds },
          request: { key: randomUUID(), normalizedPayload: name }
        });
      }
      const other = await createPurchaseFixture({ dataSource });
      await repository.create({
        ...other,
        data: { ...other.data, transactionDate: currentMonthStart }
      });
      const foreign = await dataSource
        .getRepository(Transaction)
        .findOneByOrFail({ userId: other.userId });
      await dataSource.query(
        `INSERT INTO transactions_categories (transaction_id, category_id) VALUES ($1, $2)`,
        [foreign.id, first]
      );

      await expect(
        catalog.getCurrentMonthTopFiveCategories(owner.id, type)
      ).resolves.toMatchObject([
        { id: root, amount: "24.70", ranking: "1", type },
        { id: branch, amount: "24.70", ranking: "2", type },
        { id: first, amount: "24.70", ranking: "3", type },
        { id: second, amount: "12.35", ranking: "4", type }
      ]);
      const allTypes = await catalog.getCurrentMonthTopFiveCategories(owner.id);
      expect(allTypes).toHaveLength(5);
      expect(allTypes[0]).toMatchObject({
        id: root,
        amount: "31.12",
        type: TransactionType.INCOME
      });
      await expect(
        catalog.getCurrentMonthTopFiveCategories(other.userId)
      ).resolves.toEqual([]);
      await expect(
        repository.getCurrentBalance({ userId: owner.id })
      ).resolves.toMatchObject({
        currentMonth: {
          expensesInCents: 2470,
          incomesInCents: 3112,
          transactionCount: 3
        }
      });
      const [explain] = await dataSource.query(
        `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${FIND_CATEGORY_RANKING}`,
        [owner.id, currentMonthStart, currentMonthEnd, type]
      );
      expect(explain["QUERY PLAN"][0].Plan["Actual Rows"]).toBe(4);
    });

    it("updates the purchase in one command and redistributes the total and dates across all installments", async () => {
      const root = await category({ name: "Casa" });
      const leaf = await category({ name: "Obras", parentId: root });
      const other = await category({ name: "Mercado" });
      const original = {
        ...purchase,
        relations: { ...purchase.relations, categoryIds: [root, leaf] }
      };
      const created = await repository.createInstallments(original);
      const lookup = {
        userId: owner.id,
        groupId: created.groupId,
        take: 10,
        skip: 0
      };
      const group = (await repository.findInstallmentGroup(lookup))!;
      expect(group.data.map(({ categoryIds }) => categoryIds)).toEqual([
        [leaf],
        [leaf]
      ]);
      expect(group.data[1].categoryAncestors).toMatchObject([{ id: root }]);
      const newOrigin = await dataSource.getRepository(Origin).save({
        user: owner,
        name: "Outra carteira"
      });
      const changedDetails = {
        name: "Compra atualizada",
        description: "Descrição atualizada",
        type: TransactionType.INCOME
      };
      const changedAmount = 13.25;
      const changedDate = new Date("2025-03-15");
      await repository.updateInstallments({
        ...purchase,
        groupId: created.groupId,
        data: {
          ...purchase.data,
          ...changedDetails,
          amount: changedAmount,
          transactionDate: changedDate
        },
        relations: { origin: newOrigin, categoryIds: [other] }
      });
      const edited = (await repository.findInstallmentGroup(lookup))!;
      expect(edited.group.originalTotalAmount).toBe(purchase.data.amount);
      expect(edited.data).toMatchObject([
        {
          ...changedDetails,
          amount: 6.63,
          transactionDate: changedDate,
          origin: { id: newOrigin.id },
          categoryIds: [other]
        },
        {
          ...changedDetails,
          amount: 6.62,
          transactionDate: new Date("2025-04-15"),
          origin: { id: newOrigin.id },
          categoryIds: [other]
        }
      ]);
      await repository.updateInstallments({
        ...purchase,
        groupId: created.groupId,
        data: {
          ...purchase.data,
          ...changedDetails,
          amount: changedAmount,
          transactionDate: changedDate
        },
        relations: { origin: newOrigin }
      });
      const unchanged = (await repository.findInstallmentGroup(lookup))!;
      expect(unchanged.data.map(({ categoryIds }) => categoryIds)).toEqual([
        [other],
        [other]
      ]);
      expect(unchanged.data.map(({ amount }) => amount)).toEqual([6.63, 6.62]);
      await expect(repository.createInstallments(original)).resolves.toEqual(
        created
      );

      await repository.updateInstallments({
        ...purchase,
        groupId: created.groupId,
        relations: {
          origin: purchase.relations.origin,
          categoryIds: [root, leaf]
        }
      });
      const normalized = (await repository.findInstallmentGroup(lookup))!;
      expect(normalized.data.map(({ categoryIds }) => categoryIds)).toEqual([
        [leaf],
        [leaf]
      ]);
      await repository.updateInstallments({
        ...purchase,
        groupId: created.groupId,
        relations: { origin: purchase.relations.origin, categoryIds: [] }
      });
      const cleared = (await repository.findInstallmentGroup(lookup))!;
      expect(cleared.data.map(({ categoryIds }) => categoryIds)).toEqual([
        [],
        []
      ]);
      await expect(
        countPurchaseRows({ dataSource, userId: owner.id })
      ).resolves.toEqual({
        purchases: 1,
        installments: 2,
        receipts: 1
      });
    });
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

  it("preserves an existing receipt and its composite key when renaming the table", async () => {
    const runner = dataSource.createQueryRunner();
    await runner.startTransaction();
    try {
      const migration = new RenameFinancialCommandReceipts1798489962037();
      await migration.down(runner);

      const { id: userId } = await runner.manager.save(
        User,
        registrationFixture()
      );
      const receipt = {
        user_id: userId,
        request_key: randomUUID(),
        operation: "single",
        payload_hash: "previous-format"
      };
      await runner.query(
        `INSERT INTO transaction_creation_requests (user_id, request_key, operation, payload_hash)
         VALUES ($1, $2, $3, $4)`,
        [
          receipt.user_id,
          receipt.request_key,
          receipt.operation,
          receipt.payload_hash
        ]
      );
      await migration.up(runner);

      await expect(
        runner.query(
          `SELECT user_id, request_key, operation, payload_hash
         FROM financial_command_receipts WHERE user_id = $1 AND request_key = $2`,
          [userId, receipt.request_key]
        )
      ).resolves.toEqual([receipt]);
      const table = await runner.getTable("financial_command_receipts");
      expect(
        table?.primaryColumns.map(({ name, type }) => [name, type])
      ).toEqual([
        ["user_id", "integer"],
        ["request_key", "uuid"]
      ]);
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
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

  it("keeps the payment method entity in sync with the migrated schema", async () => {
    const { upQueries } = await dataSource.driver.createSchemaBuilder().log();
    const paymentMethodChanges = upQueries
      .map(({ query }) => query)
      .filter((query) =>
        /payment_methods|payment_method_id|fk_transactions_payment_method_owner|idx_transactions_payment_method/.test(
          query
        )
      );

    expect(paymentMethodChanges).toEqual([]);
  });

  it("fills appearance for existing methods and keeps their transaction links", async () => {
    const purchase = await createPurchaseFixture({ dataSource });
    const { groupId } = await repository.createInstallments(purchase);
    const runner = dataSource.createQueryRunner();
    const migration = new AddPaymentMethodAppearance1798566200523();
    await runner.startTransaction();
    try {
      await migration.down(runner);
      const [legacy] = await runner.manager.query<{ id: number }[]>(
        `INSERT INTO payment_methods (user_id, name, default_code, is_active)
         VALUES ($1, 'Pix renomeado', 'PIX', false)
         RETURNING id`,
        [purchase.userId]
      );
      await migration.up(runner);

      const methods = runner.manager.getRepository(PaymentMethod);
      await expect(
        methods.findOneByOrFail({ id: legacy.id })
      ).resolves.toMatchObject({
        userId: purchase.userId,
        name: "Pix renomeado",
        defaultCode: "PIX",
        isActive: false,
        color: "#06b6d4",
        icon: "QrCode"
      });
      await expect(
        methods.findOneByOrFail({ id: purchase.paymentMethodId })
      ).resolves.toMatchObject({
        name: "Pix de teste",
        defaultCode: null,
        isActive: true,
        ...fallbackPaymentAppearance
      });
      await expect(
        runner.manager.getRepository(Transaction).countBy({
          installmentGroupId: groupId,
          paymentMethodId: purchase.paymentMethodId
        })
      ).resolves.toBe(2);
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });

  it("provisions personal defaults and preserves renamed and archived methods on replay", async () => {
    const users = new TypeOrmUserRepository(dataSource.getRepository(User));
    const methods = dataSource.getRepository(PaymentMethod);
    const catalog = new TypeOrmPaymentMethodRepository(methods);
    const owner = registrationFixture();
    const otherOwner = registrationFixture();
    await users.createWithPlatformUserRole(owner);
    await users.createWithPlatformUserRole(otherOwner);
    const user = await dataSource
      .getRepository(User)
      .findOneByOrFail({ email: owner.email });
    const other = await dataSource
      .getRepository(User)
      .findOneByOrFail({ email: otherOwner.email });

    const { data: defaults, total } = await catalog.findAll({
      userId: user.id,
      includeArchived: false,
      skip: 0,
      take: 10
    });
    expect(total).toBe(5);
    expect(defaults).toMatchObject([
      { name: "Cartão de crédito", color: "#3b82f6", icon: "CreditCard" },
      { name: "Cartão de débito", color: "#8b5cf6", icon: "WalletCards" },
      { name: "Dinheiro", color: "#22c55e", icon: "Banknote" },
      { name: "Pix", color: "#06b6d4", icon: "QrCode" },
      { name: "Vale-alimentação", color: "#f97316", icon: "Utensils" }
    ]);
    expect(defaults.every(({ isActive }) => isActive)).toBe(true);
    const pix = await methods.findOneByOrFail({
      userId: user.id,
      defaultCode: "PIX"
    });
    const credit = await methods.findOneByOrFail({
      userId: user.id,
      defaultCode: "CREDIT_CARD"
    });
    const pixReference = { userId: user.id, paymentMethodId: pix.id };

    await expect(
      catalog.create({
        userId: user.id,
        name: "Pix",
        ...fallbackPaymentAppearance
      })
    ).resolves.toBeNull();
    await expect(
      catalog.update({
        userId: user.id,
        paymentMethodId: credit.id,
        name: "Pix",
        ...fallbackPaymentAppearance
      })
    ).resolves.toBe("nameTaken");
    const customized = {
      name: "Crédito pessoal",
      color: "#ec4899",
      icon: "Receipt"
    };
    await expect(
      catalog.update({
        userId: user.id,
        paymentMethodId: credit.id,
        ...customized
      })
    ).resolves.toBe("updated");
    await expect(catalog.archive(pixReference)).resolves.toBe(true);
    await expect(catalog.archive(pixReference)).resolves.toBe(true);
    const replacement = await catalog.create({
      userId: user.id,
      name: "Pix",
      ...fallbackPaymentAppearance
    });
    expect(replacement).toEqual({
      id: expect.any(Number),
      name: "Pix",
      ...fallbackPaymentAppearance,
      isActive: true
    });
    expect(replacement?.id).not.toBe(pix.id);

    await dataSource.transaction((manager) =>
      provisionDefaultPaymentMethods({ manager, userId: user.id })
    );
    await expect(catalog.findById(pixReference)).resolves.toEqual({
      id: pix.id,
      name: "Pix",
      color: "#06b6d4",
      icon: "QrCode",
      isActive: false
    });
    await expect(
      catalog.findById({ userId: user.id, paymentMethodId: credit.id })
    ).resolves.toEqual({
      id: credit.id,
      ...customized,
      isActive: true
    });
    await expect(
      catalog.findAll({
        userId: user.id,
        includeArchived: false,
        skip: 0,
        take: 10
      })
    ).resolves.toMatchObject({
      total: 5,
      data: expect.arrayContaining([replacement])
    });
    await expect(
      catalog.findAll({
        userId: user.id,
        includeArchived: true,
        skip: 0,
        take: 10
      })
    ).resolves.toMatchObject({ total: 6 });

    const otherReference = { userId: other.id, paymentMethodId: pix.id };
    await expect(catalog.findById(otherReference)).resolves.toBeNull();
    await expect(
      catalog.update({
        ...otherReference,
        name: "Outro",
        ...fallbackPaymentAppearance
      })
    ).resolves.toBe("notFound");
    await expect(catalog.archive(otherReference)).resolves.toBe(false);
    const otherCatalog = await catalog.findAll({
      userId: other.id,
      includeArchived: true,
      skip: 0,
      take: 10
    });
    expect(otherCatalog.total).toBe(5);
    expect(otherCatalog.data.map(({ name }) => name)).toEqual(
      defaults.map(({ name }) => name)
    );
    expect(otherCatalog.data.map(({ id }) => id)).not.toContain(pix.id);
  });

  it("rolls back the new user and platform role if provisioning the personal catalog fails", async () => {
    const runner = dataSource.createQueryRunner();
    await runner.startTransaction();
    try {
      const users = new TypeOrmUserRepository(
        runner.manager.getRepository(User)
      );
      const before = await runner.query(
        "SELECT COUNT(*)::int AS count FROM user_roles"
      );
      await runner.query(
        "ALTER TABLE payment_methods ADD CONSTRAINT c02h_test_reject_methods CHECK (false) NOT VALID"
      );
      const input = registrationFixture();

      await expect(
        users.createWithPlatformUserRole(input)
      ).rejects.toMatchObject({
        driverError: { code: "23514", constraint: "c02h_test_reject_methods" }
      });
      await expect(users.findByEmail(input.email)).resolves.toBeNull();
      await expect(
        runner.query("SELECT COUNT(*)::int AS count FROM user_roles")
      ).resolves.toEqual(before);
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });

  it("requires authorization to change platform administrators and revokes access on the existing session", async () => {
    await dataSource.query(
      "CREATE ROLE c02d_operator; CREATE ROLE c02d_unprivileged"
    );
    await dataSource.query(
      "GRANT EXECUTE ON FUNCTION public.set_platform_admin(integer, boolean) TO c02d_operator"
    );
    const { id: targetId } = await dataSource.manager.save(
      User,
      registrationFixture()
    );
    await expect(
      dataSource.transaction(async (manager) => {
        await manager.query(
          "SET LOCAL SESSION AUTHORIZATION c02d_unprivileged"
        );
        return changePlatformAdmin({ manager, targetId, grant: true });
      })
    ).rejects.toMatchObject({ driverError: { code: "42501" } });
    await expect(
      dataSource.query(
        "SELECT 1 FROM authorization_audit_events WHERE target_user_id = $1",
        [targetId]
      )
    ).resolves.toEqual([]);

    await dataSource.transaction(async (manager) => {
      await manager.query("SET LOCAL SESSION AUTHORIZATION c02d_operator");
      await expect(
        manager.query(
          `SELECT has_table_privilege('public.user_roles', 'INSERT, DELETE') AS write_roles,
                has_table_privilege('public.authorization_audit_events', 'SELECT, INSERT, UPDATE, DELETE') AS access_audit`
        )
      ).resolves.toEqual([{ write_roles: false, access_audit: false }]);
      await expect(
        changePlatformAdmin({ manager, targetId, grant: true })
      ).resolves.toEqual([{ changed: true }]);
      await expect(
        changePlatformAdmin({ manager, targetId, grant: true })
      ).resolves.toEqual([{ changed: false }]);
    });

    const users = new TypeOrmUserRepository(dataSource.getRepository(User));
    const jwt = new JwtIntegration(
      new JwtService({ secret: "test-signing-key-only" })
    );
    const authenticate = new RouteAuthUseCase(jwt, users);
    const session = new SessionUseCase(users);
    const token = await jwt.generateToken(
      { id: String(targetId) },
      {
        subject: String(targetId),
        expiresIn: 120,
        issuer: "controle-financeiro",
        audience: "users"
      }
    );
    const readSession = async () => {
      const request = {
        headers: { cookie: `Authorization=${token}` }
      } as AuthenticatedRequest;
      await authenticate.execute(request);
      return session.execute({ user: request.user });
    };
    await expect(readSession()).resolves.toMatchObject({
      id: targetId,
      permissions: [
        PlatformPermission.READ_OWN_PROFILE,
        PlatformPermission.UPDATE_OWN_PROFILE
      ]
    });

    await dataSource.transaction(async (manager) => {
      await manager.query("SET LOCAL SESSION AUTHORIZATION c02d_operator");
      await expect(
        changePlatformAdmin({ manager, targetId, grant: false })
      ).resolves.toEqual([{ changed: true }]);
      await expect(
        changePlatformAdmin({ manager, targetId, grant: false })
      ).resolves.toEqual([{ changed: false }]);
    });
    await expect(readSession()).resolves.toEqual({
      id: targetId,
      permissions: []
    });

    const log = await dataSource.query(
      "SELECT * FROM authorization_audit_events WHERE target_user_id = $1 ORDER BY id",
      [targetId]
    );
    expect(log).toEqual(
      ["PLATFORM_ADMIN_GRANTED", "PLATFORM_ADMIN_REVOKED"].map((action) => ({
        id: expect.any(Number),
        scope: "PLATFORM",
        action,
        actor_database_role: "c02d_operator",
        target_user_id: targetId,
        created_at: expect.any(Date)
      }))
    );
  });

  it.each([true, false])(
    "rolls back the platform role change (grant=%s) if the audit insert fails",
    async (grant) => {
      const runner = dataSource.createQueryRunner();
      await runner.startTransaction();
      try {
        const { manager } = runner;
        const { id: targetId } = await manager.save(
          User,
          registrationFixture()
        );
        if (!grant) {
          await changePlatformAdmin({ manager, targetId, grant: true });
        }
        await runner.query(
          "ALTER TABLE authorization_audit_events ADD CONSTRAINT c02d_test_no_events CHECK (false) NOT VALID"
        );
        await expect(
          manager.transaction((connection) =>
            changePlatformAdmin({ manager: connection, targetId, grant })
          )
        ).rejects.toMatchObject({
          driverError: { code: "23514", constraint: "c02d_test_no_events" }
        });
        await expect(
          manager.query(
            `SELECT role.code FROM user_roles assignment
         JOIN roles role ON role.id = assignment.role_id
         WHERE assignment.user_id = $1`,
            [targetId]
          )
        ).resolves.toEqual(grant ? [] : [{ code: "PLATFORM_ADMIN" }]);
        await expect(
          manager.query(
            "SELECT action FROM authorization_audit_events WHERE target_user_id = $1",
            [targetId]
          )
        ).resolves.toEqual(grant ? [] : [{ action: "PLATFORM_ADMIN_GRANTED" }]);
      } finally {
        await runner.rollbackTransaction();
        await runner.release();
      }
    }
  );

  it("restricts private installment reads and updates by owner even for platform administrators", async () => {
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
    await expect(
      repository.updateInstallments({
        groupId,
        userId: other.userId,
        relations: other.relations,
        data: { ...other.data, name: "Alteração indevida", amount: 20 }
      })
    ).rejects.toMatchObject({ kind: "notFound" });
    await expect(
      repository.findInstallmentGroup({
        userId: owner.userId,
        groupId,
        skip: 0,
        take: 2
      })
    ).resolves.toMatchObject({
      currentTotalAmount: owner.data.amount,
      data: [{ name: owner.data.name }, { name: owner.data.name }]
    });
  });

  it("refuses to apply the mandatory method migration over an existing transaction", async () => {
    const purchase = await createPurchaseFixture({ dataSource });
    const runner = dataSource.createQueryRunner();
    const migration = new RequireTransactionPaymentMethod1798557271273();
    await runner.startTransaction();
    try {
      await migration.down(runner);
      await runner.query(
        `INSERT INTO transactions (name, type, amount, transaction_date, origin_id, user_id)
         VALUES ('Compra anterior', 'EXPENSE', 10, $1, $2, $3)`,
        [new Date(firstDate), purchase.relations.origin.id, purchase.userId]
      );
      await expect(migration.up(runner)).rejects.toMatchObject({
        driverError: { code: "23502", column: "payment_method_id" }
      });
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });

  it("requires a payment method owned by the same user and protects an in-use method", async () => {
    const owner = await createPurchaseFixture({ dataSource });
    const other = await createPurchaseFixture({ dataSource });
    await repository.create(owner);
    const saved = await dataSource.getRepository(Transaction).findOneByOrFail({
      userId: owner.userId
    });
    expect(saved.paymentMethodId).toBe(owner.paymentMethodId);
    await expect(
      repository.findById({ transactionId: saved.id })
    ).resolves.toMatchObject({
      id: saved.id,
      paymentMethodId: owner.paymentMethodId,
      paymentMethod: {
        id: owner.paymentMethodId,
        name: "Pix de teste",
        ...fallbackPaymentAppearance,
        isActive: true
      }
    });
    const detail = await repository.findById({ transactionId: saved.id });
    expect(
      Object.keys(JSON.parse(JSON.stringify(detail!.paymentMethod))).sort()
    ).toEqual(["color", "icon", "id", "isActive", "name"]);

    await expect(
      dataSource.query(
        "UPDATE transactions SET payment_method_id = NULL WHERE id = $1",
        [saved.id]
      )
    ).rejects.toMatchObject({
      driverError: { code: "23502", column: "payment_method_id" }
    });
    await expect(
      dataSource.query(
        "UPDATE transactions SET payment_method_id = $1 WHERE id = $2",
        [other.paymentMethodId, saved.id]
      )
    ).rejects.toMatchObject({
      driverError: {
        code: "23503",
        constraint: "fk_transactions_payment_method_owner"
      }
    });
    await expect(
      dataSource.getRepository(PaymentMethod).delete(owner.paymentMethodId)
    ).rejects.toMatchObject({
      driverError: {
        code: "23503",
        constraint: "fk_transactions_payment_method_owner"
      }
    });
    await expect(
      repository.update({
        userId: owner.userId,
        transaction: saved,
        relations: owner.relations,
        data: owner.data,
        paymentMethodId: other.paymentMethodId
      })
    ).rejects.toMatchObject({ kind: "notFound" });
    await new TypeOrmPaymentMethodRepository(
      dataSource.getRepository(PaymentMethod)
    ).archive({ userId: owner.userId, paymentMethodId: owner.paymentMethodId });
    await repository.update({
      userId: owner.userId,
      transaction: saved,
      relations: owner.relations,
      data: { ...owner.data, name: "Compra editada" }
    });
    await expect(
      repository.findById({ transactionId: saved.id })
    ).resolves.toMatchObject({
      name: "Compra editada",
      paymentMethod: { id: owner.paymentMethodId, isActive: false }
    });
  });

  it("inherits methods on installments, replays an archived method receipt and preserves neutral edits", async () => {
    const purchase = await createPurchaseFixture({ dataSource });
    const { userId, paymentMethodId, relations, data } = purchase;
    const methods = new TypeOrmPaymentMethodRepository(
      dataSource.getRepository(PaymentMethod)
    );
    const replacement = await methods.create({
      userId,
      name: "Cartão pessoal",
      color: "#3b82f6",
      icon: "CreditCard"
    });
    const original = await repository.createInstallments(purchase);
    const page = { userId, groupId: original.groupId, skip: 0, take: 2 };
    const initial = (await repository.findInstallmentGroup(page))!;
    for (const row of initial.data) {
      expect(row.paymentMethodId).toBe(paymentMethodId);
      expect(row.paymentMethod).toEqual({
        id: paymentMethodId,
        name: "Pix de teste",
        ...fallbackPaymentAppearance,
        isActive: true
      });
    }
    await repository.updateInstallments({
      userId,
      groupId: original.groupId,
      relations,
      data,
      paymentMethodId: replacement!.id
    });
    await methods.archive({ userId, paymentMethodId });
    await expect(repository.createInstallments(purchase)).resolves.toEqual(
      original
    );
    await expect(
      repository.createInstallments({
        ...purchase,
        request: { ...purchase.request, key: randomUUID() }
      })
    ).rejects.toMatchObject({ kind: "badRequest" });

    const edit = {
      userId,
      groupId: original.groupId,
      relations,
      data: { ...data, name: "Parcelas editadas" }
    };
    await expect(
      repository.updateInstallments({ ...edit, paymentMethodId })
    ).rejects.toMatchObject({
      kind: "badRequest"
    });
    let group = (await repository.findInstallmentGroup(page))!;
    expect(group.data.map((row) => row.name)).toEqual([data.name, data.name]);

    await repository.updateInstallments(edit);
    group = (await repository.findInstallmentGroup(page))!;
    expect(group.data.map((row) => row.name)).toEqual([
      "Parcelas editadas",
      "Parcelas editadas"
    ]);
    expect(group.data.map((row) => row.paymentMethodId)).toEqual([
      replacement!.id,
      replacement!.id
    ]);
    expect(group.data[0].paymentMethod.isActive).toBe(true);
    expect(group.data.map((row) => row.amount)).toEqual([5.01, 5]);
    await expect(countPurchaseRows({ dataSource, userId })).resolves.toEqual({
      purchases: 1,
      installments: 2,
      receipts: 1
    });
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
      dataSource.query(
        "UPDATE transactions SET user_id = $1, payment_method_id = $2 WHERE id = $3",
        [other.userId, other.paymentMethodId, transactionId]
      )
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

  it("keeps private duplicate confirmation separate from a replay by key", async () => {
    const purchase = await createPurchaseFixture({ dataSource });
    const original = await repository.createInstallments(purchase);
    const repeatedPurchase = {
      ...purchase,
      request: { ...purchase.request, key: randomUUID() }
    };

    await expect(
      repository.createInstallments(repeatedPurchase)
    ).rejects.toBeInstanceOf(TransactionDuplicateConfirmationError);
    const confirmed = await repository.createInstallments({
      ...repeatedPurchase,
      confirmDuplicate: true
    });
    expect(confirmed.groupId).not.toBe(original.groupId);
    await expect(
      repository.createInstallments(repeatedPurchase)
    ).resolves.toEqual(confirmed);
  });

  it("replays a financial command after a lost response only for the same authorized intent", async () => {
    const user = await dataSource.manager.save(User, registrationFixture());
    const denied = new Error("Group authorization revoked");
    const authorizedGroups = new Set([7, 8]);
    const authorize = async ({
      manager,
      groupId
    }: {
      manager: EntityManager;
      groupId: number;
    }) => {
      expect(manager.queryRunner?.isTransactionActive).toBe(true);
      if (!authorizedGroups.has(groupId)) throw denied;
    };
    const execute = jest.fn(async ({ manager }: { manager: EntityManager }) => {
      const effect = await manager.save(Origin, {
        user,
        name: "Efeito do comando de teste"
      });
      return { effectId: effect.id };
    });
    const command = {
      manager: dataSource.manager,
      userId: user.id,
      operation: "record_payment",
      context: { scope: "GROUP" as const, groupId: 7, authorize },
      request: {
        key: randomUUID(),
        normalizedPayload: JSON.stringify({ amount: 25 })
      },
      execute
    };

    await executeWithFinancialReceipt(command);
    const effect = await dataSource.manager.findOneByOrFail(Origin, {
      user: { id: user.id },
      name: "Efeito do comando de teste"
    });
    await expect(executeWithFinancialReceipt(command)).resolves.toEqual({
      effectId: effect.id
    });

    for (const changedIntent of [
      { operation: "record_refund" },
      { context: { ...command.context, groupId: 8 } },
      {
        request: {
          ...command.request,
          normalizedPayload: JSON.stringify({ amount: 26 })
        }
      }
    ]) {
      await expect(
        executeWithFinancialReceipt({ ...command, ...changedIntent })
      ).rejects.toBeInstanceOf(FinancialCommandConflictError);
    }

    authorizedGroups.delete(7);
    await expect(executeWithFinancialReceipt(command)).rejects.toBe(denied);
    expect(execute).toHaveBeenCalledTimes(1);

    authorizedGroups.add(7);
    const second = await executeWithFinancialReceipt({
      ...command,
      request: { ...command.request, key: randomUUID() }
    });
    expect(second.effectId).not.toBe(effect.id);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("rolls back command effects when the receipt insert fails", async () => {
    const runner = dataSource.createQueryRunner();
    await runner.startTransaction();
    try {
      const { manager } = runner;
      const user = await manager.save(User, registrationFixture());
      const name = "Efeito do comando com recibo rejeitado";
      const execute = jest.fn(
        async ({ manager }: { manager: EntityManager }) => {
          const effect = await manager.save(Origin, { user, name });
          return { effectId: effect.id };
        }
      );
      await runner.query(
        "ALTER TABLE financial_command_receipts ADD CONSTRAINT c02f_reject_receipt CHECK (false) NOT VALID"
      );

      await expect(
        executeWithFinancialReceipt({
          manager,
          userId: user.id,
          operation: "record_payment",
          context: { scope: "PRIVATE" },
          request: {
            key: randomUUID(),
            normalizedPayload: JSON.stringify({ amount: 25 })
          },
          execute
        })
      ).rejects.toMatchObject({
        driverError: { code: "23514", constraint: "c02f_reject_receipt" }
      });
      expect(execute).toHaveBeenCalledTimes(1);
      await expect(
        manager.findOneBy(Origin, { user: { id: user.id }, name })
      ).resolves.toBeNull();
      await expect(
        runner.query(
          "SELECT 1 FROM financial_command_receipts WHERE user_id = $1",
          [user.id]
        )
      ).resolves.toEqual([]);
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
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
        request: {
          ...purchase.request,
          normalizedPayload: JSON.stringify({ amount: 12, firstDate })
        }
      })
    ).rejects.toBeInstanceOf(FinancialCommandConflictError);
    await expect(
      countPurchaseRows({ dataSource, userId: purchase.userId })
    ).resolves.toEqual({
      purchases: 1,
      installments: 2,
      receipts: 1
    });
  }, 20000);
});
