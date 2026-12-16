# Validação da stack e verificações práticas

## 6. Verificar o uso da tecnologia instalada

Leia manifestos, lockfiles, configuração efetiva, CI e exemplos vizinhos. Consulte convenções oficiais para as versões identificadas. Avalie apenas tecnologias presentes e siga o contrato de uma extremidade à outra.

| Sinal | O que confrontar |
| --- | --- |
| React, Next.js ou UI equivalente | Ciclo de vida, estado e efeitos, fronteiras client/server, dados serializáveis, renderização e hidratação, contratos com a API |
| TypeScript, tipos gerados, DTO e schema | Assinaturas versus dados externos, coerção e validação em runtime, sincronismo entre gerador, schema e consumidores |
| NestJS ou servidor em camadas | Ciclo de vida e escopo de serviços, tokens e injeção de dependências, middlewares, guards, pipes, interceptors, controllers, serviços e repositórios |
| PostgreSQL, Prisma, TypeORM ou equivalente | Consultas e relações reais, gerenciador e fronteira transacional, compatibilidade entre schema, migrations, dados e versões em convivência |
| Sistema financeiro | Precisão e unidade monetária, ponto do arredondamento, soma de parcelas e saldos, datas e recorrências, estornos, lançamentos coerentes, duplicidade, reprocessamento e idempotência. Siga alterações retroativas e concorrentes até o saldo e a trilha de auditoria |

## 7. Escolher e executar comandos

1. Identifique os comandos previstos pelo projeto para lint sem correção, checagem de tipos, build, testes unitários, integração e ponta a ponta, cobertura, análise estática, dependências vulneráveis, schema e migrations. Inspecione scripts, hooks, configurações, destinos de banco/rede, caches, artefatos e credenciais antes de executar. Omita valores sensíveis da evidência.
2. Execute todas as verificações aplicáveis, seguras e autorizadas com as dependências disponíveis. Se faltar uma dependência, registre o bloqueio ou use o ambiente isolado cuja preparação o solicitante autorizou. Encaminhe cache e saída gerada para local temporário privado fora do checkout ou valide em cópia descartável autorizada que preserve o estado efetivamente auditado. Confirme que o comando não toca ambiente externo, código, testes, configurações, snapshots ou lockfile. Migrations somente em banco descartável isolado. Sem ambiente verificável, registre o bloqueio e continue a análise estática. Nunca ajuste o ambiente ou a implementação para obter um resultado verde.
3. Registre comando exato sanitizado, repositório/revisão, ambiente, resultado, evidência, erros, warnings e observações. Use **PASSOU** ou **FALHOU** para comandos concluídos com observação direta, **BLOQUEADO** para impedimento concreto, **NÃO EXECUTADO** para o que não foi rodado e **NÃO APLICÁVEL** para o que não se aplica. Explique o motivo e a evidência alternativa quando possível. Não converta simples leitura de teste ou resultado em outra revisão em execução local.
4. Compare falhas com base ou registros compatíveis, em condições equivalentes e seguras. Indique origem indeterminada se não houver comparação suficiente. Um erro de infraestrutura pode impedir a verificação do comportamento. Diga o que a execução mediu e o que ainda depende de evidência; registre hipóteses de desempenho separadamente de medições. Considere o risco residual na decisão final.
