import { TransactionRepository } from "@domain/repositories/transaction.repository";
import { TransactionRankingUseCase } from "./transaction-ranking.use-case";
import { TransactionRepositoryStub } from "@test/stubs/repositories/transaction.stub";
import { USER_MOCK } from "@test/mocks/user.mock";

describe("TransactionRankingUseCase", () => {
  function setupTest() {
    const transactionRepository: TransactionRepository =
      new TransactionRepositoryStub();
    const sut: TransactionRankingUseCase = new TransactionRankingUseCase(
      transactionRepository
    );

    return { transactionRepository, sut };
  }

  it("should return transaction ranking for the current month", async () => {
    const { transactionRepository, sut } = setupTest();

    jest.spyOn(transactionRepository, "getCurrentMonthTopFiveTransactions");

    await sut.execute(USER_MOCK.id, undefined);

    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: transactionRepository.getCurrentMonthTopFiveTransactions,
      calledWith: [{ userId: USER_MOCK.id, type: undefined }]
    });
  });
});
