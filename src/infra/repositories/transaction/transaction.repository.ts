import { RepositoryToPaginationReturn } from "@domain/entities/common/pagination.entity";
import {
  CategoryTreeError,
  CategoryTreeNode
} from "@domain/repositories/category.repository";
import { PaymentMethod } from "@domain/entities/payment-method.entity";
import { TransactionInstallmentGroup } from "@domain/entities/transaction-installment-group.entity";
import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import { FinancialCommandRequest } from "@domain/repositories/financial-command-receipt";
import {
  CreateInstallmentsParams,
  CreateTransactionParams,
  BalanceTransactionTotals,
  DUPLICATE_TRANSACTION_WINDOW_SECONDS,
  FindInstallmentGroupParams,
  InstallmentCreateResult,
  InstallmentGroupResult,
  TransactionWriteError,
  InstallmentSelectionParams,
  TransactionDuplicateConfirmationError,
  TransactionFindAllToRepositoryParams,
  TransactionGraphDataPoint,
  TransactionGraphFilters,
  TransactionRelations,
  TransactionRead,
  TransactionRepository,
  TransactionWriteTarget,
  UpdateInstallmentsParams,
  UpdateTransactionParams
} from "@domain/repositories/transaction.repository";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { formatStartAndEndDates } from "@utils/time/format-start-and-end-dates";
import { getLastAndCurrentDates } from "@utils/time/get-last-and-current-dates";
import {
  applyInstallmentUpdate,
  selectInstallments
} from "@utils/transaction/installment-update";
import {
  Between,
  EntityManager,
  FindOptionsWhere,
  ILike,
  In,
  IsNull,
  Raw,
  Repository
} from "typeorm";
import { executeWithFinancialReceipt } from "../common/financial-command-receipt";
import { sortQuery } from "../common/queries/sort.query";
import { PAYMENT_METHOD_ITEM_SELECT } from "../common/selects/payment-method/payment-method.selects";
import { USER_WITHOUT_PASSWORD_SELECT } from "../common/selects/user/user.selects";
import {
  FIND_TRANSACTION_CATEGORY_PATHS,
  FIND_TRANSACTION_IDS_IN_CATEGORY_SUBTREES
} from "./transaction-category.queries";

type CreationOperation = "single" | "installments";

interface CreateWithReceiptParams<Result> {
  userId: number;
  paymentMethodId: number;
  relations: TransactionRelations;
  operation: CreationOperation;
  request: FinancialCommandRequest;
  confirmDuplicate?: boolean;
  create: (params: {
    manager: EntityManager;
    categories: CategoryReference[];
  }) => Promise<Result>;
}

interface CheckRecentCreationParams {
  manager: EntityManager;
  userId: number;
  payloadHash: string;
  confirmDuplicate?: boolean;
}

interface PaymentMethodAssignment {
  manager: EntityManager;
  userId: number;
  paymentMethodId: number;
}

type CategoryReference = { id: number };

interface CategoryAssignment {
  manager: EntityManager;
  userId: number;
  categoryIds: number[];
}

type CategoryPathNode = CategoryTreeNode & {
  selectedId: number;
  hasCycle: boolean;
};

interface InstallmentGroupForWriteParams {
  userId: number;
  groupId: number;
  manager: EntityManager;
}

@Injectable()
export class TypeOrmTransactionRepository implements TransactionRepository {
  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>
  ) {}

  async create({
    userId,
    paymentMethodId,
    relations,
    data,
    request,
    confirmDuplicate
  }: CreateTransactionParams): Promise<void> {
    await this.createWithReceipt({
      userId,
      paymentMethodId,
      relations,
      operation: "single",
      request,
      confirmDuplicate,
      create: async ({ manager, categories }) => {
        const transaction = manager.create(Transaction, {
          name: data.name,
          description: data.description ?? undefined,
          type: data.type,
          amount: data.amount,
          transactionDate: data.transactionDate,
          origin: relations.origin,
          categories,
          userId,
          paymentMethodId,
          createdAt: new Date(),
          updatedAt: new Date()
        });
        await manager.save(transaction);
        return null;
      }
    });
  }

  async createInstallments({
    userId,
    paymentMethodId,
    relations,
    data,
    request,
    confirmDuplicate,
    schedule
  }: CreateInstallmentsParams): Promise<InstallmentCreateResult> {
    return this.createWithReceipt({
      userId,
      paymentMethodId,
      relations,
      operation: "installments",
      request,
      confirmDuplicate,
      create: async ({ manager, categories }) => {
        const group = await manager.save(
          manager.create(TransactionInstallmentGroup, {
            userId,
            originalTotalAmount: data.amount,
            installmentsCount: schedule.length,
            firstTransactionDate: data.transactionDate
              .toISOString()
              .slice(0, 10)
          })
        );
        const installments = schedule.map((installment) =>
          manager.create(Transaction, {
            name: data.name,
            description: data.description ?? undefined,
            type: data.type,
            origin: relations.origin,
            categories,
            ...installment,
            userId,
            paymentMethodId,
            installmentGroupId: group.id
          })
        );
        await manager.save(installments);

        return {
          groupId: group.id,
          installmentsCount: group.installmentsCount
        };
      }
    });
  }

  private createWithReceipt<Result extends InstallmentCreateResult | null>({
    userId,
    paymentMethodId,
    relations,
    operation,
    request,
    confirmDuplicate,
    create
  }: CreateWithReceiptParams<Result>): Promise<Result> {
    return executeWithFinancialReceipt({
      manager: this.transactionRepository.manager,
      userId,
      operation,
      context: { scope: "PRIVATE" },
      request,
      execute: async ({ manager, payloadHash }) => {
        await this.requireActivePaymentMethod({
          manager,
          userId,
          paymentMethodId
        });
        const { directIds, archivedIds } = await this.resolveCategorySelection({
          manager,
          userId,
          categoryIds: relations.categoryIds ?? []
        });
        this.requireAssignableCategories({ archivedIds, existingIds: [] });
        await this.checkRecentCreation({
          manager,
          userId,
          payloadHash,
          confirmDuplicate
        });
        return create({ manager, categories: directIds.map((id) => ({ id })) });
      }
    });
  }

  private async resolveCategorySelection({
    manager,
    userId,
    categoryIds
  }: CategoryAssignment): Promise<{
    directIds: number[];
    archivedIds: number[];
  }> {
    if (categoryIds.length === 0) return { directIds: [], archivedIds: [] };

    const requestedIds = [...new Set(categoryIds)];
    const locked = await manager.query<{ id: number; isArchived: boolean }[]>(
      `SELECT id, archived_at IS NOT NULL AS "isArchived"
       FROM categories
       WHERE user_id = $1 AND id = ANY($2::int[])
       ORDER BY id FOR KEY SHARE`,
      [userId, requestedIds]
    );
    if (locked.length !== requestedIds.length) {
      throw new TransactionWriteError({
        kind: "notFound",
        message: "Uma ou mais categorias não foram encontradas."
      });
    }

    const paths = await this.findCategoryPaths({
      manager,
      userId,
      categoryIds: requestedIds
    });
    if (paths.some(({ hasCycle }) => hasCycle)) {
      throw new TransactionWriteError({
        kind: "badRequest",
        message: "A hierarquia de categorias contém um ciclo."
      });
    }
    const implicitIds = new Set(
      paths
        .filter(({ id, selectedId }) => id !== selectedId)
        .map(({ id }) => id)
    );
    const directIds = requestedIds.filter((id) => !implicitIds.has(id));
    const archivedIds = locked
      .filter(({ id, isArchived }) => isArchived && directIds.includes(id))
      .map(({ id }) => id);
    return { directIds, archivedIds };
  }

  private requireAssignableCategories({
    archivedIds,
    existingIds
  }: {
    archivedIds: number[];
    existingIds: number[];
  }): void {
    if (archivedIds.every((id) => existingIds.includes(id))) return;

    throw new TransactionWriteError({
      kind: "badRequest",
      message: "Escolha categorias ativas para novos vínculos."
    });
  }

  private findCategoryPaths({
    manager,
    userId,
    categoryIds
  }: CategoryAssignment): Promise<CategoryPathNode[]> {
    return manager.query<CategoryPathNode[]>(FIND_TRANSACTION_CATEGORY_PATHS, [
      userId,
      categoryIds
    ]);
  }

  private async resolveCategoryUpdates({
    manager,
    userId,
    categoryIds,
    transactionIds
  }: Omit<CategoryAssignment, "categoryIds"> & {
    categoryIds?: number[];
    transactionIds: number[];
  }): Promise<CategoryReference[] | undefined> {
    if (categoryIds === undefined) return;

    const requested = new Set(categoryIds);
    const current = await manager.query<
      { id: number; categoryIds: number[] }[]
    >(
      `SELECT transaction_id AS id, array_agg(category_id) AS "categoryIds"
       FROM transactions_categories WHERE transaction_id = ANY($1::int[])
       GROUP BY transaction_id`,
      [transactionIds]
    );
    const currentById = new Map(
      current.map(({ id, categoryIds }) => [id, categoryIds])
    );
    const selectionAlreadyApplied = transactionIds.every((id) => {
      const existing = currentById.get(id) ?? [];
      return (
        existing.length === requested.size &&
        existing.every((categoryId) => requested.has(categoryId))
      );
    });
    if (selectionAlreadyApplied) return;

    const { directIds, archivedIds } = await this.resolveCategorySelection({
      manager,
      userId,
      categoryIds
    });
    for (const id of transactionIds) {
      this.requireAssignableCategories({
        archivedIds,
        existingIds: currentById.get(id) ?? []
      });
    }
    return directIds.map((id) => ({ id }));
  }

  private async requireActivePaymentMethod({
    manager,
    userId,
    paymentMethodId
  }: PaymentMethodAssignment): Promise<void> {
    const method = await manager.findOne(PaymentMethod, {
      where: { id: paymentMethodId, userId },
      select: { isActive: true },
      lock: { mode: "pessimistic_read" }
    });
    if (!method) {
      throw new TransactionWriteError({
        kind: "notFound",
        message: "Método de pagamento não encontrado."
      });
    }
    if (!method.isActive) {
      throw new TransactionWriteError({
        kind: "badRequest",
        message: "Escolha um método de pagamento ativo."
      });
    }
  }

  private async checkRecentCreation({
    manager,
    userId,
    payloadHash,
    confirmDuplicate
  }: CheckRecentCreationParams): Promise<void> {
    await manager.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, $2))",
      [payloadHash, userId]
    );
    if (confirmDuplicate) return;

    const [match] = await manager.query(
      `SELECT 1 FROM financial_command_receipts
       WHERE user_id = $1 AND payload_hash = $2
         AND created_at >= statement_timestamp() - $3::int * interval '1 second'
       LIMIT 1`,
      [userId, payloadHash, DUPLICATE_TRANSACTION_WINDOW_SECONDS]
    );
    if (match) throw new TransactionDuplicateConfirmationError();
  }

  async findAll({
    userId,
    queryParams
  }: {
    userId: number;
    queryParams: TransactionFindAllToRepositoryParams;
  }): Promise<RepositoryToPaginationReturn<TransactionRead>> {
    const {
      skip,
      take,
      sortBy,
      sortOrder,
      transactionDate,
      name,
      description,
      type,
      amount,
      createdAt,
      updatedAt,
      originId,
      categoryIds
    } = queryParams;

    const formattedCreatedAt = formatStartAndEndDates(createdAt);
    const formattedUpdatedAt = formatStartAndEndDates(updatedAt);
    const formattedTransactionDate = formatStartAndEndDates(transactionDate);

    const whereClause: FindOptionsWhere<Transaction> = {
      user: { id: userId },
      ...(formattedTransactionDate && {
        transactionDate: Between(
          formattedTransactionDate.startDate,
          formattedTransactionDate.endDate
        )
      }),
      ...(name && { name: ILike(`%${name}%`) }),
      ...(description && { description: ILike(`%${description}%`) }),
      ...(type && { type }),
      ...(amount && { amount }),
      ...(formattedCreatedAt && {
        createdAt: Between(
          formattedCreatedAt.startDate,
          formattedCreatedAt.endDate
        )
      }),
      ...(formattedUpdatedAt && {
        updatedAt: Between(
          formattedUpdatedAt.startDate,
          formattedUpdatedAt.endDate
        )
      }),
      ...(originId && { origin: { id: originId } }),
      ...(categoryIds && {
        id: Raw(
          (alias) =>
            `${alias} IN (${FIND_TRANSACTION_IDS_IN_CATEGORY_SUBTREES})`,
          {
            categoryOwnerId: userId,
            categoryIds: Array.isArray(categoryIds)
              ? categoryIds
              : [categoryIds]
          }
        )
      })
    };

    const [transactions, total] = await this.transactionRepository.findAndCount(
      {
        where: whereClause,
        relations: [
          "origin",
          "paymentMethod",
          "categories",
          "installmentGroup"
        ],
        select: { paymentMethod: PAYMENT_METHOD_ITEM_SELECT },
        relationLoadStrategy: "query",
        skip,
        take,
        order: { ...sortQuery(sortBy, sortOrder), id: "ASC" }
      }
    );

    return {
      data: await this.withCategoryAncestors({
        manager: this.transactionRepository.manager,
        userId,
        transactions
      }),
      total
    };
  }

  async findById({
    transactionId
  }: {
    transactionId: number;
  }): Promise<TransactionRead | null> {
    const transaction = await this.transactionRepository.findOne({
      where: { id: transactionId },
      relations: [
        "user",
        "origin",
        "paymentMethod",
        "categories",
        "installmentGroup"
      ],
      select: {
        user: USER_WITHOUT_PASSWORD_SELECT,
        paymentMethod: PAYMENT_METHOD_ITEM_SELECT
      }
    });
    if (!transaction) return null;
    const [result] = await this.withCategoryAncestors({
      manager: this.transactionRepository.manager,
      userId: transaction.userId,
      transactions: [transaction]
    });
    return result;
  }

  private async withCategoryAncestors({
    manager,
    userId,
    transactions
  }: {
    manager: EntityManager;
    userId: number;
    transactions: Transaction[];
  }): Promise<TransactionRead[]> {
    const categoryIds = [
      ...new Set(
        transactions.flatMap(({ categories }) => categories.map(({ id }) => id))
      )
    ];
    const paths =
      categoryIds.length > 0
        ? await this.findCategoryPaths({ manager, userId, categoryIds })
        : [];
    const pathsByCategory = new Map<number, CategoryTreeNode[]>();
    const directNodes = new Map<number, CategoryTreeNode>();
    for (const { selectedId, hasCycle, ...node } of paths) {
      if (hasCycle) throw new CategoryTreeError("cycle");
      if (selectedId === node.id) directNodes.set(node.id, node);
      const ancestors = pathsByCategory.get(selectedId) ?? [];
      ancestors.push(node);
      pathsByCategory.set(selectedId, ancestors);
    }

    return transactions.map(
      ({ categories, subCategories: _legacyCategories, ...transaction }) => {
        const direct = categories
          .flatMap((category) => {
            const node = directNodes.get(category.id);
            return node
              ? [
                  {
                    ...category,
                    parentId: node.parentId,
                    isArchived: node.isArchived
                  }
                ]
              : [];
          })
          .sort((a, b) => a.id - b.id);
        const categoryIds = direct.map(({ id }) => id);
        const directIds = new Set(categoryIds);
        const ancestors = new Map(
          categoryIds
            .flatMap((id) => pathsByCategory.get(id)!)
            .filter(({ id }) => !directIds.has(id))
            .map((node) => [node.id, node])
        );
        return {
          ...transaction,
          categories: direct,
          categoryIds,
          categoryAncestors: [...ancestors.values()].sort((a, b) => a.id - b.id)
        };
      }
    );
  }

  async update({
    transaction,
    userId,
    paymentMethodId,
    relations,
    data
  }: UpdateTransactionParams): Promise<void> {
    await this.transactionRepository.manager.transaction(async (manager) => {
      const current = await manager.findOne(Transaction, {
        where: { id: transaction.id, userId, installmentGroupId: IsNull() },
        select: { id: true, paymentMethodId: true },
        lock: { mode: "pessimistic_write" }
      });
      if (!current) {
        throw new TransactionWriteError({
          kind: "notFound",
          message: "Lançamento não encontrado."
        });
      }
      if (
        paymentMethodId !== undefined &&
        paymentMethodId !== current.paymentMethodId
      ) {
        await this.requireActivePaymentMethod({
          manager,
          userId,
          paymentMethodId
        });
      }

      const categories = await this.resolveCategoryUpdates({
        manager,
        userId,
        categoryIds: relations.categoryIds,
        transactionIds: [current.id]
      });

      await manager.save(Transaction, {
        id: current.id,
        name: data.name,
        description: data.description,
        type: data.type,
        amount: data.amount,
        transactionDate: data.transactionDate,
        origin: relations.origin,
        categories,
        paymentMethodId,
        updatedAt: new Date()
      });
    });
  }

  async delete({
    transaction: transactionToDelete
  }: {
    transaction: TransactionWriteTarget;
  }): Promise<void> {
    await this.transactionRepository.delete(transactionToDelete.id);
  }

  async getCurrentBalance({
    userId
  }: {
    userId: number;
  }): Promise<BalanceTransactionTotals> {
    const { currentMonthStart, currentMonthEnd, lastMonthStart } =
      getLastAndCurrentDates();
    const nextMonthStart = new Date(currentMonthEnd.getTime() + 1);
    const currentMonth = "transaction.transactionDate >= :currentMonthStart";
    const lastMonth = "transaction.transactionDate < :currentMonthStart";
    const expense = "transaction.type = :expense";
    const income = "transaction.type = :income";

    const [totals] = await this.transactionRepository
      .createQueryBuilder("transaction")
      .select([
        `COALESCE(SUM(transaction.amount) FILTER (WHERE ${currentMonth} AND ${expense}), 0) * 100 AS "currentExpensesInCents"`,
        `COALESCE(SUM(transaction.amount) FILTER (WHERE ${currentMonth} AND ${income}), 0) * 100 AS "currentIncomesInCents"`,
        `COUNT(*) FILTER (WHERE ${currentMonth}) AS "currentCount"`,
        `COALESCE(SUM(transaction.amount) FILTER (WHERE ${lastMonth} AND ${expense}), 0) * 100 AS "lastExpensesInCents"`,
        `COALESCE(SUM(transaction.amount) FILTER (WHERE ${lastMonth} AND ${income}), 0) * 100 AS "lastIncomesInCents"`,
        `COUNT(*) FILTER (WHERE ${lastMonth}) AS "lastCount"`
      ])
      .where("transaction.userId = :userId", { userId })
      .andWhere("transaction.transactionDate >= :lastMonthStart", {
        lastMonthStart
      })
      .andWhere("transaction.transactionDate < :nextMonthStart", {
        nextMonthStart
      })
      .setParameters({
        currentMonthStart,
        expense: TransactionType.EXPENSE,
        income: TransactionType.INCOME
      })
      .getRawMany<Record<string, string>>();

    return {
      currentMonth: {
        expensesInCents: Number(totals.currentExpensesInCents),
        incomesInCents: Number(totals.currentIncomesInCents),
        transactionCount: Number(totals.currentCount)
      },
      lastMonth: {
        expensesInCents: Number(totals.lastExpensesInCents),
        incomesInCents: Number(totals.lastIncomesInCents),
        transactionCount: Number(totals.lastCount)
      }
    };
  }

  async getCurrentMonthTopFiveTransactions({
    userId,
    type
  }: {
    userId: number;
    type?: TransactionType;
  }) {
    const { currentMonthStart, currentMonthEnd } = getLastAndCurrentDates();
    const TOP_FIVE_TRANSACTIONS = 5;

    const query = await this.transactionRepository
      .createQueryBuilder("transaction")
      .innerJoin("transaction.user", "user")
      .where("user.id = :userId", { userId })
      .andWhere("transaction.transactionDate >= :start", {
        start: currentMonthStart
      })
      .andWhere("transaction.transactionDate <= :end", {
        end: currentMonthEnd
      });

    if (type) {
      query.andWhere("transaction.type = :type", { type });
    }

    return query
      .limit(TOP_FIVE_TRANSACTIONS)
      .select([
        "transaction.name as name",
        "transaction.description as description",
        "transaction.type as type",
        "transaction.transactionDate as transaction_date",
        "transaction.amount as amount"
      ])
      .addSelect(
        `ROW_NUMBER() OVER (ORDER BY transaction.amount DESC)`,
        "ranking"
      )
      .getRawMany();
  }

  async getTransactionGraphData({
    userId,
    filters
  }: {
    userId: number;
    filters: TransactionGraphFilters;
  }): Promise<TransactionGraphDataPoint[]> {
    const day =
      "TO_CHAR(transaction.transactionDate AT TIME ZONE 'UTC', 'YYYY-MM-DD')";
    const month =
      "TO_CHAR(transaction.transactionDate AT TIME ZONE 'UTC', 'YYYY-MM')";

    const result = await this.transactionRepository
      .createQueryBuilder("transaction")
      .where("transaction.userId = :userId", { userId })
      .andWhere("transaction.transactionDate >= :startDate", {
        startDate: filters.startDate
      })
      .andWhere("transaction.transactionDate < :endDateExclusive", {
        endDateExclusive: filters.endDateExclusive
      })
      .select(day, "date")
      .addSelect(month, "balance_date")
      .addSelect(
        "SUM(CASE WHEN transaction.type = 'INCOME' THEN transaction.amount ELSE 0 END)",
        "income"
      )
      .addSelect(
        "SUM(CASE WHEN transaction.type = 'EXPENSE' THEN transaction.amount ELSE 0 END)",
        "expense"
      )
      .addSelect(
        `SUM(SUM(CASE
          WHEN transaction.type = 'INCOME' THEN transaction.amount
          WHEN transaction.type = 'EXPENSE' THEN -transaction.amount
          ELSE 0
        END)) OVER (PARTITION BY ${month})`,
        "balance"
      )
      .groupBy(day)
      .addGroupBy(month)
      .orderBy(day, "ASC")
      .getRawMany();

    return result.map((row: TransactionGraphDataPoint) => ({
      date: row.date,
      income: row.income,
      expense: row.expense,
      balance: row.balance || 0
    }));
  }

  async findInstallmentGroup({
    userId,
    groupId,
    skip,
    take
  }: FindInstallmentGroupParams): Promise<InstallmentGroupResult | null> {
    return this.transactionRepository.manager.transaction(
      "REPEATABLE READ",
      async (manager) => {
        const group = await manager.findOneBy(TransactionInstallmentGroup, {
          id: groupId,
          userId
        });
        if (!group) return null;
        const where = { userId, installmentGroupId: groupId };
        const [data, total] = await manager.findAndCount(Transaction, {
          where,
          relations: [
            "origin",
            "paymentMethod",
            "categories",
            "installmentGroup"
          ],
          select: { paymentMethod: PAYMENT_METHOD_ITEM_SELECT },
          order: { installmentNumber: "ASC" },
          skip,
          take
        });
        const currentTotalAmount = await manager.sum(
          Transaction,
          "amount",
          where
        );
        return {
          group,
          data: await this.withCategoryAncestors({
            manager,
            userId,
            transactions: data
          }),
          total,
          remainingCount: total,
          currentTotalAmount: Number(currentTotalAmount ?? 0)
        };
      }
    );
  }

  private async findInstallmentGroupForWrite({
    manager,
    userId,
    groupId
  }: InstallmentGroupForWriteParams) {
    const group = await manager.findOne(TransactionInstallmentGroup, {
      where: { id: groupId, userId },
      lock: { mode: "pessimistic_write" }
    });
    if (!group)
      throw new TransactionWriteError({
        kind: "notFound",
        message: "Parcelamento não encontrado."
      });
    const rows = await manager.find(Transaction, {
      where: { userId, installmentGroupId: group.id },
      order: { installmentNumber: "ASC" }
    });
    return { group, rows };
  }

  async updateInstallments({
    userId,
    paymentMethodId,
    groupId,
    relations,
    data
  }: UpdateInstallmentsParams): Promise<void> {
    await this.transactionRepository.manager.transaction(async (manager) => {
      const { group, rows } = await this.findInstallmentGroupForWrite({
        manager,
        userId,
        groupId
      });
      if (rows.length === 0) {
        throw new TransactionWriteError({
          kind: "notFound",
          message: "Parcelamento não encontrado."
        });
      }
      if (
        paymentMethodId !== undefined &&
        rows.some((row) => row.paymentMethodId !== paymentMethodId)
      ) {
        await this.requireActivePaymentMethod({
          manager,
          userId,
          paymentMethodId
        });
      }
      const categories = await this.resolveCategoryUpdates({
        manager,
        userId,
        categoryIds: relations.categoryIds,
        transactionIds: rows.map(({ id }) => id)
      });
      applyInstallmentUpdate({
        rows,
        relations: { origin: relations.origin },
        input: data,
        paymentMethodId
      });
      await manager.save(
        Transaction,
        rows.map((row) => ({
          ...row,
          categories
        }))
      );
      await manager.update(TransactionInstallmentGroup, group.id, {
        updatedAt: new Date()
      });
    });
  }

  async deleteInstallments({
    userId,
    transaction,
    scope
  }: InstallmentSelectionParams): Promise<void> {
    const groupId = transaction.installmentGroupId;
    if (groupId == null) {
      throw new TransactionWriteError({
        kind: "notFound",
        message: "Parcelamento não encontrado."
      });
    }
    await this.transactionRepository.manager.transaction(async (manager) => {
      const { group, rows } = await this.findInstallmentGroupForWrite({
        manager,
        userId,
        groupId
      });
      const current = rows.find(({ id }) => id === transaction.id);
      if (!current) {
        throw new TransactionWriteError({
          kind: "notFound",
          message: "Parcela não encontrada."
        });
      }
      const selected = selectInstallments({ rows, current, scope });
      await manager.delete(Transaction, {
        userId,
        id: In(selected.map(({ id }) => id))
      });
      if (
        (await manager.countBy(Transaction, {
          userId,
          installmentGroupId: group.id
        })) === 0
      ) {
        await manager.delete(TransactionInstallmentGroup, {
          id: group.id,
          userId
        });
      } else {
        await manager.update(TransactionInstallmentGroup, group.id, {
          updatedAt: new Date()
        });
      }
    });
  }
}
