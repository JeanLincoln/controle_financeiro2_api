import {
  Controller,
  Post,
  Body,
  Res,
  HttpCode,
  Get,
  Header,
  Req,
  UseGuards
} from "@nestjs/common";
import { Response } from "express";
import { LoginUseCase } from "@use-cases/auth/login/login.use-case";
import { LoginDto } from "./dto/login.dto";
import { ApiCookieAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { LogoutUseCase } from "@use-cases/auth/logout/logout.use-case";
import { AuthGuard } from "@infra/commons/guards/auth/auth.guard";
import { AuthenticatedRequest } from "@use-cases/auth/route-auth/route-auth.use-case";
import { SessionUseCase } from "@use-cases/auth/session/session.use-case";
import { SessionDto } from "./dto/session.dto";

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly sessionUseCase: SessionUseCase
  ) {}

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @ApiOkResponse({ type: SessionDto })
  async login(
    @Res({ passthrough: true }) res: Response,
    @Body() { email, password }: LoginDto
  ) {
    return this.loginUseCase.execute(email, password, res);
  }

  @Get("me")
  @ApiCookieAuth()
  @UseGuards(AuthGuard)
  @Header("Cache-Control", "no-store")
  @ApiOkResponse({ type: SessionDto })
  async me(@Req() { user }: AuthenticatedRequest) {
    return this.sessionUseCase.execute({ user });
  }

  @Post("logout")
  @HttpCode(200)
  async logout(@Res({ passthrough: true }) res: Response) {
    await this.logoutUseCase.execute(res);
  }
}
