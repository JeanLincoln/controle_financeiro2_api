---
name: financial-data-integrity
description: Preserva valores monetários, datas, parcelamento, idempotência e consistência de transações e agregações financeiras.
---

# financial-data-integrity

- Identifique a representação de valores, sinais, datas civis e instantes em cada fronteira. Use o formato de persistência já adotado e faça cálculos monetários em representação exata compatível com ele. Preserve a unidade e o arredondamento no contrato público.
- Para parcelamento, confirme a distribuição de centavos e a regra de datas a partir dos utilitários, do contrato e dos testes. Exercite mês curto, data no fim do mês e igualdade entre o valor total e a soma das parcelas quando forem aplicáveis.
- Identifique quais operações afetam uma transação, uma parcela ou o grupo. Considere registros legados sem vínculo e confira o impacto em listagem, filtros e agregações do dashboard.
- Para criação repetida ou concorrente, confirme quando a persistência e o registro de idempotência precisam ser atômicos. Verifique o retorno em repetição válida, mudança de intenção e falha parcial conforme o contrato existente.
