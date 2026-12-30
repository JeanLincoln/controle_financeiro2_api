import { createHash } from "node:crypto";
import { FinancialCommandConflictError } from "@domain/repositories/financial-command-receipt";
import { SortOrderEnum } from "@domain/entities/common/sort.entity";
import { PaymentMethod } from "@domain/entities/payment-method.entity";
import { TransactionInstallmentGroup } from "@domain/entities/transaction-installment-group.entity";
import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import {
  TransactionWriteError,
  InstallmentScope,
  TransactionDuplicateConfirmationError,
  TransactionsSortableFieldsEnum
} from "@domain/repositories/transaction.repository";
import { ORIGIN_MOCK } from "@test/mocks/origin.mock";
import { USER_1_CATEGORIES_MOCK } from "@test/mocks/category.mock";
import { PAYMENT_METHOD_MOCK } from "@test/mocks/payment-method.mock";
import { USER_1_TRANSACTIONS_MOCK } from "@test/mocks/transaction.mock";
import { Repository } from "typeorm";
import { TypeOrmTransactionRepository } from "./transaction.repository";

const owner = { userId: 1 };
const group = Object.assign(new TransactionInstallmentGroup(), {
  id: 4,
  ...owner
});
const input = {
  ...owner,
  paymentMethodId: PAYMENT_METHOD_MOCK.id,
  relations: { origin: ORIGIN_MOCK, categories: [], subCategories: [] },
  data: {
    name: "Compra",
    type: TransactionType.EXPENSE,
    amount: 10,
    transactionDate: new Date("2025-01-31")
  },
  request: {
    key: "AE1E46B1-F118-465D-B348-26F223D92CC5",
    normalizedPayload: JSON.stringify({ amount: 10 })
  }
};

function privatePayloadHash(operation: string): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        operation,
        "PRIVATE",
        null,
        input.request.normalizedPayload
      ])
    )
    .digest("hex");
}

const receipt = {
  operation: "single",
  payload_hash: privatePayloadHash("single"),
  response_body: null
};

function setup() {
  const first = {
    ...USER_1_TRANSACTIONS_MOCK[0],
    installmentGroupId: group.id,
    installmentNumber: 1
  };
  const second = { ...first, id: first.id + 1, installmentNumber: 2 };
  const rows = [first, second];
  const manager = {
    query: jest.fn().mockResolvedValue([]),
    create: jest.fn((_entity, data) => data),
    save: jest.fn().mockResolvedValue(group),
    findOneBy: jest.fn().mockResolvedValue(group),
    findOne: jest.fn(
      async (
        entity
      ): Promise<
        PaymentMethod | Transaction | TransactionInstallmentGroup | null
      > => {
        if (entity === PaymentMethod) return PAYMENT_METHOD_MOCK;
        if (entity === Transaction) return first;
        return group;
      }
    ),
    findAndCount: jest.fn().mockResolvedValue([rows, rows.length]),
    find: jest.fn().mockResolvedValue(rows),
    sum: jest.fn().mockResolvedValue(20),
    update: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    countBy: jest.fn().mockResolvedValue(0)
  };
  type TransactionCallback = (context: typeof manager) => Promise<unknown>;
  const transaction = jest.fn(
    (mode: string | TransactionCallback, callback?: TransactionCallback) =>
      typeof mode === "function" ? mode(manager) : callback!(manager)
  );
  const queryBuilder = {
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    addGroupBy: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    getRawMany: jest.fn().mockResolvedValue([])
  };
  const orm = {
    findAndCount: jest.fn().mockResolvedValue([rows, rows.length]),
    findOne: jest.fn().mockResolvedValue(first),
    create: jest.fn((data) => data),
    save: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    manager: { transaction }
  };
  const repository = new TypeOrmTransactionRepository(
    orm as unknown as Repository<Transaction>
  );
  return {
    repository,
    transaction,
    orm,
    manager,
    rows,
    first,
    second,
    queryBuilder
  };
}

describe("TypeOrmTransactionRepository", () => {
  describe("creation receipts", () => {
    it("saves an ordinary transaction and its receipt inside the same transaction", async () => {
      const { repository, manager, transaction, orm } = setup();
      await repository.create(input);

      expect(transaction).toHaveBeenCalledWith(
        "READ COMMITTED",
        expect.any(Function)
      );
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 1,
          origin: ORIGIN_MOCK,
          paymentMethodId: PAYMENT_METHOD_MOCK.id,
          name: input.data.name,
          amount: 10,
          description: undefined
        })
      );
      expect(orm.save).not.toHaveBeenCalled();
      expect(manager.query).toHaveBeenLastCalledWith(
        expect.stringContaining("INSERT INTO financial_command_receipts"),
        [
          1,
          input.request.key.toLowerCase(),
          "single",
          privatePayloadHash("single"),
          "null"
        ]
      );
      expect(manager.save.mock.invocationCallOrder[0]).toBeLessThan(
        manager.query.mock.invocationCallOrder.at(-1)!
      );
    });

    it.each(["Conjunto", null])(
      "records the group response and persists the full schedule with description %s",
      async (description) => {
        const { repository, manager } = setup();
        const schedule = [
          {
            amount: 5,
            transactionDate: new Date("2025-01-31"),
            installmentNumber: 1
          },
          {
            amount: 5,
            transactionDate: new Date("2025-02-28"),
            installmentNumber: 2
          }
        ];
        const result = { groupId: 4, installmentsCount: 2 };
        manager.save.mockResolvedValueOnce({ ...group, installmentsCount: 2 });

        await expect(
          repository.createInstallments({
            ...input,
            data: { ...input.data, description },
            confirmDuplicate: true,
            schedule
          })
        ).resolves.toEqual(result);

        expect(manager.create).toHaveBeenNthCalledWith(
          1,
          TransactionInstallmentGroup,
          expect.objectContaining({
            originalTotalAmount: 10,
            installmentsCount: 2
          })
        );
        expect(manager.save).toHaveBeenLastCalledWith(
          schedule.map((item) =>
            expect.objectContaining({
              ...item,
              userId: 1,
              installmentGroupId: 4,
              paymentMethodId: PAYMENT_METHOD_MOCK.id
            })
          )
        );
        expect(manager.query).toHaveBeenLastCalledWith(
          expect.stringContaining("INSERT INTO financial_command_receipts"),
          [
            1,
            input.request.key.toLowerCase(),
            "installments",
            privatePayloadHash("installments"),
            JSON.stringify(result)
          ]
        );
        expect(manager.query).not.toHaveBeenCalledWith(
          expect.stringContaining("created_at >="),
          expect.anything()
        );
      }
    );

    it.each([
      [receipt, false],
      [{ ...receipt, operation: "installments" }, true],
      [{ ...receipt, payload_hash: "other" }, true]
    ])(
      "uses the receipt for a retry or rejects the conflict: %o",
      async (stored, conflict) => {
        const { repository, manager } = setup();
        manager.query.mockResolvedValueOnce([]).mockResolvedValueOnce([stored]);
        const creation = repository.create(input);
        if (conflict) {
          await expect(creation).rejects.toBeInstanceOf(
            FinancialCommandConflictError
          );
        } else {
          await expect(creation).resolves.toBeUndefined();
        }
        expect(manager.save).not.toHaveBeenCalled();
        expect(manager.findOne).not.toHaveBeenCalled();
        expect(manager.query).toHaveBeenCalledTimes(2);
      }
    );

    it("returns the original installment response without saving another schedule", async () => {
      const { repository, manager } = setup();
      const response = { groupId: 17, installmentsCount: 2 };
      manager.query.mockResolvedValueOnce([]).mockResolvedValueOnce([
        {
          ...receipt,
          operation: "installments",
          payload_hash: privatePayloadHash("installments"),
          response_body: response
        }
      ]);

      await expect(
        repository.createInstallments({
          ...input,
          schedule: [
            {
              amount: 5,
              transactionDate: new Date("2025-01-31"),
              installmentNumber: 1
            },
            {
              amount: 5,
              transactionDate: new Date("2025-02-28"),
              installmentNumber: 2
            }
          ]
        })
      ).resolves.toEqual(response);

      expect(manager.query).toHaveBeenLastCalledWith(
        expect.stringContaining("WHERE user_id = $1 AND request_key = $2"),
        [input.userId, input.request.key.toLowerCase()]
      );
      expect(manager.query).toHaveBeenCalledTimes(2);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it.each([
      [null, "notFound"],
      [{ ...PAYMENT_METHOD_MOCK, isActive: false }, "badRequest"]
    ] as const)(
      "rejects a new assignment when the method is %p",
      async (method, kind) => {
        const { repository, manager } = setup();
        manager.findOne.mockResolvedValueOnce(method);

        await expect(repository.create(input)).rejects.toMatchObject({ kind });
        expect(manager.findOne).toHaveBeenCalledWith(PaymentMethod, {
          where: { userId: 1, id: PAYMENT_METHOD_MOCK.id },
          select: { isActive: true },
          lock: { mode: "pessimistic_read" }
        });
        expect(manager.save).not.toHaveBeenCalled();
        expect(manager.query).toHaveBeenCalledTimes(2);
      }
    );

    it("asks for confirmation before persisting a duplicate with a new key", async () => {
      const { repository, manager } = setup();
      manager.query
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ exists: 1 }]);

      await expect(repository.create(input)).rejects.toBeInstanceOf(
        TransactionDuplicateConfirmationError
      );
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  it("uses owner-scoped filters, UTC date ranges and stable sorting", async () => {
    const { repository, orm, rows } = setup();
    const pagination = {
      skip: 0,
      take: 10,
      sortBy: TransactionsSortableFieldsEnum.originName,
      sortOrder: SortOrderEnum.ASC
    };
    const date = new Date("2025-01-31");
    const queryParams = {
      ...pagination,
      name: "Compra",
      description: "mercado",
      type: TransactionType.EXPENSE,
      amount: 10,
      originId: 1,
      categoriesIds: [3],
      subCategoriesIds: [5],
      transactionDate: date,
      createdAt: date,
      updatedAt: date
    };

    await expect(
      repository.findAll({ ...owner, queryParams })
    ).resolves.toEqual({
      data: rows,
      total: rows.length
    });
    expect(orm.findAndCount).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          user: { id: 1 },
          origin: { id: 1 },
          categories: { id: expect.objectContaining({ value: [3] }) },
          subCategories: { id: expect.objectContaining({ value: [5] }) },
          name: expect.objectContaining({ value: "%Compra%" }),
          description: expect.objectContaining({ value: "%mercado%" }),
          type: TransactionType.EXPENSE,
          amount: 10,
          transactionDate: expect.objectContaining({
            value: [date, new Date("2025-01-31T23:59:59.999Z")]
          }),
          createdAt: expect.anything(),
          updatedAt: expect.anything()
        },
        order: { origin: { name: "ASC" }, id: "ASC" }
      })
    );

    await repository.findAll({
      ...owner,
      queryParams: {
        ...pagination,
        // This repository also accepts scalar relation filters at runtime.
        categoriesIds: 3 as unknown as number[],
        subCategoriesIds: 5 as unknown as number[]
      }
    });
    expect(orm.findAndCount).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          user: { id: 1 },
          categories: { id: expect.objectContaining({ value: [3] }) },
          subCategories: { id: expect.objectContaining({ value: [5] }) }
        }
      })
    );
    await repository.findAll({
      ...owner,
      queryParams: {
        ...pagination,
        sortBy: TransactionsSortableFieldsEnum.name,
        sortOrder: SortOrderEnum.DESC
      }
    });
    expect(orm.findAndCount).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { user: { id: 1 } },
        order: { name: "DESC", id: "ASC" }
      })
    );
  });

  it("loads, updates, and deletes a transaction by its ID", async () => {
    const { repository, first, orm, manager } = setup();
    await expect(
      repository.findById({ transactionId: first.id })
    ).resolves.toBe(first);
    expect(orm.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: first.id },
        select: {
          user: expect.not.objectContaining({ password: true }),
          paymentMethod: {
            id: true,
            name: true,
            color: true,
            icon: true,
            isActive: true
          }
        }
      })
    );

    const data = { ...input.data, description: "Alterada" };
    await repository.update({ ...input, transaction: first, data });
    expect(manager.findOne).toHaveBeenCalledWith(Transaction, {
      where: { id: first.id, userId: 1 },
      select: { id: true, paymentMethodId: true },
      lock: { mode: "pessimistic_write" }
    });
    expect(manager.save).toHaveBeenCalledWith(
      Transaction,
      expect.objectContaining({
        id: first.id,
        paymentMethodId: PAYMENT_METHOD_MOCK.id,
        description: "Alterada"
      })
    );
    await repository.delete({ transaction: first });
    expect(orm.delete).toHaveBeenCalledWith(first.id);
  });

  it("checks a replacement method under lock when editing an ordinary transaction", async () => {
    const { repository, manager, first } = setup();
    const paymentMethodId = PAYMENT_METHOD_MOCK.id + 2;
    await repository.update({ ...input, transaction: first, paymentMethodId });
    expect(manager.findOne).toHaveBeenCalledWith(PaymentMethod, {
      where: { id: paymentMethodId, userId: 1 },
      select: { isActive: true },
      lock: { mode: "pessimistic_read" }
    });
    expect(manager.save).toHaveBeenCalledWith(
      Transaction,
      expect.objectContaining({ paymentMethodId })
    );

    manager.findOne.mockResolvedValueOnce(null);
    await expect(
      repository.update({ ...input, transaction: first })
    ).rejects.toMatchObject({
      kind: "notFound"
    });
    expect(manager.save).toHaveBeenCalledTimes(1);
  });

  it("locks the chosen category before saving and rejects categories removed in the meantime", async () => {
    const { repository, manager, first } = setup();
    const [category] = USER_1_CATEGORIES_MOCK;
    const params = {
      ...input,
      transaction: first,
      relations: { ...input.relations, categories: [category] }
    };
    manager.query.mockResolvedValueOnce([
      { id: category.id, isArchived: false }
    ]);
    await repository.update(params);
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining("FOR KEY SHARE"),
      [owner.userId, [category.id]]
    );
    expect(manager.save).toHaveBeenCalledTimes(1);

    manager.query.mockResolvedValueOnce([]);
    await expect(repository.update(params)).rejects.toMatchObject({
      kind: "notFound"
    });
    expect(manager.save).toHaveBeenCalledTimes(1);
  });

  it("preserves previously linked archived categories and rejects new links to them", async () => {
    const { repository, manager, first } = setup();
    const [category] = USER_1_CATEGORIES_MOCK;
    const params = {
      ...input,
      transaction: first,
      relations: { ...input.relations, categories: [category] }
    };
    manager.query
      .mockResolvedValueOnce([{ id: category.id, isArchived: true }])
      .mockResolvedValueOnce([{ linked: true }])
      .mockResolvedValueOnce([{ id: category.id, isArchived: true }])
      .mockResolvedValueOnce([{ linked: false }]);

    await repository.update(params);
    expect(manager.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("transactions_categories"),
      [[first.id], [category.id]]
    );
    await expect(repository.update(params)).rejects.toMatchObject({
      kind: "badRequest"
    });
    expect(manager.save).toHaveBeenCalledTimes(1);
  });

  it("uses one owner-scoped query for both months and maps exact totals", async () => {
    const { repository, orm, queryBuilder } = setup();
    queryBuilder.getRawMany.mockResolvedValueOnce([
      {
        currentExpensesInCents: "0",
        currentIncomesInCents: "130",
        currentCount: "2",
        lastExpensesInCents: "250",
        lastIncomesInCents: "400",
        lastCount: "5"
      }
    ]);
    await expect(repository.getCurrentBalance(owner)).resolves.toEqual({
      currentMonth: {
        expensesInCents: 0,
        incomesInCents: 130,
        transactionCount: 2
      },
      lastMonth: {
        expensesInCents: 250,
        incomesInCents: 400,
        transactionCount: 5
      }
    });
    expect(orm.findAndCount).not.toHaveBeenCalled();
    expect(queryBuilder.getRawMany).toHaveBeenCalledTimes(1);
    expect(queryBuilder.where).toHaveBeenCalledWith(
      "transaction.userId = :userId",
      owner
    );
  });

  it("ranks transactions with an optional type and normalizes absent graph balances", async () => {
    const { repository, queryBuilder } = setup();
    await repository.getCurrentMonthTopFiveTransactions(owner);
    await repository.getCurrentMonthTopFiveTransactions({
      ...owner,
      type: TransactionType.EXPENSE
    });
    expect(queryBuilder.limit).toHaveBeenCalledWith(5);
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      "transaction.type = :type",
      { type: TransactionType.EXPENSE }
    );
    queryBuilder.getRawMany.mockResolvedValueOnce([
      { date: "2025-01-30", income: 10, expense: 5, balance: 5 },
      { date: "2025-01-31", income: 5, expense: 5, balance: null }
    ]);
    await expect(
      repository.getTransactionGraphData({
        ...owner,
        filters: {
          startDate: new Date("2025-01-01"),
          endDateExclusive: new Date("2025-02-01")
        }
      })
    ).resolves.toEqual([
      { date: "2025-01-30", income: 10, expense: 5, balance: 5 },
      { date: "2025-01-31", income: 5, expense: 5, balance: 0 }
    ]);
  });

  it("reads group metadata, the page and the total in a consistent snapshot", async () => {
    const { repository, transaction, manager, rows } = setup();
    const params = { ...owner, groupId: group.id, skip: 0, take: 2 };

    await expect(repository.findInstallmentGroup(params)).resolves.toEqual({
      group,
      data: rows,
      total: 2,
      remainingCount: 2,
      currentTotalAmount: 20
    });
    expect(transaction).toHaveBeenCalledWith(
      "REPEATABLE READ",
      expect.any(Function)
    );
    expect(manager.findOneBy).toHaveBeenCalledWith(
      TransactionInstallmentGroup,
      { id: group.id, userId: 1 }
    );

    manager.sum.mockResolvedValueOnce(null);
    await expect(
      repository.findInstallmentGroup(params)
    ).resolves.toMatchObject({ currentTotalAmount: 0 });
    manager.findOneBy.mockResolvedValueOnce(null);
    await expect(repository.findInstallmentGroup(params)).resolves.toBeNull();
    expect(manager.findAndCount).toHaveBeenCalledTimes(2);
  });

  it("updates only the selected installments under the group lock", async () => {
    const { repository, manager, second } = setup();
    await repository.updateInstallments({
      ...input,
      transaction: second,
      data: { ...input.data, description: "Alterada" },
      options: { scope: InstallmentScope.THIS_AND_FOLLOWING }
    });

    expect(manager.findOne).toHaveBeenCalledWith(TransactionInstallmentGroup, {
      where: { id: group.id, userId: 1 },
      lock: { mode: "pessimistic_write" }
    });
    expect(manager.save).toHaveBeenCalledWith(Transaction, [
      expect.objectContaining({
        id: second.id,
        name: input.data.name,
        installmentNumber: 2
      })
    ]);
    expect(manager.update).toHaveBeenCalledWith(
      TransactionInstallmentGroup,
      group.id,
      { updatedAt: expect.any(Date) }
    );
  });

  it("checks a method when any selected parcel would receive a new assignment", async () => {
    const { repository, manager, first, second } = setup();
    second.paymentMethodId = PAYMENT_METHOD_MOCK.id + 2;
    const edit = {
      ...input,
      transaction: first,
      options: { scope: InstallmentScope.ALL }
    };
    manager.findOne.mockResolvedValueOnce(group).mockResolvedValueOnce({
      ...PAYMENT_METHOD_MOCK,
      isActive: false
    });

    await expect(repository.updateInstallments(edit)).rejects.toMatchObject({
      kind: "badRequest"
    });
    expect(manager.save).not.toHaveBeenCalled();

    await repository.updateInstallments({
      ...edit,
      paymentMethodId: undefined
    });
    expect(manager.save).toHaveBeenCalledWith(Transaction, [
      expect.objectContaining({ paymentMethodId: PAYMENT_METHOD_MOCK.id }),
      expect.objectContaining({ paymentMethodId: second.paymentMethodId })
    ]);
  });

  it.each(["no group ID", "missing group", "missing row"])(
    "reports a lost installment selection: %s",
    async (failure) => {
      const { repository, manager, first } = setup();
      const current =
        failure === "no group ID"
          ? { ...first, installmentGroupId: null }
          : first;
      if (failure === "missing group")
        manager.findOne.mockResolvedValueOnce(null);
      if (failure === "missing row") manager.find.mockResolvedValueOnce([]);

      await expect(
        repository.deleteInstallments({
          ...owner,
          transaction: current,
          scope: InstallmentScope.SINGLE
        })
      ).rejects.toMatchObject({
        kind: "notFound",
        constructor: TransactionWriteError
      });
      expect(manager.delete).not.toHaveBeenCalled();
    }
  );

  it.each([0, 1])(
    "removes an installment and handles %i remaining",
    async (remaining) => {
      const { repository, manager, first } = setup();
      manager.countBy.mockResolvedValueOnce(remaining);
      await repository.deleteInstallments({
        ...owner,
        transaction: first,
        scope: InstallmentScope.SINGLE
      });

      expect(manager.delete).toHaveBeenCalledWith(Transaction, {
        userId: 1,
        id: expect.objectContaining({ value: [first.id] })
      });
      if (remaining) {
        expect(manager.update).toHaveBeenCalledWith(
          TransactionInstallmentGroup,
          group.id,
          { updatedAt: expect.any(Date) }
        );
      } else {
        expect(manager.delete).toHaveBeenLastCalledWith(
          TransactionInstallmentGroup,
          { id: group.id, userId: 1 }
        );
      }
    }
  );
});
