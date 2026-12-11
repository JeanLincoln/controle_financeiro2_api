---
name: workflow-quality-gate
description: Inicia tarefas na API Controle Financeiro 2 e orienta a seleção das skills, a inspeção do fluxo afetado e as verificações antes da entrega.
---

# workflow-quality-gate

1. Leia o `AGENTS.md` da raiz e as instruções do diretório afetado. Use a tabela da raiz para abrir os `SKILL.md` pertinentes antes de executar a tarefa. Para pedidos que cruzam camadas, selecione as skills de todas as fronteiras que vão mudar.
2. Leia o estado do Git e o diff da área afetada. Preserve as mudanças já presentes. Trace a entrada real, os chamadores e os testes próximos. Para HTTP, siga controller, caso de uso, persistência e resposta conforme o trecho que vai mudar.
3. Identifique o resultado esperado e o menor recorte que o entrega. Antes de ajustar um contrato, confira os consumidores, os dados históricos e a compatibilidade durante a implantação.
4. Execute as verificações que cobrem o comportamento afetado. Use `pnpm lint:check` para lint sem escrita, `pnpm test:ci` para Jest, `pnpm build` para compilação e as verificações específicas do CI quando houver mudanças no deploy.
5. Antes de entregar uma alteração, abra `refactoring-and-review`, revise o diff e informe as verificações executadas e as limitações de validação. Em uma tarefa só de leitura, entregue a análise com o alcance das verificações que fez.
