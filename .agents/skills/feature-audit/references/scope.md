# Descoberta, escopo e mapeamento

## 1. Identificar o contexto

Parta da feature ou descrição fornecida. Registre objetivo, requisitos, critérios de aceite, repositórios, base, commits e restrições técnicas disponíveis. Investigue o que faltar nas instruções e convenções, documentos de arquitetura e planejamento, histórico, implementações análogas e seus testes. Localize tecnologias e versões pelos manifestos e lockfiles, padrões, camadas, módulos, responsabilidades, regras de negócio, portas de entrada, critérios de qualidade e comandos oficiais de verificação, inclusive na CI. Documente as fontes consultadas e os conflitos entre elas antes de concluir.

Dê a cada requisito um ID e uma fonte. Distinga **documentado**, **inferido** (explique a observação que sustenta a inferência) e **em aberto** (registre a decisão humana necessária). Um teste ou o comportamento atual pode corroborar uma interpretação, mas não estabelece por si só a intenção de negócio. Registre premissas, inclusive a escala e os ambientes considerados.

Considere Google Engineering Practices, OWASP ASVS e Top 10, ISO/IEC 25010:2023, Clean Code, SOLID, KISS, DRY, YAGNI, separação de responsabilidades, fonte única de verdade, Fail Fast, privilégio mínimo, defesa em profundidade e documentação oficial da versão encontrada conforme o problema investigado. Cite o critério efetivamente usado. Fundamente o benefício de qualquer abstração, custo de complexidade ou alternativa. Preferência individual não caracteriza defeito, e conformidade formal exige verificação integral.

## 2. Fixar referências e fronteiras por repositório

- Identifique raiz, branch e HEAD com Git de leitura. Examine histórico e base informada ou sustentada pelo histórico. Registre a base adotada, o resultado de `git merge-base BASE HEAD`, as revisões relacionadas e o motivo da escolha. Uma branch padrão presumida é insuficiente.
- Use `git status --short --branch`, `git branch`, `git log`, `git show`, `git diff --stat` e `git diff --name-status -M` com a comparação delimitada. Por exemplo, `git diff BASE...HEAD` para commits da feature e `git show REV:caminho` para a versão de referência. Resolva BASE e REV antes de executar os exemplos.
- Compare também o índice (`git diff --cached`), a árvore de trabalho (`git diff`) e os não rastreados relevantes (`git ls-files --others --exclude-standard`). Examine a versão do lado correto para arquivos removidos e renomeados. Contabilize uma vez o arquivo que atravessa mais de um estado. Identifique criações, alterações, remoções, renomeações, dependências, configurações, migrations, contratos públicos e mudanças alheias com justificativa de inclusão ou exclusão.
- Se a base, um repositório ou o histórico estiver inacessível, delimite a foto realmente disponível. Registre o que isso impede afirmar sobre cobertura ou origem. Compare com a base para distinguir regressão, agravamento e condição preexistente.

## 3. Inventariar a implementação e seguir seus efeitos

Para cada arquivo relevante, inclusive os sem achados, registre repositório, caminho, tipo e razão da mudança, responsabilidade, dependências, consumidores, fluxos, possíveis efeitos e estado da revisão. Identifique separadamente os arquivos adicionais lidos fora do diff. Amarre linhas e símbolos à revisão ou ao estado local observado.

Siga entradas reais por validação, autenticação, autorização, regras, comunicação entre camadas, persistência, serviços externos, retorno e atualização de interface. Siga erros, efeitos colaterais e processamento assíncrono, inclusive os consumidores indiretos e de outros repositórios. Cubra sucesso, falha, cancelamento, repetição e concorrência onde fizerem sentido. Para cada fluxo crítico anote requisito, implementação, dependências e testes existentes ou ausentes. Examine efeitos em versões antigas, funcionalidades vizinhas e dados históricos. Use um diagrama Mermaid quando ele esclarecer a ordem, as fronteiras ou os efeitos.
