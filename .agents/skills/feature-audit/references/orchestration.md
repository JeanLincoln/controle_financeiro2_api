# Seleção e orquestração de especialistas

1. Em cada repositório, localize instruções de raiz e dos diretórios auditados. Confira o catálogo do host, a tabela de skills do projeto e os `SKILL.md` realmente disponíveis no escopo. Registre origem, caminho e área de aplicação. Uma menção em documentação não prova disponibilidade. Resolva nomes iguais pelo caminho e escopo.
2. Relacione os sinais no inventário aos critérios especializados. Antes de analisar uma unidade, leia integralmente os `SKILL.md` pertinentes àquela unidade e somente os recursos que eles exigirem para esse caso. Uma referência já lida pode ser reutilizada. Evite carregar simultaneamente especialidades alheias ao fluxo.
3. Registre qual especialista conduz cada critério e quais outras evidências o complementam. Exemplo financeiro: domínio estabelece a soma esperada, persistência verifica se as gravações são atômicas e testes demonstram o comportamento em falha. Uma mesma causa raiz pode atravessar os três.
4. Aplique a hierarquia de instruções da sessão e as regras de diretório no respectivo escopo. Em conflito, registre as fontes, a decisão e seu efeito. Use regras de edição, refatoração, teste ou deploy como critérios de inspeção dentro da auditoria de leitura. Nenhum especialista amplia permissões. Se um conflito permanecer materialmente irresolvido, prossiga nos pontos independentes e explicite a decisão pendente.
5. Quando uma especialidade faltar, registre a ausência e use os guias de pilares da etapa 5 e a validação de stack da etapa 6. Diferencie falta de especialista de falta de evidência. Marque a unidade como BLOQUEADO ou o pilar como NÃO VERIFICADO apenas quando a investigação em si estiver impedida.
6. Antes do parecer, confira as evidências entregues contra os arquivos e o estado auditado. Consolide locais, efeitos e pilares de uma mesma causa raiz sob um único ID. Registre skills, instruções e documentos realmente consultados na metodologia.

## Rotas verificadas neste projeto

Use estes nomes apenas onde estiverem disponíveis. Em outro projeto, descubra equivalentes pela responsabilidade. A coluna de competência orienta a seleção e preserva as convenções no seu documento de origem.

| Sinal de escopo | Skill local | Critério de sua responsabilidade |
| --- | --- | --- |
| Início de tarefa e instruções de diretório | `workflow-quality-gate` | Convenções e verificações da API |
| Import, binding, adapter ou mudança de camada | `architecture-solid` | Direção de dependências e responsabilidade |
| Fluxo TypeScript ou tipos | `clean-code-typescript` | Clareza e representação dos estados |
| Entrada HTTP, DTO, provider ou guard | `nestjs-best-practices` | Contrato efetivo na fronteira NestJS |
| Entidade, repositório ou migration | `typeorm-postgresql` | Query, transação, schema e versões coexistentes |
| Dinheiro, datas, grupo, recibo ou saldo | `financial-data-integrity` | Invariantes financeiras e histórico |
| Identidade, acesso, dado pessoal ou logs | `security` | Isolamento, autorização e proteção de dados |
| Cenário de regressão ou execução de suíte | `testing` | Ambiente, nível de teste e efeito observável |
| Volume, agregação, paginação ou diagnóstico | `performance-observability` | Custo de execução e visibilidade |
| CI, artefato, deploy, rollback ou retenção | `deployment-infrastructure` | Sequência operacional e compatibilidade |
| Swagger, regra documentada ou guia operacional | `documentation` | Correspondência entre documentação e comportamento |
| Contrarrevisão e simplificação proposta | `refactoring-and-review` | Consumidores, regressão e proporcionalidade |

A orquestradora mantém o inventário entre repositórios, os 20 pilares, o estado das unidades, a contrarrevisão e o parecer único. A skill pessoal `api-code-patterns`, identificada neste ambiente, complementa legibilidade em TypeScript quando estiver disponível e o recorte corresponder.
