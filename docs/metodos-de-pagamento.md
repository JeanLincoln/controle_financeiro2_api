# Catálogo pessoal de métodos de pagamento

O cadastro de uma conta cria, na mesma transação de banco, o usuário, seu papel básico de plataforma e os métodos Pix, Cartão de crédito, Cartão de débito, Dinheiro e Vale-alimentação. Os cinco métodos começam ativos. Se alguma gravação falhar, o cadastro é desfeito.

Cada método inicial tem um `default_code` interno e estável por usuário. Ao criar um método manualmente, o usuário envia apenas o nome, e o código fica nulo. Repetir o provisionamento preserva o ID, o nome configurado e o estado de arquivamento. A migration cria a tabela para o catálogo de novas contas.

## API

Todas as rotas usam o usuário da sessão. Confira o formato de um método na resposta.

```json
{ "id": 12, "name": "Pix", "isActive": true }
```

| Método e rota | Comportamento |
| --- | --- |
| `GET /payment-methods` | Lista os métodos ativos do usuário, ordenados por nome e ID. Usa `page` e `limit`, com máximo de 50 itens por página, e retorna `data` e `pagination`. Envie `includeArchived=true` para incluir os arquivados. |
| `GET /payment-methods/:paymentMethodId` | Consulta um método próprio, inclusive arquivado. |
| `POST /payment-methods` | Cria um método ativo. Retorna `201` com o registro. |
| `PUT /payment-methods/:paymentMethodId` | Renomeia um método próprio ativo. Retorna `200` sem corpo. |
| `DELETE /payment-methods/:paymentMethodId` | Arquiva um método próprio e preserva seu ID e nome para o histórico. Retorna `204`, inclusive ao repetir o arquivamento. |

POST e PUT recebem somente `name`, um texto com até 100 caracteres. A API remove espaços nas extremidades e retorna `400` se o nome ficar vazio. Campos extras e identificadores inválidos também retornam `400`. Um ID inexistente, de outro usuário ou arquivado na rota de edição retorna `404`.

Duas opções ativas do mesmo usuário precisam ter nomes distintos. A comparação usa o texto após remover espaços das extremidades e diferencia maiúsculas de minúsculas. Um conflito de nome retorna `409`. Depois de arquivar uma opção, é possível criar outra com o mesmo nome. Ela recebe um novo ID, e as referências históricas continuam apontando para a opção original.
