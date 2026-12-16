import {
  JwtAdapter,
  JwtSignOptions,
  JwtSignPayload
} from "@domain/adapters/jwt.adapter";
import { Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";

@Injectable()
export class JwtIntegration implements JwtAdapter {
  constructor(private readonly jwtService: JwtService) {}

  async generateToken(
    payload: JwtSignPayload,
    options: JwtSignOptions
  ): Promise<string> {
    return this.jwtService.sign(payload, options);
  }

  async verifyToken(token: string): Promise<JwtSignPayload | undefined> {
    try {
      return await this.jwtService.verifyAsync<JwtSignPayload>(token);
    } catch {
      return undefined;
    }
  }
}
