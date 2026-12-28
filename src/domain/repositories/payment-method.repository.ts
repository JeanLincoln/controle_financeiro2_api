import { PaymentMethod } from "@domain/entities/payment-method.entity";
import {
  RepositoryPaginationParams,
  RepositoryToPaginationReturn
} from "@domain/entities/common/pagination.entity";

export type PaymentMethodItem = Pick<PaymentMethod, "id" | "name" | "isActive">;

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

  abstract create(params: {
    userId: number;
    name: string;
  }): Promise<PaymentMethodItem | null>;

  abstract update(
    params: PaymentMethodReference & { name: string }
  ): Promise<"updated" | "notFound" | "nameTaken">;

  abstract archive(params: PaymentMethodReference): Promise<boolean>;
}
