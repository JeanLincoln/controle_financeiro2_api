# Contratos, integrações e experiência do usuário

## P15 — Tipagem e contratos

Compare tipos de entrada e saída com os dados realmente recebidos, validados, persistidos e retornados. Localize onde `any`, type assertions ou non-null assertions escondem entradas ausentes ou incompatíveis. Examine nullability, estados inválidos representáveis, tipos duplicados ou excessivamente complexos, generics desnecessários e inconsistências entre contratos. Identifique separadamente o que o compilador verifica e qual validação em runtime efetivamente protege cada entrada externa.

## P16 — APIs e integrações

- Rastreie os consumidores de cada contrato alterado, inclusive em outros repositórios e na comunicação entre front-end e back-end. Compare versões, DTOs, formatos de entrada e saída, serialização, semântica dos métodos e códigos HTTP, filtros e paginação. Identifique que chamada existente falharia após uma mudança incompatível.
- Acompanhe chamadas a serviços externos nos caminhos de sucesso e falha. Confira timeouts, retries, idempotência e como o retorno chega ao consumidor quando a dependência falha ou a operação é repetida.

## P17 — Front-end e experiência do usuário

- Siga os dados do formulário à requisição e à renderização. Avalie componentização, separação de apresentação e regras de negócio, propriedade do estado, duplicação, estado derivado, sincronização, cache e invalidação.
- Quando presentes, examine hooks, effects e suas dependências, closures com estado obsoleto e corridas entre requisições. Avalie re-renderizações e memoização desnecessária. Recomende otimizações apenas quando houver um custo relevante demonstrado.
- Percorra estados de carregamento, vazio, erro e sucesso, incluindo feedback visual. Confira acessibilidade, navegação por teclado, responsividade, compatibilidade entre navegadores e consistência com o design system. Se houver SSR e CSR, examine a fronteira de renderização e a hidratação.
