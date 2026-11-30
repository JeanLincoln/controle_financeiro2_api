#!/usr/bin/env bash

# Sourced by cleanup.sh. Each case receives its fixture variables from run_case.
# shellcheck disable=SC2031,SC2154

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

assert_central_checkout() {
  [[ "$(test_git -C "$repo" symbolic-ref HEAD)" == refs/heads/main ]]
  [[ "$(test_git -C "$repo" rev-parse HEAD)" == "$target" ]]
  [[ -z "$(test_git -C "$repo" status --porcelain)" ]]
}

test_prepare_success_and_reuse() {
  release_fixture
  local stage="$root/staging/$target"
  prepare "$target" > "$case_dir/output"
  contains "Worktree criado com sucesso"
  contains "RELEASE_DIR=$stage"
  [[ "$(test_git -C "$stage" rev-parse HEAD)" == "$target" ]]
  [[ "$(stat -c '%U' "$stage")" == controle-deploy ]]
  test_git -C "$stage" symbolic-ref -q HEAD && return 1
  [[ -f "$stage/node_modules/typeorm/cli.js" ]]
  touch "$stage/sentinel"
  prepare "$target" > "$case_dir/output"
  contains "Worktree existente e válido"
  [[ -f "$stage/sentinel" ]]
  assert_central_checkout
}

test_prepare_commit_validation() {
  release_fixture
  local foreign
  expect_fail prepare '../invalid'
  contains "Informe um SHA Git válido"
  expect_fail prepare "$newest"
  contains 'Validando commit'
  [[ ! -e "$root/staging/$newest" ]]
  test_git -C "$repo" switch -qc foreign
  commit_fixture foreign --allow-empty
  foreign="$(test_git -C "$repo" rev-parse HEAD)"
  test_git -C "$repo" switch -q main
  expect_fail prepare "$foreign"
  contains "Commit não pertence ao histórico de origin/main"
  [[ -z "$(find "$root/staging" -mindepth 1 -print -quit)" ]]
  assert_central_checkout
}

test_prepare_git_failures() {
  release_fixture
  local stage="$root/staging/$target"
  mv "$case_dir/origin" "$case_dir/origin-offline"
  expect_fail prepare "$target"
  contains "Buscando referências da main"
  [[ ! -e "$stage" ]]
  mv "$case_dir/origin-offline" "$case_dir/origin"

  touch "$case_dir/worktree-fail"
  expect_fail prepare "$target"
  contains "Falha ao criar o worktree"
  [[ ! -e "$stage" ]]
  rm "$case_dir/worktree-fail"

  mkdir "$stage"
  expect_fail prepare "$target"
  contains "não está registrado como worktree"
  rmdir "$stage"
  test_git -C "$repo" worktree add -q --detach "$stage" "$active"
  expect_fail prepare "$target"
  contains "Worktree aponta para outro commit"
  [[ "$(test_git -C "$stage" rev-parse HEAD)" == "$active" ]]
  assert_central_checkout
}

test_prepare_dependency_failures() {
  release_fixture
  local status=0 mode stage="$root/staging/$target"
  touch "$case_dir/install-fail"
  prepare "$target" > "$case_dir/output" 2>&1 || status=$?
  [[ "$status" == 35 && ! -e "$stage/node_modules" ]]
  rm "$case_dir/install-fail"
  for mode in missing link; do
    printf '%s\n' "$mode" > "$case_dir/install-mode"
    expect_fail prepare "$target"
    contains 'node_modules não foi criado corretamente'
  done
  [[ -L "$stage/node_modules" ]]
  assert_central_checkout
}

assert_publication_cleanup() {
  [[ -z "$(find "$root/releases" -name '.incoming-*' -print -quit)" ]]
  [[ -z "$(find "$case_dir/artifacts" -mindepth 1 -print -quit)" ]]
  [[ "$(readlink "$root/current")" == "$root/releases/$active" ]]
}

reject_publication() {
  expect_fail publish "$target"
  contains "$1"
  [[ ! -e "$root/releases/$target" ]]
  assert_publication_cleanup
}

test_publish_success_and_duplicate() {
  release_fixture
  local destination="$root/releases/$target" tracked
  prepare "$target"
  publish "$target" > "$case_dir/output" 2>&1
  contains 'Artifact baixado e verificado'
  contains 'Teste de dependências concluído'
  assert_publication_cleanup
  cmp "$destination/.release-sha" <(printf '%s\n' "$target")
  for tracked in package.json pnpm-lock.yaml; do
    cmp "$destination/$tracked" <(test_git -C "$repo" show "$target:$tracked")
  done
  diff -r "$case_dir/dist" "$destination/dist"
  [[ -f "$destination/node_modules/relative-link" && -L "$destination/node_modules/relative-link" ]]
  [[ "$(stat -c '%a' "$destination")" == 755 ]]
  [[ "$(stat -c '%a' "$destination/.release-sha")" == 644 ]]
  [[ -z "$(find "$destination" \( ! -uid 0 -o ! -gid 0 -o \( ! -type l -a -perm /022 \) \) -print -quit)" ]]
  local before
  before="$(snapshot)"
  expect_fail publish "$target"
  contains 'Release já existe'
  [[ "$(snapshot)" == "$before" ]]
}

test_publish_staging_validation() {
  release_fixture
  local stage="$root/staging/$target" input
  expect_fail publish invalid
  contains 'Informe um SHA Git válido'
  reject_publication 'Staging não encontrado ou inválido'
  ln -s "$repo" "$stage"
  reject_publication 'Staging não encontrado ou inválido'
  rm "$stage"
  prepare "$target"
  for input in package.json pnpm-lock.yaml node_modules; do
    mv "$stage/$input" "$stage/$input.saved"
    ln -s "$input.saved" "$stage/$input"
    reject_publication "$input ausente ou inválido"
    rm "$stage/$input"
    mv "$stage/$input.saved" "$stage/$input"
  done
  test_git -C "$stage" checkout -q --detach "$active"
  cp "$case_dir/"{package.json,pnpm-lock.yaml} "$stage/"
  reject_publication 'staging não corresponde ao SHA solicitado'
  rm "$stage/"{package.json,pnpm-lock.yaml}
  test_git -C "$stage" checkout -q --detach "$target"

  printf 'changed\n' >> "$stage/package.json"
  reject_publication 'alterações em arquivos rastreados'
  test_git -C "$stage" restore package.json
  touch "$case_dir/copy-corrupt"
  reject_publication 'package.json não corresponde ao commit'
}

test_publish_unsafe_entries() {
  release_fixture
  local modules="$root/staging/$target/node_modules"
  prepare "$target"
  mkfifo "$modules/pipe"
  reject_publication 'Tipo de arquivo não permitido'
  rm "$modules/pipe"
  ln -s "$repo" "$modules/unsafe"
  reject_publication 'Link absoluto não permitido'
  rm "$modules/unsafe"
  ln -s missing "$modules/unsafe"
  reject_publication 'Link inválido ou quebrado'
  rm "$modules/unsafe"
  ln -s ../../../../repo "$modules/unsafe"
  reject_publication 'Link aponta para fora da release'
  rm "$modules/unsafe"

  ln -s /etc "$case_dir/dist/unsafe"
  pack_artifact
  reject_publication 'artifact contém tipos de arquivo não permitidos'
  rm "$case_dir/dist/unsafe"
  (cd "$case_dir" && tar -czf dist.tar.gz -C dist src && sha256sum dist.tar.gz > dist.tar.gz.sha256)
  reject_publication 'artifact contém caminhos inválidos'
}

test_publish_artifact_and_runtime_failures() {
  release_fixture
  prepare "$target"
  touch "$case_dir/download-fail"
  reject_publication 'Falha no download'
  rm "$case_dir/download-fail"
  printf 'corrupt\n' >> "$case_dir/dist.tar.gz"
  reject_publication 'não passou na verificação SHA-256'
  pack_artifact
  touch "$case_dir/extract-fail"
  reject_publication 'Falha ao extrair o artifact'
  rm "$case_dir/extract-fail"
  rm "$case_dir/dist/typeorm/data-source.js"
  pack_artifact
  reject_publication 'DataSource compilado não encontrado'
  printf 'fixture\n' > "$case_dir/dist/typeorm/data-source.js"
  pack_artifact
  touch "$case_dir/bcrypt-fail"
  reject_publication 'bcrypt não funciona'
}

test_common_validation() {
  (
    # shellcheck source=ops/deploy/lib/common.sh
    source "$case_dir/scripts/lib/common.sh"
    local invalid
    validate_sha "$active"
    for invalid in '' "${active:1}" "${active}0" "${active^^}" "$active"$'\n' "../$active"; do
      # shellcheck disable=SC2016
      expect_fail bash -c 'source "$1"; validate_sha "$2"' _ "$case_dir/scripts/lib/common.sh" "$invalid"
      contains 'Informe um SHA Git válido'
    done

    local file="$case_dir/trusted" broken="$case_dir/broken"
    [[ ! -e "$file" ]]
    is_path_available "$file"
    printf 'fixture\n' > "$file"
    is_root_controlled_file "$file"
    is_nonempty_file "$file"
    ln "$file" "$file.hardlink"
    if is_root_controlled_file "$file"; then return 1; fi
    rm "$file.hardlink"
    chmod 664 "$file"
    if is_root_controlled_file "$file"; then return 1; fi
    ln -s missing "$broken"
    for predicate in is_path_available is_regular_file is_real_directory is_nonempty_file; do
      if "$predicate" "$broken"; then return 1; fi
    done
    rm "$root/.deploy.lock"
    ln -s "$file" "$root/.deploy.lock"
    expect_fail deploy "$newest"
    contains 'Arquivo de lock ausente ou inseguro'
  )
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
