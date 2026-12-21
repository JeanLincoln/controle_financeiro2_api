import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { UserSession } from "@use-cases/auth/session/session.use-case";

export class SessionDto implements UserSession {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({
    type: [String],
    example: ["platform.profile.read_own", "platform.profile.update_own"]
  })
  permissions: string[];

  @ApiPropertyOptional()
  firstName?: string;

  @ApiPropertyOptional()
  lastName?: string;

  @ApiPropertyOptional({ format: "email" })
  email?: string;

  @ApiPropertyOptional({ type: String, format: "date", nullable: true })
  birthDate?: Date | null;

  @ApiPropertyOptional()
  createdAt?: Date;

  @ApiPropertyOptional({ nullable: true })
  updatedAt?: Date;
}
