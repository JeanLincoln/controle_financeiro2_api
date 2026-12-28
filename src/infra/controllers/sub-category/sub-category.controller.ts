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
import { CreateSubCategoryUseCase } from "@use-cases/sub-category/create/create.use-case";
import {
  CreateSubCategoryBodyDto,
  CreateSubCategoryParams
} from "./dto/create.dto";
import { AuthGuard } from "@infra/commons/guards/auth/auth.guard";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiParam
} from "@nestjs/swagger";
import { FindAllSubCategoryUseCase } from "@use-cases/sub-category/find-all/find-all.use-case";
import { DeleteSubCategoryUseCase } from "@use-cases/sub-category/delete/delete.use-case";
import {
  UpdateSubCategoryBodyDto,
  UpdateSubCategoryParamDto
} from "./dto/update.dto";
import { UpdateSubCategoryUseCase } from "@use-cases/sub-category/update/update.use-case";
import { DeleteSubCategoryParamDto } from "./dto/delete.dto";
import { FindSubCategoryByIdParamDto } from "./dto/find-by-id.dto";
import { FindAllSubCategoryQueryDto } from "./dto/find-all.dto";
import { ExcludeFields } from "@infra/commons/decorators/fields-to-exclude.decorator";
import { OptionsSubCategoryQueryDto } from "./dto/options.dto";
import { SubCategoryOption } from "@domain/repositories/sub-category.repository";
import { PaginatedResult } from "@domain/entities/common/pagination.entity";
import { OptionsSubCategoryUseCase } from "@use-cases/sub-category/options/options.use-case";
import type { AuthenticatedRequest } from "@use-cases/auth/route-auth/route-auth.use-case";
import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";

@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("sub-categories")
export class SubCategoryController {
  constructor(
    private readonly findSubCategoryByIdUseCase: FindSubCategoryByIdUseCase,
    private readonly createSubCategoryUseCase: CreateSubCategoryUseCase,
    private readonly findAllSubCategoryUseCase: FindAllSubCategoryUseCase,
    private readonly deleteSubCategoryUseCase: DeleteSubCategoryUseCase,
    private readonly updateSubCategoryUseCase: UpdateSubCategoryUseCase,
    private readonly optionsSubCategoryUseCase: OptionsSubCategoryUseCase
  ) {}

  @Get()
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() queryParams: FindAllSubCategoryQueryDto
  ) {
    return this.findAllSubCategoryUseCase.execute(req.user.id, queryParams);
  }

  @Post(":categoryId")
  @ApiBadRequestResponse({ description: "Invalid body fields or values." })
  async create(
    @Req() req: AuthenticatedRequest,
    @Param() params: CreateSubCategoryParams,
    @Body(strictBodyValidationPipe)
    createSubCategoryDto: CreateSubCategoryBodyDto
  ) {
    return this.createSubCategoryUseCase.execute(
      req.user.id,
      params.categoryId,
      createSubCategoryDto
    );
  }

  @Get("options")
  async options(
    @Req() req: AuthenticatedRequest,
    @Query() queryParams: OptionsSubCategoryQueryDto
  ): Promise<PaginatedResult<SubCategoryOption>> {
    return this.optionsSubCategoryUseCase.execute(req.user.id, queryParams);
  }

  @ExcludeFields("user")
  @Get(":categoryId/:subCategoryId")
  async findById(
    @Req() req: AuthenticatedRequest,
    @Param() params: FindSubCategoryByIdParamDto
  ) {
    return this.findSubCategoryByIdUseCase.execute({
      userId: req.user.id,
      categoryId: params.categoryId,
      subCategoryId: params.subCategoryId
    });
  }

  @Put(":categoryId/:subCategoryId")
  @ApiParam({
    name: "categoryId",
    description:
      "Destination category id. Use a different owned category to move the sub-category.",
    type: Number
  })
  @ApiBadRequestResponse({ description: "Invalid body fields or values." })
  async update(
    @Req()
    req: AuthenticatedRequest,
    @Param() params: UpdateSubCategoryParamDto,
    @Body(strictBodyValidationPipe)
    updateSubCategoryDto: UpdateSubCategoryBodyDto
  ) {
    return this.updateSubCategoryUseCase.execute(
      req.user.id,
      params.categoryId,
      params.subCategoryId,
      updateSubCategoryDto
    );
  }

  @HttpCode(204)
  @Delete(":categoryId/:subCategoryId")
  async delete(
    @Req() req: AuthenticatedRequest,
    @Param() params: DeleteSubCategoryParamDto
  ) {
    return this.deleteSubCategoryUseCase.execute(
      req.user.id,
      params.categoryId,
      params.subCategoryId
    );
  }
}
