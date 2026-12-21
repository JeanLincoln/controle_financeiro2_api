import { CryptographyAdapter } from "@domain/adapters/cryptography.adapter";
import { JwtAdapter } from "@domain/adapters/jwt.adapter";
import { UserRepository } from "@domain/repositories/user.repository";
import { SessionUseCase, UserSession } from "../session/session.use-case";
import {
  BadRequestException,
  ForbiddenException,
  HttpStatus,
  Injectable
} from "@nestjs/common";
import { Response } from "express";

const TOKEN_EXPIRATION_IN_SECONDS = 2 * 24 * 60 * 60;
@Injectable()
export class LoginUseCase {
  constructor(
    private readonly jwtAdapter: JwtAdapter,
    private readonly userRepository: UserRepository,
    private readonly cryptographyAdapter: CryptographyAdapter,
    private readonly sessionUseCase: SessionUseCase
  ) {}

  async execute(
    email: string,
    password: string,
    response: Response
  ): Promise<UserSession> {
    const user = await this.userRepository.findUserWithAllProps({
      email: email
    });

    if (!user) {
      throw new ForbiddenException({
        message: "Invalid credentials"
      });
    }

    const isPasswordValid = await this.cryptographyAdapter.compare(
      password,
      user.password
    );

    if (!isPasswordValid) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: "Credentials are not valid"
      });
    }

    const session = await this.sessionUseCase.execute({ user });
    const accessToken = await this.jwtAdapter.generateToken(
      {
        id: user.id.toString()
      },
      {
        expiresIn: TOKEN_EXPIRATION_IN_SECONDS,
        subject: user.id.toString(),
        issuer: "controle-financeiro",
        audience: "users"
      }
    );

    response.cookie("Authorization", accessToken, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      maxAge: TOKEN_EXPIRATION_IN_SECONDS * 1000
    });

    return session;
  }
}
