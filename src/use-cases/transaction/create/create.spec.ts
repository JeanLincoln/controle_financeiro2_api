import { FinancialCommandConflictError } from "@domain/repositories/financial-command-receipt";
import { ConflictException } from "@nestjs/common";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { OriginRepositoryStub } from "@test/stubs/repositories/origin";
import { SubCategoryRepositoryStub } from "@test/stubs/repositories/sub-category.stub";
import {
  CreateTransactionData,
  TransactionRepository,
  TransactionDuplicateConfirmationError
} from "@domain/repositories/transaction.repository";
import { CreateTransactionUseCase } from "./create.use-case";
import { TransactionRepositoryStub } from "@test/stubs/repositories/transaction.stub";
import { USER_MOCK } from "@test/mocks/user.mock";
import { ORIGIN_MOCK } from "@test/mocks/origin.mock";
import { USER_1_SUB_CATEGORIES_MOCK } from "@test/mocks/sub-category.mock";
import { USER_1_TRANSACTIONS_MOCK } from "@test/mocks/transaction.mock";
import { USER_1_CATEGORIES_MOCK } from "@test/mocks/category.mock";

describe("CreateTransactionUseCase", () => {
  const relations = {
    origin: ORIGIN_MOCK,
    categories: USER_1_CATEGORIES_MOCK,
    subCategories: USER_1_SUB_CATEGORIES_MOCK
  };

  const key = "7bdb1c10-5f3a-43bd-b80e-3d37a4a41ada";
  const fields = {
    ...USER_1_TRANSACTIONS_MOCK[0],
    amount: 100,
    transactionDate: new Date("2026-01-31")
  };

  const transaction = { ...fields, idempotencyKey: key };

  const relationIds = {
    originId: ORIGIN_MOCK.id,
    categoriesIds: USER_1_CATEGORIES_MOCK.map(({ id }) => id),
    subCategoriesIds: USER_1_SUB_CATEGORIES_MOCK.map(({ id }) => id)
  };

  function setupTest() {
    const transactionRepository: TransactionRepository =
      new TransactionRepositoryStub();
    const originRepository = new OriginRepositoryStub();
    const categoryRepository: CategoryRepositoryStub =
      new CategoryRepositoryStub();
    const subCategoryRepository: SubCategoryRepositoryStub =
      new SubCategoryRepositoryStub();
    const findCategoryByIdUseCase = new FindCategoryByIdUseCase(
      categoryRepository
    );
    jest.spyOn(originRepository, "findById").mockResolvedValue(ORIGIN_MOCK);
    jest
      .spyOn(categoryRepository, "findByIds")
      .mockResolvedValue(USER_1_CATEGORIES_MOCK);
    jest
      .spyOn(subCategoryRepository, "findByIds")
      .mockResolvedValue(USER_1_SUB_CATEGORIES_MOCK);
    const sut: CreateTransactionUseCase = new CreateTransactionUseCase(
      transactionRepository,
      new FindOriginByIdUseCase(originRepository),
      findCategoryByIdUseCase,
      new FindSubCategoryByIdUseCase(
        subCategoryRepository,
        findCategoryByIdUseCase
      )
    );

    function create({ input }: { input: CreateTransactionData }) {
      return sut.execute({ userId: USER_MOCK.id, relationIds, input });
    }

    return {
      transactionRepository,
      create,
      categoryRepository,
      subCategoryRepository,
      sut
    };
  }

  it("creates a single transaction with its idempotency request", async () => {
    const { transactionRepository, create } = setupTest();

    jest.spyOn(transactionRepository, "create");

    const result = await create({ input: transaction });

    testUtils.resultExpectations(result, undefined);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: transactionRepository.create,
      calledWith: [
        {
          userId: USER_MOCK.id,
          relations,
          data: fields,
          request: expect.objectContaining({
            key,
            normalizedPayload: expect.any(String)
          })
        }
      ]
    });
  });

  it("rejects a retry before consulting its receipt if access to a category is lost", async () => {
    const { categoryRepository, transactionRepository, create } = setupTest();
    const save = jest.spyOn(transactionRepository, "create");
    await create({ input: transaction });
    jest.mocked(categoryRepository.findByIds).mockResolvedValue([]);

    await expect(create({ input: transaction })).rejects.toMatchObject({
      status: 404,
      response: { message: "Some categories were not found, please try again" }
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("uses the same normalized intent for retries and distinguishes changed payloads", async () => {
    const { transactionRepository, create } = setupTest();

    const repositoryCreate = jest.spyOn(transactionRepository, "create");
    await create({ input: transaction });
    await create({
      input: { ...transaction, idempotencyKey: key.toUpperCase() }
    });
    await create({
      input: { ...transaction, amount: 101, idempotencyKey: key }
    });
    const [first, repeat, changed] = repositoryCreate.mock.calls;
    expect(first[0].request).toEqual({
      key,
      normalizedPayload: expect.any(String)
    });
    expect(repeat[0].request.normalizedPayload).toBe(
      first[0].request.normalizedPayload
    );
    expect(changed[0].request.normalizedPayload).not.toBe(
      first[0].request.normalizedPayload
    );
  });

  it("normalizes an omitted description and an explicit null identically", async () => {
    const { transactionRepository, create } = setupTest();

    const repositoryCreate = jest.spyOn(transactionRepository, "create");

    await create({
      input: {
        ...transaction,
        idempotencyKey: key,
        description: undefined
      }
    });
    await create({
      input: { ...transaction, idempotencyKey: key, description: null }
    });

    const [first, repeat] = repositoryCreate.mock.calls;
    expect(first[0].request.normalizedPayload).toEqual(
      repeat[0].request.normalizedPayload
    );
  });

  it("normalizes the association order", async () => {
    const {
      transactionRepository,
      categoryRepository,
      subCategoryRepository,
      create,
      sut
    } = setupTest();

    const repositoryCreate = jest.spyOn(transactionRepository, "create");
    jest
      .mocked(categoryRepository.findByIds)
      .mockResolvedValueOnce(relations.categories)
      .mockResolvedValueOnce([...relations.categories].reverse());
    jest
      .mocked(subCategoryRepository.findByIds)
      .mockResolvedValueOnce(relations.subCategories)
      .mockResolvedValueOnce([...relations.subCategories].reverse());

    await create({ input: transaction });
    await sut.execute({
      userId: USER_MOCK.id,
      relationIds: {
        originId: relationIds.originId,
        categoriesIds: [...relationIds.categoriesIds].reverse(),
        subCategoriesIds: [...relationIds.subCategoriesIds].reverse()
      },
      input: transaction
    });

    const [first, repeat] = repositoryCreate.mock.calls;
    expect(repeat[0].request.normalizedPayload).toBe(
      first[0].request.normalizedPayload
    );
  });

  it("routes installment creation to the same repository and computes its schedule", async () => {
    const { transactionRepository, create } = setupTest();

    const single = jest.spyOn(transactionRepository, "create");
    const installment = jest
      .spyOn(transactionRepository, "createInstallments")
      .mockResolvedValue({ groupId: 10, installmentsCount: 3 });
    await create({ input: transaction });
    await expect(
      create({
        input: {
          ...transaction,
          idempotencyKey: key,
          installments: { count: 3 }
        }
      })
    ).resolves.toEqual({ groupId: 10, installmentsCount: 3 });
    const [{ request, schedule }] = installment.mock.calls[0];
    expect(request.key).toBe(key);
    expect(request.normalizedPayload).not.toBe(
      single.mock.calls[0][0].request.normalizedPayload
    );
    expect(schedule).toEqual([
      {
        installmentNumber: 1,
        amount: 33.34,
        transactionDate: new Date("2026-01-31")
      },
      {
        installmentNumber: 2,
        amount: 33.33,
        transactionDate: new Date("2026-02-28")
      },
      {
        installmentNumber: 3,
        amount: 33.33,
        transactionDate: new Date("2026-03-31")
      }
    ]);
  });

  it.each([
    { amount: 0.01, installments: { count: 3 } },
    { installments: { count: 1 } }
  ])(
    "rejects an invalid installment creation before persistence",
    async (overrides) => {
      const { transactionRepository, create } = setupTest();

      const installment = jest.spyOn(
        transactionRepository,
        "createInstallments"
      );
      await expect(
        create({ input: { ...transaction, ...overrides } })
      ).rejects.toMatchObject({
        status: 400,
        response: {
          message:
            "Informe de 2 a 120 parcelas, com pelo menos R$ 0,01 em cada parcela."
        }
      });
      expect(installment).not.toHaveBeenCalled();
    }
  );

  it("requires confirmation for a recent matching creation", async () => {
    const { transactionRepository, create } = setupTest();

    jest
      .spyOn(transactionRepository, "create")
      .mockRejectedValue(new TransactionDuplicateConfirmationError());

    const creation = create({ input: transaction });
    await expect(creation).rejects.toBeInstanceOf(ConflictException);
    await expect(creation).rejects.toHaveProperty("response", {
      message: "Uma transação com os mesmos dados foi criada recentemente.",
      code: "TRANSACTION_DUPLICATE_CONFIRMATION_REQUIRED"
    });
  });

  it("forwards confirmation separately from the receipt intent", async () => {
    const { transactionRepository, create } = setupTest();

    const repositoryCreate = jest.spyOn(transactionRepository, "create");
    await create({ input: transaction });
    await create({
      input: {
        ...transaction,
        idempotencyKey: key,
        confirmDuplicate: true
      }
    });

    const [{ data: fields, request, confirmDuplicate }] =
      repositoryCreate.mock.calls[1];
    expect(fields).not.toHaveProperty("confirmDuplicate");
    expect(request).toEqual(repositoryCreate.mock.calls[0][0].request);
    expect(confirmDuplicate).toBe(true);
  });

  it("maps a reused key with different data to conflict", async () => {
    const { transactionRepository, create } = setupTest();

    const error = new FinancialCommandConflictError();
    jest.spyOn(transactionRepository, "create").mockRejectedValue(error);

    const creation = create({ input: transaction });
    await expect(creation).rejects.toBeInstanceOf(ConflictException);
    await expect(creation).rejects.toHaveProperty("response", {
      message: "Esta chave já foi usada com outros dados."
    });
  });

  it("propagates an unexpected persistence error", async () => {
    const { transactionRepository, create } = setupTest();

    const error = new Error("Database unavailable");
    jest.spyOn(transactionRepository, "create").mockRejectedValue(error);
    await expect(create({ input: transaction })).rejects.toBe(error);
  });
});
