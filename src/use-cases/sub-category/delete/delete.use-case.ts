import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";
import { SubCategoryRepository } from "@domain/repositories/sub-category.repository";
import { Injectable, NotFoundException } from "@nestjs/common";

@Injectable()
export class DeleteSubCategoryUseCase {
  constructor(
    private readonly subCategoryRepository: SubCategoryRepository,
    private readonly findSubCategoryByIdUseCase: FindSubCategoryByIdUseCase
  ) {}

  async execute(userId: number, categoryId: number, subCategoryId: number) {
    await this.findSubCategoryByIdUseCase.execute({
      userId,
      categoryId,
      subCategoryId
    });

    const deleted = await this.subCategoryRepository.delete({
      subCategoryId,
      categoryId
    });
    if (!deleted) {
      throw new NotFoundException({
        message: "Some sub-categories were not found, please try again"
      });
    }
  }
}
