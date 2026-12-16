import { RepositoryToPaginationReturn } from "@domain/entities/common/pagination.entity";
import { TransactionInstallmentGroup } from "@domain/entities/transaction-installment-group.entity";
import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import {
  CreateInstallmentsParams,
  CreateTransactionParams,
  BalanceTransactionTotals,
  DUPLICATE_TRANSACTION_WINDOW_SECONDS,
  FindInstallmentGroupParams,
  InstallmentCreateResult,
  InstallmentGroupResult,
  InstallmentRepositoryError,
  InstallmentSelectionParams,
  TransactionCreationConflictError,
  TransactionCreationRequest,
  TransactionDuplicateConfirmationError,
  TransactionFindAllToRepositoryParams,
  TransactionGraphDataPoint,
  TransactionGraphFilters,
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
import { sortQuery } from "../common/queries/sort.query";
import { USER_WITHOUT_PASSWORD_SELECT } from "../common/selects/user/user.selects";

type CreationOperation = "single" | "installments";

interface CreateWithReceiptParams<T> {
  userId: number;
  operation: CreationOperation;
  request: TransactionCreationRequest;
  create: (params: { manager: EntityManager }) => Promise<T>;
}

interface CreationReceipt<T> {
  operation: CreationOperation;
  payload_hash: string;
  response_body: T;
}

interface ReplayReceiptParams<T> {
  receipt: CreationReceipt<T>;
  operation: CreationOperation;
  payloadHash: string;
}

interface CheckRecentCreationParams {
  manager: EntityManager;
  userId: number;
  request: TransactionCreationRequest;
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
    relations,
    data,
    request
  }: CreateTransactionParams): Promise<void> {
    await this.createWithReceipt({
      userId,
      operation: "single",
      request,
      create: async ({ manager }) => {
        const transaction = manager.create(Transaction, {
          name: data.name,
          description: data.description ?? undefined,
          type: data.type,
          amount: data.amount,
          transactionDate: data.transactionDate,
          ...relations,
          userId,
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
    relations,
    data,
    request,
    schedule
  }: CreateInstallmentsParams): Promise<InstallmentCreateResult> {
    return this.createWithReceipt({
      userId,
      operation: "installments",
      request,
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

  private async createWithReceipt<T extends InstallmentCreateResult | null>({
    userId,
    operation,
    request,
    create
  }: CreateWithReceiptParams<T>): Promise<T> {
    const requestKey = request.key.toLowerCase();

    return this.transactionRepository.manager.transaction(
      "READ COMMITTED",
      async (manager) => {
        await manager.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [
          userId,
          requestKey
        ]);
        const [receipt] = await manager.query<CreationReceipt<T>[]>(
          `SELECT operation, payload_hash, response_body
           FROM transaction_creation_requests
           WHERE user_id = $1 AND request_key = $2`,
          [userId, requestKey]
        );
        if (receipt) {
          return this.replayReceipt({
            receipt,
            operation,
            payloadHash: request.payloadHash
          });
        }

        await this.checkRecentCreation({ manager, userId, request });

        const response = await create({ manager });
        await manager.query(
          `INSERT INTO transaction_creation_requests
             (user_id, request_key, operation, payload_hash, response_body, created_at)
           VALUES ($1, $2, $3, $4, $5, statement_timestamp())`,
          [userId, requestKey, operation, request.payloadHash, response]
        );
        return response;
      }
    );
  }

  private replayReceipt<T>({
    receipt,
    operation,
    payloadHash
  }: ReplayReceiptParams<T>): T {
    if (
      receipt.operation !== operation ||
      receipt.payload_hash !== payloadHash
    ) {
      throw new TransactionCreationConflictError();
    }
    return receipt.response_body;
  }

  private async checkRecentCreation({
    manager,
    userId,
    request
  }: CheckRecentCreationParams): Promise<void> {
    const { payloadHash, confirmDuplicate } = request;

    await manager.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, $2))",
      [payloadHash, userId]
    );
    if (confirmDuplicate) return;

    const [match] = await manager.query(
      `SELECT 1 FROM transaction_creation_requests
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
          "categories",
          "subCategories",
          "installmentGroup"
        ],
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
        "categories",
        "subCategories",
        "installmentGroup"
      ],
      select: {
        user: USER_WITHOUT_PASSWORD_SELECT
      }
    });
  }

  async update({
    transaction: transactionToUpdate,
    userId,
    relations,
    data
  }: UpdateTransactionParams): Promise<void> {
    const transaction = this.transactionRepository.create({
      id: transactionToUpdate.id,
      name: data.name,
      description: data.description,
      type: data.type,
      amount: data.amount,
      transactionDate: data.transactionDate,
      ...relations,
      userId,
      updatedAt: new Date()
    });

    await this.transactionRepository.save(transaction);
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
            "categories",
            "subCategories",
            "installmentGroup"
          ],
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
      throw new InstallmentRepositoryError({
        kind: "notFound",
        message: "Parcelamento não encontrado."
      });
    }

    const group = await manager.findOne(TransactionInstallmentGroup, {
      where: { id: groupId, userId },
      lock: { mode: "pessimistic_write" }
    });
    if (!group)
      throw new InstallmentRepositoryError({
        kind: "notFound",
        message: "Parcelamento não encontrado."
      });
    const rows = await manager.find(Transaction, {
      where: { userId, installmentGroupId: group.id },
      order: { installmentNumber: "ASC" }
    });
    const current = rows.find(({ id }) => id === transaction.id);
    if (!current)
      throw new InstallmentRepositoryError({
        kind: "notFound",
        message: "Parcela não encontrada."
      });
    return { group, rows: selectInstallments({ rows, current, scope }) };
  }

  async updateInstallments({
    userId,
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
      applyInstallmentUpdate({ rows, options, relations, input: data });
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
