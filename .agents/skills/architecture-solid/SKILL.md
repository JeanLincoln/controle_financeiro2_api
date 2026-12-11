---
name: architecture-solid
description: Define onde implementar regras e dependências na arquitetura da API, em src/domain, src/use-cases e src/infra.
---

# architecture-solid

- Siga os imports e as injeções de um fluxo vizinho. Localize o contrato em `src/domain`, a coordenação em `src/use-cases` e os detalhes de Nest, HTTP e banco em `src/infra`. Preserve a direção de dependências usada pelo projeto.
- Coloque regras de negócio na operação que possui o contexto para aplicá-las. Deixe parsing HTTP, serialização e código específico do ORM nas fronteiras. Em um fluxo multi-etapa, deixe explícito qual camada controla autorização, persistência e resultado.
- Reuse o contrato de repositório ou adapter existente quando a operação já cabe nele. Justifique uma nova interface com um limite real, como uma dependência externa ou uma fronteira transacional.
- Ao mudar um contrato de domínio, percorra as implementações, o binding no módulo, os stubs e os consumidores. Confira se falhas e resultados chegam aos mesmos pontos previstos.
