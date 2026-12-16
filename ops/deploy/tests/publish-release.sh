#!/usr/bin/env bash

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

# shellcheck source=ops/deploy/tests/fixtures.bash
source "$(dirname -- "${BASH_SOURCE[0]}")/fixtures.bash"

run_case test_publish_success_and_duplicate
run_case test_publish_staging_validation
run_case test_publish_unsafe_entries
run_case test_publish_artifact_and_runtime_failures
