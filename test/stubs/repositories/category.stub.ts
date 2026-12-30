import { Category } from "@domain/entities/category.entity";
import {
  CategoryRepository,
  type CategoryRanking,
  type CategoryTreePage
} from "@domain/repositories/category.repository";

export class CategoryRepositoryStub implements CategoryRepository {
  async create(): Promise<void> {
    return Promise.resolve();
  }

  async findAll(): Promise<CategoryTreePage> {
    return Promise.resolve({ data: [], ancestors: [], total: 0 });
  }

  async findById(): Promise<Category | null> {
    return Promise.resolve(null);
  }

  async findByIds(): Promise<Category[]> {
    return Promise.resolve([]);
  }

  async update(): Promise<void> {
    return Promise.resolve();
  }

  async delete(): Promise<void> {
    return Promise.resolve();
  }

  async deleteByUserId(): Promise<void> {
    return Promise.resolve();
  }

  async getCurrentMonthTopFiveCategories(): Promise<CategoryRanking> {
    return Promise.resolve([]);
  }
}
