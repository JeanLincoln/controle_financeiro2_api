import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { JwtAdapter } from "@domain/adapters/jwt.adapter";
import { LoginUseCase } from "./login.use-case";
import { UserRepository } from "@domain/repositories/user.repository";
import { JwtAdapterStub } from "@test/stubs/adapters/jwt.stub";
import { UserRepositoryStub } from "@test/stubs/repositories/user.stub";
import { CryptographyAdapter } from "@domain/adapters/cryptography.adapter";
import { CryptographyAdapterStub } from "@test/stubs/adapters/cryptography.stub";
import { BASE_USER_MOCK, USER_MOCK } from "@test/mocks/user.mock";
import { generateResponseMock, LOGIN_PARAMS } from "@test/mocks/auth.mock";
import { PlatformPermission } from "@domain/entities/platform-permission";
import { SessionUseCase } from "../session/session.use-case";

describe("LoginUseCase", () => {
  function setupTest() {
    const jwtAdapter: JwtAdapter = new JwtAdapterStub();
    const userRepository: UserRepository = new UserRepositoryStub();
    const cryptographyAdapter: CryptographyAdapter =
      new CryptographyAdapterStub();
    const sut: LoginUseCase = new LoginUseCase(
      jwtAdapter,
      userRepository,
      cryptographyAdapter,
      new SessionUseCase(userRepository)
    );

    return { sut, jwtAdapter, userRepository, cryptographyAdapter };
  }

  const TWO_DAYS_IN_SECONDS = 2 * 24 * 60 * 60;

  it("should be able to login", async () => {
    const { sut, jwtAdapter, userRepository, cryptographyAdapter } =
      setupTest();
    jest
      .spyOn(userRepository, "findUserWithAllProps")
      .mockResolvedValue(USER_MOCK);
    jest.spyOn(jwtAdapter, "generateToken").mockResolvedValue("token");
    jest.spyOn(cryptographyAdapter, "compare").mockResolvedValue(true);
    const permissions = [PlatformPermission.READ_OWN_PROFILE];
    const findPermissions = jest
      .spyOn(userRepository, "findPlatformPermissions")
      .mockResolvedValue(permissions);

    const RES_MOCK = generateResponseMock();

    const result = await sut.execute(
      LOGIN_PARAMS.email,
      LOGIN_PARAMS.password,
      RES_MOCK
    );

    expect(result).toEqual({ ...BASE_USER_MOCK, permissions });
    expect(findPermissions).toHaveBeenCalledWith({ userId: USER_MOCK.id });

    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findUserWithAllProps,
      calledWith: [{ email: LOGIN_PARAMS.email }]
    });

    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: jwtAdapter.generateToken,
      calledWith: [
        { id: USER_MOCK.id.toString() },
        {
          expiresIn: TWO_DAYS_IN_SECONDS,
          subject: USER_MOCK.id.toString(),
          issuer: "controle-financeiro",
          audience: "users"
        }
      ]
    });

    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: cryptographyAdapter.compare,
      calledWith: [LOGIN_PARAMS.password, USER_MOCK.password]
    });
  });

  it("should not be able to login if user not found", async () => {
    const { sut, jwtAdapter, userRepository, cryptographyAdapter } =
      setupTest();
    jest.spyOn(userRepository, "findUserWithAllProps").mockResolvedValue(null);
    jest.spyOn(jwtAdapter, "generateToken");
    jest.spyOn(cryptographyAdapter, "compare");

    const RES_MOCK = generateResponseMock();

    const request = sut.execute(
      LOGIN_PARAMS.email,
      LOGIN_PARAMS.password,
      RES_MOCK
    );

    await expect(request).rejects.toBeInstanceOf(ForbiddenException);
    await expect(request).rejects.toHaveProperty("response", {
      message: "Invalid credentials"
    });
    testUtils.notCalledExpectations([
      jwtAdapter.generateToken,
      cryptographyAdapter.compare,
      RES_MOCK.cookie
    ]);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findUserWithAllProps,
      calledWith: [{ email: LOGIN_PARAMS.email }]
    });
  });

  it("should not be able to login if password is invalid", async () => {
    const { sut, jwtAdapter, userRepository, cryptographyAdapter } =
      setupTest();
    jest
      .spyOn(userRepository, "findUserWithAllProps")
      .mockResolvedValue(USER_MOCK);
    jest.spyOn(cryptographyAdapter, "compare").mockResolvedValue(false);
    jest.spyOn(jwtAdapter, "generateToken");

    const RES_MOCK = generateResponseMock();

    const request = sut.execute(
      LOGIN_PARAMS.email,
      LOGIN_PARAMS.password,
      RES_MOCK
    );

    await expect(request).rejects.toBeInstanceOf(BadRequestException);
    await expect(request).rejects.toHaveProperty("response", {
      statusCode: 400,
      message: "Credentials are not valid"
    });
    testUtils.notCalledExpectations([
      jwtAdapter.generateToken,
      RES_MOCK.cookie
    ]);
  });
});
