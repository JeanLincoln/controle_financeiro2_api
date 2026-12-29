import { QueryRunner, Table, TableForeignKey } from "typeorm";
import { CreateUsersTable1748257824862 } from "../../typeorm/migrations/1748257824862-create-users-table";
import { CreateCategoriesTable1750013754032 } from "../../typeorm/migrations/1750013754032-create-categories-table";
import { CreateSubCategoriesTable1750013794633 } from "../../typeorm/migrations/1750013794633-create-sub-categories-table";
import { CreateOriginsTable1750013966530 } from "../../typeorm/migrations/1750013966530-create-origins-table";
import { CreateTransactionsTable1750014222276 } from "../../typeorm/migrations/1750014222276-create-transactions-table";
import { CreateTransactionsCategoriesTable1750014355131 } from "../../typeorm/migrations/1750014355131-create-transactions-categories-table";
import { CreateTransactionsSubCategoriesTable1750014431946 } from "../../typeorm/migrations/1750014431946-create-transactions-sub-categories-table";
import { Migrate1754951173930 } from "../../typeorm/migrations/1754951173930-adding-unaccent-extension";
import { UpdateDeletionCascadeRules1788958673065 } from "../../typeorm/migrations/1788958673065-update-deletion-cascade-rules";
import { MakeTransactionDescriptionNullable1788996243321 } from "../../typeorm/migrations/1788996243321-make-transaction-description-nullable";
import { CreateTransactionInstallments1789683249745 } from "../../typeorm/migrations/1789683249745-create-transaction-installments";
import { UseTimestamptzForTransactionAudit1796947200000 } from "../../typeorm/migrations/1796947200000-use-timestamptz-for-transaction-audit";
import { CreateAuthorizationCatalog1797852012522 } from "../../typeorm/migrations/1797852012522-create-authorization-catalog";
import { CreatePlatformAuthorizationAudit1797853656389 } from "../../typeorm/migrations/1797853656389-create-platform-authorization-audit";
import { RenameFinancialCommandReceipts1798489962037 } from "../../typeorm/migrations/1798489962037-rename-financial-command-receipts";
import { CreatePaymentMethodsTable1798491571857 } from "../../typeorm/migrations/1798491571857-create-payment-methods-table";
import { RequireTransactionPaymentMethod1798557271273 } from "../../typeorm/migrations/1798557271273-require-transaction-payment-method";
import { AddPaymentMethodAppearance1798566200523 } from "../../typeorm/migrations/1798566200523-add-payment-method-appearance";
import { AddPrivateCategoryHierarchy1798583541366 } from "../../typeorm/migrations/1798583541366-add-private-category-hierarchy";

function setup() {
  const schema = new Map<string, Table>();
  const operations = {
    query: jest.fn().mockResolvedValue([{ timezone: "'UTC'" }]),
    renameTable: jest.fn().mockResolvedValue(undefined),
    createTable: jest.fn(async (table: Table) => {
      schema.set(table.name, table);
    }),
    dropTable: jest.fn(async (name: string) => {
      schema.delete(name);
    }),
    getTable: jest.fn(async (name: string) => schema.get(name)),
    createForeignKey: jest.fn(async (name: string, key: TableForeignKey) => {
      key.name ??= `${name}_${key.columnNames.join("_")}_fk`;
      schema.get(name)?.addForeignKey(key);
    }),
    dropForeignKey: jest.fn(async (name: string, key: TableForeignKey) => {
      schema.get(name)?.removeForeignKey(key);
    }),
    createIndex: jest.fn().mockResolvedValue(undefined),
    createIndices: jest.fn().mockResolvedValue(undefined),
    dropIndex: jest.fn().mockResolvedValue(undefined),
    createCheckConstraint: jest.fn().mockResolvedValue(undefined),
    dropCheckConstraint: jest.fn().mockResolvedValue(undefined),
    createUniqueConstraint: jest.fn().mockResolvedValue(undefined),
    dropUniqueConstraint: jest.fn().mockResolvedValue(undefined),
    changeColumn: jest.fn().mockResolvedValue(undefined),
    addColumn: jest.fn().mockResolvedValue(undefined),
    dropColumn: jest.fn().mockResolvedValue(undefined),
    addColumns: jest.fn().mockResolvedValue(undefined),
    dropColumns: jest.fn().mockResolvedValue(undefined)
  };
  return { schema, operations, runner: operations as unknown as QueryRunner };
}

describe("schema migrations", () => {
  it("reverses the private category hierarchy and restores the original category FK", async () => {
    const { runner, schema, operations } = setup();
    const pivot = "transactions_categories";
    await new CreateTransactionsCategoriesTable1750014355131().up(runner);
    const foreignKey = () =>
      schema
        .get(pivot)
        ?.foreignKeys.find(
          ({ columnNames }) => columnNames[0] === "category_id"
        );
    const originalName = foreignKey()?.name;
    const migration = new AddPrivateCategoryHierarchy1798583541366();

    await migration.up(runner);
    expect(foreignKey()).toMatchObject({
      name: originalName,
      onDelete: "RESTRICT"
    });
    expect(operations.createUniqueConstraint).toHaveBeenCalledWith(
      pivot,
      expect.objectContaining({
        columnNames: ["transaction_id", "category_id"]
      })
    );

    await migration.down(runner);
    expect(foreignKey()).toMatchObject({
      name: originalName,
      onDelete: "CASCADE"
    });
    expect(operations.dropColumns).toHaveBeenCalledWith("categories", [
      "parent_id",
      "archived_at",
      "normalized_name"
    ]);
  });

  it("stops if the category FK is missing from the transaction pivot", async () => {
    const { runner } = setup();
    const migration = new AddPrivateCategoryHierarchy1798583541366();

    await expect(migration.down(runner)).rejects.toThrow(
      "Foreign key transactions_categories.category_id not found"
    );
  });

  it("adds required payment method appearance and rolls back only those columns", async () => {
    const { runner, operations } = setup();
    const migration = new AddPaymentMethodAppearance1798566200523();

    await migration.up(runner);
    expect(operations.addColumns).toHaveBeenCalledWith("payment_methods", [
      expect.objectContaining({
        name: "color",
        length: "7",
        isNullable: false
      }),
      expect.objectContaining({
        name: "icon",
        length: "255",
        isNullable: false
      })
    ]);
    expect(operations.query).toHaveBeenCalledWith(
      expect.stringContaining("WHERE method.default_code = preset.code")
    );

    await migration.down(runner);
    expect(operations.dropColumns).toHaveBeenCalledWith("payment_methods", [
      "color",
      "icon"
    ]);
  });

  it("requires an owned payment method on transactions and undoes the constraint on rollback", async () => {
    const { runner, operations } = setup();
    const migration = new RequireTransactionPaymentMethod1798557271273();
    await migration.up(runner);

    expect(operations.addColumn).toHaveBeenCalledWith(
      "transactions",
      expect.objectContaining({
        name: "payment_method_id",
        type: "int",
        isNullable: false
      })
    );
    expect(operations.createForeignKey).toHaveBeenCalledWith(
      "transactions",
      expect.objectContaining({
        columnNames: ["payment_method_id", "user_id"],
        referencedTableName: "payment_methods",
        referencedColumnNames: ["id", "user_id"],
        onDelete: "NO ACTION"
      })
    );
    await migration.down(runner);
    expect(operations.dropColumn).toHaveBeenCalledWith(
      "transactions",
      "payment_method_id"
    );
    expect(operations.dropUniqueConstraint).toHaveBeenCalledWith(
      "payment_methods",
      "uq_payment_methods_id_user"
    );
  });

  it("creates the private method catalog and drops it on rollback", async () => {
    const { runner, schema, operations } = setup();
    const migration = new CreatePaymentMethodsTable1798491571857();

    await migration.up(runner);
    const table = schema.get("payment_methods");
    expect(table?.foreignKeys[0]).toMatchObject({
      columnNames: ["user_id"],
      referencedTableName: "users"
    });
    expect(table?.uniques[0]?.columnNames).toEqual(["user_id", "default_code"]);
    expect(table?.indices[0]).toMatchObject({
      columnNames: ["user_id", "name"],
      where: "is_active = true",
      isUnique: true
    });

    await migration.down(runner);
    expect(operations.dropTable).toHaveBeenCalledWith("payment_methods");
  });

  it("renames the receipt table in both directions", async () => {
    const { runner, operations } = setup();
    const migration = new RenameFinancialCommandReceipts1798489962037();

    await migration.up(runner);
    await migration.down(runner);

    expect(operations.renameTable.mock.calls).toEqual([
      ["transaction_creation_requests", "financial_command_receipts"],
      ["financial_command_receipts", "transaction_creation_requests"]
    ]);
  });

  it("creates a restricted platform audit procedure and drops it before its table", async () => {
    const { runner, operations, schema } = setup();
    const migration = new CreatePlatformAuthorizationAudit1797853656389();

    await migration.up(runner);
    const table = schema.get("authorization_audit_events");
    expect(table?.schema).toBe("public");
    expect(table?.columns.map(({ name }) => name)).toEqual([
      "id",
      "scope",
      "action",
      "actor_database_role",
      "target_user_id",
      "created_at"
    ]);
    const [definition] = operations.query.mock.calls[0];
    expect(definition).toContain("CREATE FUNCTION public.set_platform_admin");
    expect(definition).toContain("FROM PUBLIC, CURRENT_USER");

    await migration.down(runner);
    expect(operations.query).toHaveBeenLastCalledWith(
      "DROP FUNCTION public.set_platform_admin(integer, boolean)"
    );
    expect(operations.dropTable).toHaveBeenCalledWith(
      "public.authorization_audit_events"
    );
    expect(operations.query.mock.invocationCallOrder.at(-1)).toBeLessThan(
      operations.dropTable.mock.invocationCallOrder[0]
    );
  });

  it("creates the authorization catalog and removes dependent tables first on rollback", async () => {
    const { runner, operations, schema } = setup();
    const migration = new CreateAuthorizationCatalog1797852012522();

    await migration.up(runner);
    expect([...schema.keys()]).toEqual([
      "roles",
      "permissions",
      "role_permissions",
      "user_roles"
    ]);
    const statements = operations.query.mock.calls.map(([query]) => query);
    expect(statements).toEqual([
      expect.stringContaining('INSERT INTO "roles"'),
      expect.stringContaining('INSERT INTO "permissions"'),
      expect.stringContaining('INSERT INTO "role_permissions"')
    ]);

    await migration.down(runner);
    expect(operations.dropTable.mock.calls).toEqual([
      ["user_roles"],
      ["role_permissions"],
      ["permissions"],
      ["roles"]
    ]);
  });

  it("converts creation and update instants and can restore their previous types", async () => {
    const { operations, runner } = setup();
    const migration = new UseTimestamptzForTransactionAudit1796947200000();
    const env = process.env;
    try {
      process.env = { ...env };
      delete process.env.TRANSACTION_LEGACY_TIMEZONE;
      await migration.up(runner);
      expect(operations.query).toHaveBeenCalledWith(
        "SELECT quote_literal($1::text) AS timezone",
        ["UTC"]
      );
      const upgrade = operations.query.mock.calls.at(-1)?.[0];
      expect(upgrade).toContain('"created_at" TYPE timestamptz');
      expect(upgrade).toContain('"updated_at" TYPE timestamptz');

      process.env.TRANSACTION_LEGACY_TIMEZONE = "America/Sao_Paulo";
      await migration.down(runner);
      expect(operations.query).toHaveBeenCalledWith(
        "SELECT quote_literal($1::text) AS timezone",
        ["America/Sao_Paulo"]
      );
      const downgrade = operations.query.mock.calls.at(-1)?.[0];
      expect(downgrade).toContain('"created_at" TYPE timestamp USING');
      expect(downgrade).toContain('"updated_at" TYPE timestamp USING');
    } finally {
      process.env = env;
    }
  });

  const tableMigrations = [
    {
      table: "users",
      migration: new CreateUsersTable1748257824862(),
      keys: []
    },
    {
      table: "categories",
      migration: new CreateCategoriesTable1750013754032(),
      keys: ["user_id"]
    },
    {
      table: "sub_categories",
      migration: new CreateSubCategoriesTable1750013794633(),
      keys: ["category_id"]
    },
    {
      table: "origins",
      migration: new CreateOriginsTable1750013966530(),
      keys: ["user_id"]
    },
    {
      table: "transactions",
      migration: new CreateTransactionsTable1750014222276(),
      keys: ["user_id", "origin_id"]
    },
    {
      table: "transactions_categories",
      migration: new CreateTransactionsCategoriesTable1750014355131(),
      keys: ["transaction_id", "category_id"]
    },
    {
      table: "transactions_sub_categories",
      migration: new CreateTransactionsSubCategoriesTable1750014431946(),
      keys: ["transaction_id", "sub_category_id"]
    }
  ];

  it.each(tableMigrations)(
    "creates and rolls back $table",
    async ({ table, migration, keys }) => {
      const { runner, schema } = setup();
      await migration.up(runner);

      const created = schema.get(table);
      expect(created?.columns.length).toBeGreaterThan(0);
      expect(
        created?.foreignKeys.flatMap(({ columnNames }) => columnNames)
      ).toEqual(keys);

      await migration.down(runner);
      expect(schema.has(table)).toBe(false);
    }
  );

  const tableRollbacks = tableMigrations.filter(({ keys }) => keys.length > 0);

  it.each(tableRollbacks)(
    "rejects rollback of missing table $table",
    async ({ table, migration }) => {
      const { runner, operations } = setup();
      await expect(migration.down(runner)).rejects.toThrow(
        `Table ${table} not found`
      );
      expect(operations.dropTable).not.toHaveBeenCalled();
    }
  );

  it.each(
    tableRollbacks.flatMap((entry) =>
      entry.keys.map((missing) => ({ ...entry, missing }))
    )
  )(
    "rejects rollback of $table without the $missing key",
    async ({ table, migration, missing }) => {
      const { runner, operations, schema } = setup();
      await migration.up(runner);
      const created = schema.get(table)!;
      created.removeForeignKey(
        created.foreignKeys.find((key) => key.columnNames.includes(missing))!
      );

      await expect(migration.down(runner)).rejects.toThrow(
        `Foreign key ${missing} not found`
      );
      expect(operations.dropTable).not.toHaveBeenCalled();
    }
  );

  it("installs unaccent and applies the reversible description change", async () => {
    const { runner, operations } = setup();
    const unaccent = new Migrate1754951173930();
    const description = new MakeTransactionDescriptionNullable1788996243321();
    await unaccent.up(runner);
    await description.up(runner);
    await description.down(runner);
    await unaccent.down(runner);
    expect(operations.query).toHaveBeenCalledWith(
      expect.stringMatching(/CREATE EXTENSION.*unaccent/i)
    );
    expect(operations.changeColumn).toHaveBeenNthCalledWith(
      1,
      "transactions",
      "description",
      expect.objectContaining({ isNullable: true })
    );
    expect(operations.changeColumn).toHaveBeenNthCalledWith(
      2,
      "transactions",
      "description",
      expect.objectContaining({ isNullable: false })
    );
  });

  describe("transaction origin foreign key", () => {
    const migration = new UpdateDeletionCascadeRules1788958673065();

    it("restricts origin deletion on upgrade and restores cascade on rollback", async () => {
      const { runner, schema } = setup();
      await new CreateTransactionsTable1750014222276().up(runner);
      const originKey = () =>
        schema
          .get("transactions")
          ?.foreignKeys.find((key) => key.columnNames.includes("origin_id"));

      await migration.up(runner);
      expect(originKey()?.onDelete).toBe("NO ACTION");
      await migration.down(runner);
      expect(originKey()?.onDelete).toBe("CASCADE");
    });

    it.each(["up", "down"] as const)(
      "%s requires the existing table and key",
      async (direction) => {
        const { runner, schema, operations } = setup();
        await expect(migration[direction](runner)).rejects.toThrow(
          "Table transactions not found"
        );

        schema.set("transactions", new Table({ name: "transactions" }));
        await expect(migration[direction](runner)).rejects.toThrow(
          "Foreign key origin_id not found"
        );
        expect(operations.dropForeignKey).not.toHaveBeenCalled();
      }
    );
  });

  it("installs and rolls back installment groups, unique receipts and the timezone conversion", async () => {
    const { runner, schema, operations } = setup();
    const migration = new CreateTransactionInstallments1789683249745();
    const env = process.env;
    try {
      process.env = { ...env };
      delete process.env.TRANSACTION_LEGACY_TIMEZONE;
      await migration.up(runner);
      expect(
        schema
          .get("transaction_creation_requests")
          ?.columns.filter(({ isPrimary }) => isPrimary)
          .map(({ name }) => name)
      ).toEqual(["user_id", "request_key"]);
      expect(operations.createForeignKey).toHaveBeenCalledWith(
        "transactions",
        expect.objectContaining({
          columnNames: ["installment_group_id", "user_id"],
          referencedColumnNames: ["id", "user_id"]
        })
      );
      expect(operations.query).toHaveBeenCalledWith(
        "SELECT quote_literal($1::text) AS timezone",
        [Intl.DateTimeFormat().resolvedOptions().timeZone]
      );
      expect(operations.query).toHaveBeenCalledWith(
        expect.stringContaining("TYPE timestamptz")
      );

      process.env.TRANSACTION_LEGACY_TIMEZONE = "UTC";
      await migration.down(runner);
      expect(operations.query).toHaveBeenCalledWith(
        "SELECT quote_literal($1::text) AS timezone",
        ["UTC"]
      );
      expect(operations.query).toHaveBeenLastCalledWith(
        expect.stringContaining("TYPE timestamp USING")
      );
      expect(schema.has("transaction_creation_requests")).toBe(false);
      expect(schema.has("transaction_installment_groups")).toBe(false);
      expect(operations.dropColumn).toHaveBeenCalledWith(
        "transactions",
        "installment_group_id"
      );
    } finally {
      process.env = env;
    }
  });
});
