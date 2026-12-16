# Unidades de análise e retomada

Divida o inventário por fluxo de negócio, domínio, módulo, camada, repositório, grupo de arquivos ou pilar. Use fronteiras que permitam responder uma pergunta verificável. Registre contratos e consumidores que ligam as unidades. Escale o número de unidades ao tamanho do trabalho sem reduzir os 20 pilares ou omitir arquivos.

Use a matriz da seção 14 do relatório desde o início. Para cada unidade registre **ID, arquivos e revisão, pilares, status, evidências e pendências**. Associe requisitos, fluxos, achados provisórios e comandos com resultados. Mantenha os estados PENDENTE, EM ANÁLISE, ANALISADO SEM PROBLEMAS IDENTIFICADOS, ANALISADO COM PROBLEMAS, PARCIALMENTE ANALISADO, BLOQUEADO e NÃO APLICÁVEL. Diferencie falta de acesso, análise incompleta e inaplicabilidade demonstrada. Arquivo compartilhado pode participar de várias unidades, com contagem única por repositório.

## Distribuição

Com subagentes disponíveis, distribua unidades independentes entre arquitetura/legibilidade/design, negócio/integridade, segurança/privacidade, performance/escala/confiabilidade, testes/regressões, APIs/front-end/UX e infraestrutura/observabilidade/deploy conforme o escopo. Envie a cada revisor as revisões e caminhos corretos, objetivo, critérios, fronteiras, especialistas pertinentes, restrições de leitura e forma de retorno. Peça arquivos e símbolos examinados, evidências sanitizadas, comandos realmente executados, limites e dependências entre unidades. Designe um só responsável por gravar o relatório. Sem subagentes, percorra as mesmas unidades sequencialmente, depois faça uma segunda passagem para contestar conclusões.

## Checkpoint e retomada

- Use o **próprio relatório parcial** como checkpoint. Grave somente no destino documental autorizado, em atualizações coerentes ao concluir cada unidade ou antes de interrupção. Identifique-o como parcial até a verificação final. Aplique a regra de destino da entrada da skill também em cada retomada.
- Inclua no checkpoint repositórios e revisões (e estado verificável dos arquivos locais relevantes, como hashes), unidades e arquivos vistos, evidências e sua origem, hipóteses e IDs estáveis, comandos, pendências, ligações entre unidades e **próxima ação concreta**. Nunca grave valores sensíveis. Progresso delegado só entra como verificado após conferência.
- Sem escrita no destino, entregue o relatório parcial autocontido como checkpoint exportável ao solicitante antes de esgotar o contexto. Na retomada, solicite esse documento se ele não estiver disponível. Não prometa persistência automática. Uma auditoria restrita a leitura pode ser entregue e retomada integralmente pelo conteúdo da resposta.
- Ao retomar, compare as referências e o estado local com o checkpoint. Se algo mudou, reabra a unidade **e seus consumidores afetados** e invalide resultados dependentes. Preserve evidências válidas identificando sua revisão. Se não puder reconstruir uma observação, marque-a pendente e refaça a verificação possível.
- Concilie as matrizes por repositório, arquivo, requisito, fluxo e comando. Investigue interfaces entre as unidades, confronte resultados divergentes, deduplique por causa e cite locais afetados. Se restarem unidades inacessíveis, nomeie cada uma, a razão e o efeito sobre o parecer.
