import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { OriginRepository } from "@domain/repositories/origin.repository";
import { DeleteOriginUseCase } from "./delete.use-case";
import { OriginRepositoryStub } from "@test/stubs/repositories/origin";
import { ORIGIN_MOCK } from "@test/mocks/origin.mock";

describe("DeleteOriginUseCase", () => {
  function setupTest() {
    const originRepository: OriginRepository = new OriginRepositoryStub();
    jest.spyOn(originRepository, "findById").mockResolvedValue(ORIGIN_MOCK);
    const sut = new DeleteOriginUseCase(
      originRepository,
      new FindOriginByIdUseCase(originRepository)
    );

    return { sut, originRepository };
  }

  it("should delete an origin", async () => {
    const { sut, originRepository } = setupTest();
    jest.spyOn(originRepository, "delete");
    jest.spyOn(originRepository, "hasTransactions").mockResolvedValue(false);

    await sut.execute(ORIGIN_MOCK.user.id, ORIGIN_MOCK.id);

    expect(originRepository.delete).toHaveBeenCalledWith(ORIGIN_MOCK.id);
  });

  it("should not delete an origin used by a transaction", async () => {
    const { sut, originRepository } = setupTest();
    jest.spyOn(originRepository, "hasTransactions").mockResolvedValue(true);
    jest.spyOn(originRepository, "delete");

    await expect(
      sut.execute(ORIGIN_MOCK.user.id, ORIGIN_MOCK.id)
    ).rejects.toMatchObject({
      status: 400,
      response: {
        message:
          "This origin cannot be deleted because it is used by transactions"
      }
    });
    expect(originRepository.delete).not.toHaveBeenCalled();
  });
});
