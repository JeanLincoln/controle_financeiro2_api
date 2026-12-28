import { strictBodyValidationPipe } from "@infra/config/http-validation";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import { CreateCategoryUseCase } from "@use-cases/category/create/create.use-case";
import { CreateCategoryDto } from "./dto/create.dto";
import { ApiBadRequestResponse, ApiCookieAuth } from "@nestjs/swagger";
import { AuthenticatedRequest } from "@use-cases/auth/route-auth/route-auth.use-case";
import { AuthGuard } from "@infra/commons/guards/auth/auth.guard";
import { FindAllCategoryUseCase } from "@use-cases/category/find-all/find-all.use-case";
import { UpdateCategoryDto, UpdateCategoryParamDto } from "./dto/update.dto";
import { UpdateCategoryUseCase } from "@use-cases/category/update/update.use-case";
import { DeleteCategoryUseCase } from "@use-cases/category/delete/delete.use-case";
import { DeleteCategoryParamDto } from "./dto/delete.dto";
import { FindCategoryByIdParamDto } from "./dto/find-by-id.dto";
import { Category } from "@domain/entities/category.entity";
import { PaginatedResult } from "@domain/entities/common/pagination.entity";
import { FindAllCategoriesQueryParamDto } from "./dto/find-all.dto";
import { OptionsCategoryDto } from "./dto/options.dto";
import { CategoryOption } from "@domain/repositories/category.repository";
import { OptionsCategoryUseCase } from "@use-cases/category/options/options.use-case";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";

@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("categories")
export class CategoryController {
  constructor(
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase,
    private readonly createCategoryUseCase: CreateCategoryUseCase,
    private readonly findAllCategoryUseCase: FindAllCategoryUseCase,
    private readonly updateCategoryUseCase: UpdateCategoryUseCase,
    private readonly deleteCategoryUseCase: DeleteCategoryUseCase,
    private readonly optionsCategoryUseCase: OptionsCategoryUseCase
  ) {}

  @Post()
  @ApiBadRequestResponse({ description: "Invalid body fields or values." })
  async create(
    @Req() req: AuthenticatedRequest,
    @Body(strictBodyValidationPipe) body: CreateCategoryDto
  ) {
    return this.createCategoryUseCase.execute(req.user, body);
  }

  @Get()
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() queryParams: FindAllCategoriesQueryParamDto
  ): Promise<PaginatedResult<Category> | void> {
    return this.findAllCategoryUseCase.execute(req.user.id, queryParams);
  }

  @Get("options")
  async options(
    @Req() req: AuthenticatedRequest,
    @Query() queryParams: OptionsCategoryDto
  ): Promise<PaginatedResult<CategoryOption>> {
    return this.optionsCategoryUseCase.execute(req.user.id, queryParams);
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

  @Put(":categoryId")
  @ApiBadRequestResponse({ description: "Invalid body fields or values." })
  async update(
    @Req() req: AuthenticatedRequest,
    @Param() params: UpdateCategoryParamDto,
    @Body(strictBodyValidationPipe) body: UpdateCategoryDto
  ) {
    return this.updateCategoryUseCase.execute(
      req.user.id,
      params.categoryId,
      body
    );
  }

  @HttpCode(204)
  @Delete(":categoryId")
  async delete(
    @Req() req: AuthenticatedRequest,
    @Param() params: DeleteCategoryParamDto
  ) {
    return this.deleteCategoryUseCase.execute(req.user.id, params.categoryId);
  }
}
