import { Category } from "@domain/entities/category.entity";
import { Origin } from "@domain/entities/origin.entity";
import { SubCategory } from "@domain/entities/sub-category.entity";
import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import { User } from "@domain/entities/user.entity";
import { SortOrderEnum } from "@domain/entities/common/sort.entity";
import { OriginsSortableFieldsEnum } from "@domain/repositories/origin.repository";
import { SubCategoriesSortableFieldsEnum } from "@domain/repositories/sub-category.repository";
import {
  CREATE_OR_UPDATE_CATEGORY_MOCK,
  USER_1_CATEGORIES_MOCK
} from "@test/mocks/category.mock";
import {
  CREATE_OR_UPDATE_ORIGIN_MOCK,
  ORIGIN_MOCK
} from "@test/mocks/origin.mock";
import {
  CREATE_SUB_CATEGORY_MOCK,
  SUB_CATEGORY_MOCK_1
} from "@test/mocks/sub-category.mock";
import {
  CREATE_OR_UPDATE_USER_PARAMS_MOCK,
  USER_MOCK
} from "@test/mocks/user.mock";
import { IsNull, ObjectLiteral, QueryFailedError, Repository } from "typeorm";
import { TypeOrmCategoryRepository } from "./category/category.repository";
import { TypeOrmOriginRepository } from "./origin/origin.repository";
import { TypeOrmSubCategoryRepository } from "./sub-category/sub-category.repository";
import { TypeOrmUserRepository } from "./user/user.repository";

const { id: userId } = USER_MOCK;
const sort = { sortOrder: SortOrderEnum.ASC, skip: 0, take: 10 };

function setup<Entity extends ObjectLiteral>({ entity }: { entity: Entity }) {
  const builder = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    addGroupBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getExists: jest.fn().mockResolvedValue(true),
    getManyAndCount: jest.fn().mockResolvedValue([[entity], 1]),
    getRawMany: jest.fn().mockResolvedValue([{ ranking: 1, amount: "20.00" }])
  };
  const orm = {
    createQueryBuilder: jest.fn().mockReturnValue(builder),
    create: jest.fn().mockReturnValue(entity),
    find: jest.fn().mockResolvedValue([entity]),
    findOne: jest.fn().mockResolvedValue(entity),
    findAndCount: jest.fn().mockResolvedValue([[entity], 1]),
    save: jest.fn().mockResolvedValue(entity),
    update: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue({ affected: 0 })
  };

  return { builder, orm, repository: orm as unknown as Repository<Entity> };
}

describe("TypeOrmCategoryRepository", () => {
  const category = USER_1_CATEGORIES_MOCK[0];
  const removal = {
    parentId: null,
    children: [],
    hasTransactions: false,
    hasNameConflict: false,
    hasArchivedChildren: false
  };

  function setupCategoryRepository() {
    const { repository, orm } = setup<Category>({ entity: category });
    const manager = {
      findOne: jest.fn().mockResolvedValue({ id: userId }),
      getRepository: jest.fn().mockReturnValue(orm),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      query: jest
        .fn()
        .mockResolvedValue([{ parentFound: true, hasCycle: false }])
    };
    const transaction = jest.fn(
      (
        _isolation: string,
        run: (connection: typeof manager) => Promise<unknown>
      ) => run(manager)
    );
    const query = jest.fn().mockResolvedValue([
      {
        data: [],
        ancestors: [],
        total: 0,
        hasCycle: false
      }
    ]);
    Object.assign(repository, { manager: { transaction }, query });
    return {
      sut: new TypeOrmCategoryRepository(repository),
      orm,
      manager,
      transaction,
      query
    };
  }

  it("loads and mutates categories by ID and supports owner-scoped deletion", async () => {
    const { sut, orm, manager, transaction } = setupCategoryRepository();
    await expect(sut.findById(category.id)).resolves.toBe(category);
    await expect(sut.findByIds([category.id])).resolves.toEqual([category]);

    const data = CREATE_OR_UPDATE_CATEGORY_MOCK;
    const input = { ...data, id: 99, transactions: [] };
    await expect(sut.create(USER_MOCK, input)).resolves.toEqual({
      id: category.id
    });
    expect(orm.create).toHaveBeenCalledWith({
      ...data,
      userId,
      parentId: null
    });
    expect(orm.save).toHaveBeenCalledWith(category);
    expect(transaction).toHaveBeenCalledWith(
      "READ COMMITTED",
      expect.any(Function)
    );
    expect(manager.findOne).toHaveBeenCalledWith(User, {
      where: { id: userId },
      select: { id: true },
      lock: { mode: "for_no_key_update" }
    });
    await sut.update(category.id, userId, input);
    expect(manager.update).toHaveBeenCalledWith(
      Category,
      { id: category.id, userId, archivedAt: IsNull() },
      { ...data, parentId: undefined }
    );
    manager.query.mockResolvedValueOnce([removal]);
    await sut.delete({ id: category.id, userId });
    await sut.deleteByUserId(userId);
    expect(manager.delete.mock.calls).toEqual([
      [Category, { id: category.id, userId }],
      [Category, { userId }]
    ]);
  });

  it("returns the requested tree page and reports a stored cycle", async () => {
    const { sut, query } = setupCategoryRepository();
    const params = { userId, skip: 5, take: 5 };
    await expect(sut.findAll(params)).resolves.toEqual({
      data: [],
      ancestors: [],
      total: 0
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("WITH RECURSIVE"),
      [userId, "", 5, 5]
    );

    query.mockResolvedValueOnce([{ hasCycle: true }]);
    await expect(
      sut.findAll({ ...params, search: "cafe" })
    ).rejects.toMatchObject({ reason: "cycle" });
  });

  it("validates the parent on the locked connection before changing a category", async () => {
    const { sut, manager, orm } = setupCategoryRepository();
    const input = { ...CREATE_OR_UPDATE_CATEGORY_MOCK, parentId: 42 };
    manager.query
      .mockResolvedValueOnce([{ parentFound: false, hasCycle: false }])
      .mockResolvedValueOnce([{ parentFound: true, hasCycle: true }]);

    await expect(sut.create(USER_MOCK, input)).rejects.toMatchObject({
      reason: "parent_not_found"
    });
    await expect(sut.update(category.id, userId, input)).rejects.toMatchObject({
      reason: "cycle"
    });
    expect(manager.query).toHaveBeenNthCalledWith(1, expect.any(String), [
      userId,
      42,
      null
    ]);
    expect(manager.query).toHaveBeenNthCalledWith(2, expect.any(String), [
      userId,
      42,
      category.id
    ]);
    expect(orm.save).not.toHaveBeenCalled();
    expect(manager.update).not.toHaveBeenCalled();
  });

  it("rejects a missing owner and detects categories that disappear before a write", async () => {
    const { sut, manager } = setupCategoryRepository();
    manager.findOne.mockResolvedValueOnce(null);
    await expect(
      sut.create(USER_MOCK, CREATE_OR_UPDATE_CATEGORY_MOCK)
    ).rejects.toMatchObject({
      reason: "owner_not_found"
    });
    manager.update.mockResolvedValueOnce({ affected: 0 });
    await expect(
      sut.update(category.id, userId, CREATE_OR_UPDATE_CATEGORY_MOCK)
    ).rejects.toMatchObject({
      reason: "category_not_found"
    });
    manager.findOne
      .mockResolvedValueOnce({ id: userId })
      .mockResolvedValueOnce(null);
    await expect(sut.delete({ id: category.id, userId })).rejects.toMatchObject(
      {
        reason: "category_not_found"
      }
    );
  });

  it("previews the removal without writes and exposes missing or blocked categories", async () => {
    const { sut, manager, transaction } = setupCategoryRepository();
    const params = { id: category.id, userId };
    manager.query.mockResolvedValueOnce([removal]).mockResolvedValueOnce([]);

    await expect(sut.previewRemoval(params)).resolves.toEqual({
      categoryId: params.id,
      parentId: null,
      children: [],
      action: "delete"
    });
    expect(transaction).toHaveBeenCalledWith(
      "REPEATABLE READ",
      expect.any(Function)
    );
    await expect(sut.previewRemoval(params)).rejects.toMatchObject({
      reason: "category_not_found"
    });
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.delete).not.toHaveBeenCalled();
  });

  it.each([
    [{ hasArchivedChildren: true }, "archived_children"],
    [{ hasNameConflict: true }, "duplicate_name"]
  ])(
    "leaves the tree unchanged when removal is blocked by %p",
    async (block, reason) => {
      const { sut, manager } = setupCategoryRepository();
      const params = { id: category.id, userId };
      manager.query.mockResolvedValue([{ ...removal, ...block }]);
      await expect(sut.previewRemoval(params)).resolves.toMatchObject({
        action: "blocked",
        reason
      });
      await expect(sut.delete(params)).rejects.toMatchObject({ reason });
      expect(manager.update).not.toHaveBeenCalled();
      expect(manager.delete).not.toHaveBeenCalled();
    }
  );

  it("archives a linked category before promoting its immediate children", async () => {
    const { sut, manager } = setupCategoryRepository();
    const params = { id: category.id, userId };
    manager.query.mockResolvedValueOnce([
      {
        ...removal,
        parentId: 42,
        children: [{ id: 43, name: "Elétrica" }],
        hasTransactions: true
      }
    ]);
    await sut.delete(params);
    expect(manager.findOne).toHaveBeenLastCalledWith(Category, {
      where: { ...params, archivedAt: IsNull() },
      select: { id: true },
      lock: { mode: "pessimistic_write" }
    });
    expect(manager.update.mock.calls).toEqual([
      [Category, params, { archivedAt: expect.any(Date) }],
      [Category, { userId, parentId: params.id }, { parentId: 42 }]
    ]);
    expect(manager.delete).not.toHaveBeenCalled();
  });

  it.each([
    [
      { code: "23505", constraint: "uq_categories_active_root_name" },
      "duplicate_name"
    ],
    [
      { code: "23505", constraint: "uq_categories_active_sibling_name" },
      "duplicate_name"
    ],
    [
      { code: "23503", constraint: "fk_categories_parent_owner" },
      "category_in_use"
    ],
    [{ code: "23503", table: "transactions_categories" }, "category_in_use"]
  ])("translates a known integrity error %p", async (driverFields, reason) => {
    const { sut, manager } = setupCategoryRepository();
    manager.update.mockRejectedValueOnce(
      new QueryFailedError(
        "UPDATE categories",
        [],
        Object.assign(new Error("integrity"), driverFields)
      )
    );
    await expect(
      sut.update(category.id, userId, CREATE_OR_UPDATE_CATEGORY_MOCK)
    ).rejects.toMatchObject({ reason });
  });

  it.each(["23505", "23503"])(
    "propagates unrelated database error %s",
    async (code) => {
      const { sut, manager } = setupCategoryRepository();
      const error = new QueryFailedError(
        "UPDATE categories",
        [],
        Object.assign(new Error("database error"), { code })
      );
      manager.update.mockRejectedValueOnce(error);
      await expect(
        sut.update(category.id, userId, CREATE_OR_UPDATE_CATEGORY_MOCK)
      ).rejects.toBe(error);
    }
  );

  it("ranks up to five categories and applies a requested transaction type", async () => {
    const { repository, builder } = setup<Category>({ entity: category });
    const sut = new TypeOrmCategoryRepository(repository);
    await sut.getCurrentMonthTopFiveCategories(userId);
    expect(builder.andWhere).toHaveBeenCalledTimes(2);
    await expect(
      sut.getCurrentMonthTopFiveCategories(userId, TransactionType.INCOME)
    ).resolves.toEqual([{ ranking: 1, amount: "20.00" }]);
    expect(builder.andWhere).toHaveBeenLastCalledWith(
      "transaction.type = :type",
      { type: TransactionType.INCOME }
    );
    expect(builder.limit).toHaveBeenCalledWith(5);
  });
});

describe("TypeOrmOriginRepository", () => {
  it("finds origins with owner, search and pagination constraints", async () => {
    const { repository, builder } = setup<Origin>({ entity: ORIGIN_MOCK });
    const sut = new TypeOrmOriginRepository(repository);
    const params = { ...sort, sortBy: OriginsSortableFieldsEnum.name };

    await expect(sut.findAll(userId, params)).resolves.toEqual({
      data: [ORIGIN_MOCK],
      total: 1
    });
    expect(builder.where).toHaveBeenCalledWith("origin.user_id = :userId", {
      userId
    });
    expect(builder.andWhere).not.toHaveBeenCalled();
    await sut.findAll(userId, { ...params, name: "Cartão" });
    expect(builder.andWhere).toHaveBeenCalledWith(
      expect.stringContaining("unaccent"),
      { name: "%Cartão%" }
    );
    await sut.options(userId, sort);
    await expect(
      sut.options(userId, { ...sort, search: "Cartão" })
    ).resolves.toMatchObject({ total: 1 });
    expect(builder.andWhere).toHaveBeenLastCalledWith(
      expect.stringContaining("unaccent"),
      { search: "%Cartão%" }
    );
  });

  it("reads, checks transactions on, creates, updates and deletes an origin", async () => {
    const { repository, orm, builder } = setup<Origin>({ entity: ORIGIN_MOCK });
    const sut = new TypeOrmOriginRepository(repository);
    const { id } = ORIGIN_MOCK;
    await expect(sut.findById(id)).resolves.toBe(ORIGIN_MOCK);
    await expect(sut.hasTransactions(id)).resolves.toBe(true);
    expect(builder.innerJoin).toHaveBeenCalledWith(
      "origin.transactions",
      "transaction"
    );

    const data = CREATE_OR_UPDATE_ORIGIN_MOCK;
    const input = { ...data, id: 99, transactions: [] };
    await sut.create(userId, input);
    expect(orm.create).toHaveBeenCalledWith({
      ...data,
      user: { id: userId },
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date)
    });
    expect(orm.save).toHaveBeenCalledWith(ORIGIN_MOCK);
    await sut.update(id, userId, input);
    expect(orm.update).toHaveBeenCalledWith(id, {
      ...data,
      user: { id: userId },
      updatedAt: expect.any(Date)
    });
    await sut.delete(id);
    expect(orm.delete).toHaveBeenCalledWith(id);
  });

  it("ranks origins with an optional transaction type", async () => {
    const { repository, builder } = setup<Origin>({ entity: ORIGIN_MOCK });
    const sut = new TypeOrmOriginRepository(repository);
    await sut.getCurrentMonthTopFiveOrigins(userId);
    expect(builder.andWhere).toHaveBeenCalledTimes(2);
    await expect(
      sut.getCurrentMonthTopFiveOrigins(userId, TransactionType.EXPENSE)
    ).resolves.toEqual([{ ranking: 1, amount: "20.00" }]);
    expect(builder.andWhere).toHaveBeenLastCalledWith(
      "transaction.type = :type",
      { type: TransactionType.EXPENSE }
    );
    expect(builder.limit).toHaveBeenCalledWith(5);
  });
});

describe("TypeOrmSubCategoryRepository", () => {
  const categoryId = USER_1_CATEGORIES_MOCK[0].id;
  const subCategory = SUB_CATEGORY_MOCK_1;

  it("applies category and search filters to an owner-scoped list", async () => {
    const { repository, builder } = setup<SubCategory>({ entity: subCategory });
    const sut = new TypeOrmSubCategoryRepository(repository);
    const params = {
      ...sort,
      sortBy: SubCategoriesSortableFieldsEnum.name,
      categoriesIds: [categoryId]
    };

    await expect(sut.findAll(userId, params)).resolves.toEqual({
      data: [subCategory],
      total: 1
    });
    expect(builder.where).toHaveBeenCalledWith("category.user_id = :userId", {
      userId
    });
    expect(builder.andWhere).toHaveBeenCalledWith(
      expect.stringContaining("categoryId IN"),
      { categoriesIds: [categoryId] }
    );
    await sut.findAll(userId, { ...params, name: "Almoço" });
    expect(builder.andWhere).toHaveBeenLastCalledWith(
      expect.stringContaining("unaccent"),
      { name: "%Almoço%" }
    );
  });

  it("allows options with absent, empty or populated category filters", async () => {
    const { repository, builder } = setup<SubCategory>({ entity: subCategory });
    const sut = new TypeOrmSubCategoryRepository(repository);

    await sut.options(userId, sort);
    await sut.options(userId, { ...sort, categoriesIds: [] });
    expect(builder.andWhere).not.toHaveBeenCalled();
    await expect(
      sut.options(userId, {
        ...sort,
        search: "Almoço",
        categoriesIds: [categoryId]
      })
    ).resolves.toMatchObject({ total: 1 });
    expect(builder.andWhere).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("unaccent"),
      { search: "%Almoço%" }
    );
    expect(builder.andWhere).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("categoryId IN"),
      { categoriesIds: [categoryId] }
    );
  });

  it("loads and mutates subcategories by ID", async () => {
    const { repository, orm } = setup<SubCategory>({ entity: subCategory });
    const sut = new TypeOrmSubCategoryRepository(repository);
    const { id } = subCategory;
    await expect(sut.findById(id)).resolves.toBe(subCategory);
    await expect(sut.findByIds([id])).resolves.toEqual([subCategory]);
    const data = CREATE_SUB_CATEGORY_MOCK;
    const input = { ...data, id: 99, transactions: [] };
    await sut.create(categoryId, input);
    expect(orm.create).toHaveBeenCalledWith({
      ...data,
      category: { id: categoryId },
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date)
    });
    expect(orm.save).toHaveBeenCalledWith(subCategory);
    await sut.update(id, categoryId, input);
    expect(orm.update).toHaveBeenCalledWith(id, {
      ...data,
      category: { id: categoryId },
      updatedAt: expect.any(Date)
    });
    orm.delete.mockResolvedValueOnce({ affected: 1 });
    await expect(
      sut.delete({ subCategoryId: id, categoryId: subCategory.categoryId })
    ).resolves.toBe(true);
    expect(orm.delete).toHaveBeenCalledWith({
      id,
      category: { id: subCategory.categoryId }
    });
  });

  it("ranks subcategories with an optional transaction type", async () => {
    const { repository, builder } = setup<SubCategory>({ entity: subCategory });
    const sut = new TypeOrmSubCategoryRepository(repository);
    await sut.getCurrentMonthTopFiveSubCategories(userId);
    expect(builder.andWhere).toHaveBeenCalledTimes(2);
    await expect(
      sut.getCurrentMonthTopFiveSubCategories(userId, TransactionType.EXPENSE)
    ).resolves.toEqual([{ ranking: 1, amount: "20.00" }]);
    expect(builder.andWhere).toHaveBeenLastCalledWith(
      "transaction.type = :type",
      { type: TransactionType.EXPENSE }
    );
    expect(builder.limit).toHaveBeenCalledWith(5);
  });
});

describe("TypeOrmUserRepository", () => {
  it("selects public user fields and only loads account credentials for a lookup with a filter", async () => {
    const { repository, orm } = setup<User>({ entity: USER_MOCK });
    const sut = new TypeOrmUserRepository(repository);
    await expect(sut.findById(userId)).resolves.toBe(USER_MOCK);
    await expect(sut.findByEmail(USER_MOCK.email)).resolves.toBe(USER_MOCK);
    await expect(sut.findUserWithAllProps({ email: "" })).resolves.toBeNull();
    expect(orm.findOne).toHaveBeenCalledTimes(2);
    const profileFields = {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      birthDate: true,
      createdAt: true,
      updatedAt: true
    };
    expect(orm.findOne).toHaveBeenNthCalledWith(1, {
      where: { id: userId },
      select: profileFields
    });
    expect(orm.findOne).toHaveBeenNthCalledWith(2, {
      where: { email: USER_MOCK.email },
      select: profileFields
    });

    await expect(sut.findUserWithAllProps({ id: userId })).resolves.toBe(
      USER_MOCK
    );
    expect(orm.findOne).toHaveBeenLastCalledWith({
      where: { id: userId, email: undefined }
    });
    await expect(
      sut.findUserWithAllProps({ email: USER_MOCK.email })
    ).resolves.toBe(USER_MOCK);
    expect(orm.findOne).toHaveBeenLastCalledWith({
      where: { id: undefined, email: USER_MOCK.email }
    });
  });

  it("creates the user, platform role and default payment methods in the same transaction", async () => {
    const { repository, orm } = setup<User>({ entity: USER_MOCK });
    const manager = {
      save: jest.fn().mockResolvedValue(USER_MOCK),
      query: jest.fn().mockResolvedValue([{ role_id: 2 }])
    };
    const transaction = jest.fn(async (run) => run(manager));
    Object.assign(repository, { manager: { transaction } });
    const sut = new TypeOrmUserRepository(repository);
    const data = CREATE_OR_UPDATE_USER_PARAMS_MOCK;
    const input = { ...data, id: userId + 1, roles: ["PLATFORM_ADMIN"] };
    await sut.createWithPlatformUserRole(input);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(manager.save).toHaveBeenCalledWith(User, {
      ...data,
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date)
    });
    expect(manager.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("INSERT INTO user_roles"),
      [userId, "PLATFORM_USER"]
    );
    expect(manager.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("ON CONFLICT (user_id, default_code) DO NOTHING"),
      [userId]
    );
    expect(orm.save).not.toHaveBeenCalled();

    manager.query.mockResolvedValueOnce([]);
    await expect(sut.createWithPlatformUserRole(input)).rejects.toThrow(
      "The platform user role is missing from the catalog."
    );
  });

  it("applies user updates by ID", async () => {
    const { repository, orm } = setup<User>({ entity: USER_MOCK });
    const sut = new TypeOrmUserRepository(repository);
    const data = CREATE_OR_UPDATE_USER_PARAMS_MOCK;
    const input = { ...data, id: userId + 1, roles: ["PLATFORM_ADMIN"] };
    await sut.update(userId, input);
    expect(orm.update).toHaveBeenCalledWith(userId, {
      ...data,
      updatedAt: expect.any(Date)
    });
  });

  it("locks the account and deletes its transactions before deleting the user", async () => {
    const { repository } = setup<User>({ entity: USER_MOCK });
    const manager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce(USER_MOCK)
        .mockResolvedValueOnce(null),
      delete: jest.fn()
    };
    const transaction = jest.fn(async (run) => run(manager));
    Object.assign(repository, { manager: { transaction } });
    const sut = new TypeOrmUserRepository(repository);

    await sut.delete(userId);
    expect(manager.findOne).toHaveBeenCalledWith(User, {
      where: { id: userId },
      select: { id: true },
      lock: { mode: "pessimistic_write" }
    });
    expect(manager.delete).toHaveBeenNthCalledWith(1, Transaction, { userId });
    expect(manager.delete).toHaveBeenNthCalledWith(2, User, userId);

    await sut.delete(userId);
    expect(manager.delete).toHaveBeenCalledTimes(2);
  });

  it("reads effective platform permission codes for the requested user", async () => {
    const { repository } = setup<User>({ entity: USER_MOCK });
    const code = "platform.profile.read_own";
    const query = jest.fn().mockResolvedValue([{ code }]);
    Object.assign(repository, { query });
    const sut = new TypeOrmUserRepository(repository);

    await expect(sut.findPlatformPermissions({ userId })).resolves.toEqual([
      code
    ]);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("assignment.scope = 'PLATFORM'"),
      [userId]
    );
  });
});
