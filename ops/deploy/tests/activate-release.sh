#!/usr/bin/env bash

test_manual_activation_locks() {
  (
    flock -n 5
    expect_fail activate "$newest"
    contains "Outra ativação"
    [[ ! -e "$case_dir/restarts" && ! -e "$case_dir/systemd-run" ]]
  ) 5<"$root/.activate.lock"

  touch "$case_dir/restart-gate"
  bash "$case_dir/scripts/activate-release.sh" "$newest" > "$case_dir/activation-output" 2>&1 &
  local activation=$!
  pids+=("$activation")
  wait_for_gate restart "$activation"
  expect_fail deploy "$previous"
  contains "andamento"
  expect_fail activate "$previous"
  contains "andamento"
  expect_fail cleanup --dry-run
  contains "andamento"
  [[ "$(wc -l < "$case_dir/restarts")" -eq 1 &&
     "$(wc -l < "$case_dir/systemd-run")" -eq 1 ]]
  rm "$case_dir/restart-gate"
  wait "$activation"
  [[ "$(readlink "$root/current")" == "$root/releases/$newest" &&
     "$(< "$root/releases/$newest/.activated")" == "$active" ]]
  activate "$previous"
  [[ "$(readlink "$root/current")" == "$root/releases/$previous" ]]
}

test_interrupted_activation() {
  touch "$case_dir/restart-gate"
  bash "$case_dir/scripts/activate-release.sh" "$newest" > "$case_dir/output" 2>&1 &
  local activation=$!
  pids+=("$activation")
  wait_for_gate restart "$activation"
  kill -TERM "$activation"
  rm "$case_dir/restart-gate"
  local status=0
  wait "$activation" || status=$?
  [[ "$status" -eq 143 ]]
  contains "Rollback concluído com sucesso"
  [[ "$(readlink "$root/current")" == "$root/releases/$active" &&
     ! -e "$root/releases/$newest/.activated" ]]
  cleanup --dry-run
  activate "$newest"
}

test_killed_activation() {
  touch "$case_dir/restart-gate"
  bash "$case_dir/scripts/activate-release.sh" "$newest" > "$case_dir/activation-output" 2>&1 &
  local activation=$! status=0 attempt
  pids+=("$activation")
  wait_for_gate restart "$activation"
  kill -KILL "$activation"
  wait "$activation" 2>/dev/null || status=$?
  [[ "$status" -eq 137 ]]

  # The restart child still holds the inherited locks while blocked.
  expect_fail activate "$previous"
  contains "andamento"
  rm "$case_dir/restart-gate"
  for ((attempt = 0; attempt < 200; attempt++)); do
    flock -n "$root/.deploy.lock" true && break
    /bin/sleep 0.05
  done
  (( attempt < 200 ))
  [[ "$(readlink "$root/current")" == "$root/releases/$newest" ]]
  expect_fail cleanup --dry-run
  contains "Registro de rollback ausente"
  [[ -d "$root/releases/$oldest" ]]
  activate "$previous"
}

test_failed_rollback() {
  cp "$case_dir/pid.$active" "$case_dir/pid.$newest"
  printf '%s\n' "$root/releases/$active" > "$case_dir/restart-fail"
  expect_fail activate "$newest"
  contains "rollback automático falhou"
  assert_activation_failed
  [[ "$(readlink "$root/current")" == "$root/releases/$active" &&
     ! -e "$root/releases/$newest/.activated" && -d "$root/releases/$oldest" ]]
  rm "$case_dir/restart-fail"
  activate "$previous"
}

test_invalid_main_pid() {
  printf '0\n' > "$case_dir/pid.$newest"
  expect_fail activate "$newest"
  contains "MainPID da API ausente ou inválido"
  assert_recovered
}

test_receipt_write_failure() {
  touch "$case_dir/receipt-fail"
  expect_fail activate "$newest"
  contains "Não foi possível gravar o registro de ativação"
  assert_recovered
  [[ -z "$(find "$root/releases/$newest" -name '.activated.*' -print -quit)" ]]
}

test_signal_during_receipt_publication() {
  touch "$case_dir/receipt-signal"
  expect_fail activate "$newest"
  assert_recovered
}

test_activation_preflight() {
  local candidate="$root/releases/$newest"
  chmod 775 "$candidate"
  expect_fail activate "$newest"
  contains 'Nova release não é controlada pelo root'
  chmod 755 "$candidate"
  printf '%s\n' "$previous" > "$candidate/.release-sha"
  expect_fail activate "$newest"
  contains 'identificador da release não corresponde'
  printf '%s\n' "$newest" > "$candidate/.release-sha"

  ln -sTf "$repo" "$root/current"
  expect_fail activate "$newest"
  contains 'Caminho da release de rollback inválido'
  ln -sTf "$root/releases/$active" "$root/current"
  [[ ! -e "$case_dir/systemd-run" && ! -e "$case_dir/restarts" ]]

  touch "$case_dir/database-fail"
  CF_DEPLOY_CLEANUP=1 expect_fail deploy "$newest"
  contains 'Banco indisponível. Ativação cancelada'
  [[ "$(readlink "$root/current")" == "$root/releases/$active" ]]
  [[ ! -e "$case_dir/restarts" && ! -e "$candidate/.activated" && -d "$root/releases/$oldest" ]]
}

test_activation_health_timeout() {
  printf '%s\n' "$root/releases/$newest" > "$case_dir/health-timeout"
  expect_fail activate "$newest"
  contains 'Tentativa 15/15: HTTP 000'
  assert_recovered
}

# shellcheck source=ops/deploy/tests/fixtures.bash
source "$(dirname -- "${BASH_SOURCE[0]}")/fixtures.bash"

run_case test_manual_activation_locks
run_case test_interrupted_activation
run_case test_killed_activation
run_case test_failed_rollback
run_case test_invalid_main_pid
run_case test_receipt_write_failure
run_case test_signal_during_receipt_publication
run_case test_activation_preflight
run_case test_activation_health_timeout
