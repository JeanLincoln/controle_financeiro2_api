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
import { AuthGuard } from "@infra/commons/guards/auth/auth.guard";
import { ApiCookieAuth } from "@nestjs/swagger";
import { CreateOriginBodyDto } from "./dto/create.dto";
import { CreateOriginUseCase } from "@use-cases/origin/create/create.use-case";
import { UpdateOriginUseCase } from "@use-cases/origin/update/update.use-case";
import { UpdateOriginBodyDto, UpdateOriginParamDto } from "./dto/update.dto";
import { FindOriginByIdParamDto } from "./dto/find-by-id.dto";
import { ExcludeFields } from "@infra/commons/decorators/fields-to-exclude.decorator";
import { DeleteOriginUseCase } from "@use-cases/origin/delete/delete.use-case";
import { DeleteOriginParamDto } from "./dto/delete.dto";
import { FindAllOriginUseCase } from "@use-cases/origin/find-all/find-all.use-case";
import { Origin } from "@domain/entities/origin.entity";
import { AuthenticatedRequest } from "@use-cases/auth/route-auth/route-auth.use-case";
import { PaginatedResult } from "@domain/entities/common/pagination.entity";
import { FindAllOriginDto } from "./dto/find-all.dto";
import { OptionsOriginDto } from "./dto/options.dto";
import { OptionsOriginUseCase } from "@use-cases/origin/options/options.use-case";
import { OriginOption } from "@domain/repositories/origin.repository";
import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";

@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("origin")
export class OriginController {
  constructor(
    private readonly findOriginByIdUseCase: FindOriginByIdUseCase,
    private readonly createOriginUseCase: CreateOriginUseCase,
    private readonly updateOriginUseCase: UpdateOriginUseCase,
    private readonly deleteOriginUseCase: DeleteOriginUseCase,
    private readonly findAllOriginUseCase: FindAllOriginUseCase,
    private readonly optionsOriginUseCase: OptionsOriginUseCase
  ) {}

  @Post()
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateOriginBodyDto
  ) {
    return this.createOriginUseCase.execute(req.user.id, body);
  }

  @Get()
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() queryParams: FindAllOriginDto
  ): Promise<PaginatedResult<Origin> | void> {
    return this.findAllOriginUseCase.execute(req.user.id, queryParams);
  }

  @Get("options")
  async options(
    @Req() req: AuthenticatedRequest,
    @Query() queryParams: OptionsOriginDto
  ): Promise<PaginatedResult<OriginOption>> {
    return this.optionsOriginUseCase.execute(req.user.id, queryParams);
  }

  @ExcludeFields("user")
  @Get(":originId")
  async findById(
    @Req() req: AuthenticatedRequest,
    @Param() params: FindOriginByIdParamDto
  ) {
    return this.findOriginByIdUseCase.execute({
      userId: req.user.id,
      originId: params.originId
    });
  }

  @Put(":originId")
  async update(
    @Req() req: AuthenticatedRequest,
    @Param() params: UpdateOriginParamDto,
    @Body() body: UpdateOriginBodyDto
  ) {
    return this.updateOriginUseCase.execute(params.originId, req.user.id, body);
  }

  @HttpCode(204)
  @Delete(":originId")
  async delete(
    @Req() req: AuthenticatedRequest,
    @Param() params: DeleteOriginParamDto
  ) {
    return this.deleteOriginUseCase.execute(req.user.id, params.originId);
  }
}
