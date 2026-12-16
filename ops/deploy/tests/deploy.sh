#!/usr/bin/env bash

test_cleanup_and_activation_during_deploy() {
  touch "$case_dir/migration-gate"
  CF_DEPLOY_CLEANUP=1 deploy "$newest" > "$case_dir/deploy-output" 2>&1 &
  local deployment=$!
  pids+=("$deployment")
  wait_for_gate migration "$deployment"
  expect_fail cleanup --dry-run
  contains "andamento"
  expect_fail activate "$previous"
  contains "andamento"
  [[ "$(readlink "$root/current")" == "$root/releases/$active" &&
     -d "$root/releases/$oldest" && ! -e "$case_dir/restarts" ]]
  rm "$case_dir/migration-gate"
  wait "$deployment"
  [[ "$(readlink "$root/current")" == "$root/releases/$newest" &&
     ! -e "$root/releases/$oldest" ]]
}

test_migration_failure() {
  make_staging "$active"
  touch "$case_dir/migrations-fail"
  CF_DEPLOY_CLEANUP=1 expect_fail deploy "$newest"
  contains "Falha na execução das migrations"
  [[ "$(readlink "$root/current")" == "$root/releases/$active" ]]
  [[ -d "$root/staging/$active" && -d "$root/releases/$oldest" && ! -e "$case_dir/restarts" ]]
}

test_activation_failure_and_rollback() {
  make_staging "$active"
  printf '%s\n' "$root/releases/$newest" > "$case_dir/unhealthy"
  CF_DEPLOY_CLEANUP=1 expect_fail deploy "$newest"
  contains "Rollback concluído com sucesso"
  [[ "$(readlink "$root/current")" == "$root/releases/$active" ]]
  [[ "$(cat "$case_dir/restarts")" == "$root/releases/$newest"$'\n'"$root/releases/$active" ]]
  [[ -d "$root/staging/$active" && -d "$root/releases/$oldest" &&
     ! -e "$root/releases/$newest/.activated" ]]
}

test_wrong_running_release() {
  cp "$case_dir/pid.$active" "$case_dir/pid.$newest"
  CF_DEPLOY_CLEANUP=1 expect_fail deploy "$newest"
  contains "Health check aprovado"
  contains "diretório do processo da API diverge"
  assert_recovered
  [[ -d "$root/releases/$oldest" ]]
}

test_success_and_retry() {
  make_staging "$active"
  CF_DEPLOY_CLEANUP=1 deploy "$newest" > "$case_dir/output"
  contains "ativada com sucesso"
  contains "Iniciando limpeza"
  contains "Removendo"
  [[ "$(readlink "$root/current")" == "$root/releases/$newest" ]]
  [[ "$(< "$root/releases/$newest/.activated")" == "$active" ]]
  [[ "$(stat -c '%u:%g:%a' -- "$root/releases/$newest/.activated")" == "0:0:600" ]]
  [[ -d "$root/releases/$active" && -d "$root/releases/$newest" &&
     -d "$root/releases/$older" && ! -e "$root/releases/$oldest" &&
     ! -e "$root/staging/$active" ]]
  deploy "$newest" > "$case_dir/output"
  contains "Deploy já concluído anteriormente"
  [[ "$(wc -l < "$case_dir/restarts")" -eq 1 ]]
  [[ "$(grep -c 'migration:run' "$case_dir/systemd-run")" -eq 1 ]]
}

test_cleanup_failure_after_deploy() {
  CF_DEPLOY_CLEANUP=1 CF_DEPLOY_RETENTION=1 deploy "$newest" > "$case_dir/output" 2>&1
  contains "limpeza falhou"
  [[ "$(readlink "$root/current")" == "$root/releases/$newest" ]]
  [[ -d "$root/releases/$oldest" && "$(wc -l < "$case_dir/restarts")" -eq 1 ]]
  CF_DEPLOY_CLEANUP=0 deploy "$newest" > "$case_dir/output"
  contains "Limpeza automática desabilitada"
  [[ -d "$root/releases/$oldest" && "$(wc -l < "$case_dir/restarts")" -eq 1 ]]
}

test_cleanup_opt_in() {
  make_staging "$active"
  unset CF_DEPLOY_CLEANUP
  deploy "$newest" > "$case_dir/output"
  contains "Limpeza automática desabilitada"
  [[ -d "$root/staging/$active" && -d "$root/releases/$oldest" ]]
  local before invalid
  before="$(snapshot)"
  CF_DEPLOY_CLEANUP=0 deploy "$newest" > "$case_dir/output"
  contains "Limpeza automática desabilitada"
  [[ "$(snapshot)" == "$before" ]]
  for invalid in '' true 01 '1 '; do
    CF_DEPLOY_CLEANUP="$invalid" deploy "$newest" > "$case_dir/output"
    contains "CF_DEPLOY_CLEANUP inválido"
    [[ "$(snapshot)" == "$before" ]]
  done
  CF_DEPLOY_CLEANUP=0 cleanup --dry-run > "$case_dir/output"
  contains "DRY-RUN: removeria $root/staging/$active"
  contains "DRY-RUN: removeria $root/releases/$oldest"
  [[ "$(snapshot)" == "$before" ]]
}

test_legacy_first_deploy() {
  rm "$root/releases/$active/.activated"
  make_staging "$active"
  local before
  before="$(snapshot)"
  expect_fail cleanup --dry-run
  contains "Registro de rollback ausente"
  [[ "$(snapshot)" == "$before" ]]
  CF_DEPLOY_CLEANUP=1 deploy "$active" > "$case_dir/output" 2>&1
  contains "Registro de rollback ausente"
  [[ "$(snapshot)" == "$before" && ! -e "$case_dir/restarts" ]]
  deploy "$newest" > "$case_dir/output"
  contains "Limpeza automática desabilitada"
  cleanup --dry-run > "$case_dir/output"
  contains "Preservada para rollback: $root/releases/$active"
  contains "staging preservado sem ativação comprovada"
  [[ -d "$root/releases/$oldest" && -d "$root/staging/$active" ]]
}

test_deploy_preparation_and_publication_failures() {
  release_fixture
  touch "$case_dir/check-deploy-lock" "$case_dir/install-fail"
  CF_DEPLOY_CLEANUP=1 expect_fail deploy "$target"
  contains 'Falha na preparação da release'
  [[ ! -e "$root/releases/$target" && ! -e "$case_dir/systemd-run" && ! -e "$case_dir/restarts" ]]
  assert_publication_cleanup

  rm "$case_dir/install-fail"
  touch "$case_dir/download-fail"
  CF_DEPLOY_CLEANUP=1 expect_fail deploy "$target"
  contains 'Falha na publicação da release'
  [[ ! -e "$root/releases/$target" && ! -e "$case_dir/systemd-run" && ! -e "$case_dir/restarts" ]]
  [[ -d "$root/releases/$oldest" && -d "$root/staging/$target" ]]
  assert_publication_cleanup
}

test_deploy_new_release() {
  release_fixture
  local deployment release="$root/releases/$target"
  touch "$case_dir/check-deploy-lock" "$case_dir/migration-gate"
  CF_DEPLOY_CLEANUP=1 deploy "$target" > "$case_dir/deploy-output" 2>&1 &
  deployment=$!
  pids+=("$deployment")
  wait_for_gate migration "$deployment"
  [[ -f "$release/.release-sha" && ! -e "$case_dir/restarts" ]]
  assert_publication_cleanup
  expect_fail deploy "$target"
  contains 'Outro deploy, ativação ou manutenção'
  grep -Fxq -- "--wait --collect --pipe -p Type=exec -p RuntimeMaxSec=300s -p User=controle-api -p Group=controle-api -p WorkingDirectory=$release -p EnvironmentFile=/run/controle-financeiro-api/app.env $case_dir/runtime/bin/node $release/node_modules/typeorm/cli.js migration:run -d $release/dist/typeorm/data-source.js" "$case_dir/systemd-run"
  start_release_process "$target"
  rm "$case_dir/migration-gate"
  wait "$deployment"
  [[ "$(readlink "$root/current")" == "$release" && -d "$root/releases/$active" ]]
  cmp "$release/.activated" <(printf '%s\n' "$active")
  [[ ! -e "$root/staging/$target" && ! -e "$root/releases/$oldest" ]]
  awk '
    /Preparação concluída/ && step == 0 { step++ }
    /Publicação concluída/ && step == 1 { step++ }
    /Migrations concluídas/ && step == 2 { step++ }
    /Conexão com PostgreSQL: OK/ && step == 3 { step++ }
    /ativada com sucesso/ && step == 4 { step++ }
    /Iniciando limpeza/ && step == 5 { step++ }
    END { exit (step != 6) }
  ' "$case_dir/deploy-output"
  grep -Fq -- "-p RuntimeMaxSec=30s -p User=controle-api -p Group=controle-api -p WorkingDirectory=$release -p EnvironmentFile=/run/controle-financeiro-api/app.env $case_dir/runtime/bin/node $release/node_modules/typeorm/cli.js query SELECT 1; -d $release/dist/typeorm/data-source.js" "$case_dir/systemd-run"
  CF_DEPLOY_CLEANUP=0 deploy "$target" > "$case_dir/output"
  contains 'Deploy já concluído anteriormente'
  [[ "$(wc -l < "$case_dir/restarts")" -eq 1 ]]
  [[ "$(wc -l < "$case_dir/systemd-run")" -eq 2 ]]
}

test_deploy_waits_for_cleanup() {
  release_fixture
  local deployment lock
  touch "$case_dir/cleanup-gate"
  CF_DEPLOY_CLEANUP=1 deploy "$newest" > "$case_dir/deploy-output" 2>&1 &
  deployment=$!
  pids+=("$deployment")
  wait_for_gate cleanup "$deployment"
  [[ "$(readlink "$root/current")" == "$root/releases/$newest" && -d "$root/releases/$oldest" ]]
  for lock in "$root"/.{deploy,publish,activate}.lock "$root/staging"; do
    local status=0
    flock -n -E 42 "$lock" true || status=$?
    [[ "$status" == 42 ]]
  done
  kill -0 "$deployment"
  rm "$case_dir/cleanup-gate"
  wait "$deployment"
  [[ ! -e "$root/releases/$oldest" && -d "$root/releases/$active" ]]
}

# shellcheck source=ops/deploy/tests/fixtures.bash
source "$(dirname -- "${BASH_SOURCE[0]}")/fixtures.bash"

run_case test_cleanup_and_activation_during_deploy
run_case test_migration_failure
run_case test_activation_failure_and_rollback
run_case test_wrong_running_release
run_case test_success_and_retry
run_case test_cleanup_failure_after_deploy
run_case test_cleanup_opt_in
run_case test_legacy_first_deploy
run_case test_deploy_preparation_and_publication_failures
run_case test_deploy_new_release
run_case test_deploy_waits_for_cleanup
