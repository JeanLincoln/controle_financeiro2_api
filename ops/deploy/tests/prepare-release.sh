#!/usr/bin/env bash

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

# shellcheck source=ops/deploy/tests/fixtures.bash
source "$(dirname -- "${BASH_SOURCE[0]}")/fixtures.bash"

run_case test_prepare_success_and_reuse
run_case test_prepare_commit_validation
run_case test_prepare_git_failures
run_case test_prepare_dependency_failures
