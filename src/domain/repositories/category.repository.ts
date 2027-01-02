import { Category } from "@domain/entities/category.entity";
import {
  RepositoryPaginationParams,
  RepositoryToPaginationReturn
} from "@domain/entities/common/pagination.entity";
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
  parentId?: number | null;
};

export type CreateCategoryReturn = {
  id: number;
};

export interface CategoriesSearchField {
  search?: string;
}

export type CategoryTreeNode = Pick<
  Category,
  "id" | "name" | "description" | "color" | "icon"
> & {
  parentId: number | null;
  isArchived: boolean;
};

export type CategoryTreePage =
  RepositoryToPaginationReturn<CategoryTreeNode> & {
    ancestors: CategoryTreeNode[];
  };

export type CategoryRemovalBlocker = "archived_children" | "duplicate_name";

export type CategoryRemovalPreview = {
  categoryId: number;
  parentId: number | null;
  children: Pick<Category, "id" | "name">[];
} & (
  | { action: "delete" | "archive" }
  | { action: "blocked"; reason: CategoryRemovalBlocker }
);

export class CategoryTreeError extends Error {
  constructor(
    readonly reason:
      | "owner_not_found"
      | "category_not_found"
      | "parent_not_found"
      | "cycle"
      | "category_in_use"
      | CategoryRemovalBlocker
  ) {
    super(reason);
  }
}

export type CategoryFindAllToRepositoryParams = RepositoryPaginationParams &
  CategoriesSearchField & { userId: number };

interface RankedCategory
  extends Pick<Category, "id" | "name" | "icon" | "color"> {
  ranking: string;
  type: TransactionType;
  amount: string;
}

export type CategoryRanking = RankedCategory[];

export abstract class CategoryRepository {
  abstract findAll(
    params: CategoryFindAllToRepositoryParams
  ): Promise<CategoryTreePage>;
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
  abstract previewRemoval(params: {
    id: number;
    userId: number;
  }): Promise<CategoryRemovalPreview>;
  abstract delete(params: { id: number; userId: number }): Promise<void>;
  abstract deleteByUserId(userId: number): Promise<void>;
  abstract getCurrentMonthTopFiveCategories(
    userId: number,
    type?: TransactionType
  ): Promise<CategoryRanking>;
}
