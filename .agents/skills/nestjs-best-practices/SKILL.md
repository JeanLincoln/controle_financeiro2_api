---
name: nestjs-best-practices
description: Altera endpoints NestJS, DTOs, validação HTTP, guards, módulos, providers e documentação Swagger da API.
---

# nestjs-best-practices

- Abra `src/infra/config/main.ts` e procure a configuração de pipes e de exceções. Ao alterar entrada HTTP, acompanhe os DTOs, transformações e guards envolvidos. Query, path params e body chegam pela rede e precisam das validações que o contrato promete.
- Mantenha controller e módulo focados na fronteira HTTP e na composição. Ligue providers aos tokens existentes e preserve a ordem entre autenticação, validação, execução e serialização.
- Preserve método, rota, status, payload e formato de erro para consumidores existentes, salvo mudança de contrato explícita. Atualize a descrição Swagger quando o contrato efetivo mudar.
- Valide os caminhos de sucesso e erro no nível que exercita a mudança. Teste DTO ou HTTP para verificar coerção, campo ausente, rejeição ou status, conforme o caso.
