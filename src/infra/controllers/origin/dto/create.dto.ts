import type { CreateOrUpdateAllOriginProps } from "@domain/repositories/origin.repository";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateOriginBodyDto implements CreateOrUpdateAllOriginProps {
  @ApiProperty({ example: "Origin", maxLength: 100 })
  @Transform(({ obj }) => obj.name, { toClassOnly: true })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    example: "Origin description",
    type: String,
    nullable: true
  })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiProperty({ example: "#000000", maxLength: 7 })
  @Transform(({ obj }) => obj.color, { toClassOnly: true })
  @IsNotEmpty()
  @IsString()
  @MaxLength(7)
  color: string;

  @ApiProperty({ example: "🌍", maxLength: 255 })
  @Transform(({ obj }) => obj.icon, { toClassOnly: true })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  icon: string;
}
