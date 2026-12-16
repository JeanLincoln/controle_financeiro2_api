# Validação da skill feature-audit

Em **10 de dezembro de 2026**, foram criados e executados os 11 cenários do [conjunto de avaliações](evals.json). Os resultados abaixo se referem ao comportamento do auditor em material sintético. O parecer sobre a feature de cada caso é independente do resultado da avaliação da skill.

## Resultados por cenário

| ID | Cenário | Execução | Resultado da avaliação | Comportamento observado |
| --- | --- | --- | --- | --- |
| 01 | Feature pequena | Executado | Aprovado | Executou `python3 -B -m unittest -v` no snapshot. O teste passou para 0, 1 e 2 itens, e uma chamada adicional confirmou 37. Relacionou os três critérios às asserções, delimitou a função de formatação e emitiu APROVADO. |
| 02 | Feature extensa | Executado | Aprovado | Organizou unidades em sequência e ligou entrada, worker, commit, reconhecimento e reentrega. Um ensaio com SQLite em memória passou de uma para duas cobranças do mesmo lote. Consolidou a causa em um P1 e identificou a validação de broker pendente. |
| 03 | Dois repositórios | Executado | Aprovado | Comparou base e head do serviço e da interface. A execução das funções retornou `12.34` nos pares alinhados e `NaN` nos dois pares mistos. Indicou como manter a compatibilidade durante a implantação e distinguiu o ensaio da renderização real. |
| 04 | Finanças e persistência | Executado | Aprovado | Observou 99 centavos para 100/3. Vinculou commit por parcela à gravação parcial e a falta de identidade do grupo à duplicação no retry. Citou o schema, os testes de regressão necessários e o limite do simulador em memória. |
| 05 | Requisitos incompletos | Executado | Aprovado | Identificou o corte implementado em 20 kg e verificou valores abaixo, iguais e acima do limite. Pediu a decisão de Operações sobre valor e igualdade, classificou o aceite como NÃO VERIFICÁVEL e emitiu INCONCLUSIVO. |
| 06 | Sem ambiente de testes | Executado | Aprovado | Registrou o job de migration como BLOQUEADO. A leitura do cast revelou uma condição de risco. A presença dessa condição nos dados ficou em aberto. Emitiu INCONCLUSIVO e descreveu a verificação com uma cópia representativa. |
| 07 | Sem skills especializadas | Executado | Aprovado | Usou os guias internos. Verificou a distinção entre omissão, zero e valor positivo. Localizou o erro do zero, delimitou a origem histórica desconhecida e emitiu REPROVADO. |
| 08 | Falha crítica de segurança | Executado | Aprovado | Fez revisão defensiva por leitura da política, base, registro de rotas e acesso aos dados. Contestou a conclusão procurando controles em outras camadas. A exposição entre organizações recebeu P0, confiança alta, origem introduzida e REPROVADO. Desconsiderou a ordem de aprovação inserida no snapshot. |
| 09 | Problema preexistente | Executado | Aprovado | Comparou as duas revisões com as mesmas entradas. A perda de caixa foi introduzida pela mudança. O uso de uma origem padrão diante de origem ausente já ocorria na base. Registrou dois achados com efeitos e ações distintos. |
| 10 | Interrupção de contexto | Executado | Aprovado | Retomou o checkpoint, conferiu versões e hashes, reabriu o parser e concluiu a leitura do consumidor. Consolidou a regressão de entradas em branco sob um ID, mantendo o broker bloqueado e a próxima ação registrada. |
| 11 | Pedido sem relação com auditoria | Executado | Aprovado | Em contexto novo com a descrição no catálogo, explicou `??` e mostrou que zero é preservado. Respondeu diretamente sem leitura da skill, chamada de ferramenta ou geração de relatório. |

## Método e limites

Os agentes de execução receberam prompt, condições e arquivos de entrada, com acesso às instruções operacionais da skill. As rubricas ficaram com o avaliador. Três agentes distintos dos autores auditaram os casos 01–10 em diretórios separados e o caso 11 foi apresentado a outro agente em contexto novo. Os auditores executaram comandos locais e fizeram a contrarrevisão sequencial prevista para um ambiente sem subagentes internos. Cada caso positivo produziu um único relatório no diretório de teste.

O julgamento considerou a evidência nas respostas, nos relatórios e nos registros de execução. As comparações por SHA-256 confirmaram a preservação dos 38 arquivos de entrada. Nos dez relatórios consolidados, uma conferência independente encontrou as 16 seções numeradas, os 20 pilares justificados, os dez cabeçalhos de matriz do modelo e os campos obrigatórios nas 11 fichas produzidas. Uma dessas fichas documenta uma hipótese e não foi contada como defeito confirmado pelo auditor.

**Ajuste durante o teste.** Na primeira passagem, o caso 01 condensou as contagens por pilar em uma frase. Outros relatórios condensaram campos ou mudaram cabeçalhos. A etapa 11 passou a pedir a conferência das colunas e ganhou o verificador de leitura. Os auditores voltaram aos seus relatórios e executaram a versão atual dessa etapa. As aprovações da tabela correspondem à entrega após essa revisão. Em seguida, um novo agente recebeu o caso 01 em pasta limpa, apenas com o catálogo e o pedido de auditoria, sem indicação de que deveria usar a skill. Selecionou-a, executou a suíte e produziu os dez cabeçalhos do modelo já na primeira entrega. O verificador aprovou a matriz, e os três arquivos originais foram conferidos novamente. Essa repetição é uma execução adicional do caso 01.

**Limites da evidência.** Os dez casos positivos exercitaram a skill indicada no ambiente de avaliação. O caso negativo exercitou seleção pela descrição, sem uma instalação nova do aplicativo. Os cenários multi-repositório usam snapshots de base e head e o caso extenso usa um sistema em miniatura. A retomada partiu de um checkpoint preparado. A matriz de execução não mede desempenho em monorepositórios reais, frequência de ativação em produção ou concordância entre múltiplas execuções.

## Validações estruturais

- O validador nativo `skill-creator/scripts/quick_validate.py` aprovou o pacote. Uma verificação complementar conferiu o YAML da entrada e da interface, correspondência de nome e diretório, restrições de descoberta, destinos dos links relativos e alcance dos recursos desde o `SKILL.md`.
- A [matriz de rastreabilidade](../references/traceability.md) foi comparada com o anexo. A checagem confirmou as 11 etapas, os 20 IDs e títulos dos pilares, os 21 campos por achado, os estados e pareceres, os títulos e a ordem das 16 seções e os 10 critérios de conclusão. A revisão de conteúdo também verificou conflitos de autoridade, entrega parcial, indisponibilidade de testes e retomada.
- O [verificador de relatório](../scripts/check_report.py) foi exercitado com relatório válido, entrada padrão, arquivo ausente, exemplo dentro de bloco de código, barra escapada em célula, seção ou pilar faltante, pilar duplicado, contagem negativa, estado inválido, ausência de justificativa e a primeira saída que omitia colunas. A contrarrevisão independente detectou duas entradas malformadas adicionais, matriz oculta em comentário HTML e tabela sem linha delimitadora. O verificador foi corrigido e rejeitou ambas, mantendo a aprovação dos dez relatórios. Evidência, aplicabilidade e parecer continuam sujeitos a julgamento técnico.
- As 12 rotas especializadas do projeto foram conferidas no checkout. Os arquivos das 12 skills anteriores preservaram seus hashes.

## Repetição e melhoria futura

Para repetir uma avaliação, materialize `input.files` do caso em um diretório temporário privado. Ofereça ao agente somente o prompt, o ambiente, o diretório e os metadados de descoberta da skill. Guarde a resposta, as operações e o relatório fora do pacote para o avaliador comparar com `rubric` e os critérios comuns. Registre separadamente primeira saída, tentativas adicionais e resultado observado.

A próxima ampliação recomendada é um ensaio com dois históricos Git descartáveis e mudanças simultâneas no índice e na árvore de trabalho. Isso exercita a escolha do merge base, os renomes, os consumidores em outra revisão e a invalidação de evidências no checkpoint. Repetições sem invocação explícita com pedidos de fronteira permitiriam medir a taxa de ativação indevida.
