import { User } from "@domain/entities/user.entity";
import {
  BaseCreateOrUpdateUserProps,
  UserWithoutPassword
} from "@domain/repositories/user.repository";

export const CREATE_OR_UPDATE_USER_PARAMS_MOCK: BaseCreateOrUpdateUserProps = {
  firstName: "John",
  lastName: "Doe",
  email: "john.doe@example.com",
  password: "123456",
  birthDate: new Date()
};

const users: User[] = Array.from({ length: 2 }, (_, index) => ({
  id: index + 1,
  firstName: `Test ${index + 1}`,
  lastName: `User ${index + 1}`,
  email: `test${index + 1}@test.com`,
  birthDate: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
  password: "123456",
  transactions: [],
  origins: [],
  categories: []
}));

export const BASE_USER_MOCK: UserWithoutPassword = {
  id: users[0].id,
  firstName: users[0].firstName,
  lastName: users[0].lastName,
  email: users[0].email,
  birthDate: users[0].birthDate,
  createdAt: users[0].createdAt,
  updatedAt: users[0].updatedAt
};

export const USER_MOCK: User = users[0];

export const USER_MOCK_2: User = users[1];
