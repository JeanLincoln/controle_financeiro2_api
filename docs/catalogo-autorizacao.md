# Catálogo de autorização

A migration cria `roles`, `permissions`, `role_permissions` e `user_roles`.
Os catálogos usam IDs inteiros e códigos únicos. Os vínculos usam chaves
compostas que impedem pares duplicados. Chaves estrangeiras verificam o
escopo de cada papel e permissão. A coluna `scope` em `user_roles` é
restrita a `PLATFORM`; a associação de papéis de grupo aos participantes
terá seu próprio vínculo.

| Papel            | Escopo     | Permissões iniciais                                                                                                            |
| ---------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `PLATFORM_USER`  | Plataforma | Consultar e editar o próprio perfil                                                                                            |
| `PLATFORM_ADMIN` | Plataforma | Consultar e editar o próprio perfil                                                                                            |
| `GROUP_MEMBER`   | Grupo      | Consultar o grupo, criar despesa e editar despesa própria                                                                      |
| `GROUP_ADMIN`    | Grupo      | Ações de membro, corrigir despesa de outro ator, convidar, gerenciar convidados, remover membros comuns e editar configurações |
| `GROUP_OWNER`    | Grupo      | Ações de administrador, transferir propriedade, arquivar e gerenciar administradores                                           |

Reaplicar a carga do catálogo preserva os IDs e os pares já inseridos.
A carga é restrita ao catálogo. O cadastro cria vínculos em `user_roles`
para contas novas. O papel administrativo é atribuído por procedimento
autorizado. O acesso financeiro a um grupo depende do vínculo com o grupo,
das permissões de grupo e do recurso da operação.

## Sessão e perfil

| Método e rota | Resultado |
| --- | --- |
| `POST /users` | Cria a conta e o vínculo `PLATFORM_USER` em uma transação. Só emite o cookie de sessão depois da confirmação. Retorna 201 com a sessão. |
| `POST /auth/login` | Emite o cookie de sessão e retorna 200 com a sessão. |
| `GET /auth/me` | Revalida o cookie e retorna 200 com a sessão atual. Retorna 401 sem cookie e 403 com token inválido ou conta inexistente. |
| `GET /users/:userId` | Retorna 200 com o perfil do titular. Exige `platform.profile.read_own` e o ID da conta autenticada. |
| `PUT /users` | Atualiza o perfil da conta autenticada e retorna 200 sem corpo. Exige `platform.profile.update_own`. |

A sessão contém `id` e `permissions`, uma lista ordenada e sem duplicatas
dos códigos de plataforma atribuídos à conta. Com `platform.profile.read_own`,
também inclui `firstName`, `lastName`, `email`, `birthDate`, `createdAt`
e `updatedAt` no mesmo formato do perfil. Sem essa permissão, a sessão
contém apenas `id` e `permissions`. Contas sem vínculos retornam
`permissions: []`.

O cookie `Authorization` continua sendo enviado com `HttpOnly`, `Secure`
e `SameSite=Strict`. As permissões são consultadas no banco na leitura da
sessão e na autorização do perfil. A revogação produz efeito na próxima
requisição. A ausência de permissão ou o acesso ao perfil de outra conta
retorna 403. `GET /users` retorna 404. A resolução por código de usuário
será feita no fluxo de convites.

## Concessão e revogação de administrador

Use uma conexão direta com o PostgreSQL, na base confirmada, com um login
individual de operação aprovado para essa tarefa. Após aplicar a migration,
o responsável pelo banco usa a conta proprietária da função para conceder
apenas o privilégio de execução ao login aprovado. O login precisa de
`USAGE` no schema `public`. Conceda a execução somente a quem opera o
procedimento e mantenha a credencial de operação separada da credencial
da API.

```sql
GRANT EXECUTE ON FUNCTION public.set_platform_admin(integer, boolean)
TO operador_autorizado;
```

Com o login autorizado, informe o ID interno da conta e `true` para conceder
ou `false` para revogar. O exemplo usa o ID fictício `42`.

```sql
SELECT public.set_platform_admin(42, true) AS changed;
SELECT public.set_platform_admin(42, false) AS changed;
```

`changed = true` significa que o papel mudou e o evento foi gravado.
`changed = false` significa que o vínculo já estava no estado solicitado.
Um ID inexistente é rejeitado. A autorização é conferida no PostgreSQL,
e a função grava a alteração e o evento na mesma transação. A revogação
retira apenas `PLATFORM_ADMIN`. Permissões concedidas por `PLATFORM_USER`
continuam disponíveis.

A tabela `authorization_audit_events` guarda o escopo, a ação, o login
do banco que iniciou a sessão, o ID da conta afetada e o instante da mudança.
O acesso de leitura à tabela é administrado separadamente da execução da
função. O ID do alvo é guardado como referência histórica para preservar
os eventos após a exclusão da conta. A reversão da migration remove a
função e a tabela de auditoria.

Use `pnpm test:postgres` para validar o catálogo, as constraints e a
ausência de atribuições automáticas numa instância descartável.
