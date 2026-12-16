import { NotFoundException } from "@nestjs/common";
import { UserRepositoryStub } from "@test/stubs/repositories/user.stub";
import { FindByEmailUserUseCase } from "./find-by-email.use-case";
import { UserRepository } from "@domain/repositories/user.repository";
import { USER_MOCK } from "@test/mocks/user.mock";
describe("FindByEmailUserUseCase", () => {
  function setupTest() {
    const userRepository: UserRepository = new UserRepositoryStub();
    const sut: FindByEmailUserUseCase = new FindByEmailUserUseCase(
      userRepository
    );

    return { sut, userRepository };
  }

  it("should be able to find a user by email", async () => {
    const { sut, userRepository } = setupTest();
    jest.spyOn(userRepository, "findByEmail").mockResolvedValue(USER_MOCK);

    const user = await sut.execute("john.doe@example.com");

    testUtils.resultExpectations(user, USER_MOCK);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findByEmail,
      calledWith: { email: "john.doe@example.com" }
    });
  });

  it("should reject the request if the user is not found", async () => {
    const { sut, userRepository } = setupTest();
    jest.spyOn(userRepository, "findByEmail").mockResolvedValue(null);

    const request = sut.execute("john.doe@example.com");

    await expect(request).rejects.toBeInstanceOf(NotFoundException);
    await expect(request).rejects.toHaveProperty("response", {
      message: "User not found"
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findByEmail,
      calledWith: { email: "john.doe@example.com" }
    });
  });
});
