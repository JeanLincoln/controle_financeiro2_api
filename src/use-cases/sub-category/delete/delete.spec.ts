import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { USER_MOCK } from "@test/mocks/user.mock";
import { SubCategoryRepository } from "@domain/repositories/sub-category.repository";
import { DeleteSubCategoryUseCase } from "./delete.use-case";
import { SubCategoryRepositoryStub } from "@test/stubs/repositories/sub-category.stub";
import { USER_1_SUB_CATEGORIES_MOCK } from "@test/mocks/sub-category.mock";

const SUB_CATEGORY = USER_1_SUB_CATEGORIES_MOCK[0];

describe("DeleteSubCategoryUseCase", () => {
  function setupTest() {
    const subCategoryRepository: SubCategoryRepository =
      new SubCategoryRepositoryStub();
    const categoryRepository = new CategoryRepositoryStub();
    const findCategoryByIdUseCase = new FindCategoryByIdUseCase(
      categoryRepository
    );
    const findSubCategoryByIdUseCase = new FindSubCategoryByIdUseCase(
      subCategoryRepository,
      findCategoryByIdUseCase
    );
    jest
      .spyOn(categoryRepository, "findByIds")
      .mockResolvedValue([SUB_CATEGORY.category]);
    jest
      .spyOn(subCategoryRepository, "findByIds")
      .mockResolvedValue([SUB_CATEGORY]);
    const sut = new DeleteSubCategoryUseCase(
      subCategoryRepository,
      findSubCategoryByIdUseCase
    );

    return { sut, subCategoryRepository };
  }

  it("should be able to delete a sub category", async () => {
    const { sut, subCategoryRepository } = setupTest();
    jest.spyOn(subCategoryRepository, "delete");

    const result = await sut.execute(
      USER_MOCK.id,
      SUB_CATEGORY.category.id,
      SUB_CATEGORY.id
    );

    testUtils.resultExpectations(result, undefined);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: subCategoryRepository.delete,
      calledWith: [
        { subCategoryId: SUB_CATEGORY.id, categoryId: SUB_CATEGORY.category.id }
      ]
    });
  });

  it("reports a sub-category moved concurrently as missing under the original parent", async () => {
    const { sut, subCategoryRepository } = setupTest();
    jest.spyOn(subCategoryRepository, "delete").mockResolvedValue(false);
    await expect(
      sut.execute(USER_MOCK.id, SUB_CATEGORY.category.id, SUB_CATEGORY.id)
    ).rejects.toMatchObject({ status: 404 });
  });
});
