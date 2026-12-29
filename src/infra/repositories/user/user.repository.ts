import { User } from "@domain/entities/user.entity";
import { Transaction } from "@domain/entities/transaction.entity";
import {
  BaseCreateOrUpdateUserProps,
  UserRepository,
  UserWithAllPropsParams,
  UserWithoutPassword
} from "@domain/repositories/user.repository";
import { provisionDefaultPaymentMethods } from "@infra/repositories/payment-method/provision-default-payment-methods";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { USER_WITHOUT_PASSWORD_SELECT } from "../common/selects/user/user.selects";

export class TypeOrmUserRepository implements UserRepository {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>
  ) {}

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

  async findPlatformPermissions({
    userId
  }: {
    userId: number;
  }): Promise<string[]> {
    const permissions = await this.userRepository.query<{ code: string }[]>(
      `SELECT DISTINCT permission.code
       FROM user_roles assignment
       JOIN role_permissions grant_link
         ON grant_link.role_id = assignment.role_id
        AND grant_link.scope = assignment.scope
       JOIN permissions permission
         ON permission.id = grant_link.permission_id
        AND permission.scope = grant_link.scope
       WHERE assignment.user_id = $1 AND assignment.scope = 'PLATFORM'
       ORDER BY permission.code`,
      [userId]
    );
    return permissions.map(({ code }) => code);
  }

  async createWithPlatformUserRole({
    firstName,
    lastName,
    email,
    password,
    birthDate
  }: BaseCreateOrUpdateUserProps): Promise<void> {
    await this.userRepository.manager.transaction(async (manager) => {
      const { id } = await manager.save(User, {
        firstName,
        lastName,
        email,
        password,
        birthDate,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const [assignment] = await manager.query<{ role_id: number }[]>(
        `INSERT INTO user_roles (user_id, role_id, scope)
         SELECT $1, id, scope FROM roles WHERE code = $2 AND scope = 'PLATFORM'
         RETURNING role_id`,
        [id, "PLATFORM_USER"]
      );
      if (!assignment) {
        throw new Error("The platform user role is missing from the catalog.");
      }
      await provisionDefaultPaymentMethods({ manager, userId: id });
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
    await this.userRepository.manager.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id },
        select: { id: true },
        lock: { mode: "pessimistic_write" }
      });
      if (!user) return;

      await manager.delete(Transaction, { userId: id });
      await manager.delete(User, id);
    });
  }
}
