import { CryptographyAdapter } from "@domain/adapters/cryptography.adapter";
import {
  BaseCreateOrUpdateUserProps,
  UserRepository,
  UserWithoutRelations
} from "@domain/repositories/user.repository";
import { BadRequestException, Injectable } from "@nestjs/common";

@Injectable()
export class UpdateUserUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly cryptographyAdapter: CryptographyAdapter
  ) {}

  async execute(
    user: UserWithoutRelations,
    updateProps: BaseCreateOrUpdateUserProps
  ): Promise<void> {
    const emailMaintained = user.email === updateProps.email;

    const emailAlreadyExists = await this.userRepository.findByEmail(
      updateProps.email
    );

    const emailAlreadyExistsAndItsNotTheSame =
      emailAlreadyExists && !emailMaintained;

    if (emailAlreadyExistsAndItsNotTheSame) {
      throw new BadRequestException({
        message: "Email already in use"
      });
    }

    const itsTheSamePassword = await this.cryptographyAdapter.compare(
      user.password,
      updateProps.password
    );

    const hashedPassword = itsTheSamePassword
      ? user.password
      : await this.cryptographyAdapter.hash(updateProps.password);

    await this.userRepository.update(user.id, {
      ...updateProps,
      password: hashedPassword
    });
  }
}
