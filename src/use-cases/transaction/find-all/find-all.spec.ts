import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { OriginRepositoryStub } from "@test/stubs/repositories/origin";
import { SubCategoryRepositoryStub } from "@test/stubs/repositories/sub-category.stub";
import { TransactionInstallmentGroup } from "@domain/entities/transaction-installment-group.entity";
import { TransactionRepositoryStub } from "@test/stubs/repositories/transaction.stub";
import { FindAllTransactionUseCase } from "./find-all.use-case";
import { TransactionRepository } from "@domain/repositories/transaction.repository";
import {
  TRANSACTIONS_PAGINATION_AND_SORT_PARAMS_MOCK,
  TRANSACTIONS_PAGINATION_AND_SORT_TO_REPOSITORY_PARAMS_MOCK,
  USER_1_PAGINATED_TRANSACTIONS_MOCK,
  USER_1_TRANSACTIONS_MOCK
} from "@test/mocks/transaction.mock";
import { USER_MOCK } from "@test/mocks/user.mock";
import { USER_1_ORIGINS_MOCK } from "@test/mocks/origin.mock";
import { PaginationUseCase } from "@use-cases/common/pagination/pagination.use-case";
import { PAGINATION_EMPTY_RESULT_MOCK } from "@test/mocks/pagination.mock";

describe("FindAllTransactionUseCase", () => {
  function setupTest() {
    const transactionsRepository: TransactionRepository =
      new TransactionRepositoryStub();
    const paginationUseCase: PaginationUseCase = new PaginationUseCase();
    const originRepository = new OriginRepositoryStub();
    const categoryRepository = new CategoryRepositoryStub();
    const subCategoryRepository = new SubCategoryRepositoryStub();
    const findCategoryByIdUseCase = new FindCategoryByIdUseCase(
      categoryRepository
    );
    const sut: FindAllTransactionUseCase = new FindAllTransactionUseCase(
      transactionsRepository,
      paginationUseCase,
      new FindOriginByIdUseCase(originRepository),
      findCategoryByIdUseCase,
      new FindSubCategoryByIdUseCase(
        subCategoryRepository,
        findCategoryByIdUseCase
      )
    );

    return { transactionsRepository, originRepository, sut };
  }

  it("should find all transactions", async () => {
    const { transactionsRepository, sut } = setupTest();

    jest.spyOn(transactionsRepository, "findAll").mockResolvedValue({
      data: USER_1_TRANSACTIONS_MOCK,
      total: USER_1_TRANSACTIONS_MOCK.length
    });

    const result = await sut.execute({
      userId: USER_MOCK.id,
      queryParams: TRANSACTIONS_PAGINATION_AND_SORT_PARAMS_MOCK
    });

    testUtils.resultExpectations(result, USER_1_PAGINATED_TRANSACTIONS_MOCK);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: transactionsRepository.findAll,
      calledWith: [
        {
          userId: USER_MOCK.id,
          queryParams:
            TRANSACTIONS_PAGINATION_AND_SORT_TO_REPOSITORY_PARAMS_MOCK
        }
      ]
    });
  });

  it("should return an empty array if no transactions are found", async () => {
    const { transactionsRepository, sut } = setupTest();

    jest.spyOn(transactionsRepository, "findAll").mockResolvedValue({
      data: [],
      total: 0
    });

    const result = await sut.execute({
      userId: USER_MOCK.id,
      queryParams: TRANSACTIONS_PAGINATION_AND_SORT_PARAMS_MOCK
    });

    testUtils.resultExpectations(result, PAGINATION_EMPTY_RESULT_MOCK);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: transactionsRepository.findAll,
      calledWith: [
        {
          userId: USER_MOCK.id,
          queryParams:
            TRANSACTIONS_PAGINATION_AND_SORT_TO_REPOSITORY_PARAMS_MOCK
        }
      ]
    });
  });

  it("passes a validated origin filter to the repository", async () => {
    const { transactionsRepository, originRepository, sut } = setupTest();
    const origin = USER_1_ORIGINS_MOCK[0];
    const findOrigin = jest
      .spyOn(originRepository, "findById")
      .mockResolvedValue(origin);
    const findTransactions = jest.spyOn(transactionsRepository, "findAll");

    await sut.execute({
      userId: USER_MOCK.id,
      queryParams: {
        ...TRANSACTIONS_PAGINATION_AND_SORT_PARAMS_MOCK,
        originId: origin.id
      }
    });

    expect(findOrigin).toHaveBeenCalledWith(origin.id);
    expect(findTransactions).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      queryParams: {
        ...TRANSACTIONS_PAGINATION_AND_SORT_TO_REPOSITORY_PARAMS_MOCK,
        originId: origin.id
      }
    });
  });

  it("paginates group installments independently of the totals", async () => {
    const { transactionsRepository, sut } = setupTest();

    const group = Object.assign(new TransactionInstallmentGroup(), { id: 4 });
    const data = [USER_1_TRANSACTIONS_MOCK[0]];
    const findGroup = jest
      .spyOn(transactionsRepository, "findInstallmentGroup")
      .mockResolvedValue({
        group,
        data,
        total: 3,
        remainingCount: 3,
        currentTotalAmount: 75
      });
    await expect(
      sut.findInstallmentGroup({
        userId: USER_MOCK.id,
        groupId: 4,
        page: 2,
        limit: 1
      })
    ).resolves.toMatchObject({
      group,
      data,
      remainingCount: 3,
      currentTotalAmount: 75,
      pagination: { page: 2, total: 3 }
    });
    expect(findGroup).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      groupId: 4,
      skip: 1,
      take: 1
    });
  });

  it("reports a missing group", async () => {
    const { sut } = setupTest();

    await expect(
      sut.findInstallmentGroup({ userId: USER_MOCK.id, groupId: 4 })
    ).rejects.toMatchObject({
      status: 404,
      response: { message: "Parcelamento não encontrado." }
    });
  });
});
