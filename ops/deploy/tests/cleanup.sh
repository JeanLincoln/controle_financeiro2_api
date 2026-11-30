#!/usr/bin/env bash

set -Eeuo pipefail

[[ "$EUID" == 0 && "$(uname -s)" == Linux ]] ||
  { echo "Execute com root em um ambiente Linux isolado."; exit 1; }
id controle-deploy >/dev/null
id controle-api >/dev/null

scripts="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
sandbox="$(mktemp -d /tmp/cf-cleanup-test.XXXXXX)"
trap 'rm -rf -- "$sandbox"' EXIT
chmod 755 "$sandbox"

test_git() {
  runuser -u controle-deploy -- git "$@"
}

make_release() {
  local sha="$1" age="$2" path="$root/releases/$1"
  mkdir -p "$path/dist/src/infra/config" "$path/dist/typeorm" "$path/node_modules/typeorm"
  printf '%s\n' "$sha" > "$path/.release-sha"
  touch -d "@$age" "$path/.release-sha"
  printf 'fixture\n' | tee "$path/dist/src/infra/config/main.js" \
    "$path/dist/typeorm/data-source.js" "$path/node_modules/typeorm/cli.js" >/dev/null
}

make_staging() {
  test_git -C "$repo" worktree add --quiet --detach "$root/staging/$1" "$1"
}

snapshot() {
  find "$root" "$repo/.git" -printf '%p %m %s %T@ %l\n' | LC_ALL=C sort
}

expect_fail() {
  if "$@" >"$case_dir/output" 2>&1; then
    echo "Esperava falha: $*" >&2
    return 1
  fi
}

contains() {
  grep -Fq -- "$1" "$case_dir/output"
}

fixture() {
  mkdir -p "$root/releases" "$root/staging" "$repo" "$case_dir/scripts/lib" "$case_dir/bin"
  chown controle-deploy "$repo" "$root/staging"
  test_git -C "$repo" init -q --initial-branch=main
  printf '/node_modules\n/dist\n/.husky/_\n/.env\n' > "$case_dir/ignore"
  runuser -u controle-deploy -- cp "$case_dir/ignore" "$repo/.gitignore"
  for n in 1 2; do
    # shellcheck disable=SC2016
    runuser -u controle-deploy -- sh -c 'echo "$1" > "$2/tracked"' _ "$n" "$repo"
    test_git -C "$repo" add .
    test_git -C "$repo" -c user.name=fixture -c user.email=fixture@example.invalid commit -qm "$n"
  done
  active="$(test_git -C "$repo" rev-parse HEAD)"
  previous="$(test_git -C "$repo" rev-parse HEAD^)"
  oldest=ffffffffffffffffffffffffffffffffffffffff
  older=eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee
  newest=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
  make_release "$active" 50
  make_release "$previous" 5
  make_release "$newest" 40
  make_release "$older" 30
  make_release "$oldest" 20
  printf '%s\n' "$previous" > "$root/releases/$active/.activated"
  ln -s "$root/releases/$active" "$root/current"
  touch "$root"/.{deploy,publish,activate}.lock

  for script in deploy cleanup-deploy activate-release prepare-release publish-release; do
    sed -e "s|/opt/controle-financeiro-deploy|$root|g" \
      -e "s|/opt/controle-financeiro-api|$repo|g" \
      -e "s|/etc/controle-financeiro-deploy/artifact-bucket|$case_dir/artifact-bucket|g" \
      -e "s|/var/tmp/cf-artifact|$case_dir/artifacts/cf-artifact|g" \
      "$scripts/$script.sh" > "$case_dir/scripts/$script.sh"
  done
  sed "s|/opt/controle-financeiro-runtime/current/bin|$case_dir/runtime/bin|g" \
    "$scripts/lib/common.sh" > "$case_dir/scripts/lib/common.sh"
  cat > "$case_dir/gate.sh" <<'MOCK'
wait_at_gate() {
  local name="$1" attempt
  [[ -f "$CASE_DIR/$name-gate" ]] || return 0
  touch "$CASE_DIR/$name-waiting"
  for ((attempt = 0; attempt < 200; attempt++)); do
    [[ ! -f "$CASE_DIR/$name-gate" ]] && return 0
    /bin/sleep 0.05
  done
  return 1
}
MOCK
  cat > "$case_dir/bin/systemctl" <<'MOCK'
#!/usr/bin/env bash
set -eu
case "$1" in
  show)
    if [[ -f "$CASE_DIR/wrong-pid" ]]; then
      cat "$CASE_DIR/wrong-pid"
    else
      cat "$CASE_DIR/pid.$(basename "$(readlink "$TEST_ROOT/current")")"
    fi
    ;;
  is-active) [[ ! -f "$CASE_DIR/inactive" ]] ;;
  restart)
    current="$(readlink "$TEST_ROOT/current")"
    printf '%s\n' "$current" >> "$CASE_DIR/restarts"
    if [[ -f "$CASE_DIR/restart-fail" ]] && grep -Fxq "$current" "$CASE_DIR/restart-fail"; then
      exit 1
    fi
    source "$CASE_DIR/gate.sh"
    if [[ ! -f "$CASE_DIR/restart-waiting" ]]; then
      wait_at_gate restart
    fi
    ;;
  *) exit 2 ;;
esac
MOCK
  cat > "$case_dir/bin/curl" <<'MOCK'
#!/usr/bin/env bash
if [[ -f "$CASE_DIR/unhealthy" ]] && grep -Fxq "$(readlink "$TEST_ROOT/current")" "$CASE_DIR/unhealthy"; then
  printf 503
elif [[ -f "$CASE_DIR/health-timeout" ]] &&
     grep -Fxq "$(readlink "$TEST_ROOT/current")" "$CASE_DIR/health-timeout"; then
  [[ " $* " == *" --max-time 5 "* ]] || exit 2
  exit 28
else
  printf 200
fi
MOCK
  cat > "$case_dir/bin/systemd-run" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CASE_DIR/systemd-run"
if [[ "$*" == *migration:run* ]]; then
  source "$CASE_DIR/gate.sh"
  wait_at_gate migration || exit 1
  [[ ! -f "$CASE_DIR/migrations-fail" ]]
else
  [[ ! -f "$CASE_DIR/database-fail" ]]
fi
MOCK
  cat > "$case_dir/bin/mv" <<'MOCK'
#!/usr/bin/env bash
set -eu
destination="${@: -1}"
if [[ "$destination" == "$TEST_ROOT/current" ]]; then
  [[ "$1" == -Tf && -L "$destination" && -L "$3" ]]
fi
if [[ "$destination" == */.activated ]]; then
  if [[ -f "$CASE_DIR/receipt-fail" ]]; then
    exit 1
  fi
  if [[ -f "$CASE_DIR/receipt-signal" ]]; then
    /usr/bin/mv "$@"
    kill -TERM "$PPID"
    exit 0
  fi
fi
exec /usr/bin/mv "$@"
MOCK
  printf '#!/usr/bin/env bash\nexit 0\n' > "$case_dir/bin/sleep"
  chmod 755 "$case_dir/bin/"*
  for sha in "$active" "$previous" "$newest"; do
    start_release_process "$sha"
  done
}

start_release_process() {
  local sha="$1" pid
  (cd "$root/releases/$sha" && exec /bin/sleep 600) &
  pid=$!
  pids+=("$pid")
  printf '%s\n' "$pid" > "$case_dir/pid.$sha"
  until [[ "$(readlink -f "/proc/$pid/cwd")" == "$root/releases/$sha" ]]; do
    kill -0 "$pid"
    /bin/sleep 0.01
  done
}

cleanup() {
  bash "$case_dir/scripts/cleanup-deploy.sh" "$@"
}

deploy() {
  bash "$case_dir/scripts/deploy.sh" "$@"
}

activate() {
  bash "$case_dir/scripts/activate-release.sh" "$@"
}

test_dry_run_and_retention() {
  make_staging "$active"
  runuser -u controle-deploy -- mkdir -p "$root/staging/$active/"{node_modules,dist,.husky/_}
  runuser -u controle-deploy -- touch "$root/staging/$active/"{node_modules/pkg,dist/build.js,.husky/_/hook}
  runuser -u controle-deploy -- ln -s pkg "$root/staging/$active/node_modules/relative-link"
  local before
  before="$(snapshot)"
  cleanup --dry-run > "$case_dir/output"
  [[ "$(snapshot)" == "$before" ]]
  contains "DRY-RUN: removeria $root/staging/$active"
  contains "DRY-RUN: removeria $root/releases/$oldest"
  contains "Preservada para rollback: $root/releases/$previous"
  cleanup > "$case_dir/output"
  [[ ! -e "$root/staging/$active" ]]
  if test_git -C "$repo" worktree list --porcelain | grep -Fxq "worktree $root/staging/$active"; then
    return 1
  fi
  [[ "$(test_git -C "$repo" symbolic-ref HEAD)" == refs/heads/main ]]
  [[ "$(test_git -C "$repo" rev-parse HEAD)" == "$active" ]]
  [[ -d "$root/releases/$active" && -d "$root/releases/$previous" && -d "$root/releases/$newest" ]]
  [[ ! -e "$root/releases/$older" && ! -e "$root/releases/$oldest" ]]
  before="$(snapshot)"
  cleanup > "$case_dir/output"
  contains "Nenhuma release excede a retenção"
  [[ "$(snapshot)" == "$before" ]]
  CF_DEPLOY_RETENTION=2 cleanup
  [[ ! -e "$root/releases/$newest" ]]
  cleanup > "$case_dir/output"
  contains "Nenhuma release elegível"
}

test_suspicious_releases() {
  local external="$case_dir/external"
  mkdir "$external"
  touch "$external/sentinel"
  printf '%s\n' "$previous" > "$root/releases/$older/.release-sha"
  mkdir "$root/releases/invalid-sha"
  ln -s "$external" "$root/releases/$oldest/node_modules/escape"
  ln -s "$external" "$root/releases/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  ln -s "$root/releases/$newest" "$root/alias"
  CF_DEPLOY_RETENTION=2 cleanup > "$case_dir/output"
  contains ".release-sha inválidos"
  contains "permissões ou links"
  [[ -e "$external/sentinel" && -d "$root/releases/$older" &&
     -d "$root/releases/$oldest" && -d "$root/releases/$newest" ]]

  rm "$root/alias" "$root/releases/$oldest/node_modules/escape"
  chmod 777 "$root/releases/$newest"
  chmod 666 "$root/releases/$oldest/dist/typeorm/data-source.js"
  CF_DEPLOY_RETENTION=2 cleanup
  [[ -d "$root/releases/$newest" && -d "$root/releases/$oldest" ]]
}

test_diagnostic_staging() {
  make_staging "$active"
  make_staging "$previous"
  local stage="$root/staging/$active"
  # shellcheck disable=SC2016
  runuser -u controle-deploy -- sh -c 'echo local >> "$1/tracked"' _ "$stage"
  cleanup
  [[ -d "$stage" && -d "$root/staging/$previous" ]]
  test_git -C "$stage" restore tracked
  runuser -u controle-deploy -- touch "$stage/untracked"
  cleanup
  [[ -f "$stage/untracked" ]]
  runuser -u controle-deploy -- mv "$stage/untracked" "$stage/.env"
  cleanup
  [[ -f "$stage/.env" ]]
  runuser -u controle-deploy -- rm "$stage/.env"
  runuser -u controle-deploy -- mkdir "$stage/node_modules"
  runuser -u controle-deploy -- ln -s "$repo" "$stage/node_modules/escape"
  cleanup
  [[ -L "$stage/node_modules/escape" ]]
  runuser -u controle-deploy -- rm "$stage/node_modules/escape"
  test_git -C "$stage" update-index --assume-unchanged tracked
  cleanup
  [[ -d "$stage" ]]
  test_git -C "$stage" update-index --no-assume-unchanged tracked
  cleanup
  [[ ! -e "$stage" && -d "$root/staging/$previous" ]]
}

test_fundamental_checks() {
  make_staging "$active"
  touch "$case_dir/inactive"
  expect_fail cleanup
  contains "inativo"
  rm "$case_dir/inactive"
  cp "$case_dir/pid.$previous" "$case_dir/wrong-pid"
  expect_fail cleanup
  contains "diretório do processo"
  rm "$case_dir/wrong-pid"
  readlink "$root/current" > "$case_dir/unhealthy"
  expect_fail cleanup
  contains "Health check inválido"
  rm "$case_dir/unhealthy"
  chmod 666 "$root/releases/$active/.activated"
  expect_fail cleanup
  contains "Registro de rollback"
  chmod 600 "$root/releases/$active/.activated"
  mv "$root/current" "$root/saved"
  ln -s "$repo" "$root/current"
  expect_fail cleanup
  contains "Release atual inválida"
  [[ -d "$root/staging/$active" && -d "$root/releases/$oldest" ]]
}

test_locks() {
  local lock
  for lock in "$root"/.{deploy,publish,activate}.lock "$root/staging"; do
    (
      flock -n 5
      expect_fail cleanup --dry-run
      contains "andamento" || contains "concorrente"
    ) 5<"$lock"
  done
  rm "$root/.publish.lock"
  expect_fail cleanup --dry-run
  [[ ! -e "$root/.publish.lock" && -d "$root/releases/$oldest" ]]
  (
    flock -n 5
    expect_fail deploy "$newest"
    contains "andamento"
  ) 5<"$root/.deploy.lock"
}

wait_for_gate() {
  local name="$1" pid="$2" attempt
  for ((attempt = 0; attempt < 200; attempt++)); do
    [[ -f "$case_dir/$name-waiting" ]] && return 0
    kill -0 "$pid" || return 1
    /bin/sleep 0.05
  done
  return 1
}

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

assert_activation_failed() {
  if contains "ativada com sucesso" || contains "Deploy da release"; then
    echo "Ativação malsucedida relatou sucesso." >&2
    return 1
  fi
  [[ ! -e "$root/releases/$newest/.activated" ]]
}

assert_recovered() {
  assert_activation_failed
  contains "Rollback concluído com sucesso"
  [[ "$(readlink "$root/current")" == "$root/releases/$active" &&
     "$(< "$root/releases/$active/.activated")" == "$previous" ]]
}

test_wrong_running_release() {
  cp "$case_dir/pid.$active" "$case_dir/pid.$newest"
  CF_DEPLOY_CLEANUP=1 expect_fail deploy "$newest"
  contains "Health check aprovado"
  contains "diretório do processo da API diverge"
  assert_recovered
  [[ -d "$root/releases/$oldest" ]]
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

test_publication_tie() {
  touch -r "$root/releases/$newest/.release-sha" "$root/releases/$older/.release-sha"
  cleanup > "$case_dir/output"
  contains "empate na data"
  [[ -d "$root/releases/$newest" && -d "$root/releases/$older" && ! -e "$root/releases/$oldest" ]]
}

# shellcheck source=ops/deploy/tests/release-cases.bash
source "$scripts/tests/release-cases.bash"

run_case() (
  local name="$1" case_dir="$sandbox/$1"
  local root="$case_dir/deploy" repo="$case_dir/repo"
  local active previous newest older oldest n target
  local -a pids=()
  trap 'if (( ${#pids[@]} )); then kill "${pids[@]}" 2>/dev/null || true; fi' EXIT
  trap 'echo "Falhou: $name (linha $LINENO)" >&2; if [[ -f "$case_dir/output" ]]; then cat "$case_dir/output" >&2; fi' ERR
  unset CF_DEPLOY_CLEANUP CF_DEPLOY_RETENTION
  export CASE_DIR="$case_dir" TEST_ROOT="$root" PATH="$case_dir/bin:$PATH"
  fixture
  "$name"
  printf 'OK %s\n' "$name"
)

run_case test_dry_run_and_retention
run_case test_suspicious_releases
run_case test_diagnostic_staging
run_case test_fundamental_checks
run_case test_locks
run_case test_cleanup_and_activation_during_deploy
run_case test_manual_activation_locks
run_case test_interrupted_activation
run_case test_killed_activation
run_case test_failed_rollback
run_case test_migration_failure
run_case test_activation_failure_and_rollback
run_case test_wrong_running_release
run_case test_invalid_main_pid
run_case test_receipt_write_failure
run_case test_signal_during_receipt_publication
run_case test_success_and_retry
run_case test_cleanup_failure_after_deploy
run_case test_cleanup_opt_in
run_case test_legacy_first_deploy
run_case test_publication_tie

run_case test_common_validation
run_case test_prepare_success_and_reuse
run_case test_prepare_commit_validation
run_case test_prepare_git_failures
run_case test_prepare_dependency_failures
run_case test_publish_success_and_duplicate
run_case test_publish_staging_validation
run_case test_publish_unsafe_entries
run_case test_publish_artifact_and_runtime_failures
run_case test_activation_preflight
run_case test_activation_health_timeout
run_case test_deploy_preparation_and_publication_failures
run_case test_deploy_new_release
run_case test_deploy_waits_for_cleanup
