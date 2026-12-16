import { USER_MOCK } from "@test/mocks/user.mock";
import { CreateSubCategoryUseCase } from "./create.use-case";
import { SubCategoryRepository } from "@domain/repositories/sub-category.repository";
import { CategoryRepository } from "@domain/repositories/category.repository";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { SubCategoryRepositoryStub } from "@test/stubs/repositories/sub-category.stub";
import { CREATE_SUB_CATEGORY_MOCK } from "@test/mocks/sub-category.mock";
import { USER_1_CATEGORIES_MOCK } from "@test/mocks/category.mock";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";

describe("CreateSubCategoryUseCase", () => {
  function setupTest() {
    const subCategoryRepository: SubCategoryRepository =
      new SubCategoryRepositoryStub();
    const categoryRepository: CategoryRepository = new CategoryRepositoryStub();
    const findCategoryByIdUseCase = new FindCategoryByIdUseCase(
      categoryRepository
    );

    const sut = new CreateSubCategoryUseCase(
      subCategoryRepository,
      findCategoryByIdUseCase
    );

    return { sut, subCategoryRepository, categoryRepository };
  }

  it("should be able to create a new sub category based on a category", async () => {
    const { sut, subCategoryRepository, categoryRepository } = setupTest();
    jest
      .spyOn(categoryRepository, "findByIds")
      .mockResolvedValue([USER_1_CATEGORIES_MOCK[0]]);
    jest.spyOn(subCategoryRepository, "create");

    const result = await sut.execute(
      USER_MOCK.id,
      USER_1_CATEGORIES_MOCK[0].id,
      CREATE_SUB_CATEGORY_MOCK
    );

    testUtils.resultExpectations(result, undefined);

    testUtils.timesCalledExpectations({
      mockFunction: categoryRepository.findByIds,
      calledWith: [[USER_1_CATEGORIES_MOCK[0].id]],
      times: 1
    });

    testUtils.timesCalledExpectations({
      mockFunction: subCategoryRepository.create,
      calledWith: [USER_1_CATEGORIES_MOCK[0].id, CREATE_SUB_CATEGORY_MOCK],
      times: 1
    });
  });
});
