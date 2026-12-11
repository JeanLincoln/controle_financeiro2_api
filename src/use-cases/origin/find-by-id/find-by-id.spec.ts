import { ORIGIN_MOCK, ORIGIN_MOCK_2 } from "@test/mocks/origin.mock";
import { USER_MOCK } from "@test/mocks/user.mock";
import { OriginRepositoryStub } from "@test/stubs/repositories/origin";
import { FindOriginByIdUseCase } from "./find-by-id.use-case";

describe("FindOriginByIdUseCase", () => {
  const owned = ORIGIN_MOCK;
  const foreign = ORIGIN_MOCK_2;

  function setupTest() {
    const repository = new OriginRepositoryStub();
    const sut = new FindOriginByIdUseCase(repository);

    return { repository, sut };
  }

  it("returns an entity owned by the user", async () => {
    const { repository, sut } = setupTest();

    const lookup = jest.spyOn(repository, "findById").mockResolvedValue(owned);

    await expect(
      sut.execute({ userId: USER_MOCK.id, originId: owned.id })
    ).resolves.toBe(owned);
    expect(lookup).toHaveBeenCalledWith(owned.id);
  });

  it("reports missing IDs", async () => {
    const { repository, sut } = setupTest();

    jest.spyOn(repository, "findById").mockResolvedValue(null);

    await expect(
      sut.execute({ userId: USER_MOCK.id, originId: foreign.id })
    ).rejects.toMatchObject({
      status: 404,
      response: { message: "This origin was not found, please try again" }
    });
  });

  it("rejects IDs belonging to another user", async () => {
    const { repository, sut } = setupTest();

    jest.spyOn(repository, "findById").mockResolvedValue(foreign);

    await expect(
      sut.execute({ userId: USER_MOCK.id, originId: foreign.id })
    ).rejects.toMatchObject({
      status: 403,
      response: { message: "You are not allowed to access this origin" }
    });
  });
});
