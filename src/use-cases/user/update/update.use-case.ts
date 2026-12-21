import { CryptographyAdapter } from "@domain/adapters/cryptography.adapter";
import { User } from "@domain/entities/user.entity";
import {
  BaseCreateOrUpdateUserProps,
  UserRepository
} from "@domain/repositories/user.repository";
import { BadRequestException, Injectable } from "@nestjs/common";

@Injectable()
export class UpdateUserUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly cryptographyAdapter: CryptographyAdapter
  ) {}

  async execute(
    user: Pick<User, "id" | "email" | "password">,
    {
      firstName,
      lastName,
      email,
      password,
      birthDate
    }: BaseCreateOrUpdateUserProps
  ): Promise<void> {
    const emailMaintained = user.email === email;

    const emailAlreadyExists = await this.userRepository.findByEmail(email);

    const emailAlreadyExistsAndItsNotTheSame =
      emailAlreadyExists && !emailMaintained;

    if (emailAlreadyExistsAndItsNotTheSame) {
      throw new BadRequestException({
        message: "Email already in use"
      });
    }

    const itsTheSamePassword = await this.cryptographyAdapter.compare(
      user.password,
      password
    );

    const hashedPassword = itsTheSamePassword
      ? user.password
      : await this.cryptographyAdapter.hash(password);

    await this.userRepository.update(user.id, {
      firstName,
      lastName,
      email,
      password: hashedPassword,
      birthDate
    });
  }
}
