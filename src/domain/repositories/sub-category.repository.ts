import {
  CommonPaginationParams,
  RepositoryPaginationParams,
  RepositoryToPaginationReturn
} from "@domain/entities/common/pagination.entity";
import {
  SortOrderParam,
  SortParams
} from "@domain/entities/common/sort.entity";
import { SubCategory } from "@domain/entities/sub-category.entity";
import { TransactionType } from "@domain/entities/transaction.entity";

export type BaseSubCategory = Omit<
  SubCategory,
  "category" | "transactions" | "categoryId"
>;

export type CreateOrUpdateAllSubCategoryProps = {
  name: string;
  description?: string | null;
  color: string;
  icon: string;
};

export type SubCategoryOption = Pick<SubCategory, "id" | "name">;

export enum SubCategoriesSortableFieldsEnum {
  name = "name",
  description = "description",
  createdAt = "createdAt",
  updatedAt = "updatedAt"
}

export type SubCategoryFindAllFilters = {
  categoriesIds: number[];
  name?: string;
};
export interface SubCategoriesSearchField {
  search?: string;
  categoriesIds?: number[];
}

export type SubCategoryFindAllToUseCase = CommonPaginationParams &
  SortParams<SubCategoriesSortableFieldsEnum> &
  SubCategoryFindAllFilters;

export type SubCategoryFindAllToRepositoryParams = RepositoryPaginationParams &
  SortParams<SubCategoriesSortableFieldsEnum> &
  SubCategoryFindAllFilters;

export type SubCategoryOptionsToUseCaseParams = CommonPaginationParams &
  SortOrderParam &
  SubCategoriesSearchField;

export type SubCategoriesFindOptionsToRepositoryParams =
  RepositoryPaginationParams & SortOrderParam & SubCategoriesSearchField;

interface RankedSubCategory
  extends Omit<BaseSubCategory, "createdAt" | "updatedAt"> {
  ranking: number;
  type: TransactionType;
  amount: number;
}

export type SubCategoryRanking = RankedSubCategory[];

export abstract class SubCategoryRepository {
  abstract findAll(
    userId: number,
    params: SubCategoryFindAllToRepositoryParams
  ): Promise<RepositoryToPaginationReturn<SubCategory>>;
  abstract options(
    userId: number,
    paginationParams: SubCategoriesFindOptionsToRepositoryParams
  ): Promise<RepositoryToPaginationReturn<SubCategoryOption>>;
  abstract findById(id: number): Promise<SubCategory | null>;
  abstract findByIds(id: number[]): Promise<SubCategory[] | null>;
  abstract create(
    categoryId: number,
    subCategory: CreateOrUpdateAllSubCategoryProps
  ): Promise<void>;
  abstract update(
    id: number,
    categoryId: number,
    subCategory: CreateOrUpdateAllSubCategoryProps
  ): Promise<void>;
  abstract delete(params: {
    subCategoryId: number;
    categoryId: number;
  }): Promise<boolean>;
  abstract getCurrentMonthTopFiveSubCategories(
    userId: number,
    type?: TransactionType
  ): Promise<SubCategoryRanking>;
}
