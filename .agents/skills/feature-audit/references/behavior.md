# Comportamento, falhas e testes

## P01 — Requisitos e completude funcional

Para cada requisito e critério de aceite, registre fonte, implementação, teste, estado e evidência na matriz de requisitos. Compare comportamento esperado e implementado nos casos usuais, nos limites e em estados inválidos. Procure comportamentos ausentes, parciais ou não solicitados, regras contraditórias e incompatibilidade com funcionalidades existentes. Marque como inferência o que depender apenas da leitura do código e indique que decisão humana falta para avaliar o requisito.

## P07 — Regras de negócio

- Identifique a fonte de verdade e as invariantes entre entidades. Siga a validação das entradas, limites, restrições e transições de estado. Compare caminhos que decidem a mesma regra para detectar duplicação ou contradição.
- Percorra cenários válidos e inválidos, manualmente e por testes seguros quando disponíveis. Observe o estado gravado e o devolvido se a operação parar no meio, for repetida, cancelada ou revertida. Considere o efeito sobre operações históricas.
- Confira precisão numérica, unidades e pontos de arredondamento. Para regras temporais, diferencie data civil e instante e verifique os efeitos do fuso, do calendário e de seus limites.

## P13 — Tratamento de erros

Trace uma falha esperada do domínio e uma exceção inesperada desde a origem até o consumidor. Verifique captura, propagação, mensagens, códigos e feedback ao usuário. Identifique capturas excessivamente genéricas, erros ignorados, mensagens inconsistentes ou detalhes internos expostos. Para cada falha parcial relevante, verifique qual estado permite recuperação, se há rollback e se recursos são liberados.

## P14 — Testes e qualidade

- Para cada fluxo crítico, ligue o cenário e a regra a testes unitários, de integração, ponta a ponta, de contrato e de regressão, onde fizerem sentido. Registre os casos cobertos e descobertos, inclusive caminhos condicionais, entradas negativas e limites.
- Confira isolamento, determinismo, fixtures, dependências simuladas e qualidade das asserções. Identifique fragilidade, redundância, mocks que substituem o próprio comportamento em avaliação e testes acoplados a detalhes internos.
- Pergunte qual asserção falharia se a regra central fosse violada. Aponte falsos positivos concretos e descreva o estímulo e o efeito observável que um teste melhor deveria distinguir. Interprete percentuais de cobertura junto com cenários e asserções.
