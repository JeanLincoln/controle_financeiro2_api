import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { JwtAdapter } from "@domain/adapters/jwt.adapter";
import { RouteAuthUseCase } from "./route-auth.use-case";
import { UserRepository } from "@domain/repositories/user.repository";
import { UserRepositoryStub } from "@test/stubs/repositories/user.stub";
import { JwtAdapterStub } from "@test/stubs/adapters/jwt.stub";
import { USER_MOCK } from "@test/mocks/user.mock";
import {
  AUTHENTICATED_REQUEST_MOCK,
  NON_AUTHENTICATED_REQUEST_MOCK
} from "@test/mocks/auth.mock";

describe("RouteAuthUseCase", () => {
  function setupTest() {
    const jwtAdapter: JwtAdapter = new JwtAdapterStub();
    const userRepository: UserRepository = new UserRepositoryStub();
    const sut: RouteAuthUseCase = new RouteAuthUseCase(
      jwtAdapter,
      userRepository
    );

    return { sut, jwtAdapter, userRepository };
  }

  it("should return true if the user is authenticated", async () => {
    const { sut, jwtAdapter, userRepository } = setupTest();
    jest.spyOn(jwtAdapter, "verifyToken").mockResolvedValue({
      id: "1"
    });
    jest
      .spyOn(userRepository, "findUserWithAllProps")
      .mockResolvedValue(USER_MOCK);

    const result = await sut.execute(AUTHENTICATED_REQUEST_MOCK);

    testUtils.resultExpectations(result, true);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: jwtAdapter.verifyToken,
      calledWith: { token: "some_token" }
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findUserWithAllProps,
      calledWith: [{ id: USER_MOCK.id }]
    });
  });

  it("should reject the request if the token is not provided", async () => {
    const { sut, jwtAdapter, userRepository } = setupTest();
    jest.spyOn(userRepository, "findUserWithAllProps");
    jest.spyOn(jwtAdapter, "verifyToken");

    const request = sut.execute(NON_AUTHENTICATED_REQUEST_MOCK);

    await expect(request).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(request).rejects.toHaveProperty("response", {
      message: "Unauthorized"
    });

    testUtils.notCalledExpectations([
      userRepository.findUserWithAllProps,
      jwtAdapter.verifyToken
    ]);
  });

  it("should reject the request when cookie exists but authorization token is missing", async () => {
    const { sut, jwtAdapter, userRepository } = setupTest();
    jest.spyOn(userRepository, "findUserWithAllProps");
    jest.spyOn(jwtAdapter, "verifyToken");

    const request = sut.execute({
      headers: { cookie: "Session=abc123" }
    } as typeof AUTHENTICATED_REQUEST_MOCK);

    await expect(request).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(request).rejects.toHaveProperty("response", {
      message: "Unauthorized"
    });
    testUtils.notCalledExpectations([
      userRepository.findUserWithAllProps,
      jwtAdapter.verifyToken
    ]);
  });

  it("should reject the request if the token is invalid", async () => {
    const { sut, jwtAdapter, userRepository } = setupTest();
    jest.spyOn(userRepository, "findUserWithAllProps");
    jest.spyOn(jwtAdapter, "verifyToken").mockResolvedValue(undefined);

    const request = sut.execute(AUTHENTICATED_REQUEST_MOCK);

    await expect(request).rejects.toBeInstanceOf(ForbiddenException);
    await expect(request).rejects.toHaveProperty("response", {
      message: "Invalid token"
    });

    testUtils.notCalledExpectations([userRepository.findUserWithAllProps]);
  });

  it("should throw an error if the user is not found", async () => {
    const { sut, jwtAdapter, userRepository } = setupTest();
    jest.spyOn(jwtAdapter, "verifyToken").mockResolvedValue({
      id: "1"
    });
    jest.spyOn(userRepository, "findUserWithAllProps").mockResolvedValue(null);

    const request = sut.execute(AUTHENTICATED_REQUEST_MOCK);

    await expect(request).rejects.toBeInstanceOf(ForbiddenException);
    await expect(request).rejects.toHaveProperty("response", {
      message: "Invalid token"
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: jwtAdapter.verifyToken,
      calledWith: { token: "some_token" }
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findUserWithAllProps,
      calledWith: [{ id: USER_MOCK.id }]
    });
  });
});
