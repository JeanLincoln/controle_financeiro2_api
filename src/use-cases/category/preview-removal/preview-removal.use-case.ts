import {
  CategoryRemovalPreview,
  CategoryRepository
} from "@domain/repositories/category.repository";
import { Injectable } from "@nestjs/common";

@Injectable()
export class PreviewCategoryRemovalUseCase {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  async execute({
    categoryId,
    userId
  }: {
    categoryId: number;
    userId: number;
  }): Promise<CategoryRemovalPreview> {
    return this.categoryRepository.previewRemoval({ id: categoryId, userId });
  }
}
