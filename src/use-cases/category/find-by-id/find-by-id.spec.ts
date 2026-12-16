import {
  USER_1_CATEGORIES_MOCK,
  USER_2_CATEGORIES_MOCK
} from "@test/mocks/category.mock";
import { USER_MOCK } from "@test/mocks/user.mock";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { FindCategoryByIdUseCase } from "./find-by-id.use-case";

describe("FindCategoryByIdUseCase", () => {
  const owned = USER_1_CATEGORIES_MOCK[0];
  const foreign = USER_2_CATEGORIES_MOCK[0];

  function setupTest() {
    const repository = new CategoryRepositoryStub();
    const sut = new FindCategoryByIdUseCase(repository);

    return { repository, sut };
  }

  it("returns an entity owned by the user", async () => {
    const { repository, sut } = setupTest();

    const lookup = jest
      .spyOn(repository, "findByIds")
      .mockResolvedValue([owned]);

    await expect(
      sut.execute({ userId: USER_MOCK.id, categoryId: owned.id })
    ).resolves.toBe(owned);
    expect(lookup).toHaveBeenCalledWith([owned.id]);
  });

  it("reports missing IDs", async () => {
    const { repository, sut } = setupTest();

    jest.spyOn(repository, "findByIds").mockResolvedValue([owned]);

    await expect(
      sut.findAll({
        userId: USER_MOCK.id,
        categoriesIds: [owned.id, foreign.id]
      })
    ).rejects.toMatchObject({
      status: 404,
      response: { message: "Some categories were not found, please try again" }
    });
  });

  it("rejects IDs belonging to another user", async () => {
    const { repository, sut } = setupTest();

    jest.spyOn(repository, "findByIds").mockResolvedValue([foreign]);

    await expect(
      sut.findAll({ userId: USER_MOCK.id, categoriesIds: [foreign.id] })
    ).rejects.toMatchObject({
      status: 403,
      response: {
        message: "You are not allowed to access one or more of these categories"
      }
    });
  });

  it("returns an empty list without querying for empty IDs", async () => {
    const { repository, sut } = setupTest();

    const lookup = jest.spyOn(repository, "findByIds");

    await expect(
      sut.findAll({ userId: USER_MOCK.id, categoriesIds: [] })
    ).resolves.toEqual([]);
    expect(lookup).not.toHaveBeenCalled();
  });
});
