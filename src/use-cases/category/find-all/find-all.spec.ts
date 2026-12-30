import { CategoryRepository } from "@domain/repositories/category.repository";
import { FindAllCategoryUseCase } from "./find-all.use-case";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { PaginationUseCase } from "@use-cases/common/pagination/pagination.use-case";
import { PAGINATION_EMPTY_RESULT_MOCK } from "@test/mocks/pagination.mock";
import { USER_MOCK } from "@test/mocks/user.mock";

describe("FindAllCategoryUseCase", () => {
  function setup() {
    const categoryRepository: CategoryRepository = new CategoryRepositoryStub();
    const sut = new FindAllCategoryUseCase(
      categoryRepository,
      new PaginationUseCase()
    );
    return { categoryRepository, sut };
  }

  it("keeps ancestors separate from the paginated matches", async () => {
    const { sut, categoryRepository } = setup();
    const root = {
      id: 1,
      name: "Alimentação",
      parentId: null,
      isArchived: false,
      description: null,
      color: null,
      icon: null
    };
    const leaf = { ...root, id: 2, name: "Café", parentId: root.id };
    const findAll = jest
      .spyOn(categoryRepository, "findAll")
      .mockResolvedValue({
        data: [leaf],
        ancestors: [root],
        total: 2
      });

    await expect(
      sut.execute({ userId: USER_MOCK.id, search: "cafe", page: 2, limit: 1 })
    ).resolves.toMatchObject({
      data: [leaf],
      ancestors: [root],
      pagination: { page: 2, total: 2, from: 2, to: 2 }
    });
    expect(findAll).toHaveBeenCalledWith({
      userId: USER_MOCK.id,
      search: "cafe",
      skip: 1,
      take: 1
    });
  });

  it("returns an empty page with no ancestors", async () => {
    const { sut } = setup();

    await expect(sut.execute({ userId: USER_MOCK.id })).resolves.toEqual({
      ...PAGINATION_EMPTY_RESULT_MOCK,
      ancestors: []
    });
  });
});
