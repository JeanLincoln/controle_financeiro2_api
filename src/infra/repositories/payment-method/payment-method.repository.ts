import { PaymentMethod } from "@domain/entities/payment-method.entity";
import { RepositoryToPaginationReturn } from "@domain/entities/common/pagination.entity";
import {
  PaymentMethodFindAllToRepositoryParams,
  PaymentMethodItem,
  PaymentMethodReference,
  PaymentMethodRepository
} from "@domain/repositories/payment-method.repository";
import { InjectRepository } from "@nestjs/typeorm";
import { QueryFailedError, Repository } from "typeorm";

import { PAYMENT_METHOD_ITEM_SELECT } from "../common/selects/payment-method/payment-method.selects";

export class TypeOrmPaymentMethodRepository implements PaymentMethodRepository {
  constructor(
    @InjectRepository(PaymentMethod)
    private readonly paymentMethods: Repository<PaymentMethod>
  ) {}

  async findAll({
    userId,
    includeArchived,
    skip,
    take
  }: PaymentMethodFindAllToRepositoryParams): Promise<
    RepositoryToPaginationReturn<PaymentMethodItem>
  > {
    const [data, total] = await this.paymentMethods.findAndCount({
      where: { userId, isActive: includeArchived ? undefined : true },
      select: PAYMENT_METHOD_ITEM_SELECT,
      order: { name: "ASC", id: "ASC" },
      skip,
      take
    });
    return { data, total };
  }

  async findById({
    userId,
    paymentMethodId
  }: PaymentMethodReference): Promise<PaymentMethodItem | null> {
    return this.paymentMethods.findOne({
      where: { id: paymentMethodId, userId },
      select: PAYMENT_METHOD_ITEM_SELECT
    });
  }

  async create({
    userId,
    name
  }: {
    userId: number;
    name: string;
  }): Promise<PaymentMethodItem | null> {
    const method = await this.writeWithUniqueName(() =>
      this.paymentMethods.save({ userId, name })
    );
    if (!method) return null;

    return { id: method.id, name: method.name, isActive: method.isActive };
  }

  async update({
    userId,
    paymentMethodId,
    name
  }: PaymentMethodReference & { name: string }): Promise<
    "updated" | "notFound" | "nameTaken"
  > {
    const result = await this.writeWithUniqueName(() =>
      this.paymentMethods.update(
        { id: paymentMethodId, userId, isActive: true },
        { name }
      )
    );
    if (!result) return "nameTaken";

    return result.affected ? "updated" : "notFound";
  }

  async archive({
    userId,
    paymentMethodId
  }: PaymentMethodReference): Promise<boolean> {
    const where = { id: paymentMethodId, userId };
    const result = await this.paymentMethods.update(
      { ...where, isActive: true },
      { isActive: false }
    );

    return Boolean(result.affected) || this.paymentMethods.existsBy(where);
  }

  private async writeWithUniqueName<T>(
    write: () => Promise<T>
  ): Promise<T | null> {
    try {
      return await write();
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        error.driverError.constraint === "uq_payment_methods_active_name"
      ) {
        return null;
      }
      throw error;
    }
  }
}
