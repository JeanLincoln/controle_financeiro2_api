import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { UserRepositoryStub } from "@test/stubs/repositories/user.stub";
import { FindByIdUserUseCase } from "./find-by-id.use-case";
import { UserRepository } from "@domain/repositories/user.repository";
import { BASE_USER_MOCK, USER_MOCK, USER_MOCK_2 } from "@test/mocks/user.mock";
describe("FindByIdUserUseCase", () => {
  function setupTest() {
    const userRepository: UserRepository = new UserRepositoryStub();
    const sut: FindByIdUserUseCase = new FindByIdUserUseCase(userRepository);

    return { sut, userRepository };
  }

  it("should be able to find a user by id", async () => {
    const { sut, userRepository } = setupTest();
    jest.spyOn(userRepository, "findById").mockResolvedValue(BASE_USER_MOCK);

    const user = await sut.execute({
      actorId: USER_MOCK.id,
      userId: USER_MOCK.id
    });

    testUtils.resultExpectations(user, BASE_USER_MOCK);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findById,
      calledWith: { id: 1 }
    });
  });

  it("rejects access to another user's profile before reading it", async () => {
    const { sut, userRepository } = setupTest();
    const find = jest.spyOn(userRepository, "findById");

    await expect(
      sut.execute({ actorId: USER_MOCK.id, userId: USER_MOCK_2.id })
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(find).not.toHaveBeenCalled();
  });

  it("should throw an error if the user is not found", async () => {
    const { sut, userRepository } = setupTest();
    jest.spyOn(userRepository, "findById").mockResolvedValue(null);

    const request = sut.execute({
      actorId: USER_MOCK.id,
      userId: USER_MOCK.id
    });

    await expect(request).rejects.toBeInstanceOf(NotFoundException);
    await expect(request).rejects.toHaveProperty("response", {
      message: "User not found"
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findById,
      calledWith: { id: 1 }
    });
  });
});
