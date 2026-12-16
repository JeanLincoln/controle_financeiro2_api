import {
  USER_1_SUB_CATEGORIES_MOCK,
  USER_2_SUB_CATEGORIES_MOCK
} from "@test/mocks/sub-category.mock";
import { USER_MOCK } from "@test/mocks/user.mock";
import { SubCategoryRepositoryStub } from "@test/stubs/repositories/sub-category.stub";
import { FindSubCategoryByIdUseCase } from "./find-by-id.use-case";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";

describe("FindSubCategoryByIdUseCase", () => {
  const owned = USER_1_SUB_CATEGORIES_MOCK[0];
  const foreign = USER_2_SUB_CATEGORIES_MOCK[0];

  function setupTest() {
    const repository = new SubCategoryRepositoryStub();
    const categoryRepository = new CategoryRepositoryStub();
    jest
      .spyOn(categoryRepository, "findByIds")
      .mockResolvedValue([owned.category]);
    const findCategoryByIdUseCase = new FindCategoryByIdUseCase(
      categoryRepository
    );
    const sut = new FindSubCategoryByIdUseCase(
      repository,
      findCategoryByIdUseCase
    );

    return { repository, sut, categoryRepository };
  }

  it("returns an entity owned by the user", async () => {
    const { repository, sut } = setupTest();

    const lookup = jest
      .spyOn(repository, "findByIds")
      .mockResolvedValue([owned]);

    await expect(
      sut.execute({
        userId: USER_MOCK.id,
        categoryId: owned.categoryId,
        subCategoryId: owned.id
      })
    ).resolves.toBe(owned);
    expect(lookup).toHaveBeenCalledWith([owned.id]);
  });

  it("reports missing IDs", async () => {
    const { repository, sut } = setupTest();

    jest.spyOn(repository, "findByIds").mockResolvedValue([owned]);

    await expect(
      sut.findAll({
        userId: USER_MOCK.id,
        subCategoriesIds: [owned.id, foreign.id]
      })
    ).rejects.toMatchObject({
      status: 404,
      response: {
        message: "Some sub-categories were not found, please try again"
      }
    });
  });

  it("rejects IDs belonging to another user", async () => {
    const { repository, sut } = setupTest();

    jest.spyOn(repository, "findByIds").mockResolvedValue([foreign]);

    await expect(
      sut.findAll({ userId: USER_MOCK.id, subCategoriesIds: [foreign.id] })
    ).rejects.toMatchObject({
      status: 403,
      response: {
        message:
          "You are not allowed to access one or more of these sub-categories"
      }
    });
  });

  it("returns an empty list without querying for empty IDs", async () => {
    const { repository, sut } = setupTest();

    const lookup = jest.spyOn(repository, "findByIds");

    await expect(
      sut.findAll({ userId: USER_MOCK.id, subCategoriesIds: [] })
    ).resolves.toEqual([]);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("blocks a lookup under a category belonging to another user", async () => {
    const { categoryRepository, repository, sut } = setupTest();

    jest
      .mocked(categoryRepository.findByIds)
      .mockResolvedValue([foreign.category]);
    const lookup = jest.spyOn(repository, "findByIds");

    await expect(
      sut.execute({
        userId: USER_MOCK.id,
        categoryId: foreign.categoryId,
        subCategoryId: owned.id
      })
    ).rejects.toMatchObject({
      status: 403,
      response: {
        message: "You are not allowed to access one or more of these categories"
      }
    });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("rejects the wrong parent even when both resources belong to the user", async () => {
    const { categoryRepository, repository, sut } = setupTest();
    const anotherCategory = { ...owned.category, id: owned.category.id + 1 };
    jest
      .mocked(categoryRepository.findByIds)
      .mockResolvedValue([anotherCategory]);
    jest.spyOn(repository, "findByIds").mockResolvedValue([owned]);

    await expect(
      sut.execute({
        userId: USER_MOCK.id,
        categoryId: anotherCategory.id,
        subCategoryId: owned.id
      })
    ).rejects.toMatchObject({ status: 404 });
  });
});
