---
name: testing
description: Planeja e executa verificações da API com Jest, stubs, testes HTTP ou testes Bash dos scripts de deploy.
---

# testing

- Use os arquivos `.spec.ts` e os stubs em `test/stubs/` como referência. Teste a partir da camada que observa o efeito. Use casos de uso para regras, DTO ou HTTP para validação de borda, e banco de teste para transações, constraints ou migrations.
- Para defeitos, descreva a entrada e o resultado que distinguem a regressão e cubra a condição no teste mais próximo. Em gravações compostas, exercite a falha intermediária ou concorrência quando o risco depende delas.
- Use `pnpm exec jest --runInBand caminho/do/teste.spec.ts` para um recorte e `pnpm test:ci` para a suíte. Confira a configuração e a infraestrutura de banco antes de usar `pnpm test:e2e`. Use os comandos de `ops/deploy/tests/` adotados pelo CI ao alterar shell.
- Mantenha o teste determinístico. Controle datas, IDs e respostas externas quando interferem na regra e use ambiente de teste para efeitos persistentes. Informe o que ficou sem cobertura de execução.
