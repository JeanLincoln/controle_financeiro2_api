#!/usr/bin/env bash

# Sourced by the test entry points. Fixture functions use the locals from run_case.
# shellcheck disable=SC2030,SC2031,SC2034,SC2154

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

wait_for_gate() {
  local name="$1" pid="$2" attempt
  for ((attempt = 0; attempt < 200; attempt++)); do
    [[ -f "$case_dir/$name-waiting" ]] && return 0
    kill -0 "$pid" || return 1
    /bin/sleep 0.05
  done
  return 1
}

release_fixture() {
  local script
  mkdir -p "$case_dir/runtime/bin" "$case_dir/artifacts" "$case_dir/dist/src/infra/config" "$case_dir/dist/typeorm"
  chown controle-deploy "$case_dir/artifacts"
  printf 'fixture-bucket\n' > "$case_dir/artifact-bucket"
  printf '{"name":"fixture"}\n' > "$case_dir/package.json"
  printf "lockfileVersion: '9.0'\n" > "$case_dir/pnpm-lock.yaml"
  runuser -u controle-deploy -- cp "$case_dir/"{package.json,pnpm-lock.yaml} "$repo/"
  test_git -C "$repo" add package.json pnpm-lock.yaml
  commit_fixture production-files
  target="$(test_git -C "$repo" rev-parse HEAD)"
  mkdir "$case_dir/origin"
  chown controle-deploy "$case_dir/origin"
  test_git clone -q --bare "$repo" "$case_dir/origin"
  test_git -C "$repo" remote add origin "$case_dir/origin"

  printf 'fixture\n' | tee "$case_dir/dist/src/infra/config/main.js" \
    "$case_dir/dist/typeorm/data-source.js" >/dev/null
  pack_artifact

  cat > "$case_dir/runtime/bin/pnpm" <<'MOCK'
#!/usr/bin/env bash
set -eu
[[ "$(id -un)" == controle-deploy && "$NODE_ENV" == production ]]
[[ "${PATH%%:*}" == "$CASE_DIR/runtime/bin" ]]
[[ "$PWD" == "$TEST_ROOT/staging/"* ]]
[[ "$*" == 'install --prod --frozen-lockfile --network-concurrency=4' ]]
# Both the launcher and preparation must still hold their locks when installing.
exec 5<"$TEST_ROOT/staging"
flock -n -E 42 5 && exit 1
[[ "$?" == 42 ]] || exit 1
if [[ -e "$CASE_DIR/check-deploy-lock" ]]; then
  # Open read-only as controle-deploy so a permission error cannot masquerade as contention.
  exec 5<"$TEST_ROOT/.deploy.lock"
  flock -n -E 42 5 && exit 1
  [[ "$?" == 42 ]] || exit 1
fi
[[ ! -e "$CASE_DIR/install-fail" ]] || exit 35
case "$(cat "$CASE_DIR/install-mode" 2>/dev/null || true)" in
  missing) exit 0 ;;
  link) ln -s "$CASE_DIR" node_modules; exit 0 ;;
esac
mkdir -p node_modules/{bcrypt,typeorm}
printf 'cli fixture\n' > node_modules/typeorm/cli.js
ln -sf typeorm/cli.js node_modules/relative-link
MOCK

  cat > "$case_dir/runtime/bin/node" <<'MOCK'
#!/usr/bin/env bash
set -eu
[[ "$(id -un)" == controle-api && "$1" == -e && "$2" == *'bcrypt.compareSync'* ]]
[[ "$3" == "$TEST_ROOT/releases/.incoming-"*/node_modules/bcrypt && -d "$3" ]]
[[ ! -e "$CASE_DIR/bcrypt-fail" ]]
MOCK

  cat > "$case_dir/bin/aws" <<'MOCK'
#!/usr/bin/env bash
set -eu
[[ "$(id -un)" == controle-deploy ]]
file="${3##*/}"
sha="${3%/*}"
sha="${sha##*/}"
case "$file" in dist.tar.gz|dist.tar.gz.sha256) ;; *) exit 2 ;; esac
[[ "$*" == "s3 cp s3://fixture-bucket/backend/releases/$sha/$file $4 --region sa-east-1 --only-show-errors" ]]
[[ "$4" == "$CASE_DIR/artifacts/cf-artifact."??????"/$file" && -d "$TEST_ROOT/staging/$sha" ]]
for lock in "$TEST_ROOT/.publish.lock" "$TEST_ROOT/staging"; do
  exec 5<"$lock"
  flock -n -E 42 5 && exit 1
  [[ "$?" == 42 ]] || exit 1
done
[[ ! -e "$CASE_DIR/download-fail" ]]
cp -- "$CASE_DIR/$file" "$4"
MOCK

  cat > "$case_dir/bin/git" <<'MOCK'
#!/usr/bin/env bash
if [[ -e "$CASE_DIR/worktree-fail" && "$*" == *' worktree add --detach '* ]]; then
  exit 36
fi
exec /usr/bin/git "$@"
MOCK

  cat > "$case_dir/bin/cp" <<'MOCK'
#!/usr/bin/env bash
set -eu
/usr/bin/cp "$@"
destination="${@: -1}"
if [[ -e "$CASE_DIR/copy-corrupt" && "$destination" == "$TEST_ROOT/releases/.incoming-"*/ &&
      -f "$destination/package.json" ]]; then
  printf 'corrupt\n' > "$destination/package.json"
fi
MOCK

  cat > "$case_dir/bin/tar" <<'MOCK'
#!/usr/bin/env bash
if [[ "$1" == -xzf && -e "$CASE_DIR/extract-fail" ]]; then
  exit 37
fi
exec /usr/bin/tar "$@"
MOCK

  cat > "$case_dir/bin/rm" <<'MOCK'
#!/usr/bin/env bash
set -eu
if [[ "$1" == -rf && "$2" == --one-file-system && -e "$CASE_DIR/cleanup-gate" ]]; then
  source "$CASE_DIR/gate.sh"
  wait_at_gate cleanup
fi
exec /usr/bin/rm "$@"
MOCK
  for script in pnpm node; do chmod 755 "$case_dir/runtime/bin/$script"; done
  chmod 755 "$case_dir/bin/"*
}

commit_fixture() {
  test_git -C "$repo" -c user.name=fixture -c user.email=fixture@example.invalid commit -qm "$1" "${@:2}"
}

pack_artifact() {
  tar -czf "$case_dir/dist.tar.gz" -C "$case_dir/dist" .
  (cd "$case_dir" && sha256sum dist.tar.gz > dist.tar.gz.sha256)
}

prepare() {
  runuser -u controle-deploy -- /usr/bin/bash "$case_dir/scripts/prepare-release.sh" "$@"
}

publish() {
  /usr/bin/bash "$case_dir/scripts/publish-release.sh" "$@"
}

assert_publication_cleanup() {
  [[ -z "$(find "$root/releases" -name '.incoming-*' -print -quit)" ]]
  [[ -z "$(find "$case_dir/artifacts" -mindepth 1 -print -quit)" ]]
  [[ "$(readlink "$root/current")" == "$root/releases/$active" ]]
}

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
