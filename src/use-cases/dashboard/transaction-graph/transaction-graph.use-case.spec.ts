import { TransactionGraphUseCase } from "./transaction-graph.use-case";
import { TransactionRepository } from "@domain/repositories/transaction.repository";
import { TransactionRepositoryStub } from "@test/stubs/repositories/transaction.stub";
import {
  TRANSACTION_GRAPH_DATA_MOCK,
  TRANSACTION_GRAPH_EMPTY_RETURN_MOCK,
  TRANSACTION_GRAPH_RETURN_MOCK
} from "@test/mocks/dashboard.mock";
import { USER_MOCK } from "@test/mocks/user.mock";

const TRANSACTION_GRAPH_FILTERS = {
  startDate: "2025-01-01",
  endDate: "2025-01-01"
};
const EXPECTED_GRAPH_FILTERS = {
  startDate: new Date("2025-01-01T00:00:00.000Z"),
  endDateExclusive: new Date("2025-01-02T00:00:00.000Z")
};

describe("TransactionGraphUseCase", () => {
  function setupTest() {
    const transactionRepository: TransactionRepository =
      new TransactionRepositoryStub();
    const sut: TransactionGraphUseCase = new TransactionGraphUseCase(
      transactionRepository
    );

    return { transactionRepository, sut };
  }

  it("should return transaction graph correctly", async () => {
    const { transactionRepository, sut } = setupTest();

    jest
      .spyOn(transactionRepository, "getTransactionGraphData")
      .mockResolvedValue(TRANSACTION_GRAPH_DATA_MOCK);

    const result = await sut.execute(USER_MOCK.id, TRANSACTION_GRAPH_FILTERS);

    testUtils.resultExpectations(result, TRANSACTION_GRAPH_RETURN_MOCK);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: transactionRepository.getTransactionGraphData,
      calledWith: [{ userId: USER_MOCK.id, filters: EXPECTED_GRAPH_FILTERS }]
    });
  });

  it("should handle empty graph data", async () => {
    const { transactionRepository, sut } = setupTest();

    jest
      .spyOn(transactionRepository, "getTransactionGraphData")
      .mockResolvedValue([]);

    const result = await sut.execute(USER_MOCK.id, TRANSACTION_GRAPH_FILTERS);

    testUtils.resultExpectations(result, TRANSACTION_GRAPH_EMPTY_RETURN_MOCK);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: transactionRepository.getTransactionGraphData,
      calledWith: [{ userId: USER_MOCK.id, filters: EXPECTED_GRAPH_FILTERS }]
    });
  });
  it("includes midnight installments on the first selected calendar day", async () => {
    const { transactionRepository, sut } = setupTest();

    const query = jest
      .spyOn(transactionRepository, "getTransactionGraphData")
      .mockResolvedValue([]);
    await sut.execute(USER_MOCK.id, {
      startDate: "2026-04-01",
      endDate: "2026-04-30"
    });
    expect(query).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      filters: {
        startDate: new Date("2026-04-01T00:00:00.000Z"),
        endDateExclusive: new Date("2026-05-01T00:00:00.000Z")
      }
    });
  });

  it("rejects an inverted calendar range before querying", async () => {
    const { transactionRepository, sut } = setupTest();
    const query = jest.spyOn(transactionRepository, "getTransactionGraphData");
    await expect(
      sut.execute(USER_MOCK.id, {
        startDate: "2026-04-30",
        endDate: "2026-04-01"
      })
    ).rejects.toMatchObject({ status: 400 });
    expect(query).not.toHaveBeenCalled();
  });
});
