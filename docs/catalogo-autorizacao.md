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

Use `pnpm test:postgres` para validar o catálogo, as constraints e a
ausência de atribuições automáticas numa instância descartável.
