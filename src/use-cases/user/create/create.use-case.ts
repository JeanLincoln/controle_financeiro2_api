import { CryptographyAdapter } from "@domain/adapters/cryptography.adapter";
import {
  BaseCreateOrUpdateUserProps,
  UserRepository,
  UserWithoutPassword
} from "@domain/repositories/user.repository";
import { BadRequestException, Injectable } from "@nestjs/common";
import { LoginUseCase } from "@use-cases/auth/login/login.use-case";
import { Response } from "express";

@Injectable()
export class CreateUserUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly cryptographyAdapter: CryptographyAdapter,
    private readonly loginUseCase: LoginUseCase
  ) {}

  async execute(
    user: BaseCreateOrUpdateUserProps,
    response: Response
  ): Promise<UserWithoutPassword> {
    const userAlreadyExists = await this.userRepository.findByEmail(user.email);

    if (userAlreadyExists) {
      throw new BadRequestException({
        message: "User already exists"
      });
    }

    const hashedPassword = await this.cryptographyAdapter.hash(user.password);

    await this.userRepository.create({
      ...user,
      password: hashedPassword
    });

    return await this.loginUseCase.execute(user.email, user.password, response);
  }
}
