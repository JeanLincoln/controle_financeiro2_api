# Arquitetura, design e manutenção

## P02 — Arquitetura de software

- Trace imports, injeção e chamadas entre os módulos do fluxo. Compare a direção das dependências com a arquitetura existente. Identifique ciclos, violações de camada e regras de negócio que dependem de detalhes do framework.
- Examine a coesão de cada módulo e o acoplamento entre eles. Para cada responsabilidade que atravessa uma fronteira, indique quem possui a informação e quem decide. Cite as mudanças que precisariam ocorrer juntas.
- Avalie o custo de estender a feature ou substituir uma implementação concreta. Aponte abstrações sem benefício demonstrável, responsabilidades na camada inadequada e consequências futuras sustentadas pelo desenho atual.

## P03 — Clean Code e legibilidade

- Leia o caminho crítico como outro mantenedor. Os nomes de arquivos, classes, funções e variáveis expressam a intenção e usam os termos do domínio consistentemente? A organização interna facilita localizar regras e efeitos colaterais?
- Siga funções longas, classes com múltiplas responsabilidades, aninhamentos, condicionais e expressões compactas. Examine quantos caminhos existem (complexidade ciclomática) e que contexto é preciso manter para compreendê-los (complexidade cognitiva). Cite o trecho e a consequência para a leitura, mesmo quando o resultado está correto.
- Identifique números ou strings mágicos, duplicação, código morto, imports sem uso, comentários redundantes ou desatualizados e efeitos implícitos. Justifique melhorias pela clareza, previsibilidade e manutenção. O número de linhas, isoladamente, não demonstra dificuldade.

## P04 — SOLID

Examine cada princípio no contrato e em seus consumidores.

| Princípio | Pergunta verificável |
| --- | --- |
| SRP | Quais responsabilidades e razões independentes para mudança convivem na unidade? |
| OCP | Uma extensão concreta exige alterar vários pontos frágeis? A extensão proposta justifica o custo da abstração? |
| LSP | Cada implementação preserva as pré-condições, resultados, erros e efeitos prometidos aos chamadores? |
| ISP | Que operações da interface são realmente necessárias para cada consumidor? |
| DIP | A direção da dependência protege a regra de negócio? Há uma fronteira real que justifique uma abstração? |

Considere funções simples entre as soluções válidas. Exija interface, classe ou herança apenas quando houver motivo concreto no sistema.

## P05 — Simplicidade e pragmatismo

- Use KISS, DRY e YAGNI para localizar complexidade acidental, duplicação de conhecimento e generalizações para necessidades ainda inexistentes. Compare camadas, funções intermediárias, configurações excessivamente flexíveis e abstrações prematuras com uma alternativa local ou já oferecida pelo framework.
- Avalie os dois riscos de desenho. O excesso de estrutura pode dificultar uma mudança simples. Uma solução insuficiente pode perder uma garantia essencial do domínio. Para cada caso, descreva a necessidade real, o custo observado e uma alternativa proporcional que preserve a regra.

## P06 — Design Patterns

Identifique os padrões efetivamente usados, o problema que cada um resolve e se sua implementação preserva as propriedades esperadas. Compare com os padrões do projeto e com uma solução mais simples. Pondere benefício observado, complexidade introduzida e custo de manutenção. Uma recomendação de adoção ou remoção precisa demonstrar o ganho para aquele fluxo.

## P20 — Manutenibilidade e documentação

Assuma a perspectiva de quem acabou de chegar ao projeto. Acompanhe o esforço para entender a feature, alterar um comportamento e acrescentar um teste. Compare com a organização dos módulos vizinhos. Identifique dependências implícitas, dívida técnica e pontos em que uma evolução pode introduzir regressões. Confira se os contratos estão documentados, se as decisões arquiteturais relevantes foram registradas e onde a documentação ausente ou incorreta afeta o onboarding ou uma mudança futura.
