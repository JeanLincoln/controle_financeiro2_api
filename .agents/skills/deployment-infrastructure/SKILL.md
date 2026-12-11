---
name: deployment-infrastructure
description: Altera e revisa CI do GitHub Actions e deploy versionado da API em S3, SSM, EC2, systemd e Nginx.
---

# deployment-infrastructure

- Leia `.github/workflows/ci.yml`, `ops/deploy/README.md` e o script da etapa em questão. Trace o mesmo SHA desde o artefato até a release e confirme a divisão entre preparação, publicação, ativação e limpeza.
- Preserve o escopo de OIDC/IAM, as identidades de execução, os locks e as checagens de caminho. Antes de mudar retenção, acompanhe a proteção de `current`, do processo ativo, da candidata a rollback e dos stagings em uso.
- Considere sucesso quando a aplicação saudável estiver servindo a release esperada. Se mexer na ativação, teste a falha do restart ou da saúde e a restauração da release anterior. Trate o rollback do código e a compatibilidade das migrations como etapas próprias.
- Em falha ou timeout do SSM, use o identificador do comando para conferir o estado antes de qualquer nova execução. Preserve o código de saída e o diagnóstico de stdout e stderr.
- Rode `bash -n` e os testes de shell usados no CI. Trate execução real de deploy, migrations, limpeza e mudanças de infraestrutura como ações operacionais que dependem da autorização e do ambiente da tarefa.
