# Transações parceladas

Cada parcela é uma transação, vinculada a `transaction_installment_groups`. Transações antigas conservam seus dados e recebem metadados nulos. O grupo registra total e quantidade originais; o total atual é a soma das parcelas existentes.

## Regras

- Receitas e despesas mensais, entre 2 e 120 parcelas.
- Total entre R$ 0,02 e R$ 99.999.999,99; cada parcela deve ter pelo menos R$ 0,01.
- Divisão em centavos inteiros; resto distribuído nas primeiras parcelas.
- A data é ancorada no dia original: 31/01, 28 ou 29/02, 31/03.
- Datas do cronograma usam `YYYY-MM-DD` e são armazenadas à meia-noite UTC. O front preserva o dia agendado ao exibir uma parcela. Os campos `createdAt` e `updatedAt` representam instantes e podem ser exibidos na hora local.
- Não há indicação de pagamento, juros, faturas ou recorrência infinita.
- Exclusão parcial preserva numeração e valores. O grupo é removido quando fica vazio.

## Contratos

Consulte os [campos e erros das escritas financeiras](escritas-financeiras.md).

`POST /transaction` cria uma transação avulsa ou parcelada. Os dois modos recebem os campos comuns (`name`, `description`, `type`, `originId`, `categoriesIds`, `subCategoriesIds`), `amount` e `transactionDate`. A criação avulsa mantém o status 201 sem corpo. Para parcelar, envie `installments: { "count": 3 }`. Nesse caso, `amount` é o total, `transactionDate` é a primeira data em `YYYY-MM-DD` e a resposta 201 contém `{ groupId, installmentsCount }`.

O UUID `idempotencyKey` é obrigatório no corpo JSON para criar uma transação avulsa ou parcelada. Uma chave ausente ou inválida retorna `400 Bad Request`. Depois de validar o corpo, o caso de uso carrega a origem, as categorias e as subcategorias informadas e verifica se pertencem ao usuário autenticado. Essa verificação ocorre antes de consultar o recibo sob lock. Uma associação excluída retorna `404 Not Found`, inclusive em um reenvio. Uma associação de outro usuário retorna `403 Forbidden`.

A tabela `financial_command_receipts` usa a chave composta pelo usuário e pelo UUID. O recibo identifica os dados normalizados, a operação e o contexto privado ou de grupo. Com as associações válidas, o mesmo pedido autenticado reproduz a resposta original. Reusar a chave com outro valor, número de parcelas, modo ou contexto retorna `409 Conflict`. O recibo permanece após a exclusão do lançamento, impedindo recriação em reenvios atrasados. Para uma nova criação intencional, use outro UUID. O lançamento e o recibo são gravados na mesma transação de banco.

Na criação privada com uma chave nova, a API procura nos recibos um cadastro concluído pelo mesmo usuário e com os mesmos dados nos últimos 60 segundos. Quando existe um, responde `409` com o código `TRANSACTION_DUPLICATE_CONFIRMATION_REQUIRED` e aguarda confirmação. Ao escolher **Criar mesmo assim**, o cliente reenvia o mesmo corpo e UUID com `confirmDuplicate: true`. O recibo é gravado ao concluir a criação, e reenvios devolvem a resposta original mesmo fora da janela de 60 segundos.

`GET /transaction/installments/:groupId?page=1&limit=12` retorna `group`, `currentTotalAmount`, `remainingCount`, `data` e `pagination` no padrão existente. A paginação aceita até 50 registros. Grupo de outro usuário retorna 404.

Leituras de transações incluem `installmentGroupId`, `installmentNumber` e `installmentGroup` (contendo `installmentsCount`). Não carregam parcelas irmãs.

`PUT /transaction/:transactionId` e `DELETE /transaction/:transactionId` aceitam `scope=SINGLE|THIS_AND_FOLLOWING|ALL`, com padrão SINGLE. A seleção segue o número original, nunca a data atual.

No PUT coletivo, `changeAmount=true` aplica `amount` a cada parcela; `changeDate=true` reprograma o cronograma a partir da primeira parcela selecionada. Ambos são falsos por padrão, preservando centavos e datas em edições de metadados. Lacunas de numeração preservam seus intervalos mensais. Em SINGLE, valor e data são atualizados normalmente. A quantidade e a numeração não são editáveis.

As operações exigem autenticação e verificam a propriedade da transação e das associações utilizadas. Na consulta, edição ou exclusão por ID, o DTO valida o parâmetro. O caso de uso de busca retorna `404` se a transação não existir ou `403` se pertencer a outro usuário. Toda mutação de grupo usa bloqueio pessimista e transação de banco. Gravações comuns continuam nos casos de uso existentes, com campos explícitos e rejeição de metadados não permitidos.

O gráfico em `GET /dashboard/transaction-graph` recebe `startDate` e `endDate` em `YYYY-MM-DD`, ambos inclusivos no calendário UTC. A resposta contém dias no mesmo formato. O saldo e os rankings usam meses em UTC.

## Implantação

1. Fazer backup conforme o processo de deploy do ambiente.
2. Executar `pnpm migration:up`. Em uma base de teste com registros cujo horário anterior precise ser preservado, definir `TRANSACTION_LEGACY_TIMEZONE` com o fuso em que as datas foram gravadas.
3. Publicar a API e validar em `POST /transaction` uma criação avulsa e uma parcelada com UUID. Depois, publicar o front-end com o mesmo contrato.
4. Verificar as criações avulsa e parcelada, a paginação do grupo e o dashboard.

A migration de parcelamento converte `transaction_date` para `timestamptz`. A migration `1796947200000-use-timestamptz-for-transaction-audit.ts` faz o mesmo com `created_at` e `updated_at`. O processo da API e as sessões PostgreSQL da API e do executor de migrations usam UTC. O rollback do primeiro lançamento deve partir de um par de versões da API e do front com o mesmo contrato de transações. O `down` da migration de parcelamento remove vínculos e recibos e se destina a bases descartáveis quando esses dados podem ser perdidos.

A migration `1798489962037-rename-financial-command-receipts.ts` renomeia a tabela mantendo as linhas e a chave primária. A nova comparação de intenção vale para recibos gravados pelo C02f em diante. A API retorna `409` ao receber uma chave de um recibo gravado no formato anterior. Aplique a migration e ative a versão correspondente da API na mesma janela de publicação.

## Validação

- `pnpm build`
- `pnpm exec eslint src test typeorm`
- `pnpm exec jest --runInBand`
- Os testes unitários da feature ficam nas suítes dos respectivos casos de uso, DTOs e funções de cronograma.

As verificações de concorrência, rollback e migração requerem PostgreSQL. Execute-as em uma base descartável.
