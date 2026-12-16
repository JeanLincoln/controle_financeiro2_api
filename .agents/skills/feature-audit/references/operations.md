# Desempenho, resiliência e operação

## P10 — Performance

Siga a operação de maior custo no volume relevante. Examine complexidade temporal e espacial, loops e trabalho redundantes, consultas excessivas, dados carregados sem uso, ausência de paginação e chamadas externas repetidas. Identifique alocações, crescimento de memória e possíveis vazamentos, bloqueio de execução, paralelismo inadequado, custo de serialização e uso do cache. No cliente, examine tamanho do bundle e renderizações evitáveis. Vincule afirmações sobre latência ou consumo à medição, carga e ambiente observados. Descreva como risco estático qualquer custo ainda sem medição.

## P11 — Escalabilidade

Parta dos volumes atuais e esperados de dados e usuários simultâneos. Localize limites de processamento, consumo e tamanho do pool de conexões, trabalho em lote, filas, estado local e gargalos compartilhados. Avalie capacidade horizontal e vertical e seus custos operacionais. Para propor novos serviços, filas distribuídas ou infraestrutura, indique qual limite observado justifica o investimento.

## P12 — Confiabilidade e resiliência

Percorra o estado da operação sob concorrência, repetição, timeout, cancelamento, interrupção e indisponibilidade de uma dependência interna ou externa. Examine idempotência, condições de corrida, retries e processamento de eventos duplicados ou fora de ordem. Para cada falha parcial, identifique o que ficou gravado, quando a consistência eventual é restabelecida, como ocorre a recuperação ou compensação e quais recursos podem vazar. Verifique a integridade dos dados no estado final.

## P18 — Observabilidade

Escolha uma falha plausível e reconstrua como seria diagnosticada em produção a partir dos sinais já disponíveis. Examine qualidade, nível e contexto das mensagens, correlação entre operações, métricas, tracing e alertas. Indique o ponto em que a rastreabilidade se perde, o sinal que falta, onde ruído excessivo prejudica o diagnóstico ou onde há risco de exposição de dados sensíveis.

## P19 — Infraestrutura, CI/CD e dependências

- Confira configurações por ambiente, variáveis necessárias e gerenciamento de secrets sem revelar seus valores. Confronte dependências adicionadas e suas versões com o uso real, o lockfile, a compatibilidade e as informações disponíveis sobre vulnerabilidades.
- Trace build, integração contínua, artefato e pipeline de deploy até a inicialização e os health checks. Verifique compatibilidade de arquitetura de hardware e sistema operacional, ordem de inicialização, execução de migrations, coexistência de versões e estratégia de rollback.
- Avalie consumo de recursos, impactos operacionais e financeiros da mudança a partir de configurações e evidências. Faça a análise de deploy e recuperação em leitura.
