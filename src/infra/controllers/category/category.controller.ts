import { strictBodyValidationPipe } from "@infra/config/http-validation";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import { CreateCategoryUseCase } from "@use-cases/category/create/create.use-case";
import { CreateCategoryDto } from "./dto/create.dto";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiExtraModels,
  ApiNotFoundResponse,
  ApiOkResponse,
  getSchemaPath
} from "@nestjs/swagger";
import { AuthenticatedRequest } from "@use-cases/auth/route-auth/route-auth.use-case";
import { AuthGuard } from "@infra/commons/guards/auth/auth.guard";
import { FindAllCategoryUseCase } from "@use-cases/category/find-all/find-all.use-case";
import { UpdateCategoryDto, UpdateCategoryParamDto } from "./dto/update.dto";
import { UpdateCategoryUseCase } from "@use-cases/category/update/update.use-case";
import { DeleteCategoryUseCase } from "@use-cases/category/delete/delete.use-case";
import { DeleteCategoryParamDto } from "./dto/delete.dto";
import { FindCategoryByIdParamDto } from "./dto/find-by-id.dto";
import { CategoryTreeError } from "@domain/repositories/category.repository";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { PreviewCategoryRemovalUseCase } from "@use-cases/category/preview-removal/preview-removal.use-case";
import { CategoryRemovalPreviewDto } from "./dto/preview-removal.dto";
import {
  CategoryTreeNodeDto,
  FindAllCategoriesQueryParamDto
} from "./dto/find-all.dto";

const treeErrors: Record<CategoryTreeError["reason"], [number, string]> = {
  owner_not_found: [HttpStatus.NOT_FOUND, "User not found"],
  category_not_found: [HttpStatus.NOT_FOUND, "Category not found"],
  parent_not_found: [HttpStatus.NOT_FOUND, "Parent category not found"],
  cycle: [
    HttpStatus.CONFLICT,
    "Category hierarchy contains or would create a cycle"
  ],
  duplicate_name: [
    HttpStatus.CONFLICT,
    "An active category with this name already exists at this level"
  ],
  category_in_use: [
    HttpStatus.CONFLICT,
    "Category is referenced by other records"
  ],
  archived_children: [
    HttpStatus.CONFLICT,
    "Moving archived children would change their historical hierarchy"
  ]
};

function throwCategoryHttpError(error: unknown): never {
  if (!(error instanceof CategoryTreeError)) throw error;

  const [status, message] = treeErrors[error.reason];
  throw new HttpException({ message }, status);
}

@ApiCookieAuth()
@ApiExtraModels(CategoryTreeNodeDto)
@UseGuards(AuthGuard)
@Controller("categories")
export class CategoryController {
  constructor(
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase,
    private readonly createCategoryUseCase: CreateCategoryUseCase,
    private readonly findAllCategoryUseCase: FindAllCategoryUseCase,
    private readonly updateCategoryUseCase: UpdateCategoryUseCase,
    private readonly deleteCategoryUseCase: DeleteCategoryUseCase,
    private readonly previewCategoryRemovalUseCase: PreviewCategoryRemovalUseCase
  ) {}

  @Post()
  @ApiBadRequestResponse({ description: "Invalid body fields or values." })
  @ApiNotFoundResponse({ description: "The requested parent is unavailable." })
  @ApiConflictResponse({
    description: "Duplicate name at this level or a cyclic parent branch."
  })
  async create(
    @Req() req: AuthenticatedRequest,
    @Body(strictBodyValidationPipe) body: CreateCategoryDto
  ) {
    return this.createCategoryUseCase
      .execute(req.user, body)
      .catch(throwCategoryHttpError);
  }

  @Get()
  @ApiOkResponse({
    description:
      "Category matches ordered by normalized name and ID, plus ancestors outside the page.",
    schema: {
      type: "object",
      properties: {
        data: {
          type: "array",
          items: { $ref: getSchemaPath(CategoryTreeNodeDto) }
        },
        ancestors: {
          type: "array",
          items: { $ref: getSchemaPath(CategoryTreeNodeDto) }
        },
        pagination: {
          type: "object",
          description: "Pagination metadata for matches only."
        }
      }
    }
  })
  @ApiConflictResponse({
    description: "A branch on this page contains a cycle."
  })
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: FindAllCategoriesQueryParamDto
  ) {
    const { page, limit, search } = query;
    return this.findAllCategoryUseCase
      .execute({ userId: req.user.id, page, limit, search })
      .catch(throwCategoryHttpError);
  }

  @Get(":categoryId")
  async findById(
    @Req() req: AuthenticatedRequest,
    @Param() params: FindCategoryByIdParamDto
  ) {
    return this.findCategoryByIdUseCase.execute({
      userId: req.user.id,
      categoryId: params.categoryId
    });
  }

  @Get(":categoryId/removal-preview")
  @ApiOkResponse({ type: CategoryRemovalPreviewDto })
  @ApiNotFoundResponse({ description: "The category is unavailable." })
  @ApiConflictResponse({
    description: "The category branch cannot be safely traversed."
  })
  async previewRemoval(
    @Req() req: AuthenticatedRequest,
    @Param() params: DeleteCategoryParamDto
  ) {
    return this.previewCategoryRemovalUseCase
      .execute({ categoryId: params.categoryId, userId: req.user.id })
      .catch(throwCategoryHttpError);
  }

  @Put(":categoryId")
  @ApiBadRequestResponse({ description: "Invalid body fields or values." })
  @ApiNotFoundResponse({
    description: "The category or requested parent is unavailable."
  })
  @ApiConflictResponse({
    description: "Duplicate name at this level or a cyclic parent branch."
  })
  async update(
    @Req() req: AuthenticatedRequest,
    @Param() params: UpdateCategoryParamDto,
    @Body(strictBodyValidationPipe) body: UpdateCategoryDto
  ) {
    return this.updateCategoryUseCase
      .execute(req.user.id, params.categoryId, body)
      .catch(throwCategoryHttpError);
  }

  @HttpCode(204)
  @Delete(":categoryId")
  @ApiConflictResponse({
    description: "A dependency or name collision prevents safe removal."
  })
  async delete(
    @Req() req: AuthenticatedRequest,
    @Param() params: DeleteCategoryParamDto
  ) {
    return this.deleteCategoryUseCase
      .execute(req.user.id, params.categoryId)
      .catch(throwCategoryHttpError);
  }
}
