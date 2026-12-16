# Julgamento, contrarrevisão e entrega

## Etapas 8 e 9 — Qualificar e documentar cada achado

Atribua a severidade pelo efeito no sistema e a confiança pela força da evidência. Explique quais condições permitem o efeito e qual proteção foi considerada.

| Severidade | Impacto e decisão |
|---|---|
| P0 — Crítico | Perda ou corrupção grave de dados, comprometimento crítico de segurança, indisponibilidade grave, violação crítica da integridade financeira ou falha sistêmica de grande impacto. Um caso confirmado impede aprovação. |
| P1 — Alto | Regressão importante, falha de negócio relevante, vulnerabilidade significativa, comportamento incorreto em fluxo essencial ou inconsistência relevante de dados. Exige correção antes da aprovação. |
| P2 — Médio | Falha em cenário menos frequente, dificuldade relevante de manutenção, problema de performance, dívida significativa, lacuna importante de testes ou complexidade com impacto demonstrado. Requer resolução ou aceitação explícita do risco. Registre quem aceitou e a evidência dessa decisão, se existir. |
| P3 — Baixo | Problema localizado de legibilidade, organização ou consistência, simplificação ou melhoria de manutenção com impacto limitado. |
| INFO — Informativo | Observação técnica, boa prática identificada, sugestão opcional, preferência justificada ou oportunidade futura. Questões exclusivamente estilísticas jamais justificam P0. |

| Confiança | Base do julgamento |
|---|---|
| ALTA | Reprodução já observada em verificação segura ou evidência direta inequívoca, incluindo um encadeamento estático demonstrável. |
| MÉDIA | A análise é consistente e depende de condição ainda sem confirmação. Identifique a condição. |
| BAIXA | Hipótese que exige investigação adicional. Diga qual evidência permitiria decidi-la. |

Compare o mesmo fluxo na base e na feature. Use **introduzido pela feature** quando o problema surge na mudança, **agravado pela feature** quando ela amplia um problema anterior, **preexistente** quando o mecanismo e o impacto já estavam presentes e **indeterminado** quando a comparação é insuficiente. Um arquivo tocado no diff pode conter as quatro origens. Identifique precisamente a diferença observada.

Use o [modelo de achado](../assets/finding-template.md) para cada ID, começando em `AUDIT-001`. Vincule evidência verificável à posição no código ou ao resultado realmente observado. Quando a localização exata não estiver disponível, cite o local verificável mais preciso e a limitação. Proteja dados privados. Diferencie inferência de medição, diagnóstico de sugestão e fato de hipótese. Identifique condições e impacto de segurança por inspeção defensiva. Proponha mudanças concretas e proporcionais apenas no relatório. Preencha os campos condicionais com o conteúdo aplicável ou uma breve indicação de inaplicabilidade.

## Etapa 10 — Contestar os resultados

1. Reexamine todos os P0 e P1 e as demais conclusões que sustentam o parecer. Com subagentes, entregue a um revisor independente o escopo, evidências e acesso de leitura para procurar contraexemplos. Sem esse recurso, faça uma segunda leitura crítica em separado e identifique a autoria da contrarrevisão.
2. Parta do consumidor ou ponto de entrada. Confira condições de alcance, validações em outras camadas, proteções, garantias transacionais e contratos que possam impedir o efeito. Revalide as linhas na revisão citada, a atribuição à feature e a integridade das evidências. Uma hipótese de alto impacto exige investigação e visibilidade, sem contar como bloqueador confirmado.
3. Remova falsos positivos. Agrupe por causa raiz, preservando todos os locais, efeitos e fluxos afetados. Se múltiplos pilares apontarem o mesmo problema, use um ID e um único pilar principal nas contagens. Descreva interações entre módulos avaliados separadamente e revisite arquivos e pilares parcialmente analisados.
4. Confira se cada solução preserva contratos e regras e se uma correção menor resolveria a causa. Registre a contraprova ou verificação e o desfecho de P0/P1 e de divergências relevantes, mesmo quando o candidato tenha sido descartado ou reclassificado. O agente principal confirma os resultados antes da entrega.

## Etapa 11 — Emitir o parecer

Preencha as 16 seções do [modelo de relatório](../assets/audit-report-template.md) em Markdown. Incorpore a ficha de cada achado e identifique as fontes no próprio relatório, de modo que possa ser lido sem acesso aos modelos, anotações temporárias ou conversa. Ordene por severidade e impacto dentro dos grupos de achados confirmados e hipóteses. Indique seção sem ocorrências com uma frase curta. Remova instruções de preenchimento. Mantenha os campos e as colunas das matrizes do modelo, inclusive P0, P1, P2 e P3 por pilar quando todas as contagens forem zero. Na conferência final, reconcilie contagens por severidade e confirme que cada ID e referência interna aponta para a evidência correta.

Se houver Python 3 e o relatório estiver em arquivo, execute `python3 -B CAMINHO_DA_SKILL/scripts/check_report.py FEATURE_AUDIT_REPORT.md`, resolvendo os caminhos reais. O [verificador](../scripts/check_report.py) lê o relatório e aponta lacunas estruturais nas 16 seções numeradas e na matriz de 20 pilares. Ajuste somente o relatório desta auditoria e confira novamente. Para entrega pela resposta, confira a estrutura manualmente ou passe o Markdown por entrada padrão com `-` quando seguro. A qualidade das evidências, os demais campos do modelo e o parecer exigem revisão de conteúdo.

| Parecer permitido | Critério |
|---|---|
| REPROVADO | Existe problema impeditivo confirmado para a feature. Cite o achado, inclusive se a auditoria ainda for parcial. |
| INCONCLUSIVO | As evidências são insuficientes para determinar correção ou segurança, sem impeditivo já confirmado que decida o parecer. Identifique a verificação que falta. |
| APROVADO COM RESSALVAS | Há evidência suficiente para afastar impeditivos no escopo relevante. Restam riscos ou melhorias não bloqueantes documentados. Aponte a situação de cada P2 e a evidência de aceitação quando esta for necessária. |
| APROVADO | Escopo relevante examinado, verificações essenciais satisfatórias e ausência fundamentada de impeditivos. |

Escolha exatamente um parecer. Justifique-o com fluxos, achados e verificações identificáveis. Explique as condições necessárias para aprovação quando aplicável. A quantidade de achados, uma média entre pilares ou uma suíte verde isoladamente não sustenta aprovação.

### Critérios de conclusão

Antes da entrega, confronte as dez condições com as seções preenchidas.

1. Escopo delimitado por repositório e revisão.
2. Instruções e skills relevantes disponíveis consultadas.
3. Arquivos relevantes inventariados.
4. Fluxos críticos rastreados.
5. Vinte pilares avaliados ou classificados com justificativa.
6. Verificações possíveis executadas.
7. Achados relevantes sustentados por evidências.
8. Contrarrevisão realizada.
9. Lacunas e limitações explícitas.
10. Relatório final produzido.

Se faltar qualquer condição, identifique a auditoria como **parcial**, enumere os itens faltantes e entregue o relatório com o parecer que a evidência permite. A conclusão do trabalho de auditoria e a decisão sobre a feature são avaliações distintas. Entregue o único relatório em `FEATURE_AUDIT_REPORT.md` ou na resposta integral, conforme as condições de escrita e preservação do destino da entrada da skill.
