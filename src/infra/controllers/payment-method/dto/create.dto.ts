import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class CreatePaymentMethodDto {
  @ApiProperty({ example: "Transferência", maxLength: 100 })
  @Transform(
    ({ obj }) => (typeof obj.name === "string" ? obj.name.trim() : obj.name),
    { toClassOnly: true }
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}
