---
name: clean-code-typescript
description: Escreve e revisa TypeScript legível na API, com nomes de domínio, tipos precisos e fluxo simples em casos de uso, DTOs, repositórios ou utilitários.
---

# clean-code-typescript

- Leia uma implementação próxima que resolva o mesmo tipo de problema. Use os nomes, aliases, DTOs, adapters e convenções existentes quando expressam o comportamento pedido.
- Dê nome ao conceito de domínio. Nomes como `ownerId` e `installmentAmountInCents` explicitam significado e unidade. Use retornos antecipados para falhas que encerram o fluxo e deixe a operação principal visível.
- Declare variáveis com `const`. Use `let` somente quando a reatribuição for indispensável e mantenha a variável no menor escopo possível. Em testes, prefira criar as dependências de cada cenário com uma função que devolva uma fixture.
- Defina funções e métodos do projeto com um único objeto de parâmetros nomeados e chame-os com um objeto, também quando houver um só dado de entrada. Por exemplo, `execute({ userId, transactionId })`. Respeite assinaturas exigidas por frameworks, bibliotecas e callbacks de APIs nativas.
- Use tipos inline somente para objetos de parâmetros pequenos e fáceis de ler na assinatura. Quando o objeto tiver vários campos ou incluir callbacks e estruturas aninhadas que dificultem a leitura, declare um `type` ou uma `interface` com nome próprio e use-o na assinatura.
- Modele estados válidos com os tipos disponíveis. Quando `null`, `undefined` e omissão têm efeitos diferentes, mantenha a distinção até a fronteira que toma a decisão. Valide entradas externas antes de assumir o tipo em tempo de execução.
- Extraia uma função quando o nome revelar uma regra, a etapa merecer teste isolado ou houver repetição com a mesma semântica. Mantenha uma transformação curta junto de seu uso quando a leitura já é clara.
- Revise todos os usos antes de remover um método ou mudar um tipo compartilhado. Mantenha o diff concentrado e verifique lint com `pnpm lint:check`.
