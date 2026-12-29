import { Category } from "@domain/entities/category.entity";
import {
  RepositoryPaginationParams,
  RepositoryToPaginationReturn,
  CommonPaginationParams
} from "@domain/entities/common/pagination.entity";
import {
  SortParams,
  SortOrderParam
} from "@domain/entities/common/sort.entity";
import { TransactionType } from "@domain/entities/transaction.entity";
import { User } from "@domain/entities/user.entity";

export type BaseCategory = Pick<
  Category,
  "id" | "name" | "description" | "color" | "icon" | "createdAt" | "updatedAt"
>;

export type CreateOrUpdateAllCategoryProps = {
  name: string;
  description?: string | null;
  color: string;
  icon: string;
};

export type CreateCategoryReturn = {
  id: number;
};

export type CategoryOption = Pick<BaseCategory, "id" | "name">;

export enum CategoriesSortableFieldsEnum {
  name = "name",
  description = "description",
  type = "type",
  createdAt = "createdAt",
  updatedAt = "updatedAt"
}

export type CategoryFindAllFilters = {
  name?: string;
};
export interface CategoriesSearchField {
  search?: string;
}

export type CategoryFindAllToUseCase = CommonPaginationParams &
  SortParams<CategoriesSortableFieldsEnum> &
  CategoryFindAllFilters;

export type CategoryFindAllToRepositoryParams = RepositoryPaginationParams &
  SortParams<CategoriesSortableFieldsEnum> &
  CategoryFindAllFilters;

export type CategoryOptionsToUseCaseParams = CommonPaginationParams &
  SortOrderParam &
  CategoriesSearchField;

export type CategoryFindOptionsToRepositoryParams = RepositoryPaginationParams &
  SortOrderParam &
  CategoriesSearchField;

interface RankedCategory extends Omit<BaseCategory, "createdAt" | "updatedAt"> {
  ranking: number;
  type: TransactionType;
  amount: number;
}

export type CategoryRanking = RankedCategory[];

export abstract class CategoryRepository {
  abstract findAll(
    userId: number,
    paginationParams: CategoryFindAllToRepositoryParams
  ): Promise<RepositoryToPaginationReturn<Category>>;
  abstract options(
    userId: number,
    paginationParams: CategoryFindOptionsToRepositoryParams
  ): Promise<RepositoryToPaginationReturn<CategoryOption>>;
  abstract findById(id: number): Promise<Category | null>;
  abstract findByIds(ids: number[]): Promise<Category[] | null>;
  abstract create(
    user: User,
    category: CreateOrUpdateAllCategoryProps
  ): Promise<CreateCategoryReturn | void>;
  abstract update(
    id: number,
    userId: number,
    category: CreateOrUpdateAllCategoryProps
  ): Promise<void>;
  abstract delete(id: number): Promise<void>;
  abstract deleteByUserId(userId: number): Promise<void>;
  abstract getCurrentMonthTopFiveCategories(
    userId: number,
    type?: TransactionType
  ): Promise<CategoryRanking>;
}
