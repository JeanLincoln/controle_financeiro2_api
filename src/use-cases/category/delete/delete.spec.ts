import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { CategoryRepository } from "@domain/repositories/category.repository";
import { UserRepository } from "@domain/repositories/user.repository";
import { CategoryRepositoryStub } from "@test/stubs/repositories/category.stub";
import { UserRepositoryStub } from "@test/stubs/repositories/user.stub";
import { DeleteCategoryUseCase } from "./delete.use-case";
import { USER_MOCK } from "@test/mocks/user.mock";
import {
  USER_1_CATEGORIES_MOCK,
  USER_2_CATEGORIES_MOCK
} from "@test/mocks/category.mock";

describe("DeleteCategoryUseCase", () => {
  function setupTest() {
    const categoryRepository: CategoryRepository = new CategoryRepositoryStub();
    const userRepository: UserRepository = new UserRepositoryStub();
    const sut = new DeleteCategoryUseCase(
      categoryRepository,
      userRepository,
      new FindCategoryByIdUseCase(categoryRepository)
    );

    return { sut, categoryRepository, userRepository };
  }

  it("should be able to delete a category", async () => {
    const { sut, categoryRepository, userRepository } = setupTest();
    jest
      .spyOn(categoryRepository, "findByIds")
      .mockResolvedValue([USER_1_CATEGORIES_MOCK[0]]);
    jest.spyOn(categoryRepository, "delete");
    jest.spyOn(userRepository, "findById").mockResolvedValue(USER_MOCK);

    const result = await sut.execute(
      USER_MOCK.id,
      USER_1_CATEGORIES_MOCK[0].id
    );

    testUtils.resultExpectations(result, undefined);

    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findById,
      calledWith: [USER_MOCK.id]
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: categoryRepository.findByIds,
      calledWith: [[USER_1_CATEGORIES_MOCK[0].id]]
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: categoryRepository.delete,
      calledWith: [{ id: USER_1_CATEGORIES_MOCK[0].id, userId: USER_MOCK.id }]
    });
  });

  it("should not be able to delete a category that does not exist", async () => {
    const { sut, categoryRepository, userRepository } = setupTest();
    jest.spyOn(categoryRepository, "findByIds").mockResolvedValue([]);
    jest.spyOn(categoryRepository, "delete");
    jest.spyOn(userRepository, "findById").mockResolvedValue(USER_MOCK);

    await expect(
      sut.execute(USER_MOCK.id, USER_1_CATEGORIES_MOCK[0].id)
    ).rejects.toMatchObject({
      status: 404,
      response: { message: "Some categories were not found, please try again" }
    });
    testUtils.notCalledExpectations([categoryRepository.delete]);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findById,
      calledWith: [USER_MOCK.id]
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: categoryRepository.findByIds,
      calledWith: [[USER_1_CATEGORIES_MOCK[0].id]]
    });
  });

  it("should not be able to delete a category of another user", async () => {
    const { sut, categoryRepository, userRepository } = setupTest();
    jest
      .spyOn(categoryRepository, "findByIds")
      .mockResolvedValue([USER_2_CATEGORIES_MOCK[0]]);
    jest.spyOn(categoryRepository, "delete");
    jest.spyOn(userRepository, "findById").mockResolvedValue(USER_MOCK);

    await expect(
      sut.execute(USER_MOCK.id, USER_2_CATEGORIES_MOCK[0].id)
    ).rejects.toMatchObject({
      status: 403,
      response: {
        message: "You are not allowed to access one or more of these categories"
      }
    });
    testUtils.notCalledExpectations([categoryRepository.delete]);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findById,
      calledWith: [USER_MOCK.id]
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: categoryRepository.findByIds,
      calledWith: [[USER_2_CATEGORIES_MOCK[0].id]]
    });
  });

  it("should not be able to delete category when user does not exist", async () => {
    const { sut, categoryRepository, userRepository } = setupTest();
    jest.spyOn(userRepository, "findById").mockResolvedValue(null);
    jest.spyOn(categoryRepository, "findByIds");
    jest.spyOn(categoryRepository, "delete");

    await expect(
      sut.execute(USER_MOCK.id, USER_1_CATEGORIES_MOCK[0].id)
    ).rejects.toMatchObject({
      status: 404,
      response: { message: "User not found" }
    });
    testUtils.notCalledExpectations([
      categoryRepository.findByIds,
      categoryRepository.delete
    ]);
  });
});
