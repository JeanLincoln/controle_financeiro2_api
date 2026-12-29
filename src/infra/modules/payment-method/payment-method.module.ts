import { PaymentMethodController } from "@infra/controllers/payment-method/payment-method.controller";
import { Module } from "@nestjs/common";
import { ArchivePaymentMethodUseCase } from "@use-cases/payment-method/archive/archive.use-case";
import { CreatePaymentMethodUseCase } from "@use-cases/payment-method/create/create.use-case";
import { FindAllPaymentMethodUseCase } from "@use-cases/payment-method/find-all/find-all.use-case";
import { FindPaymentMethodByIdUseCase } from "@use-cases/payment-method/find-by-id/find-by-id.use-case";
import { UpdatePaymentMethodUseCase } from "@use-cases/payment-method/update/update.use-case";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../database/database.module";
import { PaginationModule } from "../pagination/pagination.module";

@Module({
  imports: [DatabaseModule, AuthModule, PaginationModule],
  controllers: [PaymentMethodController],
  providers: [
    FindAllPaymentMethodUseCase,
    FindPaymentMethodByIdUseCase,
    CreatePaymentMethodUseCase,
    UpdatePaymentMethodUseCase,
    ArchivePaymentMethodUseCase
  ],
  exports: [FindPaymentMethodByIdUseCase]
})
export class PaymentMethodModule {}
