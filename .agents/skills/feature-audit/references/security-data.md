# Segurança, privacidade e persistência

## P08 — Segurança e privacidade

- Use OWASP ASVS e OWASP Top 10 conforme as superfícies presentes. Siga a identidade desde a autenticação até a leitura ou mutação do recurso. Confira autorização horizontal e vertical, isolamento entre pessoas e organizações e autorização em nível de objeto (IDOR/BOLA).
- Acompanhe entradas externas até consultas, saídas HTML, operações de rede, vinculação de campos e manipulação de arquivos. Verifique controles contra SQL injection, XSS, CSRF, SSRF e mass assignment, incluindo validação, sanitização e a política de campos permitidos.
- Confira armazenamento de credenciais, emissão e invalidação de tokens e sessões, menor privilégio, configurações inseguras, dependências vulneráveis e limitação de taxa onde o fluxo a exija. Examine dados coletados, retidos, retornados e registrados em logs quanto a necessidade, privacidade e exposição.
- Registre condições, controle esperado, evidência sanitizada e impacto, identificando proteções em outras camadas. Use código, configurações e asserções defensivas existentes. Preserve segredos e dados pessoais. Não desenvolva exploits, reproduza ataques nem sonde ambientes reais ou serviços externos.

## P09 — Banco de dados e persistência

- Compare modelo relacional, cardinalidade e normalização com os acessos e invariantes. Examine chaves primárias e estrangeiras, constraints, unicidade, integridade referencial e índices. Identifique quais garantias o banco mantém quando há outro escritor ou acessos concorrentes.
- Acompanhe os limites de transação, a conexão de cada operação e o estado após uma falha. Verifique atomicidade, consistência, isolamento e durabilidade. Procure condições de corrida, ordem de locks e possibilidade de deadlock.
- Leia as consultas efetivas e seus consumidores para identificar N+1, consultas redundantes e paginação inconsistente.
- Compare migrations, schema e dados existentes. Avalie compatibilidade entre versões, possíveis perdas de dados, bloqueios durante a implantação e estratégia de rollback. Distinga a reversão do código da recuperação dos dados.
