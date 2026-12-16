---
name: performance-observability
description: Investiga latência, consultas PostgreSQL, agregações, paginação e visibilidade operacional na API.
---

# performance-observability

- Identifique a operação lenta, a forma da entrada, a cardinalidade e o trecho que consome tempo. Em banco, inspecione a consulta antes de sugerir índice. Use plano de execução e volumes representativos em ambiente autorizado.
- Procure consultas por item, joins que duplicam linhas, seleção excessiva e agregação repetida. Ao reduzir trabalho, verifique que filtros, isolamento, ordenação e resultado financeiro permanecem equivalentes.
- Mantenha paginação estável com desempate compatível com o contrato. Observe quantidade de consultas e comportamento com páginas vazias, últimas páginas e empates.
- Deixe falhas distinguíveis por etapa e acrescente contexto operacional que permita localizar a execução, sem registrar segredos ou dados de transações. No deploy, mantenha status e código de saída observáveis mesmo com logs truncados.
