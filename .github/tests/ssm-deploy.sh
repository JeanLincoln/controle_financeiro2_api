#!/usr/bin/env bash
set -euo pipefail

github_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
temp_dir="$(mktemp -d)"
trap 'rm -rf -- "$temp_dir"' EXIT

# Exercita o Bash do workflow diretamente, sem duplicar a implementação.
ruby -ryaml -e '
  steps = YAML.load_file(ARGV.fetch(0)).fetch("jobs").fetch("Deploy").fetch("steps")
  print steps.find { |step| step["name"] == "Deploy backend through SSM" }.fetch("run")
' "$github_dir/workflows/ci.yml" > "$temp_dir/deploy.sh"

bash -n "$temp_dir/deploy.sh"
shellcheck -s bash "$temp_dir/deploy.sh"

export INSTANCE_ID=i-0123456789abcdef0
export DEPLOY_SHA=0123456789abcdef0123456789abcdef01234567
export fixture="$github_dir/tests/ssm-invocations.json"
export calls="$temp_dir/calls"
export command_id=12345678-1234-1234-1234-123456789abc
export PATH="$temp_dir:$PATH"

cat > "$temp_dir/aws" <<'MOCK'
#!/usr/bin/env bash
set -eu

printf '%s\n' "$2" >> "$calls"
case "$*" in
  "ssm send-command "*)
    expected=(ssm send-command --instance-ids "$INSTANCE_ID"
      --document-name AWS-RunShellScript --comment "Deploy backend ${DEPLOY_SHA:0:12}"
      --parameters "commands=[\"CF_DEPLOY_CLEANUP=$expected_cleanup /usr/bin/bash /usr/local/lib/controle-financeiro-deploy/deploy.sh $DEPLOY_SHA\"]"
      --query Command.CommandId --output text)
    diff -u <(printf '%s\n' "${expected[@]}") <(printf '%s\n' "$@") >&2
    if [[ "$scenario" == send_failed ]]; then exit 254; fi
    if [[ "$scenario" == missing_id ]]; then echo None; else echo "$command_id"; fi
    ;;
  "ssm wait command-executed --command-id $command_id --instance-id $INSTANCE_ID")
    if [[ "$scenario" == waiter_failed* ]]; then exit 255; fi
    ;;
  "ssm get-command-invocation --command-id $command_id --instance-id $INSTANCE_ID --output json")
    case "$scenario" in
      unavailable) exit 254 ;;
      query_failed) jq '.success' "$fixture"; exit 254 ;;
      invalid) echo '{"Status":' ;;
      waiter_failed) jq '.success + .failed' "$fixture" ;;
      *) jq -e --arg scenario "$scenario" '.success + .[$scenario]' "$fixture" ;;
    esac
    ;;
  *) printf 'Chamada AWS inesperada: %s\n' "$*" >&2; exit 97 ;;
esac
MOCK
chmod +x "$temp_dir/aws"

output="$temp_dir/output"
contains() {
  if ! grep -Fxq -- "$1" "$output"; then
    printf 'Linha ausente no cenário %s: %s\n' "$scenario" "$1" >&2
    cat "$output" >&2
    exit 1
  fi
}

run_case() {
  local scenario="$1" expected_rc="$2" cleanup="$3" actual_rc=0
  export scenario expected_cleanup="$4"
  : > "$calls"
  CF_DEPLOY_CLEANUP="$cleanup" bash "$temp_dir/deploy.sh" > "$output" 2>&1 || actual_rc=$?
  if [[ "$actual_rc" != "$expected_rc" ]]; then
    printf 'Código inesperado no cenário %s: %s\n' "$scenario" "$actual_rc" >&2
    cat "$output" >&2
    exit 1
  fi

  if [[ "$scenario" == send_failed || "$scenario" == missing_id ]]; then
    diff -u <(printf '%s\n' send-command) "$calls"
  else
    diff -u <(printf '%s\n' send-command wait get-command-invocation) "$calls"
    contains "SSM Command ID: $command_id"
  fi
  # Inclui possíveis diferenças detectadas pelo mock mesmo nos cenários de falha.
  if grep -Eq '^(Chamada AWS inesperada:|--- )' "$output"; then
    cat "$output" >&2
    exit 1
  fi
  contains "Commit: $DEPLOY_SHA"
  contains '===== RESUMO ====='
  shift 4
  for line in "$@"; do contains "$line"; done
  printf 'OK %s\n' "$scenario"
}

run_case success 0 1 1 'Status: Success' 'Response code: 0' \
  '| [2026-11-30T21:50:18Z] Iniciando deploy...' '| [2026-11-30T21:50:23Z] Preparação concluída.' \
  'Deploy concluído com sucesso.'
run_case failed 1 0 0 'Status: Failed' 'Response code: 42' \
  '===== LOG DO DEPLOY (stderr) =====' '| Falha nas migrations.' '| Verifique o banco.' \
  'Deploy falhou: status ou código remoto indica falha.'
run_case workflow_commands 1 0 0
# O runner aceita :: no início após espaços e procura ##[ em qualquer posição.
if grep -Eq '^[[:space:]]*::|##\[' "$output"; then
  printf 'Comando do Actions exposto na saída.\n' >&2
  exit 1
fi
diff -u \
  <(printf '%s\n' \
    '===== LOG DO DEPLOY (stdout) =====' \
    '| [2026-11-30T21:50:18Z] Iniciando deploy...' \
    '| ::warning::aviso' '| ' '| ::group::grupo' '| ::endgroup::' \
    '| log ## [warning]legado' '' \
    '===== LOG DO DEPLOY (stderr) =====' \
    '| ::error::falha' '| ::add-mask::valor' \
    '| ?[2K??????::stop-commands::pausa' '| prefixo ## [add-mask]legado' '' \
    '===== RESULTADO =====' 'Status: Failed' \
    'Detalhes: Failed?::error::detalhe ## [error]legado' 'Response code: 42' '' \
    '===== RESUMO =====' 'Deploy falhou: status ou código remoto indica falha.') \
  <(sed -n '/^===== LOG DO DEPLOY (stdout) =====$/,$p' "$output")
run_case waiter_failed 1 '' 0 'Status: Failed' '| Falha nas migrations.' \
  '| [2026-11-30T21:50:18Z] Iniciando deploy...' 'Deploy falhou: espera pelo SSM retornou código 255.'
run_case waiter_failed_success 1 0 0 'Status: Success' 'Response code: 0' \
  'Deploy falhou: espera pelo SSM retornou código 255.'
run_case stderr_only 0 inválido 0 '(sem saída)' '===== LOG DO DEPLOY (stderr) =====' \
  '| Aviso do script remoto.' 'Deploy concluído com sucesso.' \
  '::warning::CF_DEPLOY_CLEANUP inválido. Limpeza automática desabilitada.'
run_case timed_out 1 0 0 'Status: TimedOut' 'Detalhes: Execution Timed Out' 'Response code: -1'
run_case cancelled 1 0 0 'Status: Cancelled' 'Response code: 0'
run_case nonzero 1 0 0 'Status: Success' 'Response code: 42'
run_case incomplete 1 0 0 'Response code: indisponível' '| Erro recuperável.' \
  'Deploy falhou: resposta SSM incompleta.'
run_case invalid 1 0 0 'Deploy falhou: resposta SSM indisponível ou inválida (consulta: 0, espera: 0).'
run_case unavailable 1 0 0 'Deploy falhou: resposta SSM indisponível ou inválida (consulta: 254, espera: 0).'
run_case query_failed 1 0 0 '| [2026-11-30T21:50:18Z] Iniciando deploy...' \
  'Deploy falhou: consulta ao SSM retornou código 254.'
run_case send_failed 1 0 0 'Deploy falhou: não foi possível obter o ID do comando SSM.'
run_case missing_id 1 0 0 'Deploy falhou: não foi possível obter o ID do comando SSM.'
