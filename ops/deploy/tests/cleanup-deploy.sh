#!/usr/bin/env bash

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

test_publication_tie() {
  touch -r "$root/releases/$newest/.release-sha" "$root/releases/$older/.release-sha"
  cleanup > "$case_dir/output"
  contains "empate na data"
  [[ -d "$root/releases/$newest" && -d "$root/releases/$older" && ! -e "$root/releases/$oldest" ]]
}

# shellcheck source=ops/deploy/tests/fixtures.bash
source "$(dirname -- "${BASH_SOURCE[0]}")/fixtures.bash"

run_case test_dry_run_and_retention
run_case test_suspicious_releases
run_case test_diagnostic_staging
run_case test_fundamental_checks
run_case test_locks
run_case test_publication_tie
