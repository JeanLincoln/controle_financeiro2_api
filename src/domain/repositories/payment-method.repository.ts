import { PaymentMethod } from "@domain/entities/payment-method.entity";
import {
  RepositoryPaginationParams,
  RepositoryToPaginationReturn
} from "@domain/entities/common/pagination.entity";

export type PaymentMethodWriteFields = Pick<
  PaymentMethod,
  "name" | "color" | "icon"
>;
export type PaymentMethodItem = PaymentMethodWriteFields &
  Pick<PaymentMethod, "id" | "isActive">;

export interface PaymentMethodReference {
  userId: number;
  paymentMethodId: number;
}

export interface PaymentMethodFindAllToRepositoryParams
  extends RepositoryPaginationParams {
  userId: number;
  includeArchived: boolean;
}

export abstract class PaymentMethodRepository {
  abstract findAll(
    params: PaymentMethodFindAllToRepositoryParams
  ): Promise<RepositoryToPaginationReturn<PaymentMethodItem>>;

  abstract findById(
    params: PaymentMethodReference
  ): Promise<PaymentMethodItem | null>;

  abstract create(
    params: PaymentMethodWriteFields & { userId: number }
  ): Promise<PaymentMethodItem | null>;

  abstract update(
    params: PaymentMethodReference & PaymentMethodWriteFields
  ): Promise<"updated" | "notFound" | "nameTaken">;

  abstract archive(params: PaymentMethodReference): Promise<boolean>;
}
