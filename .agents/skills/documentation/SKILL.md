---
name: documentation
description: Atualiza Swagger, documentação de regras financeiras, notas de migrations e instruções de operação quando o comportamento da API muda.
---

# documentation

- Localize o documento já usado para a área. Compare o texto com DTOs, controllers, testes, configurações e scripts do checkout para identificar exatamente o que mudou.
- Em contratos, registre método, rota, parâmetros, resposta e erros que mudaram. Use valores sintéticos que preservem unidade monetária, formato de data, nullabilidade e condições de omissão.
- Em regra financeira, documente o efeito observável, inclusive resultados sobre grupo, parcela e relatórios quando houver impacto. Aproveite exemplos reproduzíveis pelos testes próximos.
- Para operação, registre pré-condições, sinal de sucesso, diagnóstico e diferença entre rollback de aplicação e recuperação de dados. Mantenha uma fonte principal para cada procedimento.
