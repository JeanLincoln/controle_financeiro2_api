import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { CreateCategoryUseCase } from "@use-cases/category/create/create.use-case";
import { CategoryController } from "@infra/controllers/category/category.controller";
import { AuthModule } from "../auth/auth.module";
import { FindAllCategoryUseCase } from "@use-cases/category/find-all/find-all.use-case";
import { UpdateCategoryUseCase } from "@use-cases/category/update/update.use-case";
import { UserModule } from "../user/user.module";
import { DeleteCategoryUseCase } from "@use-cases/category/delete/delete.use-case";
import { PaginationModule } from "../pagination/pagination.module";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { PreviewCategoryRemovalUseCase } from "@use-cases/category/preview-removal/preview-removal.use-case";

@Module({
  imports: [DatabaseModule, AuthModule, UserModule, PaginationModule],
  controllers: [CategoryController],
  providers: [
    CreateCategoryUseCase,
    FindAllCategoryUseCase,
    UpdateCategoryUseCase,
    DeleteCategoryUseCase,
    FindCategoryByIdUseCase,
    PreviewCategoryRemovalUseCase
  ],
  exports: [FindCategoryByIdUseCase]
})
export class CategoryModule {}
