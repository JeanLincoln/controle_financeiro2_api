import { DataSource } from "typeorm";
import { Category } from "./category.entity";
import { Origin } from "./origin.entity";
import { PaymentMethod } from "./payment-method.entity";
import { SubCategory } from "./sub-category.entity";
import { TransactionInstallmentGroup } from "./transaction-installment-group.entity";
import { Transaction } from "./transaction.entity";
import { User } from "./user.entity";

class MetadataDataSource extends DataSource {
  async loadMetadata() {
    await this.buildMetadatas();
  }
}

describe("financial entity mappings", () => {
  const entities = [
    Category,
    Origin,
    PaymentMethod,
    SubCategory,
    Transaction,
    TransactionInstallmentGroup,
    User
  ];
  const database = new MetadataDataSource({ type: "postgres", entities });

  beforeAll(async () => database.loadMetadata());

  it("maps the inverse relations used to load owners and transaction categories", () => {
    const transaction = database.getMetadata(Transaction);
    expect(
      transaction.findRelationWithPropertyPath("user")?.inverseRelation
        ?.propertyName
    ).toBe("transactions");
    expect(
      transaction.findRelationWithPropertyPath("origin")?.inverseRelation
        ?.propertyName
    ).toBe("transactions");
    expect(
      transaction.findRelationWithPropertyPath("categories")?.inverseRelation
        ?.propertyName
    ).toBe("transactions");
    expect(
      transaction.findRelationWithPropertyPath("subCategories")?.inverseRelation
        ?.propertyName
    ).toBe("transactions");
    expect(
      transaction.findRelationWithPropertyPath("installmentGroup")
        ?.inverseEntityMetadata.target
    ).toBe(TransactionInstallmentGroup);
  });

  it("maps personal payment methods to a required owner", () => {
    const method = database.getMetadata(PaymentMethod);
    const owner = method.findRelationWithPropertyPath("user");
    expect(owner?.inverseEntityMetadata.target).toBe(User);
    expect(owner?.isNullable).toBe(false);
    expect(owner?.joinColumns.map(({ databaseName }) => databaseName)).toEqual([
      "user_id"
    ]);
  });

  it.each([
    [Transaction, "amount"],
    [TransactionInstallmentGroup, "originalTotalAmount"]
  ])("hydrates numeric values for %p.%s", (entity, property) => {
    const column = database
      .getMetadata(entity)
      .findColumnWithPropertyName(property);
    expect(column).toBeDefined();
    expect(database.driver.prepareHydratedValue("123.45", column!)).toBe(
      123.45
    );
    expect(database.driver.preparePersistentValue(123.45, column!)).toBe(
      123.45
    );
  });

  it.each([Category, Origin, SubCategory, Transaction, User])(
    "uses a database timestamp default for %p",
    (entity) => {
      const column = database
        .getMetadata(entity)
        .findColumnWithPropertyName("createdAt");
      expect(database.driver.normalizeDefault(column!)).toBe("now()");
    }
  );

  it("maps transaction audit dates to instants with database timestamp defaults", () => {
    const transaction = database.getMetadata(Transaction);
    const createdAt = transaction.findColumnWithPropertyName("createdAt")!;
    const updatedAt = transaction.findColumnWithPropertyName("updatedAt")!;
    expect(createdAt.type).toBe("timestamptz");
    expect(updatedAt.type).toBe("timestamptz");
    expect(database.driver.normalizeDefault(updatedAt)).toBe("now()");
  });
});
