import type { RepositoryToPaginationReturn } from "@domain/entities/common/pagination.entity";
import type { SubCategory } from "@domain/entities/sub-category.entity";
import { SubCategoryRepository } from "@domain/repositories/sub-category.repository";

export class SubCategoryRepositoryStub implements SubCategoryRepository {
  async create() {
    return Promise.resolve();
  }

  async findAllByCategory() {
    return Promise.resolve([]);
  }

  async options() {
    return Promise.resolve({
      data: [],
      total: 0
    });
  }

  async findById() {
    return Promise.resolve(null);
  }

  async findByIds(): Promise<SubCategory[]> {
    return Promise.resolve([]);
  }

  async update() {
    return Promise.resolve();
  }

  async delete() {
    return true;
  }

  async getCurrentMonthTopFiveSubCategories() {
    return Promise.resolve([]);
  }

  async findAll(): Promise<RepositoryToPaginationReturn<SubCategory>> {
    return Promise.resolve({
      data: [],
      total: 0
    });
  }
}
