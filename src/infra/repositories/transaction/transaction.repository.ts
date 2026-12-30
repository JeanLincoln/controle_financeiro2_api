import { RepositoryToPaginationReturn } from "@domain/entities/common/pagination.entity";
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
  TransactionRepository,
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
  Repository
} from "typeorm";
import { executeWithFinancialReceipt } from "../common/financial-command-receipt";
import { sortQuery } from "../common/queries/sort.query";
import { PAYMENT_METHOD_ITEM_SELECT } from "../common/selects/payment-method/payment-method.selects";
import { USER_WITHOUT_PASSWORD_SELECT } from "../common/selects/user/user.selects";

type CreationOperation = "single" | "installments";

interface CreateWithReceiptParams<Result> {
  userId: number;
  paymentMethodId: number;
  categories: TransactionRelations["categories"];
  operation: CreationOperation;
  request: FinancialCommandRequest;
  confirmDuplicate?: boolean;
  create: (params: { manager: EntityManager }) => Promise<Result>;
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

interface CategoryAssignment {
  manager: EntityManager;
  userId: number;
  categories: TransactionRelations["categories"];
  transactionIds?: number[];
}

interface SelectInstallmentsForWriteParams extends InstallmentSelectionParams {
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
      categories: relations.categories,
      operation: "single",
      request,
      confirmDuplicate,
      create: async ({ manager }) => {
        const transaction = manager.create(Transaction, {
          name: data.name,
          description: data.description ?? undefined,
          type: data.type,
          amount: data.amount,
          transactionDate: data.transactionDate,
          ...relations,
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
      categories: relations.categories,
      operation: "installments",
      request,
      confirmDuplicate,
      create: async ({ manager }) => {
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
            ...relations,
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
    categories,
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
        await this.checkCategoryAssignments({ manager, userId, categories });
        await this.checkRecentCreation({
          manager,
          userId,
          payloadHash,
          confirmDuplicate
        });
        return create({ manager });
      }
    });
  }

  private async checkCategoryAssignments({
    manager,
    userId,
    categories,
    transactionIds = []
  }: CategoryAssignment): Promise<void> {
    if (categories.length === 0) return;

    const categoryIds = categories.map(({ id }) => id);
    const locked = await manager.query<{ id: number; isArchived: boolean }[]>(
      `SELECT id, archived_at IS NOT NULL AS "isArchived"
       FROM categories
       WHERE user_id = $1 AND id = ANY($2::int[])
       ORDER BY id FOR KEY SHARE`,
      [userId, categoryIds]
    );
    if (locked.length !== categoryIds.length) {
      throw new TransactionWriteError({
        kind: "notFound",
        message: "Uma ou mais categorias não foram encontradas."
      });
    }

    const archivedIds = locked
      .filter(({ isArchived }) => isArchived)
      .map(({ id }) => id);
    if (archivedIds.length === 0) return;
    const [existing] = await manager.query<{ linked: boolean }[]>(
      `SELECT cardinality($1::int[]) > 0
           AND count(*) = cardinality($1::int[]) * cardinality($2::int[]) AS linked
       FROM transactions_categories
       WHERE transaction_id = ANY($1::int[]) AND category_id = ANY($2::int[])`,
      [transactionIds, archivedIds]
    );
    if (existing.linked) return;

    throw new TransactionWriteError({
      kind: "badRequest",
      message: "Escolha categorias ativas para novos vínculos."
    });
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
  }): Promise<RepositoryToPaginationReturn<Transaction>> {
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
      categoriesIds,
      subCategoriesIds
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
      ...(categoriesIds && {
        categories: {
          id: In(Array.isArray(categoriesIds) ? categoriesIds : [categoriesIds])
        }
      }),
      ...(subCategoriesIds && {
        subCategories: {
          id: In(
            Array.isArray(subCategoriesIds)
              ? subCategoriesIds
              : [subCategoriesIds]
          )
        }
      })
    };

    const [transactions, total] = await this.transactionRepository.findAndCount(
      {
        where: whereClause,
        relations: [
          "origin",
          "paymentMethod",
          "categories",
          "subCategories",
          "installmentGroup"
        ],
        select: { paymentMethod: PAYMENT_METHOD_ITEM_SELECT },
        skip,
        take,
        order: { ...sortQuery(sortBy, sortOrder), id: "ASC" }
      }
    );

    return {
      data: transactions,
      total
    };
  }

  async findById({
    transactionId
  }: {
    transactionId: number;
  }): Promise<Transaction | null> {
    return this.transactionRepository.findOne({
      where: { id: transactionId },
      relations: [
        "user",
        "origin",
        "paymentMethod",
        "categories",
        "subCategories",
        "installmentGroup"
      ],
      select: {
        user: USER_WITHOUT_PASSWORD_SELECT,
        paymentMethod: PAYMENT_METHOD_ITEM_SELECT
      }
    });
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
        where: { id: transaction.id, userId },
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

      await this.checkCategoryAssignments({
        manager,
        userId,
        categories: relations.categories,
        transactionIds: [current.id]
      });

      await manager.save(Transaction, {
        id: current.id,
        name: data.name,
        description: data.description,
        type: data.type,
        amount: data.amount,
        transactionDate: data.transactionDate,
        ...relations,
        paymentMethodId,
        updatedAt: new Date()
      });
    });
  }

  async delete({
    transaction: transactionToDelete
  }: {
    transaction: Transaction;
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
            "subCategories",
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
          data,
          total,
          remainingCount: total,
          currentTotalAmount: Number(currentTotalAmount ?? 0)
        };
      }
    );
  }

  private async selectInstallmentsForWrite({
    manager,
    userId,
    transaction,
    scope
  }: SelectInstallmentsForWriteParams) {
    const groupId = transaction.installmentGroupId;
    if (groupId == null) {
      throw new TransactionWriteError({
        kind: "notFound",
        message: "Parcelamento não encontrado."
      });
    }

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
    const current = rows.find(({ id }) => id === transaction.id);
    if (!current)
      throw new TransactionWriteError({
        kind: "notFound",
        message: "Parcela não encontrada."
      });
    return { group, rows: selectInstallments({ rows, current, scope }) };
  }

  async updateInstallments({
    userId,
    paymentMethodId,
    transaction,
    options,
    relations,
    data
  }: UpdateInstallmentsParams): Promise<void> {
    await this.transactionRepository.manager.transaction(async (manager) => {
      const { group, rows } = await this.selectInstallmentsForWrite({
        manager,
        userId,
        transaction,
        scope: options.scope
      });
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
      await this.checkCategoryAssignments({
        manager,
        userId,
        categories: relations.categories,
        transactionIds: rows.map(({ id }) => id)
      });
      applyInstallmentUpdate({
        rows,
        options,
        relations,
        input: data,
        paymentMethodId
      });
      await manager.save(Transaction, rows);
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
    await this.transactionRepository.manager.transaction(async (manager) => {
      const { group, rows } = await this.selectInstallmentsForWrite({
        manager,
        userId,
        transaction,
        scope
      });
      await manager.delete(Transaction, {
        userId,
        id: In(rows.map(({ id }) => id))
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
