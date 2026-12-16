---
name: refactoring-and-review
description: Revisa o diff da API e simplifica TypeScript preservando contratos HTTP, integridade financeira e fronteiras de persistência.
---

# refactoring-and-review

- Leia o diff completo da mudança e siga cada entrada relevante até o efeito externo. Confira se o resultado pedido passa pelo fluxo normal e se chamadores existentes mantêm o comportamento esperado.
- Priorize perda de dados, autorização, falha parcial, compatibilidade de schema, contrato HTTP e regressão verificável. Confira os caminhos de sucesso e falha, além de repetição e concorrência quando fizerem diferença.
- Simplifique duplicação que representa a mesma regra. Elimine abstrações ou ramos adicionados sem função clara. Antes de remover código existente, confira os usos e estados possíveis.
- Em revisão solicitada, cite arquivo, linha, cenário e impacto de cada achado. Ao finalizar implementação, confira se os testes executados abrangem o risco principal e registre limitações concretas.
