---
name: typeorm-postgresql
description: Altera queries, entidades persistidas, repositórios, migrations e transações TypeORM com PostgreSQL.
---

# typeorm-postgresql

- Compare a entidade e os mapeamentos atuais com `typeorm/data-source.ts`, as migrations e as consultas do repositório. Considere linhas pré-existentes e o schema efetivamente implantado antes de acrescentar coluna, constraint ou índice.
- Em operações atômicas, use o gerenciador transacional para todas as leituras e escritas que precisam da mesma transação. Se concorrência ou repetição puder gerar duplicatas, confirme a garantia no banco e o comportamento após conflito.
- Mantenha no arquivo do repositório a lógica de persistência usada exclusivamente por ele. No repositório de transações, a consulta e a gravação do recibo de idempotência fazem parte da mesma operação de criação e usam o mesmo gerenciador transacional.
- Confira filtros por usuário, parâmetros de consulta, cardinalidade dos joins e ordem determinística em paginação. Para índices ou agregações que mudam, examine a consulta real e o custo em ambiente autorizado.
- Avalie compatibilidade com a versão da aplicação que ainda pode estar em execução durante a migration ou após rollback. Planeje backfill, expansão ou contração conforme o impacto. Use banco local de teste ou ambiente explicitamente autorizado para validar migrations.
