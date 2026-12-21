import { BadRequestException } from "@nestjs/common";
import { UserRepository } from "@domain/repositories/user.repository";
import { CreateUserUseCase } from "./create.use-case";
import { UserRepositoryStub } from "@test/stubs/repositories/user.stub";
import { CryptographyAdapter } from "@domain/adapters/cryptography.adapter";
import { CryptographyAdapterStub } from "@test/stubs/adapters/cryptography.stub";
import {
  BASE_USER_MOCK,
  CREATE_OR_UPDATE_USER_PARAMS_MOCK,
  USER_MOCK
} from "@test/mocks/user.mock";
import { LoginUseCase } from "@use-cases/auth/login/login.use-case";
import { JwtAdapter } from "@domain/adapters/jwt.adapter";
import { JwtAdapterStub } from "@test/stubs/adapters/jwt.stub";
import { generateResponseMock } from "@test/mocks/auth.mock";

describe("CreateUserUseCase", () => {
  function setupTest() {
    const userRepository: UserRepository = new UserRepositoryStub();
    const cryptographyAdapter: CryptographyAdapter =
      new CryptographyAdapterStub();
    const jwtAdapter: JwtAdapter = new JwtAdapterStub();
    const loginUseCase: LoginUseCase = new LoginUseCase(
      jwtAdapter,
      userRepository,
      cryptographyAdapter
    );
    const sut: CreateUserUseCase = new CreateUserUseCase(
      userRepository,
      cryptographyAdapter,
      loginUseCase
    );

    return { sut, userRepository, cryptographyAdapter, loginUseCase };
  }

  it("should be able to create a new user", async () => {
    const { sut, userRepository, cryptographyAdapter, loginUseCase } =
      setupTest();
    jest.spyOn(userRepository, "create");
    jest.spyOn(userRepository, "findByEmail").mockResolvedValue(null);
    jest.spyOn(loginUseCase, "execute").mockResolvedValue(BASE_USER_MOCK);
    jest.spyOn(cryptographyAdapter, "hash").mockResolvedValue("hashedPassword");

    const RESPONSE_MOCK = generateResponseMock();

    const input = { ...CREATE_OR_UPDATE_USER_PARAMS_MOCK, id: USER_MOCK.id };
    const result = await sut.execute(input, RESPONSE_MOCK);

    testUtils.resultExpectations(result, BASE_USER_MOCK);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findByEmail,
      calledWith: { email: CREATE_OR_UPDATE_USER_PARAMS_MOCK.email }
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: loginUseCase.execute,
      calledWith: [
        CREATE_OR_UPDATE_USER_PARAMS_MOCK.email,
        CREATE_OR_UPDATE_USER_PARAMS_MOCK.password,
        RESPONSE_MOCK
      ]
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.create,
      calledWith: [
        {
          ...CREATE_OR_UPDATE_USER_PARAMS_MOCK,
          password: "hashedPassword"
        }
      ]
    });
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: cryptographyAdapter.hash,
      calledWith: { password: CREATE_OR_UPDATE_USER_PARAMS_MOCK.password }
    });
  });

  it("should throw an error if the user already exists", async () => {
    const { sut, userRepository, cryptographyAdapter, loginUseCase } =
      setupTest();
    jest.spyOn(userRepository, "findByEmail").mockResolvedValue(USER_MOCK);
    jest.spyOn(loginUseCase, "execute");
    jest.spyOn(userRepository, "create");
    jest.spyOn(cryptographyAdapter, "hash");

    const RESPONSE_MOCK = generateResponseMock();

    const request = sut.execute(
      CREATE_OR_UPDATE_USER_PARAMS_MOCK,
      RESPONSE_MOCK
    );

    await expect(request).rejects.toBeInstanceOf(BadRequestException);
    await expect(request).rejects.toHaveProperty("response", {
      message: "User already exists"
    });
    testUtils.notCalledExpectations([
      userRepository.create,
      cryptographyAdapter.hash,
      loginUseCase.execute
    ]);
    testUtils.timesCalledExpectations({
      times: 1,
      mockFunction: userRepository.findByEmail,
      calledWith: { email: CREATE_OR_UPDATE_USER_PARAMS_MOCK.email }
    });
  });
});
