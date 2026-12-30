import { Category } from "@domain/entities/category.entity";
import { USER_MOCK, USER_MOCK_2 } from "./user.mock";
import { CreateOrUpdateAllCategoryProps } from "@domain/repositories/category.repository";
export const CREATE_OR_UPDATE_CATEGORY_MOCK: CreateOrUpdateAllCategoryProps = {
  name: "Category",
  description: "Category description",
  color: "#FF0000",
  icon: "test-icon"
};

export const CATEGORIES_MOCK: Category[] = Array.from(
  { length: 10 },
  (_, index) => ({
    id: index + 1,
    name: `Category ${index + 1}`,
    description: `Category ${index + 1} description`,
    color: "#FF0000",
    icon: "test-icon",
    userId: (index + 1) % 2 === 0 ? 2 : 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    subCategories: [],
    transactions: [],
    user: (index + 1) % 2 === 0 ? USER_MOCK_2 : USER_MOCK
  })
);

export const USER_1_CATEGORIES_MOCK: Category[] = CATEGORIES_MOCK.filter(
  (category) => category.user.id === USER_MOCK.id
);

export const USER_2_CATEGORIES_MOCK: Category[] = CATEGORIES_MOCK.filter(
  (category) => category.user.id === USER_MOCK_2.id
);
