# Auditoria técnica de {feature}

<!-- Substitua as instruções e os campos entre chaves. Mantenha as 16 seções, inclusive quando uma delas não tiver ocorrências. Explique motivos e lacunas no próprio relatório. -->

## 1. Resumo executivo

{Feature, objetivo funcional, escopo efetivamente analisado, estado geral da implementação, principais riscos e qualidades sustentados por evidências. Indique se a auditoria foi concluída ou entregue parcialmente e resuma a recomendação da seção 16.}

| Achados por severidade | P0 | P1 | P2 | P3 | INFO |
|---|---|---|---|---|---|
| Confirmados e observações fundamentadas | | | | | |
| Hipóteses em investigação | | | | | |

## 2. Metodologia e referências

{Etapas executadas, contextos de revisão, instruções e skills lidas com seus caminhos, documentos e versões consultados, ferramentas usadas, premissas adotadas, conflitos e lacunas. Inclua quem realizou a contrarrevisão, o que contestou, quais evidências examinou e o resultado.}

| Repositório | Branch e revisão da feature | Base, merge base e critério de escolha | Commits e estado local incluídos | Restrições ou exclusões |
|---|---|---|---|---|

## 3. Inventário da implementação

{Descreva mudanças de arquitetura, dados, contratos e comportamento. Inclua todas as alterações delimitadas, arquivos sem achados e contextos adicionais. Explicite renomes e remoções. Relacione dependências e consumidores a símbolos ou fluxos identificáveis.}

| Arquivo (repositório e caminho) | Tipo de alteração e motivo | Responsabilidade | Dependências, consumidores e fluxos | Impacto | Status da revisão |
|---|---|---|---|---|---|

## 4. Arquitetura e fluxos

{Apresente visão arquitetural, módulos, dependências, decisões técnicas e comunicação entre camadas. Siga cada fluxo da entrada aos efeitos e à resposta, incluindo falha, repetição, cancelamento e concorrência onde se aplicarem. Inclua Mermaid se o desenho esclarecer uma interação.}

## 5. Matriz de requisitos

{Associe cada critério a uma fonte. Distinga requisito documentado, inferência de comportamento e questão a validar com uma pessoa. Estados permitidos: ATENDIDO, PARCIALMENTE ATENDIDO, NÃO ATENDIDO, NÃO VERIFICÁVEL. Explique lacunas e mencione o resultado real dos testes relacionados.}

| Requisito e fonte | Implementação | Testes | Status | Evidência |
|---|---|---|---|---|

## 6. Avaliação por pilar

{Preencha as 20 linhas. Em cada avaliação técnica, explicite escopo investigado, evidências, pontos positivos, problemas, riscos, limitações e conclusão específica. Use parágrafos abaixo da tabela quando necessário. Justifique SATISFATÓRIO, NECESSITA MELHORIAS, INSATISFATÓRIO, NÃO VERIFICADO ou NÃO APLICÁVEL. Identifique ausência de exposição para NÃO APLICÁVEL e a lacuna de evidência para NÃO VERIFICADO. Some apenas achados confirmados atribuídos ao pilar principal nas quatro colunas. Referencie as hipóteses e INFO na avaliação técnica.}

| Pilar | Status | P0 | P1 | P2 | P3 | Avaliação técnica |
|---|---|---|---|---|---|---|
| 01 — Requisitos e completude funcional | | | | | | |
| 02 — Arquitetura de software | | | | | | |
| 03 — Clean Code e legibilidade | | | | | | |
| 04 — SOLID | | | | | | |
| 05 — Simplicidade e pragmatismo | | | | | | |
| 06 — Design Patterns | | | | | | |
| 07 — Regras de negócio | | | | | | |
| 08 — Segurança e privacidade | | | | | | |
| 09 — Banco de dados e persistência | | | | | | |
| 10 — Performance | | | | | | |
| 11 — Escalabilidade | | | | | | |
| 12 — Confiabilidade e resiliência | | | | | | |
| 13 — Tratamento de erros | | | | | | |
| 14 — Testes e qualidade | | | | | | |
| 15 — Tipagem e contratos | | | | | | |
| 16 — APIs e integrações | | | | | | |
| 17 — Front-end e experiência do usuário | | | | | | |
| 18 — Observabilidade | | | | | | |
| 19 — Infraestrutura, CI/CD e dependências | | | | | | |
| 20 — Manutenibilidade e documentação | | | | | | |

## 7. Achados detalhados

**Achados confirmados e observações informativas**

{Insira uma ficha completa por ID, em ordem de severidade e impacto. Se nenhum achado foi confirmado, registre o escopo que sustenta essa afirmação.}

**Hipóteses que exigem investigação**

{Insira as fichas das hipóteses e a evidência ainda necessária. Se não houver hipóteses, registre isso.}

## 8. Análise de regressões

{Relacione funcionalidade existente, contrato ou comportamento alterado e seus consumidores internos e externos. Explique o efeito sobre dados históricos e quais testes de regressão existem ou faltam. Cite a versão de referência e se o impacto foi observado ou inferido.}

## 9. Resultado das verificações

{Inclua verificações executadas e as que ficaram pendentes ou bloqueadas. Use PASSOU, FALHOU, NÃO EXECUTADO, BLOQUEADO ou NÃO APLICÁVEL. Informe contexto de execução e evidência sanitizada. Registre erros, warnings, origem conhecida da falha e motivo de qualquer impedimento.}

| Comando | Resultado | Evidência | Observação |
|---|---|---|---|

## 10. Qualidade dos testes

{Cubra cada fluxo crítico. Julgue o que as assertions detectariam e os cenários que ainda passariam com a regra quebrada. Identifique testes a acrescentar ou fortalecer.}

| Fluxo | Cenário | Teste existente | Qualidade | Lacuna |
|---|---|---|---|---|

## 11. Pontos positivos

{Para cada decisão ou implementação que merece ser preservada, cite local, efeito benéfico observado e justificativa técnica.}

## 12. Dívida técnica

{Separe dívida introduzida, preexistente e agravada. Identifique qual dívida é aceitável nas condições atuais e qual compromete a evolução. Aponte impactos, evidências e atribuição indeterminada quando a base for insuficiente.}

## 13. Plano de correção priorizado

{Separe ações obrigatórias antes do merge das melhorias posteriores. Justifique a ordem por impacto, risco, dependências, causa raiz, esforço e benefício técnico. Prefira a correção localizada suficiente. Indique a aceitação de risco apenas quando houver decisão explícita.}

| Ordem | Achado | Ação recomendada | Severidade | Esforço | Dependências |
|---|---|---|---|---|---|

## 14. Cobertura da auditoria

{Dê totais e identifique itens por nome ou referência às matrizes. Conte arquivos alterados únicos e discrimine totalmente analisados, parcialmente analisados e não analisados. Conte separadamente arquivos adicionais investigados. Para requisitos, fluxos e verificações, use denominadores próprios e registre totais desconhecidos. Liste pilares avaliados, não verificados ou inaplicáveis e verificações executadas ou bloqueadas. Restrinja a cobertura de testes à seção 10. Com limitações, não declare cobertura integral.}

| Dimensão | Total identificado | Analisados ou executados | Parciais, pendentes, bloqueados ou inaplicáveis | Evidência |
|---|---|---|---|---|
| Arquivos alterados | | | | |
| Arquivos adicionais | | | | |
| Requisitos | | | | |
| Fluxos | | | | |
| Verificações | | | | |
| Pilares | 20 | | | |

{Use a matriz a seguir para reconciliar unidades e pendências com o inventário, as evidências e os totais. Estados de revisão por unidade ou arquivo: PENDENTE, EM ANÁLISE, ANALISADO SEM PROBLEMAS IDENTIFICADOS, ANALISADO COM PROBLEMAS, PARCIALMENTE ANALISADO, BLOQUEADO, NÃO APLICÁVEL.}

| Unidade | Arquivos | Pilares aplicáveis | Status | Evidências | Pendências |
|---|---|---|---|---|---|

## 15. Limitações e questões em aberto

{Documente informações indisponíveis, requisitos desconhecidos, restrições do ambiente, comandos não executados, hipóteses não confirmadas, decisões humanas pendentes e riscos não avaliados. Relacione cada lacuna ao fluxo, requisito, verificação ou pilar atingido. Se a auditoria for parcial, identifique os critérios de conclusão ainda abertos e a evidência necessária para retomá-los.}

## 16. Parecer técnico final

**{Um único parecer entre APROVADO, APROVADO COM RESSALVAS, REPROVADO e INCONCLUSIVO}**

{Fundamente com evidências das seções anteriores. Indique condições para aprovação quando aplicáveis, incluindo achados impeditivos ou evidência essencial ainda ausente.}
