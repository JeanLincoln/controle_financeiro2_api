#!/usr/bin/env bash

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

# shellcheck source=ops/deploy/tests/fixtures.bash
source "$(dirname -- "${BASH_SOURCE[0]}")/fixtures.bash"

run_case test_common_validation
