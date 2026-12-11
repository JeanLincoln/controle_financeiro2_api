import {
  USER_1_TRANSACTIONS_MOCK,
  USER_2_TRANSACTIONS_MOCK
} from "@test/mocks/transaction.mock";
import { TransactionRepository } from "@domain/repositories/transaction.repository";
import { USER_MOCK } from "@test/mocks/user.mock";
import { TransactionRepositoryStub } from "@test/stubs/repositories/transaction.stub";
import { FindTransactionByIdUseCase } from "./find-by-id.use-case";

describe("FindTransactionByIdUseCase", () => {
  function setupTest() {
    const repository: TransactionRepository = new TransactionRepositoryStub();
    const sut: FindTransactionByIdUseCase = new FindTransactionByIdUseCase(
      repository
    );

    return { repository, sut };
  }

  it("returns a transaction owned by the user", async () => {
    const { repository, sut } = setupTest();

    const transaction = USER_1_TRANSACTIONS_MOCK[0];
    const findById = jest
      .spyOn(repository, "findById")
      .mockResolvedValue(transaction);

    await expect(
      sut.execute({ userId: USER_MOCK.id, transactionId: transaction.id })
    ).resolves.toBe(transaction);
    expect(findById).toHaveBeenCalledWith({ transactionId: transaction.id });
  });

  it("reports a missing transaction", async () => {
    const { sut } = setupTest();

    await expect(
      sut.execute({ userId: USER_MOCK.id, transactionId: 99 })
    ).rejects.toMatchObject({
      status: 404,
      response: {
        message: "Some transactions were not found, please try again"
      }
    });
  });

  it("rejects a transaction owned by another user", async () => {
    const { repository, sut } = setupTest();

    const transaction = USER_2_TRANSACTIONS_MOCK[0];

    jest.spyOn(repository, "findById").mockResolvedValue(transaction);

    await expect(
      sut.execute({ userId: USER_MOCK.id, transactionId: transaction.id })
    ).rejects.toMatchObject({
      status: 403,
      response: {
        message:
          "You are not allowed to access one or more of these transactions"
      }
    });
  });
});
