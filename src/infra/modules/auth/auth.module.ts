import { Module } from "@nestjs/common";
import { JwtModule } from "../jwt/jwt.module";
import { LoginUseCase } from "@use-cases/auth/login/login.use-case";
import { CryptographyModule } from "../cryptography/cryptography.module";
import { DatabaseModule } from "../database/database.module";
import { AuthController } from "@infra/controllers/auth/auth.controller";
import { RouteAuthUseCase } from "@use-cases/auth/route-auth/route-auth.use-case";
import { LogoutUseCase } from "@use-cases/auth/logout/logout.use-case";
import { SessionUseCase } from "@use-cases/auth/session/session.use-case";

@Module({
  imports: [DatabaseModule, JwtModule, CryptographyModule],
  providers: [LoginUseCase, RouteAuthUseCase, LogoutUseCase, SessionUseCase],
  controllers: [AuthController],
  exports: [LoginUseCase, RouteAuthUseCase]
})
export class AuthModule {}
