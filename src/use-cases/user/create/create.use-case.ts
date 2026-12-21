import { CryptographyAdapter } from "@domain/adapters/cryptography.adapter";
import {
  BaseCreateOrUpdateUserProps,
  UserRepository
} from "@domain/repositories/user.repository";
import { BadRequestException, Injectable } from "@nestjs/common";
import { LoginUseCase } from "@use-cases/auth/login/login.use-case";
import { UserSession } from "@use-cases/auth/session/session.use-case";
import { Response } from "express";

@Injectable()
export class CreateUserUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly cryptographyAdapter: CryptographyAdapter,
    private readonly loginUseCase: LoginUseCase
  ) {}

  async execute(
    {
      firstName,
      lastName,
      email,
      password,
      birthDate
    }: BaseCreateOrUpdateUserProps,
    response: Response
  ): Promise<UserSession> {
    const userAlreadyExists = await this.userRepository.findByEmail(email);

    if (userAlreadyExists) {
      throw new BadRequestException({
        message: "User already exists"
      });
    }

    const hashedPassword = await this.cryptographyAdapter.hash(password);

    await this.userRepository.createWithPlatformUserRole({
      firstName,
      lastName,
      email,
      password: hashedPassword,
      birthDate
    });

    return await this.loginUseCase.execute(email, password, response);
  }
}
