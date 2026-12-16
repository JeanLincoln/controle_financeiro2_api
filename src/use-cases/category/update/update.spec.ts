import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { CategoryRepository } from "@domain/repositories/category.repository";
import { UserRepository } from "@domain/repositories/user.repository";
import { UpdateCategoryUseCase } from "./update.use-case";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { UserRepositoryStub } from "@test/stubs/repositories/user.stub";
import {
  CREATE_OR_UPDATE_CATEGORY_MOCK,
  USER_1_CATEGORIES_MOCK,
  USER_2_CATEGORIES_MOCK
} from "@test/mocks/category.mock";
import { USER_MOCK } from "@test/mocks/user.mock";

describe("UpdateCategoryUseCase", () => {
  function setupTest() {
    const categoryRepository: CategoryRepository = new CategoryRepositoryStub();
    const userRepository: UserRepository = new UserRepositoryStub();
    const sut = new UpdateCategoryUseCase(
      categoryRepository,
      new FindCategoryByIdUseCase(categoryRepository),
      userRepository
    );

    return { sut, categoryRepository, userRepository };
  }

  it("should be able to update a category", async () => {
    const { sut, categoryRepository, userRepository } = setupTest();
    jest
      .spyOn(categoryRepository, "findByIds")
      .mockResolvedValue([USER_1_CATEGORIES_MOCK[0]]);
    jest.spyOn(userRepository, "findById").mockResolvedValue(USER_MOCK);

    const result = await sut.execute(
      USER_MOCK.id,
      USER_1_CATEGORIES_MOCK[0].id,
      CREATE_OR_UPDATE_CATEGORY_MOCK
    );

    testUtils.resultExpectations(result, undefined);

    testUtils.timesCalledExpectations({
      mockFunction: categoryRepository.findByIds,
      calledWith: [[USER_1_CATEGORIES_MOCK[0].id]],
      times: 1
    });

    testUtils.timesCalledExpectations({
      mockFunction: userRepository.findById,
      calledWith: [USER_MOCK.id],
      times: 1
    });
  });

  it("should not be able to update a category that does not exist", async () => {
    const { sut, categoryRepository, userRepository } = setupTest();
    jest.spyOn(categoryRepository, "findByIds").mockResolvedValue([]);
    jest.spyOn(userRepository, "findById").mockResolvedValue(USER_MOCK);

    await expect(
      sut.execute(
        USER_MOCK.id,
        USER_1_CATEGORIES_MOCK[0].id,
        CREATE_OR_UPDATE_CATEGORY_MOCK
      )
    ).rejects.toMatchObject({
      status: 404,
      response: { message: "Some categories were not found, please try again" }
    });

    testUtils.timesCalledExpectations({
      mockFunction: userRepository.findById,
      calledWith: [USER_MOCK.id],
      times: 1
    });

    testUtils.timesCalledExpectations({
      mockFunction: categoryRepository.findByIds,
      calledWith: [[USER_1_CATEGORIES_MOCK[0].id]],
      times: 1
    });
  });

  it("should not be able to update another user's category", async () => {
    const { sut, categoryRepository, userRepository } = setupTest();
    jest
      .spyOn(categoryRepository, "findByIds")
      .mockResolvedValue([USER_2_CATEGORIES_MOCK[0]]);
    jest.spyOn(userRepository, "findById").mockResolvedValue(USER_MOCK);

    await expect(
      sut.execute(
        USER_MOCK.id,
        USER_2_CATEGORIES_MOCK[0].id,
        CREATE_OR_UPDATE_CATEGORY_MOCK
      )
    ).rejects.toMatchObject({
      status: 403,
      response: {
        message: "You are not allowed to access one or more of these categories"
      }
    });

    testUtils.timesCalledExpectations({
      mockFunction: userRepository.findById,
      calledWith: [USER_MOCK.id],
      times: 1
    });

    testUtils.timesCalledExpectations({
      mockFunction: categoryRepository.findByIds,
      calledWith: [[USER_2_CATEGORIES_MOCK[0].id]],
      times: 1
    });
  });

  it("should not be able to update a category if user does not exist", async () => {
    const { sut, categoryRepository, userRepository } = setupTest();
    jest.spyOn(userRepository, "findById").mockResolvedValue(null);
    jest.spyOn(categoryRepository, "findByIds");

    await expect(
      sut.execute(
        USER_MOCK.id,
        USER_1_CATEGORIES_MOCK[0].id,
        CREATE_OR_UPDATE_CATEGORY_MOCK
      )
    ).rejects.toMatchObject({
      status: 404,
      response: { message: "User not found" }
    });
    testUtils.notCalledExpectations([categoryRepository.findByIds]);
  });
});
