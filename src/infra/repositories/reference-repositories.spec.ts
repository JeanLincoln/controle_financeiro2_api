import { Category } from "@domain/entities/category.entity";
import { Origin } from "@domain/entities/origin.entity";
import { SubCategory } from "@domain/entities/sub-category.entity";
import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import { User } from "@domain/entities/user.entity";
import { SortOrderEnum } from "@domain/entities/common/sort.entity";
import { CategoriesSortableFieldsEnum } from "@domain/repositories/category.repository";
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
import { ObjectLiteral, Repository } from "typeorm";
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

  it("scopes lists to the owner and adds a search condition only when supplied", async () => {
    const { repository, builder, orm } = setup<Category>({ entity: category });
    const sut = new TypeOrmCategoryRepository(repository);
    const params = { ...sort, sortBy: CategoriesSortableFieldsEnum.name };

    await expect(sut.findAll(userId, params)).resolves.toEqual({
      data: [category],
      total: 1
    });
    expect(builder.where).toHaveBeenCalledWith("category.user_id = :userId", {
      userId
    });
    expect(builder.andWhere).not.toHaveBeenCalled();
    await sut.findAll(userId, { ...params, name: "Café" });
    expect(builder.andWhere).toHaveBeenCalledWith(
      expect.stringContaining("unaccent"),
      { name: "%Café%" }
    );
    expect(orm.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: expect.objectContaining({ value: [category.id] }) },
        order: { name: "ASC" }
      })
    );
    await sut.options(userId, sort);
    await expect(
      sut.options(userId, { ...sort, search: "Café" })
    ).resolves.toMatchObject({ total: 1 });
    expect(builder.andWhere).toHaveBeenLastCalledWith(
      expect.stringContaining("unaccent"),
      { search: "%Café%" }
    );
  });

  it("loads and mutates categories by ID and supports owner-scoped deletion", async () => {
    const { repository, orm } = setup<Category>({ entity: category });
    const sut = new TypeOrmCategoryRepository(repository);
    await expect(sut.findById(category.id)).resolves.toBe(category);
    await expect(sut.findByIds([category.id])).resolves.toEqual([category]);

    const data = CREATE_OR_UPDATE_CATEGORY_MOCK;
    const input = { ...data, id: 99, transactions: [] };
    await expect(sut.create(USER_MOCK, input)).resolves.toEqual({
      id: category.id
    });
    expect(orm.create).toHaveBeenCalledWith({
      ...data,
      user: USER_MOCK,
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date)
    });
    expect(orm.save).toHaveBeenCalledWith(category);
    await sut.update(category.id, userId, input);
    expect(orm.update).toHaveBeenCalledWith(category.id, {
      ...data,
      user: { id: userId },
      updatedAt: expect.any(Date)
    });
    await sut.delete(category.id);
    await sut.deleteByUserId(userId);
    expect(orm.delete.mock.calls).toEqual([
      [category.id],
      [{ user: { id: userId } }]
    ]);
  });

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
