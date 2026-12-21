import { MigrationInterface, QueryRunner, Table, TableCheck } from "typeorm";

const auditTable = "public.authorization_audit_events";

export class CreatePlatformAuthorizationAudit1797853656389
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        schema: "public",
        name: "authorization_audit_events",
        columns: [
          {
            name: "id",
            type: "int",
            unsigned: true,
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment"
          },
          { name: "scope", type: "varchar", length: "8" },
          { name: "action", type: "varchar", length: "64" },
          { name: "actor_database_role", type: "text" },
          { name: "target_user_id", type: "int" },
          {
            name: "created_at",
            type: "timestamptz",
            default: "clock_timestamp()"
          }
        ]
      })
    );
    await queryRunner.createCheckConstraint(
      auditTable,
      new TableCheck({
        name: "CHK_authorization_audit_platform_scope",
        expression: `"scope" = 'PLATFORM'`
      })
    );
    await queryRunner.createCheckConstraint(
      auditTable,
      new TableCheck({
        name: "CHK_authorization_audit_platform_action",
        expression: `"action" IN ('PLATFORM_ADMIN_GRANTED', 'PLATFORM_ADMIN_REVOKED')`
      })
    );

    await queryRunner.query(`
      CREATE FUNCTION public.set_platform_admin(target_id integer, grant_admin boolean)
      RETURNS boolean
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        admin_role_id integer;
      BEGIN
        IF target_id IS NULL OR target_id < 1 OR grant_admin IS NULL THEN
          RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid platform role change';
        END IF;

        PERFORM 1 FROM public.users WHERE id = target_id FOR UPDATE;
        IF NOT FOUND THEN
          RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Target user not found';
        END IF;

        SELECT id INTO STRICT admin_role_id
        FROM public.roles WHERE code = 'PLATFORM_ADMIN' AND scope = 'PLATFORM';

        IF grant_admin THEN
          INSERT INTO public.user_roles (user_id, role_id, scope)
          VALUES (target_id, admin_role_id, 'PLATFORM')
          ON CONFLICT (user_id, role_id) DO NOTHING;
        ELSE
          DELETE FROM public.user_roles
          WHERE user_id = target_id AND role_id = admin_role_id AND scope = 'PLATFORM';
        END IF;

        IF NOT FOUND THEN
          RETURN false;
        END IF;

        INSERT INTO public.authorization_audit_events (scope, action, actor_database_role, target_user_id)
        VALUES (
          'PLATFORM',
          CASE WHEN grant_admin THEN 'PLATFORM_ADMIN_GRANTED' ELSE 'PLATFORM_ADMIN_REVOKED' END,
          SESSION_USER,
          target_id
        );
        RETURN true;
      END;
      $function$;
      REVOKE ALL ON FUNCTION public.set_platform_admin(integer, boolean)
      FROM PUBLIC, CURRENT_USER;
      REVOKE ALL ON TABLE public.authorization_audit_events FROM PUBLIC;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "DROP FUNCTION public.set_platform_admin(integer, boolean)"
    );
    await queryRunner.dropTable(auditTable);
  }
}
