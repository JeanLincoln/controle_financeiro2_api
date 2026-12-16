---
name: security
description: Revisa autenticação, autorização, isolamento de dados por usuário, validação, segredos e logs da API.
---

# security

- Trace a identidade autenticada do guard até a consulta ou mutação. Verifique que IDs recebidos do cliente são filtrados pelo usuário autenticado para o recurso e as relações envolvidas.
- Preserve o contrato de JWT, cookies, expiração e logout. Ao mudar autenticação ou CORS, confira as origens e os atributos de cookies no ambiente correspondente e valide as condições do frontend.
- Reuse a validação de entrada e consultas parametrizadas. Quando retornar um erro de banco ou de integração, exponha somente as informações previstas no contrato da API.
- Em logs e artifacts, procure credenciais, cookies, conteúdo de `.env`, payload financeiro e dados pessoais. Use dados sintéticos nos exemplos e testes e revise também os logs de erro e de deploy.
- Verifique com usuários distintos a autorização nos caminhos afetados. Cobertura apenas com IDs inexistentes pode deixar passar uma regressão de isolamento.
