# Validação das escritas financeiras

## Categorias, origens e subcategorias

As rotas exigem uma sessão autenticada e recebem um objeto JSON com os mesmos campos na criação e na edição.

| Catálogo | Criação | Edição |
| --- | --- | --- |
| Categoria | `POST /categories` | `PUT /categories/:categoryId` |
| Origem | `POST /origin` | `PUT /origin/:originId` |
| Subcategoria | `POST /sub-categories/:categoryId` | `PUT /sub-categories/:categoryId/:subCategoryId` |

| Campo | Tipo e limite | Obrigatoriedade |
| --- | --- | --- |
| `name` | Texto não vazio de até 100 caracteres | Obrigatório em todos os catálogos |
| `description` | Texto ou `null`. Aceita `""` | Opcional em todos os catálogos |
| `color` | Texto não vazio de até 7 caracteres | Obrigatório em todos os catálogos |
| `icon` | Texto não vazio de até 255 caracteres | Obrigatório em todos os catálogos |

Ao editar, omitir `description` preserva o valor, e enviar `null` limpa a descrição. Na criação, a descrição omitida fica nula.

O usuário vem da sessão. Em subcategorias, a categoria de destino vem de `:categoryId` e deve pertencer ao usuário. A edição pode mover a subcategoria para outra categoria do mesmo usuário. Campos como `id`, `userId`, `categoryId`, `createdAt` e objetos de relacionamento retornam `400 Bad Request` quando enviados no corpo. Campos ausentes quando obrigatórios, valores com tipo incompatível e textos acima do limite também retornam `400`. As verificações do recurso na URL preservam as respostas `403` para recurso de outro usuário e `404` para recurso inexistente.

Exemplo de corpo da criação ou edição pelo formulário WEB.

```json
{
  "name": "Supermercado",
  "description": "",
  "color": "#aabbcc",
  "icon": "cart"
}
```

## Lançamentos

`POST /transaction` e `PUT /transaction/:transactionId` recebem os campos abaixo.

| Campo | Tipo e limite | Obrigatoriedade |
| --- | --- | --- |
| `name` | Texto não vazio de até 255 caracteres | Obrigatório |
| `description` | Texto de até 255 caracteres ou `null`. Aceita `""` | Opcional. Omitir preserva o valor na edição, e `null` limpa o valor |
| `type` | `INCOME` ou `EXPENSE` | Obrigatório |
| `amount` | Valor em reais de 0,01 a 99.999.999,99 e até duas casas decimais. A API também aceita o formato numérico em texto usado por clientes existentes | Obrigatório |
| `transactionDate` | Dia `YYYY-MM-DD` ou data/hora ISO. Na criação parcelada, use somente `YYYY-MM-DD` | Obrigatório |
| `originId` | Inteiro JSON de 1 a 2.147.483.647 | Obrigatório |
| `paymentMethodId` | Inteiro JSON no mesmo intervalo | Obrigatório no POST. No PUT, omitir preserva o método de cada lançamento e enviar um ID o aplica à seleção |
| `categoriesIds`, `subCategoriesIds` | Listas de inteiros JSON no mesmo intervalo. Envie `[]` quando não houver seleção | Obrigatórios |

Somente no POST, envie `idempotencyKey` como UUID. O campo opcional `confirmDuplicate` aceita apenas os booleanos JSON `true` e `false`. Para parcelar, envie o objeto opcional `installments` com `count`, um inteiro JSON de 2 a 120. Se enviados, `confirmDuplicate` e `installments` não aceitam `null`.

O PUT recebe `scope`, `changeAmount` e `changeDate` na URL. Os dois últimos aceitam os valores `true` e `false` na query e, quando omitidos, equivalem a `false`. O corpo da edição recebe os campos comuns da tabela. O número da parcela, o grupo e a chave de criação não são campos de edição.

A API retorna `400 Bad Request` para campos extras, tipos inválidos ou relações enviadas como objetos. Para origem, categoria e subcategoria, referência inexistente retorna `404` e referência de outro usuário retorna `403`. Método inexistente ou de outro usuário retorna `404`.

Um método deve estar ativo para ser associado a um lançamento novo ou para substituir o método atual. Atribuir um método arquivado retorna `400`. Na edição, omitir o campo preserva cada referência, inclusive arquivada. Enviar o mesmo ID é aceito quando todas as parcelas selecionadas já têm esse método. Em listagens, detalhe e páginas de parcelamento, a API retorna `paymentMethodId` e `paymentMethod` com `id`, `name` e `isActive`.

Veja as [respostas, regras de parcelamento e idempotência](parcelamento.md).
