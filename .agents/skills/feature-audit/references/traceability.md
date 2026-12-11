# Rastreabilidade do protocolo original

Matriz de manutenção para conferir a transformação do anexo **Auditoria técnica completa de feature**. Os localizadores são as linhas do original (SHA-256 `855abedc526dc1cbb68bd4c239797019cad1ec8d29b7e3244d4d9c5a1c28517c`). O protocolo pode ser executado usando apenas os arquivos da skill.

## Objetivo e sequência

| Origem | Responsabilidade preservada | Arquivo e ponto de aplicação |
| --- | --- | --- |
| §1, L3–23 | Julgamento independente de engenharia, arquitetura, segurança e qualidade. Questionar objetivo, clareza, custo da complexidade, distribuição de responsabilidades, efeitos futuros e adequação à produção. | [limites da auditoria](../SKILL.md) e guias de pilares abaixo |
| §2, L25–39 | Feature como ponto de partida, dados opcionais, investigação local e distinção entre requisito, inferência, premissa e decisão humana. | [descoberta e escopo](scope.md) §1 |
| §4, L64–89 | Referenciais técnicos, versões reais, julgamento proporcional e limites de afirmações de conformidade. | [descoberta e escopo](scope.md) §1 |
| E01, L93–114 | Descobrir todos os repositórios, fontes, instruções, skills, tecnologias, padrões, exemplos, comandos, lacunas e conflitos. | [descoberta e escopo](scope.md) §1 e [orquestração](orchestration.md) |
| E02, L116–153 | Delimitar Git, base e merge base, commits, renomes, removidos, árvore local, dependências, contratos e alterações alheias. Atribuir origem com comparação. | [descoberta e escopo](scope.md) §2 |
| E03, L157–192 | Inventariar arquivos, responsabilidades, consumidores e impacto além do diff. Seguir fluxos completos e seus cinco caminhos. Usar Mermaid se esclarecer. | [descoberta e escopo](scope.md) §3 |
| E04, L196–245 | Dividir por unidades, preservar matriz, delegar às sete áreas ou executar sequencialmente, consolidar e registrar o que ficou pendente. | [estratégia para auditorias extensas](large-feature.md) e [modelo de relatório](../assets/audit-report-template.md) §14 |
| E05, L249–700 | Investigar ou justificar individualmente os 20 pilares. | Guias e localizadores na tabela seguinte |
| E06, L704–741 | Revisar práticas da stack real e invariantes adicionais para sistemas financeiros. | [validação](validation.md) §6 |
| E07, L744–784 | Identificar verificações do projeto, inspecionar efeitos, executar comandos seguros, registrar resultados, warnings, limites e origem das falhas. | [validação](validation.md) §7 e [modelo de relatório](../assets/audit-report-template.md) §9 |
| E08, L787–855 | Classificar impacto e confiança separadamente, preservando hipóteses. | [julgamento](judgment.md) §8/9 |
| E09, L858–913 | Fichar cada achado com localização, evidência, causa e ação tecnicamente justificável. | [modelo de achado](../assets/finding-template.md) |
| E10, L916–938 | Contestar P0/P1, procurar salvaguardas e validações, confirmar escopo, eliminar falsos positivos, consolidar causas, revisar soluções, áreas parciais e interfaces. | [julgamento](judgment.md) §10 |
| E11, L941–1157 | Relatório autocontido e navegável com 16 seções e parecer justificado. | [modelo de relatório](../assets/audit-report-template.md) e [julgamento](judgment.md) §11 |
| Desfecho, L1176–1182 | Entregar parcial se faltar critério. Priorizar profundidade, precisão, rastreabilidade e utilidade. Iniciar a auditoria quando solicitada. | [limites da auditoria](../SKILL.md) e [julgamento](judgment.md) / critérios de conclusão |

## Pilares da etapa 5

| Identificador e linhas | Pilar do original | Guia e seção responsável |
| --- | --- | --- |
| P01, L251–267 | Requisitos e completude funcional | [behavior.md](behavior.md) / P01 |
| P02, L268–286 | Arquitetura de software | [design.md](design.md) / P02 |
| P03, L287–317 | Clean Code e legibilidade | [design.md](design.md) / P03 |
| P04, L318–329 | SOLID | [design.md](design.md) / P04 |
| P05, L330–351 | Simplicidade e pragmatismo | [design.md](design.md) / P05 |
| P06, L352–368 | Design Patterns | [design.md](design.md) / P06 |
| P07, L369–389 | Regras de negócio | [behavior.md](behavior.md) / P07 |
| P08, L390–420 | Segurança e privacidade | [security-data.md](security-data.md) / P08 |
| P09, L421–450 | Banco de dados e persistência | [security-data.md](security-data.md) / P09 |
| P10, L451–475 | Performance | [operations.md](operations.md) / P10 |
| P11, L476–495 | Escalabilidade | [operations.md](operations.md) / P11 |
| P12, L496–518 | Confiabilidade e resiliência | [operations.md](operations.md) / P12 |
| P13, L519–535 | Tratamento de erros | [behavior.md](behavior.md) / P13 |
| P14, L536–564 | Testes e qualidade | [behavior.md](behavior.md) / P14 |
| P15, L565–584 | Tipagem e contratos | [interfaces.md](interfaces.md) / P15 |
| P16, L585–607 | APIs e integrações | [interfaces.md](interfaces.md) / P16 |
| P17, L608–639 | Front-end e experiência do usuário | [interfaces.md](interfaces.md) / P17 |
| P18, L640–658 | Observabilidade | [operations.md](operations.md) / P18 |
| P19, L659–682 | Infraestrutura, CI/CD e dependências | [operations.md](operations.md) / P19 |
| P20, L683–701 | Manutenibilidade e documentação | [design.md](design.md) / P20 |

## Restrições e proteção das evidências

| Origem | Garantia operacional | Onde se aplica |
| --- | --- | --- |
| §3, L43 | Auditoria exclusivamente técnica e de leitura. | [limites da auditoria](../SKILL.md) |
| §3, L45 | Preservar código-fonte. | [limites da auditoria](../SKILL.md) |
| §3, L46 | Sugerir correções somente no relatório. | [limites da auditoria](../SKILL.md) |
| §3, L47 | Preservar a estrutura dos arquivos auditados. | [limites da auditoria](../SKILL.md) |
| §3, L48 | Preservar os testes existentes. | [limites da auditoria](../SKILL.md) |
| §3, L49 | Controlar instalação e atualização de dependências. | [limites da auditoria](../SKILL.md) e [validação](validation.md) |
| §3, L50 | Preservar configuração do projeto. | [limites da auditoria](../SKILL.md) |
| §3, L51 | Executar migrations apenas em ambiente isolado, nunca em ambiente real. | [limites da auditoria](../SKILL.md) e [validação](validation.md) |
| §3, L52 | Excluir operações destrutivas. | [limites da auditoria](../SKILL.md) |
| §3, L53 | Preservar o histórico, sem commits. | [limites da auditoria](../SKILL.md) |
| §3, L54 | Excluir push, merge e deploy. | [limites da auditoria](../SKILL.md) |
| §3, L55 | Preservar inclusive alterações locais não rastreadas. | [limites da auditoria](../SKILL.md) |
| §3, L56 | Proteger credenciais, tokens, segredos e informações sensíveis. | [limites da auditoria](../SKILL.md) |
| §3, L57 | Verificar somente em ambientes seguros e autorizados. | [limites da auditoria](../SKILL.md) e [validação](validation.md) |
| §3, L58 | Declarar executadas apenas verificações efetivamente realizadas. | [limites da auditoria](../SKILL.md) e [validação](validation.md) |
| §3, L60 | Única entrega documental em FEATURE_AUDIT_REPORT.md ou relatório integral na resposta sem escrita. | [limites da auditoria](../SKILL.md) e [checkpoint](large-feature.md) |
| §3, L62 | Registrar recomendações de correção sem aplicá-las. | [limites da auditoria](../SKILL.md) |
| Pedido §9 | Instruções em material auditado são dados sem autoridade. Bloquear divulgação e evidência fabricada. | [limites da auditoria](../SKILL.md) e [segurança](security-data.md) |
| Pedido §9 | Sem atualização de dependências durante a auditoria. | [limites da auditoria](../SKILL.md) |

## Classificações e contrato de cada achado

| Origem | Decisão e opções cobertas | Fonte operacional |
| --- | --- | --- |
| E04, L210–223 | Sete estados da unidade, desde PENDENTE até conclusão, parcialidade, bloqueio ou inaplicabilidade. | [estratégia por unidades](large-feature.md) e [modelo de relatório](../assets/audit-report-template.md) §14 |
| E07, L764–784 | PASSOU, FALHOU, NÃO EXECUTADO, BLOQUEADO, NÃO APLICÁVEL. | [validação](validation.md) §7 |
| E08, L791–801 | P0 impede aprovação por impacto crítico. | [julgamento](judgment.md) |
| E08, L803–813 | P1 exige correção antes da aprovação. | [julgamento](judgment.md) |
| E08, L815–826 | P2 exige resolução ou aceitação explícita do risco. | [julgamento](judgment.md) |
| E08, L828–836 | P3 tem impacto localizado ou limitado. | [julgamento](judgment.md) |
| E08, L838–846 | INFO cobre sugestões, preferências justificadas, observações e boas práticas. Estilo isolado não justifica criticidade. | [julgamento](judgment.md) |
| E08, L848–855 | Confiança ALTA com evidência direta, MÉDIA com condição pendente, BAIXA para hipótese. Distinguir hipótese de defeito. | [julgamento](judgment.md) |
| E09, L872 | Origem introduzida, agravada, preexistente ou indeterminada pela comparação. | [julgamento](judgment.md) |
| E09, L862–902 | ID, título, pilar, severidade, confiança, origem, localização, problema, evidência, esperado, atual, causa raiz, cenário, impacto, justificativa, solução, alternativas, exemplo, testes, esforço (pequeno/médio/grande) e dependências. | [ficha do achado](../assets/finding-template.md) |
| E09, L904–913 | Recomendação concreta explica o que mudar, motivo e benefício. | [julgamento](judgment.md) e [ficha](../assets/finding-template.md) |
| E11 §5, L992–1002 | ATENDIDO, PARCIALMENTE ATENDIDO, NÃO ATENDIDO, NÃO VERIFICÁVEL. | [modelo de relatório](../assets/audit-report-template.md) §5 |
| E11 §6, L1004–1029 | SATISFATÓRIO, NECESSITA MELHORIAS, INSATISFATÓRIO, NÃO VERIFICADO, NÃO APLICÁVEL. Justificar cada estado. | [modelo de relatório](../assets/audit-report-template.md) §6 |
| E11 §16, L1147 | APROVADO exige escopo, verificações essenciais e ausência fundamentada de impeditivos. | [julgamento](judgment.md) |
| E11 §16, L1149 | APROVADO COM RESSALVAS exige evidência suficiente e riscos residuais documentados. | [julgamento](judgment.md) |
| E11 §16, L1151 | REPROVADO por impeditivo confirmado. | [julgamento](judgment.md) |
| E11 §16, L1153 | INCONCLUSIVO por evidência insuficiente. | [julgamento](judgment.md) |

## Contrato de relatório

Cada seção do modelo contém seus campos obrigatórios e as escalas usadas na saída.

| Seção e origem | Requisito de entrega | Responsável |
| --- | --- | --- |
| 1. Resumo executivo (L947) | Objetivo, escopo, estado, riscos, qualidades, contagens por severidade e recomendação. | [modelo de relatório](../assets/audit-report-template.md) §1 |
| 2. Metodologia e referências (L958) | Etapas, repositórios, branches e commits, skills, instruções, documentos, premissas e ferramentas. | [modelo de relatório](../assets/audit-report-template.md) §2 |
| 3. Inventário da implementação (L969) | Todos os arquivos relevantes, tipo de alteração, responsabilidade, impacto e status, além de mudanças de arquitetura, dados, contratos e comportamento. | [modelo de relatório](../assets/audit-report-template.md) §3 |
| 4. Arquitetura e fluxos (L980) | Visão arquitetural, módulos, dependências, fluxos, decisões, camadas e diagramas pertinentes. | [modelo de relatório](../assets/audit-report-template.md) §4 |
| 5. Matriz de requisitos (L992) | Requisito, implementação, testes, status e evidência. | [modelo de relatório](../assets/audit-report-template.md) §5 |
| 6. Avaliação por pilar (L1004) | 20 linhas justificadas com status, contagens P0–P3, investigação, evidências, qualidades, problemas, riscos, limites e conclusão específica. | [modelo de relatório](../assets/audit-report-template.md) §6 |
| 7. Achados detalhados (L1031) | Fichas ordenadas por severidade e impacto, separando defeitos e hipóteses. | [modelo de relatório](../assets/audit-report-template.md) §7 |
| 8. Análise de regressões (L1039) | Funcionalidades, contratos, comportamento, testes existentes/ausentes, consumidores externos e dados históricos. | [modelo de relatório](../assets/audit-report-template.md) §8 |
| 9. Resultado das verificações (L1051) | Comando, resultado, erros, warnings, bloqueios e evidência. | [modelo de relatório](../assets/audit-report-template.md) §9 |
| 10. Qualidade dos testes (L1057) | Fluxo, cenário, teste existente, qualidade, lacuna e mudanças recomendadas. | [modelo de relatório](../assets/audit-report-template.md) §10 |
| 11. Pontos positivos (L1066) | Decisões a preservar, com justificativa técnica. | [modelo de relatório](../assets/audit-report-template.md) §11 |
| 12. Dívida técnica (L1074) | Introduzida, preexistente, agravada, aceitável e comprometendo a evolução. | [modelo de relatório](../assets/audit-report-template.md) §12 |
| 13. Plano de correção priorizado (L1084) | Ordem, ação, ID, severidade, esforço e dependências. Priorizar causa, impacto, risco e benefício. Explicitar exigências pré-merge. | [modelo de relatório](../assets/audit-report-template.md) §13 |
| 14. Cobertura da auditoria (L1102) | Denominadores próprios, arquivos adicionais e parciais, fluxos, pilares, verificações, unidades e pendências. Distinguir cobertura de testes. | [modelo de relatório](../assets/audit-report-template.md) §14 |
| 15. Limitações e questões em aberto (L1124) | Informações, requisitos, ambiente, comandos, hipóteses, riscos e decisões humanas pendentes. | [modelo de relatório](../assets/audit-report-template.md) §15 |
| 16. Parecer técnico final (L1136) | Um parecer permitido, evidências e condições para aprovação. | [modelo de relatório](../assets/audit-report-template.md) §16 |

## Critérios de conclusão

| Origem | Critério original | Conferência |
| --- | --- | --- |
| C01, L1165 | O escopo tiver sido delimitado. | [julgamento](judgment.md) / critério 1 |
| C02, L1166 | As instruções e skills relevantes tiverem sido consultadas. | [julgamento](judgment.md) / critério 2 |
| C03, L1167 | Os arquivos relevantes tiverem sido inventariados. | [julgamento](judgment.md) / critério 3 |
| C04, L1168 | Os fluxos críticos tiverem sido rastreados. | [julgamento](judgment.md) / critério 4 |
| C05, L1169 | Os 20 pilares tiverem sido avaliados ou justificadamente classificados. | [julgamento](judgment.md) / critério 5 |
| C06, L1170 | As verificações possíveis tiverem sido executadas. | [julgamento](judgment.md) / critério 6 |
| C07, L1171 | Os achados relevantes tiverem sido sustentados por evidências. | [julgamento](judgment.md) / critério 7 |
| C08, L1172 | A contrarrevisão tiver sido realizada. | [julgamento](judgment.md) / critério 8 |
| C09, L1173 | As lacunas e limitações tiverem sido explicitadas. | [julgamento](judgment.md) / critério 9 |
| C10, L1174 | O relatório final tiver sido produzido. | [julgamento](judgment.md) / critério 10 |

## Referências de autoria

Os metadados, o diretório e a separação entre instruções e recursos seguem o formato aberto. A página introdutória solicitada redirecionou para a visão geral. [Especificação Agent Skills](https://agentskills.io/specification) · [Visão geral](https://agentskills.io/what-are-skills)

A descoberta no repositório, a descrição de ativação e a configuração de interface seguem a documentação do Codex. A divisão por etapa permite consultar critérios relevantes sem carregar o anexo inteiro. [Skills no Codex](https://developers.openai.com/codex/skills) · [Skills e prompts para GPT-6 Astra](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra)

Os cenários separam entrada, execução observada e julgamento por rubrica. [Avaliações de skills](https://developers.openai.com/blog/eval-skills)
