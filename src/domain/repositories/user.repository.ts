import {
  RepositoryPaginationParams,
  RepositoryToPaginationReturn
} from "@domain/entities/common/pagination.entity";
import { User } from "../entities/user.entity";

export type BaseCreateOrUpdateUserProps = Pick<
  User,
  "firstName" | "lastName" | "email" | "password" | "birthDate"
>;

export type UserWithoutPassword = Pick<
  User,
  | "id"
  | "firstName"
  | "lastName"
  | "email"
  | "birthDate"
  | "createdAt"
  | "updatedAt"
>;

export type UserWithAllPropsParams =
  | { id: number; email?: string }
  | { id?: number; email: string };

export abstract class UserRepository {
  abstract findAll(
    paginationParams: RepositoryPaginationParams
  ): Promise<RepositoryToPaginationReturn<UserWithoutPassword>>;
  abstract findById(id: number): Promise<UserWithoutPassword | null>;
  abstract findByEmail(email: string): Promise<UserWithoutPassword | null>;
  abstract findUserWithAllProps(
    params: UserWithAllPropsParams
  ): Promise<User | null>;
  abstract create(user: BaseCreateOrUpdateUserProps): Promise<void>;
  abstract update(id: number, user: BaseCreateOrUpdateUserProps): Promise<void>;
  abstract delete(id: number): Promise<void>;
}
