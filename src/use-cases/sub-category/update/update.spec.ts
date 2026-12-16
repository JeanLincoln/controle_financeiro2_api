import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { SubCategoryRepository } from "@domain/repositories/sub-category.repository";
import { UpdateSubCategoryUseCase } from "./update.use-case";
import { SubCategoryRepositoryStub } from "@test/stubs/repositories/sub-category.stub";
import {
  CREATE_SUB_CATEGORY_MOCK,
  USER_1_SUB_CATEGORIES_MOCK
} from "@test/mocks/sub-category.mock";
import { USER_MOCK } from "@test/mocks/user.mock";
import { USER_1_CATEGORIES_MOCK } from "@test/mocks/category.mock";

const SUB_CATEGORY = USER_1_SUB_CATEGORIES_MOCK[0];
const destination = USER_1_CATEGORIES_MOCK.find(
  ({ id }) => id !== SUB_CATEGORY.category.id
)!;

describe("UpdateSubCategoryUseCase", () => {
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
      .mockResolvedValue([destination]);
    jest
      .spyOn(subCategoryRepository, "findByIds")
      .mockResolvedValue([SUB_CATEGORY]);
    const sut = new UpdateSubCategoryUseCase(
      subCategoryRepository,
      findSubCategoryByIdUseCase,
      findCategoryByIdUseCase
    );

    return { sut, subCategoryRepository };
  }

  it("moves the sub-category to another category owned by the user", async () => {
    const { sut, subCategoryRepository } = setupTest();
    jest.spyOn(subCategoryRepository, "update");

    const result = await sut.execute(
      USER_MOCK.id,
      destination.id,
      SUB_CATEGORY.id,
      CREATE_SUB_CATEGORY_MOCK
    );

    testUtils.resultExpectations(result, undefined);
    testUtils.timesCalledExpectations({
      calledWith: [SUB_CATEGORY.id, destination.id, CREATE_SUB_CATEGORY_MOCK],
      mockFunction: subCategoryRepository.update,
      times: 1
    });
  });
});
