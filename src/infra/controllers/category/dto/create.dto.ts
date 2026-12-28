import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateCategoryDto {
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
