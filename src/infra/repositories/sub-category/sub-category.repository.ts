import { RepositoryToPaginationReturn } from "@domain/entities/common/pagination.entity";
import { SubCategory } from "@domain/entities/sub-category.entity";
import {
  CreateOrUpdateAllSubCategoryProps,
  SubCategoriesFindOptionsToRepositoryParams,
  SubCategoryFindAllToRepositoryParams,
  SubCategoryOption,
  SubCategoryRepository
} from "@domain/repositories/sub-category.repository";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { USER_WITHOUT_PASSWORD_SELECT } from "../common/selects/user/user.selects";

export class TypeOrmSubCategoryRepository implements SubCategoryRepository {
  constructor(
    @InjectRepository(SubCategory)
    private readonly subCategoryRepository: Repository<SubCategory>
  ) {}

  async create(
    categoryId: number,
    { name, description, color, icon }: CreateOrUpdateAllSubCategoryProps
  ): Promise<void> {
    const subCategoryInstance = this.subCategoryRepository.create({
      name,
      description,
      color,
      icon,
      category: { id: categoryId },
      createdAt: new Date(),
      updatedAt: new Date()
    });
    await this.subCategoryRepository.save(subCategoryInstance);
  }

  async findAll(
    userId: number,
    {
      categoriesIds,
      name,
      skip,
      take,
      sortBy,
      sortOrder
    }: SubCategoryFindAllToRepositoryParams
  ): Promise<RepositoryToPaginationReturn<SubCategory>> {
    const queryBuilder = this.subCategoryRepository
      .createQueryBuilder("subCategory")
      .innerJoin("subCategory.category", "category")
      .where("category.user_id = :userId", { userId })
      .andWhere("subCategory.categoryId IN (:...categoriesIds)", {
        categoriesIds
      });

    if (name) {
      queryBuilder.andWhere(
        "(unaccent(lower(subCategory.name)) ILIKE unaccent(lower(:name)) OR unaccent(lower(subCategory.description)) ILIKE unaccent(lower(:name)))",
        { name: `%${name}%` }
      );
    }

    const [subCategories, total] = await queryBuilder
      .skip(skip)
      .take(take)
      .orderBy(`subCategory.${sortBy}`, sortOrder)
      .getManyAndCount();

    return {
      data: subCategories,
      total
    };
  }

  async options(
    userId: number,
    {
      skip,
      take,
      sortOrder,
      search,
      categoriesIds
    }: SubCategoriesFindOptionsToRepositoryParams
  ): Promise<RepositoryToPaginationReturn<SubCategoryOption>> {
    const queryBuilder = this.subCategoryRepository
      .createQueryBuilder("subCategory")
      .innerJoin("subCategory.category", "category")
      .select(["subCategory.id", "subCategory.name"])
      .where("category.user_id = :userId", { userId });

    if (search) {
      queryBuilder.andWhere(
        "unaccent(lower(subCategory.name)) ILIKE unaccent(lower(:search))",
        { search: `%${search}%` }
      );
    }

    if (categoriesIds && categoriesIds.length > 0) {
      queryBuilder.andWhere("subCategory.categoryId IN (:...categoriesIds)", {
        categoriesIds
      });
    }

    const [subCategories, total] = await queryBuilder
      .skip(skip)
      .take(take)
      .orderBy("subCategory.name", sortOrder)
      .getManyAndCount();

    return {
      data: subCategories,
      total
    };
  }

  async findById(id: number): Promise<SubCategory | null> {
    return await this.subCategoryRepository.findOne({
      where: { id },
      relations: ["category.user"],
      select: {
        category: {
          user: USER_WITHOUT_PASSWORD_SELECT
        }
      }
    });
  }

  async findByIds(ids: number[]): Promise<SubCategory[] | null> {
    return await this.subCategoryRepository.find({
      where: { id: In(ids) },
      relations: ["category.user"],
      select: {
        category: {
          id: true,
          color: true,
          name: true,
          createdAt: true,
          updatedAt: true,
          description: true,
          icon: true,
          user: USER_WITHOUT_PASSWORD_SELECT
        }
      }
    });
  }

  async update(
    id: number,
    categoryId: number,
    { name, description, color, icon }: CreateOrUpdateAllSubCategoryProps
  ): Promise<void> {
    await this.subCategoryRepository.update(id, {
      name,
      description,
      color,
      icon,
      category: { id: categoryId },
      updatedAt: new Date()
    });
  }

  async delete({
    subCategoryId,
    categoryId
  }: {
    subCategoryId: number;
    categoryId: number;
  }): Promise<boolean> {
    const result = await this.subCategoryRepository.delete({
      id: subCategoryId,
      category: { id: categoryId }
    });
    return result.affected === 1;
  }
}
