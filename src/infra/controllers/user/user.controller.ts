import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  Res,
  UseGuards
} from "@nestjs/common";
import { CreateUserUseCase } from "@use-cases/user/create/create.use-case";
import { CreateUserDto } from "./dto/create.dto";
import { AuthGuard } from "@infra/commons/guards/auth/auth.guard";
import { strictBodyValidationPipe } from "@infra/config/http-validation";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiTags
} from "@nestjs/swagger";
import { UpdateUserDto } from "./dto/update.dto";
import { UpdateUserUseCase } from "@use-cases/user/update/update.use-case";
import { FindByIdUserUseCase } from "@use-cases/user/find-by-id/find-by-id.use-case";
import { DeleteUserUseCase } from "@use-cases/user/delete/delete.use-case";
import { AuthenticatedRequest } from "@use-cases/auth/route-auth/route-auth.use-case";
import { FindUserByIdParamDto } from "./dto/find-by-id.dto";
import { PlatformPermission } from "@domain/entities/platform-permission";
import {
  PlatformPermissionGuard,
  RequirePlatformPermission
} from "@infra/commons/guards/auth/platform-permission.guard";
import { SessionDto } from "@infra/controllers/auth/dto/session.dto";
import type { Response } from "express";

@ApiTags("Users")
@Controller("users")
export class UserController {
  constructor(
    private readonly createUserUseCase: CreateUserUseCase,
    private readonly updateUserUseCase: UpdateUserUseCase,
    private readonly findByIdUserUseCase: FindByIdUserUseCase,
    private readonly deleteUserUseCase: DeleteUserUseCase
  ) {}

  @Post()
  @Header("Cache-Control", "no-store")
  @ApiCreatedResponse({ type: SessionDto })
  @ApiBadRequestResponse({ description: "Invalid data or unknown fields." })
  async create(
    @Res({ passthrough: true }) Res: Response,
    @Body(strictBodyValidationPipe) createUserDto: CreateUserDto
  ) {
    return this.createUserUseCase.execute(createUserDto, Res);
  }

  @ApiCookieAuth()
  @UseGuards(AuthGuard, PlatformPermissionGuard)
  @RequirePlatformPermission(PlatformPermission.READ_OWN_PROFILE)
  @ApiForbiddenResponse({
    description:
      "Only the profile owner may read it with the required permission."
  })
  @Get(":userId")
  @Header("Cache-Control", "no-store")
  async findById(
    @Req() req: AuthenticatedRequest,
    @Param() { userId }: FindUserByIdParamDto
  ) {
    return this.findByIdUserUseCase.execute({ actorId: req.user.id, userId });
  }

  @ApiCookieAuth()
  @UseGuards(AuthGuard, PlatformPermissionGuard)
  @RequirePlatformPermission(PlatformPermission.UPDATE_OWN_PROFILE)
  @Put()
  @ApiBadRequestResponse({ description: "Invalid data or unknown fields." })
  @ApiForbiddenResponse({
    description: "The profile update permission is required."
  })
  async update(
    @Req() req: AuthenticatedRequest,
    @Body(strictBodyValidationPipe) updateUserDto: UpdateUserDto
  ) {
    return this.updateUserUseCase.execute(req.user, updateUserDto);
  }

  @ApiCookieAuth()
  @UseGuards(AuthGuard)
  @Delete()
  @HttpCode(204)
  async delete(@Req() req: AuthenticatedRequest) {
    return this.deleteUserUseCase.execute(req.user.id);
  }
}
