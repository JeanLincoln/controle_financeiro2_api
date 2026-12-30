import { Category } from "@domain/entities/category.entity";
import { User } from "@domain/entities/user.entity";
import {
  CreateOrUpdateAllCategoryProps,
  CategoryRepository,
  CategoryFindAllToRepositoryParams,
  CategoryRanking,
  CategoryRemovalPreview,
  CategoryTreeError,
  CategoryTreePage,
  CreateCategoryReturn
} from "@domain/repositories/category.repository";
import { InjectRepository } from "@nestjs/typeorm";
import {
  EntityManager,
  In,
  IsNull,
  QueryFailedError,
  Repository
} from "typeorm";
import { USER_WITHOUT_PASSWORD_SELECT } from "../common/selects/user/user.selects";
import { getLastAndCurrentDates } from "@utils/time/get-last-and-current-dates";
import { TransactionType } from "@domain/entities/transaction.entity";
import {
  CHECK_CATEGORY_PARENT,
  FIND_CATEGORY_REMOVAL,
  FIND_CATEGORY_TREE
} from "./category-tree.queries";

interface CategoryRemovalKey {
  id: number;
  userId: number;
}

interface CategoryRemovalState {
  parentId: number | null;
  children: CategoryRemovalPreview["children"];
  hasTransactions: boolean;
  hasArchivedChildren: boolean;
  hasNameConflict: boolean;
}

export class TypeOrmCategoryRepository implements CategoryRepository {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>
  ) {}

  async findAll({
    userId,
    search = "",
    skip,
    take
  }: CategoryFindAllToRepositoryParams): Promise<CategoryTreePage> {
    const [{ hasCycle, data, ancestors, total }] =
      await this.categoryRepository.query<
        (CategoryTreePage & { hasCycle: boolean })[]
      >(FIND_CATEGORY_TREE, [userId, search, take, skip]);

    if (hasCycle) throw new CategoryTreeError("cycle");

    return { data, ancestors, total };
  }

  async findById(id: number): Promise<Category | null> {
    return this.categoryRepository.findOne({
      where: { id },
      relations: ["user", "subCategories"],
      select: {
        subCategories: true,
        user: USER_WITHOUT_PASSWORD_SELECT
      }
    });
  }

  async findByIds(ids: number[]): Promise<Category[]> {
    return this.categoryRepository.find({
      where: { id: In(ids) },
      relations: ["user", "subCategories"],
      select: {
        user: USER_WITHOUT_PASSWORD_SELECT
      }
    });
  }

  async create(
    user: User,
    {
      name,
      description,
      color,
      icon,
      parentId = null
    }: CreateOrUpdateAllCategoryProps
  ): Promise<CreateCategoryReturn> {
    return this.withOwnerLock({
      userId: user.id,
      run: async (manager) => {
        await this.checkParent({ manager, userId: user.id, parentId });
        const categories = manager.getRepository(Category);
        const category = categories.create({
          name,
          description,
          color,
          icon,
          parentId,
          userId: user.id
        });
        const { id } = await categories.save(category);
        return { id };
      }
    });
  }

  async update(
    id: number,
    userId: number,
    { name, description, color, icon, parentId }: CreateOrUpdateAllCategoryProps
  ): Promise<void> {
    await this.withOwnerLock({
      userId,
      run: async (manager) => {
        await this.checkParent({ manager, userId, parentId, categoryId: id });
        const result = await manager.update(
          Category,
          { id, userId, archivedAt: IsNull() },
          { name, description, color, icon, parentId }
        );
        if (result.affected === 0) {
          throw new CategoryTreeError("category_not_found");
        }
      }
    });
  }

  async previewRemoval(
    params: CategoryRemovalKey
  ): Promise<CategoryRemovalPreview> {
    return this.categoryRepository.manager.transaction(
      "REPEATABLE READ",
      (manager) => this.inspectRemoval({ ...params, manager })
    );
  }

  async delete({ id, userId }: CategoryRemovalKey): Promise<void> {
    await this.withOwnerLock({
      userId,
      run: (manager) => this.removeCategory({ manager, id, userId })
    });
  }

  private async removeCategory({
    manager,
    id,
    userId
  }: CategoryRemovalKey & { manager: EntityManager }): Promise<void> {
    // Serialize with new transaction links, which lock the category with KEY SHARE.
    const category = await manager.findOne(Category, {
      where: { id, userId, archivedAt: IsNull() },
      select: { id: true },
      lock: { mode: "pessimistic_write" }
    });
    if (!category) throw new CategoryTreeError("category_not_found");

    const preview = await this.inspectRemoval({ manager, id, userId });
    if (preview.action === "blocked")
      throw new CategoryTreeError(preview.reason);

    // Release the active name before promoting a child that may share it.
    await manager.update(Category, { id, userId }, { archivedAt: new Date() });
    if (preview.children.length > 0) {
      await manager.update(
        Category,
        { userId, parentId: id },
        { parentId: preview.parentId }
      );
    }
    if (preview.action === "delete")
      await manager.delete(Category, { id, userId });
  }

  private async inspectRemoval({
    manager,
    id,
    userId
  }: CategoryRemovalKey & {
    manager: EntityManager;
  }): Promise<CategoryRemovalPreview> {
    const [state] = await manager.query<CategoryRemovalState[]>(
      FIND_CATEGORY_REMOVAL,
      [id, userId]
    );
    if (!state) throw new CategoryTreeError("category_not_found");

    const { children, parentId } = state;
    const preview = { categoryId: id, parentId, children };
    if (state.hasArchivedChildren) {
      return { ...preview, action: "blocked", reason: "archived_children" };
    }
    if (state.hasNameConflict) {
      return { ...preview, action: "blocked", reason: "duplicate_name" };
    }
    if (children.length > 0) {
      await this.checkParent({ manager, userId, parentId, categoryId: id });
    }

    return { ...preview, action: state.hasTransactions ? "archive" : "delete" };
  }

  async deleteByUserId(userId: number): Promise<void> {
    await this.withOwnerLock({
      userId,
      run: async (manager) => {
        await manager.delete(Category, { userId });
      }
    });
  }

  private async withOwnerLock<T>({
    userId,
    run
  }: {
    userId: number;
    run: (manager: EntityManager) => Promise<T>;
  }): Promise<T> {
    try {
      return await this.categoryRepository.manager.transaction(
        "READ COMMITTED",
        async (manager) => {
          // Use the same account row as account deletion. Keep FK lookups free to take KEY SHARE.
          const owner = await manager.findOne(User, {
            where: { id: userId },
            select: { id: true },
            lock: { mode: "for_no_key_update" }
          });
          if (!owner) throw new CategoryTreeError("owner_not_found");

          return run(manager);
        }
      );
    } catch (error) {
      if (!(error instanceof QueryFailedError)) throw error;

      const { code, constraint, table } = error.driverError as {
        code: string;
        constraint?: string;
        table?: string;
      };
      if (
        code === "23505" &&
        (constraint === "uq_categories_active_root_name" ||
          constraint === "uq_categories_active_sibling_name")
      ) {
        throw new CategoryTreeError("duplicate_name");
      }
      if (
        code === "23503" &&
        (constraint === "fk_categories_parent_owner" ||
          table === "transactions_categories")
      ) {
        throw new CategoryTreeError("category_in_use");
      }
      throw error;
    }
  }

  private async checkParent({
    manager,
    userId,
    parentId,
    categoryId = null
  }: {
    manager: EntityManager;
    userId: number;
    parentId?: number | null;
    categoryId?: number | null;
  }): Promise<void> {
    if (parentId == null) return;

    const [{ parentFound, hasCycle }] = await manager.query<
      { parentFound: boolean; hasCycle: boolean }[]
    >(CHECK_CATEGORY_PARENT, [userId, parentId, categoryId]);

    if (!parentFound) throw new CategoryTreeError("parent_not_found");
    if (hasCycle) throw new CategoryTreeError("cycle");
  }

  async getCurrentMonthTopFiveCategories(
    userId: number,
    type?: TransactionType
  ): Promise<CategoryRanking> {
    const { currentMonthStart, currentMonthEnd } = getLastAndCurrentDates();
    const TOP_FIVE_CATEGORIES = 5;

    const query = await this.categoryRepository
      .createQueryBuilder("category")
      .innerJoin("category.user", "user")
      .innerJoin("category.transactions", "transaction")
      .where("user.id = :userId", { userId })
      .andWhere("transaction.transactionDate >= :start", {
        start: currentMonthStart
      })
      .andWhere("transaction.transactionDate <= :end", {
        end: currentMonthEnd
      });

    if (type) {
      query.andWhere("transaction.type = :type", { type });
    }

    return query
      .groupBy("category.id")
      .addGroupBy("category.name")
      .addGroupBy("category.icon")
      .addGroupBy("category.color")
      .addGroupBy("transaction.type")
      .orderBy("SUM(transaction.amount)", "DESC")
      .limit(TOP_FIVE_CATEGORIES)
      .select([
        "category.id as id",
        "category.name as name",
        "category.icon as icon",
        "category.color as color",
        "transaction.type as type",
        "SUM(transaction.amount) as amount"
      ])
      .addSelect(
        `ROW_NUMBER() OVER (ORDER BY SUM(transaction.amount) DESC)`,
        "ranking"
      )
      .getRawMany();
  }
}
