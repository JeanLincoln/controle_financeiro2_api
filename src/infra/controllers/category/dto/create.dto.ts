import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min
} from "class-validator";

export class CreateCategoryDto {
  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 1,
    maximum: 2_147_483_647,
    description:
      "Active parent category ID. Null places the category at the root. On update, omitting it keeps the current parent."
  })
  @Transform(({ obj }) => obj.parentId, { toClassOnly: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  parentId?: number | null;

  @ApiProperty({ example: "Food", maxLength: 100 })
  @Transform(({ obj }) => obj.name, { toClassOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    example: "Food description",
    type: String,
    nullable: true
  })
  @IsString()
  @IsOptional()
  description?: string | null;

  @ApiProperty({ example: "#FF0000", maxLength: 7 })
  @Transform(({ obj }) => obj.color, { toClassOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(7)
  color: string;

  @ApiProperty({ example: "icon.png", maxLength: 255 })
  @Transform(({ obj }) => obj.icon, { toClassOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  icon: string;
}
