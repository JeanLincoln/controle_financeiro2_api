# controle_financeiro2_api

API NestJS/TypeScript com TypeORM, PostgreSQL e Jest. A CI e o deploy usam GitHub Actions, S3, SSM e EC2.

## Fluxo de trabalho

1. Ao iniciar uma tarefa neste repositório, leia [`workflow-quality-gate`](.agents/skills/workflow-quality-gate/SKILL.md) antes de executar o trabalho.
2. Use a tabela abaixo e os `AGENTS.md` dos diretórios afetados para escolher as skills pertinentes. Abra os respectivos `SKILL.md` antes de executar a parte da tarefa a que se aplicam. Consulte outras skills se o escopo se revelar maior durante a inspeção.
3. Confira as convenções, o estado do Git e os consumidores afetados. Preserve alterações já presentes e entregue a menor mudança que cumpra o pedido.
4. Para alterações, execute as verificações aplicáveis e use [`refactoring-and-review`](.agents/skills/refactoring-and-review/SKILL.md) para revisar o diff. Na entrega, informe o que foi validado e as limitações relevantes.

## Skills por tipo de tarefa

| Quando consultar | Skill |
| --- | --- |
| Qualquer tarefa no repositório | [`workflow-quality-gate`](.agents/skills/workflow-quality-gate/SKILL.md) |
| Auditoria técnica completa de uma feature, revisão multidimensional ou avaliação de prontidão para produção | [`feature-audit`](.agents/skills/feature-audit/SKILL.md) |
| Código TypeScript novo ou alterado | [`clean-code-typescript`](.agents/skills/clean-code-typescript/SKILL.md) |
| Limites entre domínio, casos de uso, contratos e infraestrutura | [`architecture-solid`](.agents/skills/architecture-solid/SKILL.md) |
| Endpoints HTTP, DTOs, validação, guards e módulos NestJS | [`nestjs-best-practices`](.agents/skills/nestjs-best-practices/SKILL.md) |
| Repositórios, consultas, schema, migrations e transações do banco | [`typeorm-postgresql`](.agents/skills/typeorm-postgresql/SKILL.md) |
| Valores, datas, transações financeiras, parcelamento e idempotência | [`financial-data-integrity`](.agents/skills/financial-data-integrity/SKILL.md) |
| Sessão, autenticação, autorização, isolamento de dados, segredos e logs | [`security`](.agents/skills/security/SKILL.md) |
| Testes, reprodução de regressões e escolha de verificações da API | [`testing`](.agents/skills/testing/SKILL.md) |
| Latência, paginação, dashboards, queries caras e observabilidade | [`performance-observability`](.agents/skills/performance-observability/SKILL.md) |
| CI, artifacts, AWS, deploy, health check, retenção e rollback | [`deployment-infrastructure`](.agents/skills/deployment-infrastructure/SKILL.md) |
| Refatoração, revisão de código e revisão final de alterações | [`refactoring-and-review`](.agents/skills/refactoring-and-review/SKILL.md) |
| Swagger, contratos, guias operacionais e documentação de regras | [`documentation`](.agents/skills/documentation/SKILL.md) |
