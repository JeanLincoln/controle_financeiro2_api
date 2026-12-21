import { User } from "@domain/entities/user.entity";
import {
  BaseCreateOrUpdateUserProps,
  UserRepository,
  UserWithAllPropsParams,
  UserWithoutPassword
} from "@domain/repositories/user.repository";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { USER_WITHOUT_PASSWORD_SELECT } from "../common/selects/user/user.selects";
import {
  RepositoryToPaginationReturn,
  RepositoryPaginationParams
} from "@domain/entities/common/pagination.entity";

export class TypeOrmUserRepository implements UserRepository {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>
  ) {}

  async findAll({
    skip,
    take
  }: RepositoryPaginationParams): Promise<
    RepositoryToPaginationReturn<UserWithoutPassword>
  > {
    const [users, total] = await this.userRepository.findAndCount({
      select: USER_WITHOUT_PASSWORD_SELECT,
      skip,
      take
    });

    return {
      data: users,
      total
    };
  }

  async findById(id: number): Promise<UserWithoutPassword | null> {
    return this.userRepository.findOne({
      where: { id },
      select: USER_WITHOUT_PASSWORD_SELECT
    });
  }

  async findByEmail(email: string): Promise<UserWithoutPassword | null> {
    return this.userRepository.findOne({
      where: { email },
      select: USER_WITHOUT_PASSWORD_SELECT
    });
  }

  async findUserWithAllProps({
    id,
    email
  }: UserWithAllPropsParams): Promise<User | null> {
    if (!id && !email) return null;

    return this.userRepository.findOne({
      where: { id: id ?? undefined, email: email ?? undefined }
    });
  }

  async create({
    firstName,
    lastName,
    email,
    password,
    birthDate
  }: BaseCreateOrUpdateUserProps): Promise<void> {
    await this.userRepository.save({
      firstName,
      lastName,
      email,
      password,
      birthDate,
      createdAt: new Date(),
      updatedAt: new Date()
    });
  }

  async update(
    id: number,
    {
      firstName,
      lastName,
      email,
      password,
      birthDate
    }: BaseCreateOrUpdateUserProps
  ): Promise<void> {
    await this.userRepository.update(id, {
      firstName,
      lastName,
      email,
      password,
      birthDate,
      updatedAt: new Date()
    });
  }

  async delete(id: number): Promise<void> {
    await this.userRepository.delete(id);
  }
}
