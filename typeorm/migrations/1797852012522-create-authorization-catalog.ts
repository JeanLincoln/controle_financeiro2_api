import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableCheck,
  TableForeignKey,
  TableUnique
} from "typeorm";

const platformRoles = ["PLATFORM_USER", "PLATFORM_ADMIN"];
const groupAdministrators = ["GROUP_OWNER", "GROUP_ADMIN"];
const groupRoles = [...groupAdministrators, "GROUP_MEMBER"];

const permissions = [
  {
    code: "platform.profile.read_own",
    scope: "PLATFORM",
    roles: platformRoles
  },
  {
    code: "platform.profile.update_own",
    scope: "PLATFORM",
    roles: platformRoles
  },
  { code: "group.read", scope: "GROUP", roles: groupRoles },
  { code: "group.expenses.create", scope: "GROUP", roles: groupRoles },
  { code: "group.expenses.update_own", scope: "GROUP", roles: groupRoles },
  {
    code: "group.expenses.correct_others",
    scope: "GROUP",
    roles: groupAdministrators
  },
  { code: "group.members.invite", scope: "GROUP", roles: groupAdministrators },
  {
    code: "group.members.remove_common",
    scope: "GROUP",
    roles: groupAdministrators
  },
  { code: "group.guests.manage", scope: "GROUP", roles: groupAdministrators },
  { code: "group.settings.update", scope: "GROUP", roles: groupAdministrators },
  { code: "group.ownership.transfer", scope: "GROUP", roles: ["GROUP_OWNER"] },
  { code: "group.archive", scope: "GROUP", roles: ["GROUP_OWNER"] },
  {
    code: "group.administrators.manage",
    scope: "GROUP",
    roles: ["GROUP_OWNER"]
  }
];

export class CreateAuthorizationCatalog1797852012522
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: "roles",
        columns: [
          {
            name: "id",
            type: "int",
            unsigned: true,
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment"
          },
          { name: "code", type: "varchar", length: "64" },
          { name: "scope", type: "varchar", length: "8" }
        ]
      })
    );
    await queryRunner.createUniqueConstraint(
      "roles",
      new TableUnique({ name: "uq_roles_code", columnNames: ["code"] })
    );
    await queryRunner.createUniqueConstraint(
      "roles",
      new TableUnique({
        name: "uq_roles_id_scope",
        columnNames: ["id", "scope"]
      })
    );
    await queryRunner.createCheckConstraint(
      "roles",
      new TableCheck({
        name: "ck_roles_scope",
        expression: `"scope" IN ('PLATFORM', 'GROUP')`
      })
    );

    await queryRunner.createTable(
      new Table({
        name: "permissions",
        columns: [
          {
            name: "id",
            type: "int",
            unsigned: true,
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment"
          },
          { name: "code", type: "varchar", length: "64" },
          { name: "scope", type: "varchar", length: "8" }
        ]
      })
    );
    await queryRunner.createUniqueConstraint(
      "permissions",
      new TableUnique({ name: "uq_permissions_code", columnNames: ["code"] })
    );
    await queryRunner.createUniqueConstraint(
      "permissions",
      new TableUnique({
        name: "uq_permissions_id_scope",
        columnNames: ["id", "scope"]
      })
    );
    await queryRunner.createCheckConstraint(
      "permissions",
      new TableCheck({
        name: "ck_permissions_scope",
        expression: `"scope" IN ('PLATFORM', 'GROUP')`
      })
    );

    await queryRunner.createTable(
      new Table({
        name: "role_permissions",
        columns: [
          {
            name: "role_id",
            type: "int",
            isPrimary: true,
            primaryKeyConstraintName: "pk_role_permissions"
          },
          {
            name: "permission_id",
            type: "int",
            isPrimary: true,
            primaryKeyConstraintName: "pk_role_permissions"
          },
          { name: "scope", type: "varchar", length: "8" }
        ]
      })
    );
    await queryRunner.createForeignKey(
      "role_permissions",
      new TableForeignKey({
        name: "fk_role_permissions_role_scope",
        columnNames: ["role_id", "scope"],
        referencedColumnNames: ["id", "scope"],
        referencedTableName: "roles"
      })
    );
    await queryRunner.createForeignKey(
      "role_permissions",
      new TableForeignKey({
        name: "fk_role_permissions_permission_scope",
        columnNames: ["permission_id", "scope"],
        referencedColumnNames: ["id", "scope"],
        referencedTableName: "permissions"
      })
    );

    await queryRunner.createTable(
      new Table({
        name: "user_roles",
        columns: [
          {
            name: "user_id",
            type: "int",
            isPrimary: true,
            primaryKeyConstraintName: "pk_user_roles"
          },
          {
            name: "role_id",
            type: "int",
            isPrimary: true,
            primaryKeyConstraintName: "pk_user_roles"
          },
          {
            name: "scope",
            type: "varchar",
            length: "8",
            default: "'PLATFORM'"
          }
        ]
      })
    );
    await queryRunner.createCheckConstraint(
      "user_roles",
      new TableCheck({
        name: "ck_user_roles_platform_scope",
        expression: `"scope" = 'PLATFORM'`
      })
    );
    await queryRunner.createForeignKey(
      "user_roles",
      new TableForeignKey({
        name: "fk_user_roles_user",
        columnNames: ["user_id"],
        referencedColumnNames: ["id"],
        referencedTableName: "users",
        onDelete: "CASCADE"
      })
    );
    await queryRunner.createForeignKey(
      "user_roles",
      new TableForeignKey({
        name: "fk_user_roles_role_scope",
        columnNames: ["role_id", "scope"],
        referencedColumnNames: ["id", "scope"],
        referencedTableName: "roles"
      })
    );

    await this.seedCatalog(queryRunner);
  }

  async seedCatalog(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO "roles" ("code", "scope")
       SELECT code, 'PLATFORM' FROM unnest($1::text[]) AS entry(code)
       UNION ALL
       SELECT code, 'GROUP' FROM unnest($2::text[]) AS entry(code)
       ON CONFLICT ("code") DO NOTHING`,
      [platformRoles, groupRoles]
    );

    const catalog = JSON.stringify(permissions);
    await queryRunner.query(
      `INSERT INTO "permissions" ("code", "scope")
       SELECT code, scope FROM jsonb_to_recordset($1::jsonb) AS entry(code text, scope text)
       ON CONFLICT ("code") DO NOTHING`,
      [catalog]
    );

    await queryRunner.query(
      `INSERT INTO "role_permissions" ("role_id", "permission_id", "scope")
       SELECT role.id, permission.id, entry.scope
       FROM jsonb_to_recordset($1::jsonb) AS entry(code text, scope text, roles text[])
       JOIN "roles" role ON role.code = ANY(entry.roles)
       JOIN "permissions" permission ON permission.code = entry.code
       ON CONFLICT ("role_id", "permission_id") DO NOTHING`,
      [catalog]
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("user_roles");
    await queryRunner.dropTable("role_permissions");
    await queryRunner.dropTable("permissions");
    await queryRunner.dropTable("roles");
  }
}
