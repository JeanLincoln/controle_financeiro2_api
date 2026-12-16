import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { OriginRepository } from "@domain/repositories/origin.repository";
import { UpdateOriginUseCase } from "./update.use-case";
import { OriginRepositoryStub } from "@test/stubs/repositories/origin";
import {
  CREATE_OR_UPDATE_ORIGIN_MOCK,
  ORIGIN_MOCK
} from "@test/mocks/origin.mock";

describe("UpdateOriginUseCase", () => {
  function setupTest() {
    const originRepository: OriginRepository = new OriginRepositoryStub();
    jest.spyOn(originRepository, "findById").mockResolvedValue(ORIGIN_MOCK);
    const sut = new UpdateOriginUseCase(
      originRepository,
      new FindOriginByIdUseCase(originRepository)
    );

    return { sut, originRepository };
  }

  it("should update an origin", async () => {
    const { sut, originRepository } = setupTest();
    jest.spyOn(originRepository, "update");

    const result = await sut.execute(
      ORIGIN_MOCK.id,
      ORIGIN_MOCK.user.id,
      CREATE_OR_UPDATE_ORIGIN_MOCK
    );

    testUtils.resultExpectations(result, undefined);
    testUtils.timesCalledExpectations({
      mockFunction: originRepository.update,
      calledWith: [
        ORIGIN_MOCK.id,
        ORIGIN_MOCK.user.id,
        CREATE_OR_UPDATE_ORIGIN_MOCK
      ],
      times: 1
    });
  });
});
