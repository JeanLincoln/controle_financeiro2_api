import type { PaymentMethodWriteFields } from "@domain/repositories/payment-method.repository";
import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, Matches, MaxLength } from "class-validator";

export class CreatePaymentMethodDto implements PaymentMethodWriteFields {
  @ApiProperty({ example: "Transferência", maxLength: 100 })
  @Transform(
    ({ obj }) => (typeof obj.name === "string" ? obj.name.trim() : obj.name),
    { toClassOnly: true }
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: "#06b6d4", maxLength: 7 })
  @Transform(({ obj }) => obj.color, { toClassOnly: true })
  @IsString()
  @Matches(/^#[0-9a-f]{6}$/i)
  color: string;

  @ApiProperty({ example: "QrCode", maxLength: 255 })
  @Transform(({ obj }) => obj.icon, { toClassOnly: true })
  @IsString()
  @Matches(/^[A-Za-z][A-Za-z0-9]*$/)
  @MaxLength(255)
  icon: string;
}
