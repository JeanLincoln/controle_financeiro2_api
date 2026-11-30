#!/usr/bin/env bash

set -Eeuo pipefail

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  # shellcheck source=ops/deploy/lib/common.sh
  source "$(dirname -- "${BASH_SOURCE[0]}")/lib/common.sh"
fi

lock_cleanup_phases() {
  local publish_lock activate_lock
  publish_lock="$(deploy_lock_path "$root" publish "$dry_run")" || fail "Lock de publicação inválido."
  activate_lock="$(deploy_lock_path "$root" activate "$dry_run")" || fail "Lock de ativação inválido."

  if (( dry_run )); then
    exec 6<"$publish_lock" 9<"$activate_lock"
  else
    exec 6<>"$publish_lock" 9<>"$activate_lock"
  fi
  flock -n 6 || fail "Publicação ou limpeza concorrente."
  flock -n 9 || fail "Ativação ou limpeza concorrente."
}

git_as_deploy() {
  runuser -u controle-deploy -- git --no-optional-locks "$@"
}

require_no_nested_mounts() {
  # mountinfo sees bind mounts as well as mounts on a different device.
  awk -v prefix="$root/" '
    index($5, prefix) == 1 { mounted = 1 }
    END { exit (NR == 0 || mounted) }
  ' /proc/self/mountinfo ||
    fail "Montagem interna detectada ou mountinfo indisponível."
}

valid_published_release() {
  local path="$1" sha="${1##*/}"
  [[ "$sha" =~ ^[0-9a-f]{40}$ ]] &&
    is_root_controlled_directory "$path" &&
    is_root_controlled_file "$path/.release-sha" &&
    cmp -s -- "$path/.release-sha" <(printf '%s\n' "$sha")
}

activation_previous() {
  local path="$1" previous
  is_root_controlled_file "$path/.activated" || return 1
  previous="$(< "$path/.activated")" || return 1
  [[ "$previous" =~ ^[0-9a-f]{40}$ && "$previous" != "${path##*/}" ]] &&
    cmp -s -- "$path/.activated" <(printf '%s\n' "$previous") || return 1
  printf '%s\n' "$previous"
}

controlled_directory() {
  local path="$1" uid="$2" mode
  is_real_directory "$path" &&
    [[ "$(stat -c '%u' -- "$path")" == "$uid" ]] || return 1
  mode="$(stat -c '%a' -- "$path")" || return 1
  (( (8#$mode & 022) == 0 ))
}

inspect_tree() {
  local path="$1" uid="$2" unexpected
  unexpected="$(find "$path" -xdev \( ! -uid "$uid" -o \
    \( ! -type l -a -perm /022 \) -o \
    \( ! -type f -a ! -type d -a ! -type l \) -o \
    \( -name .git -a ! -path "$path/.git" \) \) -print -quit)" || return 1
  [[ -z "$unexpected" ]] || return 1

  find "$path" -xdev -type l -print0 |
    while IFS= read -r -d '' link; do
      local target resolved
      target="$(readlink -- "$link")" || return 1
      [[ "$target" != /* ]] || return 1
      resolved="$(realpath -e -- "$link")" || return 1
      [[ "$resolved" == "$path/"* ]] || return 1
    done
}

no_inbound_links() {
  local path="$1"
  # Scan managed paths without following directory symlinks. Prune the target itself.
  find "$root" -xdev -path "$path" -prune -o -type l -print0 |
    while IFS= read -r -d '' link; do
      local resolved
      resolved="$(realpath -m -- "$link")" || return 1
      [[ "$resolved" != "$path" && "$resolved" != "$path/"* ]] || return 1
    done
}

registered_worktree() {
  grep -Fxq -- "worktree $1" <<< "$worktrees"
}

safe_staging() {
  local path="$1" sha="${1##*/}"
  local git_dir changes flags admin
  controlled_directory "$path" "$deploy_uid" &&
    registered_worktree "$path" &&
    is_regular_file "$path/.git" || return 1
  git_dir="$(git_as_deploy -C "$path" rev-parse --absolute-git-dir)" || return 1
  admin="${git_dir##*/}"
  [[ "$git_dir" == "$repo/.git/worktrees/$admin" && "$admin" != . && "$admin" != .. &&
     "$(realpath -e -- "$git_dir")" == "$git_dir" ]] &&
    is_regular_file "$git_dir/gitdir" &&
    cmp -s -- "$git_dir/gitdir" <(printf '%s\n' "$path/.git") || return 1
  [[ "$(git_as_deploy -C "$path" rev-parse --verify HEAD)" == "$sha" ]] || return 1
  # symbolic-ref returns exactly 1 when HEAD is detached.
  if git_as_deploy -C "$path" symbolic-ref -q HEAD >/dev/null; then
    return 1
  elif [[ "$?" != 1 ]]; then
    return 1
  fi

  flags="$(git_as_deploy -C "$path" ls-files -v)" || return 1
  if grep -qE '^[Sa-z] ' <<< "$flags"; then
    return 1
  fi
  flags="$(git_as_deploy -C "$path" ls-files --stage)" || return 1
  if grep -q '^160000 ' <<< "$flags"; then
    return 1
  fi

  changes="$(git_as_deploy -C "$path" -c core.fsmonitor=false status --porcelain=v1 \
    --untracked-files=all --ignore-submodules=none)" || return 1
  [[ -z "$changes" ]] || return 1

  git_as_deploy -C "$path" ls-files -z --others --ignored --exclude-standard |
    while IFS= read -r -d '' entry; do
      case "$entry" in
        node_modules/*) is_real_directory "$path/node_modules" || return 1 ;;
        dist/*) is_real_directory "$path/dist" || return 1 ;;
        .husky/_/*)
          is_real_directory "$path/.husky" && is_real_directory "$path/.husky/_" || return 1
          ;;
        *) return 1 ;;
      esac
    done || return 1

  inspect_tree "$path" "$deploy_uid" && no_inbound_links "$path"
}

report_candidate() {
  local path="$1" size
  size="$(du -shx -- "$path" 2>/dev/null)" || size="tamanho indisponível"
  size="${size%%$'\t'*}"
  if (( dry_run )); then
    log "DRY-RUN: removeria $path ($size)."
  else
    log "Removendo $path ($size)."
  fi
}

cleanup_staging() {
  local path sha
  for path in "$staging"/*; do
    is_path_available "$path" && continue
    sha="${path##*/}"
    if ! valid_published_release "$releases/$sha" ||
       ! activation_previous "$releases/$sha" >/dev/null; then
      log "AVISO: staging preservado sem ativação comprovada: $path"
      continue
    fi
    if ! safe_staging "$path"; then
      log "AVISO: staging preservado por segurança: $path"
      continue
    fi

    report_candidate "$path"
    if (( dry_run )); then
      planned_staging+="$sha"$'\n'
      continue
    fi
    require_no_nested_mounts
    require_running_release "$root" "$active"
    git_as_deploy -C "$repo" worktree remove -- "$path" ||
      fail "Git recusou a remoção de $path."
  done
}

cleanup_releases() {
  local path sha timestamp ranked='' sorted index=0 cutoff=''
  local slots=$(( retention - 2 ))
  for path in "$releases"/*; do
    is_path_available "$path" && continue
    [[ "$path" == "$active" || "$path" == "$previous" ]] && continue
    if ! valid_published_release "$path"; then
      log "AVISO: entrada preservada com caminho, permissões ou .release-sha inválidos: $path"
      continue
    fi
    timestamp="$(stat -c '%Y' -- "$path/.release-sha")" || fail "Data de publicação indisponível."
    [[ "$timestamp" =~ ^[0-9]+$ ]] || fail "Data de publicação inválida."
    ranked+="$timestamp ${path##*/}"$'\n'
  done

  if [[ -z "$ranked" ]]; then
    log "Nenhuma release elegível para análise de retenção."
    return 0
  fi
  sorted="$(LC_ALL=C sort -k1,1nr <<< "${ranked%$'\n'}")" || fail "Falha ao ordenar publicações."
  while read -r timestamp sha; do
    path="$releases/$sha"
    index=$((index + 1))
    if (( index <= slots )); then
      cutoff="$timestamp"
      log "Preservada por data de publicação: $path"
      continue
    fi
    if [[ "$timestamp" == "$cutoff" ]]; then
      log "AVISO: publicação preservada por empate na data de retenção: $path"
      continue
    fi
    if registered_worktree "$path" || registered_worktree "$staging/$sha" ||
       { ! is_path_available "$staging/$sha" && ! grep -Fxq -- "$sha" <<< "$planned_staging"; } ||
       ! is_path_available "$path/.git" ||
       { ! is_path_available "$path/.activated" && ! activation_previous "$path" >/dev/null; } ||
       ! inspect_tree "$path" 0 || ! no_inbound_links "$path"; then
      log "AVISO: release excedente preservada por staging, worktree, permissões ou links: $path"
      continue
    fi

    report_candidate "$path"
    if (( ! dry_run )); then
      require_no_nested_mounts
      require_running_release "$root" "$active"
      rm -rf --one-file-system -- "$path" || fail "Falha ao remover $path."
    fi
  done <<< "$sorted"
  if (( index <= slots )); then
    log "Nenhuma release excede a retenção."
  fi
}

cleanup_deploy() {
  local root="$1" repo="$2" dry_run="$3" expected_sha="${4:-}"
  local releases="$root/releases" staging="$root/staging"
  local active previous deploy_uid worktrees sha planned_staging=''
  local retention="${CF_DEPLOY_RETENTION:-3}"

  [[ "$retention" =~ ^[0-9]{1,6}$ ]] || fail "CF_DEPLOY_RETENTION inválido."
  (( 10#$retention >= 2 )) ||
    fail "CF_DEPLOY_RETENTION deve ser um inteiro entre 2 e 999999."
  retention=$((10#$retention))

  if [[ "$(realpath -e -- "$root")" != "$root" || "$(realpath -e -- "$repo")" != "$repo" ]] ||
     ! is_root_controlled_directory "$root" || ! is_root_controlled_directory "$releases" ||
     ! is_real_directory "$repo/.git"; then
    fail "Estrutura de deploy inválida."
  fi
  deploy_uid="$(id -u controle-deploy)" || fail "Usuário controle-deploy indisponível."
  controlled_directory "$staging" "$deploy_uid" || is_root_controlled_directory "$staging" ||
    fail "Diretório de staging inseguro."

  lock_cleanup_phases
  lock_staging "$staging"
  require_no_nested_mounts

  [[ -L "$root/current" ]] || fail "Current ausente ou inválido."
  active="$(readlink -- "$root/current")" || fail "Current ilegível."
  if [[ "$active" != "$releases/${active##*/}" ]] || ! valid_published_release "$active"; then
    fail "Release atual inválida."
  fi
  [[ -z "$expected_sha" || "$active" == "$releases/$expected_sha" ]] ||
    fail "Current mudou após o deploy."
  previous="$(activation_previous "$active")" || fail "Registro de rollback ausente ou inválido."
  previous="$releases/$previous"
  valid_published_release "$previous" || fail "Release de rollback inválida."
  require_running_release "$root" "$active"

  log "Preservada por estar ativa: $active"
  log "Preservada para rollback: $previous"
  worktrees="$(git_as_deploy -C "$repo" worktree list --porcelain)" || fail "Worktrees indisponíveis."
  cleanup_staging
  if (( ! dry_run )); then
    worktrees="$(git_as_deploy -C "$repo" worktree list --porcelain)" || fail "Worktrees indisponíveis."
  else
    # Releases whose registered staging would be removed are evaluated in the same simulation.
    while IFS= read -r sha; do
      [[ -n "$sha" ]] || continue
      worktrees="$(awk -v entry="worktree $staging/$sha" '$0 != entry' <<< "$worktrees")" ||
        fail "Falha ao simular remoção da worktree."
    done <<< "$planned_staging"
  fi
  cleanup_releases
}

main() {
  local dry_run=0
  local root=/opt/controle-financeiro-deploy

  validate_root
  case "${1:-}" in
    --dry-run) dry_run=1 ;;
    '') ;;
    *) fail "Uso: cleanup-deploy.sh [--dry-run]" ;;
  esac
  (( $# <= 1 )) || fail "Uso: cleanup-deploy.sh [--dry-run]"

  lock_deploy "$root" "$dry_run"
  cleanup_deploy "$root" /opt/controle-financeiro-api "$dry_run"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
