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

Os nomes das permissões são identificadores para a autorização futura.
Reaplicar a carga do catálogo preserva os IDs e os pares já inseridos.
A carga não cria vínculos em `user_roles`, não concede administração a
nenhuma conta e não altera as rotas atuais. As permissões de grupo serão
verificadas junto ao vínculo e ao recurso da operação. Um papel de
plataforma não concede acesso financeiro a grupos.

Use `pnpm test:postgres` para validar o catálogo, as constraints e a
ausência de atribuições automáticas numa instância descartável.
