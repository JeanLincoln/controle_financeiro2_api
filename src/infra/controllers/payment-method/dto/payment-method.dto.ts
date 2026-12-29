import type { PaymentMethodItem } from "@domain/repositories/payment-method.repository";
import { ApiProperty } from "@nestjs/swagger";

export class PaymentMethodDto implements PaymentMethodItem {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: "Pix" })
  name: string;

  @ApiProperty({ example: "#06b6d4" })
  color: string;

  @ApiProperty({ example: "QrCode" })
  icon: string;

  @ApiProperty({ example: true })
  isActive: boolean;
}
