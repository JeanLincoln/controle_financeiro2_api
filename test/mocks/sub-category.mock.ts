import {
  CreateOrUpdateAllSubCategoryProps,
  SubCategoryOption
} from "@domain/repositories/sub-category.repository";
import { SubCategory } from "@domain/entities/sub-category.entity";
import { USER_MOCK, USER_MOCK_2 } from "./user.mock";
import {
  USER_1_CATEGORIES_MOCK,
  USER_2_CATEGORIES_MOCK
} from "./category.mock";
import {
  PaginatedResult,
  PaginationMeta
} from "@domain/entities/common/pagination.entity";
import {
  OPTIONS_PAGINATION_AND_SORT_PARAMS_MOCK,
  OPTIONS_PAGINATION_TO_REPOSITORY_PARAMS_MOCK
} from "./pagination.mock";

export const CREATE_SUB_CATEGORY_MOCK: CreateOrUpdateAllSubCategoryProps = {
  name: "Sub Category",
  description: "Sub Category Description",
  color: "#000000",
  icon: "🍎"
};

export const SUB_CATEGORIES_MOCK: SubCategory[] = Array.from(
  { length: 10 },
  (_, index) => ({
    id: index + 1,
    name: `Sub Category ${index + 1}`,
    description: `Sub Category ${index + 1} Description`,
    categoryId: (index + 1) % 2 === 0 ? 1 : 2,
    createdAt: new Date(),
    updatedAt: new Date(),
    color: "#000000",
    icon: "🍎",
    transactions: [],
    category:
      (index + 1) % 2 === 0
        ? USER_1_CATEGORIES_MOCK[0]
        : USER_2_CATEGORIES_MOCK[0]
  })
);

export const SUB_CATEGORIES_OPTIONS_MOCK: SubCategoryOption[] = Array.from(
  { length: 5 },
  (_, index) => ({
    id: index + 1,
    name: `Sub Category ${index + 1}`
  })
);

const SUB_CATEGORY_PAGINATION_META_MOCK: PaginationMeta = {
  page: 1,
  limit: 10,
  total: 5,
  totalPages: 1,
  hasNext: false,
  hasPrevious: false,
  firstPage: 1,
  lastPage: 1,
  from: 1,
  to: 5
};

export const SUB_CATEGORY_MOCK_1: SubCategory = SUB_CATEGORIES_MOCK[0];
export const SUB_CATEGORY_MOCK_2: SubCategory = SUB_CATEGORIES_MOCK[1];

export const USER_1_SUB_CATEGORIES_MOCK: SubCategory[] =
  SUB_CATEGORIES_MOCK.filter(
    (subCategory) => subCategory.category.user.id === USER_MOCK.id
  );

export const USER_2_SUB_CATEGORIES_MOCK: SubCategory[] =
  SUB_CATEGORIES_MOCK.filter(
    (subCategory) => subCategory.category.user.id === USER_MOCK_2.id
  );

export const PAGINATED_SUB_CATEGORIES_OPTIONS_MOCK: PaginatedResult<SubCategoryOption> =
  {
    data: SUB_CATEGORIES_OPTIONS_MOCK,
    pagination: SUB_CATEGORY_PAGINATION_META_MOCK
  };

export const SUB_CATEGORIES_OPTIONS_PARAMS_MOCK = {
  ...OPTIONS_PAGINATION_AND_SORT_PARAMS_MOCK,
  search: "",
  categoriesIds: USER_1_CATEGORIES_MOCK.map((category) => category.id)
};

export const SUB_CATEGORIES_OPTIONS_TO_REPOSITORY_PARAMS_MOCK = {
  ...OPTIONS_PAGINATION_TO_REPOSITORY_PARAMS_MOCK,
  search: "",
  categoriesIds: USER_1_CATEGORIES_MOCK.map((category) => category.id)
};
