# Operação do deploy na EC2

O workflow publica o artefato no S3 e envia via SSM um comando que invoca `/usr/local/lib/controle-financeiro-deploy/deploy.sh <sha>` com a configuração explícita de limpeza. A preparação usa uma worktree detached e roda como `controle-deploy`. A instalação de dependências, a validação do runtime e o TypeORM continuam usando os binários em `/opt/controle-financeiro-runtime/current/bin`. O deploy não precisa atualizar o checkout local de `main`.

## Retenção e limpeza automática

A ativação confirma HTTP 200, valida o MainPID e seu diretório real de execução e então registra o SHA anterior no arquivo `.activated` da nova release, com proprietário `root:root` e modo `0600`. Uma divergência do processo ou falha na gravação aciona o rollback antes de confirmar a ativação. A limpeza protege a release em `current` e a anterior registrada. Por padrão, mantém também a publicação mais recente entre as demais, pela data de `.release-sha`. Use `CF_DEPLOY_RETENTION` para definir o total desejado, com mínimo de dois. Empates no limite, entradas inseguras e releases com staging que precisa ser preservado podem elevar o total acima desse limite.

A limpeza remove stagings registrados cujo commit bate com o SHA, cuja release tem publicação válida e cuja ativação foi comprovada. A worktree deve estar detached, sem mudanças locais e sem arquivos não rastreados. Entre os caminhos ignorados, são aceitos apenas os diretórios de build e dependências `node_modules/`, `dist/` e `.husky/_/`. O Git remove a worktree como `controle-deploy`, sem `--force`. Stagings antigos sem comprovante de ativação continuam disponíveis para diagnóstico. Releases legadas podem concorrer pela retenção com `.release-sha` válido e sem staging ou registro de worktree.

Antes de remover, a limpeza confere locks, caminhos canônicos, propriedade, permissões, marcadores, PID, diretório real do processo e HTTP 200 em `/health`. Montagens internas, inclusive bind mounts, bloqueiam a rotina. A varredura de symlinks verifica a árvore gerenciada em `/opt/controle-financeiro-deploy`. Dependências operacionais fora dessa árvore devem usar `current`. A limpeza integrada usa o lock do deploy, além dos locks de publicação, ativação e staging. Uma execução independente adquire todos esses locks.

As releases em execução antes da instalação dos novos scripts ainda não têm registro de ativação. Aguarde o primeiro deploy saudável de um **novo SHA** para gerar esse registro. Até lá a limpeza fica bloqueada. Reexecutar o mesmo SHA já saudável retoma a limpeza quando ela está habilitada e há registro, sem executar migrations ou reiniciar o serviço.

### Configuração no SSM

A limpeza automática começa desabilitada. O launcher só inicia exclusões automáticas com `CF_DEPLOY_CLEANUP=1`. O valor `0` desabilita. Variável ausente equivale a `0`. Em uma chamada direta ao launcher, outros valores, inclusive vazio explícito, geram um aviso e deixam a limpeza desabilitada.

Depois de instalar os scripts protegidos e revisar o dry-run, configure a variável de repositório **CF_DEPLOY_CLEANUP** em **Settings → Secrets and variables → Actions → Variables**, com o valor exato `1`. O workflow lê a variável e inclui literalmente `CF_DEPLOY_CLEANUP=1` no comando SSM. Variável ausente, vazia ou igual a `0` envia literalmente `CF_DEPLOY_CLEANUP=0`. Valores inválidos também enviam `0` e geram um aviso no workflow. A atribuição no comando SSM vale para aquela invocação na EC2.

Para desabilitar rapidamente, defina a variável do repositório como `0` ou remova-a. A alteração vale para novas execuções do workflow. Pause disparos e verifique execuções já enfileiradas ou comandos SSM já enviados, pois podem carregar a configuração anterior. Para um deploy autorizado disparado diretamente pelo SSM, inclua `CF_DEPLOY_CLEANUP=0` ou `CF_DEPLOY_CLEANUP=1` antes de `/usr/bin/bash` no próprio comando.

Consulte os logs do workflow para confirmar a configuração aplicada. Erros da limpeza após um deploy saudável são registrados como aviso, e o deploy mantém o status de sucesso.

O workflow mostra o ID do comando SSM, o status, o código de execução e a saída disponível em blocos separados de stdout e stderr. A consulta ao SSM retorna até 24.000 caracteres de stdout e 8.000 de stderr. Para uma investigação posterior, use o ID exibido no workflow. Se for necessário reter a saída além desses limites, o CloudWatch Logs é uma opção para uma mudança futura.

### Ordem dos locks

O deploy mantém `.deploy.lock` desde antes da preparação até o fim da execução. A ativação manual adquire `.deploy.lock` e depois `.activate.lock`. Na ativação integrada, um subshell herda o descritor do lock geral e adquire apenas `.activate.lock`, mantendo os traps de rollback isolados. Publicação usa `.publish.lock` antes do lock do diretório `staging`. A preparação usa o lock de `staging`. A ordem para a limpeza independente, o dry-run e a troca dos scripts é `.deploy.lock` → `.publish.lock` → `.activate.lock` → lock de `staging`. A limpeza integrada começa com o lock geral já mantido pelo deploy.

Os locks são não bloqueantes. Em caso de disputa, o launcher recusa a operação e registra qual etapa está ocupada. Aguarde o comando em curso e confirme o estado do serviço antes de repetir. Os locks são liberados quando os processos que mantêm seus descritores terminam, inclusive em falhas.

## Dry-run e limpeza manual

Execute na EC2 com os scripts instalados e os locks já provisionados pelo fluxo normal. O dry-run abre locks existentes em modo de leitura e usa consultas ao Git sem atualização opcional do índice.

```bash
sudo /usr/bin/bash /usr/local/lib/controle-financeiro-deploy/cleanup-deploy.sh --dry-run
sudo /usr/bin/bash /usr/local/lib/controle-financeiro-deploy/cleanup-deploy.sh
```

Use o segundo comando após revisar a lista. Use o mesmo `CF_DEPLOY_RETENTION` nas duas execuções quando houver configuração customizada. “Preservada por estar ativa” e “Preservada para rollback” indicam as duas releases protegidas. “DRY-RUN: removeria” lista candidatos com estimativa de blocos usados. “AVISO” indica entradas mantidas e o motivo. “ERRO” indica uma verificação fundamental ou operação que falhou e interrompeu a rotina. Em caso de lock ocupado, aguarde o deploy ou a manutenção terminar e rode novamente.

Para investigar pressão de disco, rode `df -h /opt/controle-financeiro-deploy` e `sudo du -xhd1 /opt/controle-financeiro-deploy`. Revise os stagings preservados e arquive o diagnóstico de falhas antes de qualquer descarte explícito. Se necessário, faça a remoção manual da worktree revisada com Git como `controle-deploy`, em janela de manutenção e com os mesmos locks. Se os dados preservados ocuparem o espaço necessário para publicar uma nova release, libere espaço em dados já revisados ou planeje a expansão do EBS. Evite apagar diretórios de staging com `rm`, pois isso deixa o registro do Git.

## Rollback

Revise `readlink -f /opt/controle-financeiro-deploy/current` e o arquivo `.activated` da release ativa para identificar a candidata. Confirme que a aplicação anterior é compatível com o schema PostgreSQL atual e com o runtime instalado. A release anterior à adoção do Node 26 ainda precisa de validação de rollback completo nesse runtime.

Use a ativação protegida em uma janela de manutenção para trocar para o SHA anterior já publicado:

```bash
sudo /usr/bin/bash /usr/local/lib/controle-financeiro-deploy/activate-release.sh <sha-anterior>
```

Confira `current`, o status do serviço, o diretório do PID em `/proc/<pid>/cwd` e o endpoint `http://127.0.0.1:3000/health`. A ativação troca o link atomicamente e tenta restaurar a versão de partida caso a candidata falhe. O rollback da aplicação **não desfaz migrations do PostgreSQL**. Trate reversão de schema e recuperação de dados em um procedimento separado.

Se o deploy falhar antes da ativação, confira o erro do SSM, o estado das migrations e a saúde da release de partida antes de repetir. Se a ativação ou o rollback automático falhar, pause novos disparos, mantenha a limpeza desabilitada e preserve as releases e os logs. Compare o destino de `current` com o diretório real do PID e consulte `systemctl status controle-financeiro-api.service` e `journalctl -u controle-financeiro-api.service`. Após interrupção abrupta, verifique se ainda há uma unidade transitória de migrations ou uma operação de reinício em andamento. Um `SIGKILL` impede a execução do trap de rollback. Com o estado verificado, use o launcher de ativação para um SHA conhecido e compatível. Se `current` já apontar para o SHA correto, investigue o motivo da falha e recupere o serviço sob os mesmos locks, sem trocar metadados de retenção manualmente.

## Atualização dos scripts protegidos

O workflow usa as cópias instaladas sob `/usr/local/lib/controle-financeiro-deploy`. Use uma janela de manutenção aprovada para instalar o conjunto completo do mesmo commit.

1. Deixe a variável de repositório ausente ou em `0`, pause novos disparos SSM e aguarde os comandos já enviados terminarem. Obtenha `ops/deploy/` do commit revisado usando um artefato verificado. Registre o SHA e confira o inventário do artefato antes de copiar qualquer script.
2. Como root, crie um diretório temporário irmão no mesmo sistema de arquivos, sob `/usr/local/lib`. Instale com `install -o root -g root -m 0755` os cinco launchers (`deploy.sh`, `prepare-release.sh`, `publish-release.sh`, `activate-release.sh`, `cleanup-deploy.sh`). Defina modo `0755` no diretório do conjunto para permitir a execução de `prepare-release.sh` por `controle-deploy`. Crie `lib/` com modo `0755` e instale `lib/common.sh` com modo `0644`. Valide propriedade e permissões, ausência de links e sintaxe de cada arquivo com `/usr/bin/bash -n`. Confirme que `/opt/controle-financeiro-runtime/current/bin/node --version` reporta a versão esperada.
3. Em um shell root, valide que os locks abaixo já existem como arquivos regulares, de link único, pertencentes a root e sem escrita de terceiros. Adquira-os na mesma ordem da limpeza e mantenha os descritores abertos até concluir a troca.

   ```bash
   base=/opt/controle-financeiro-deploy
   exec 8<"$base/.deploy.lock" 6<"$base/.publish.lock" 9<"$base/.activate.lock" 7<"$base/staging"
   flock -n 8 && flock -n 6 && flock -n 9 && flock -n 7 || exit 1
   ```

4. Renomeie o diretório instalado para um nome de backup root com data e SHA. Renomeie o diretório temporário completo para o caminho instalado. Ainda com os locks, restaure o backup se a troca ou a validação do conjunto instalado falhar. Guarde o backup protegido para recuperação posterior sob a mesma janela e os mesmos locks. Se restaurar scripts antigos que habilitavam a limpeza por padrão, mantenha os disparos pausados até confirmar que cada comando SSM passa explicitamente `CF_DEPLOY_CLEANUP=0`.
5. Saia do shell de manutenção para liberar os locks. Execute o dry-run inicial. Se ainda não existe `.activated`, o bloqueio é o resultado esperado. Retome o envio de comandos quando a instalação estiver validada.

## Checklist do primeiro deploy

- [ ] Confira espaço para dependências, artefato e release simultaneamente.
- [ ] Mantenha a variável do repositório em `0` ou ausente. Faça o primeiro deploy de um novo SHA e confirme nos logs que a limpeza automática ficou desabilitada.
- [ ] Confirme o deploy saudável, o SHA em `current`, o `.activated` com o SHA anterior e o serviço rodando no diretório esperado.
- [ ] Rode o dry-run, confira as duas releases protegidas, os stagings candidatos e os avisos. Rode a limpeza manual quando a lista estiver correta.
- [ ] Confira espaço, saúde, staging e `git worktree list` como `controle-deploy`. Execute novo dry-run para conferir a idempotência.
- [ ] Depois de revisar o dry-run, defina a variável do repositório como `1` se for o momento de habilitar exclusões. Após o próximo deploy, confirme o log de habilitação, o espaço e a disponibilidade da candidata a rollback.
