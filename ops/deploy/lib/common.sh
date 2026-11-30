#!/usr/bin/env bash

# Sourced by the deploy scripts.
# shellcheck disable=SC2034
readonly CF_RUNTIME_BIN="/opt/controle-financeiro-runtime/current/bin"

fail() {
  echo "ERRO: $1" >&2
  exit 1
}

log() {
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] $1"
}

is_regular_file() {
  local path="$1"
  [[ -f "$path" && ! -L "$path" ]]
}

is_real_directory() {
  local path="$1"
  [[ -d "$path" && ! -L "$path" ]]
}

is_path_available() {
  local path="$1"
  [[ ! -e "$path" && ! -L "$path" ]]
}

is_nonempty_file() {
  local path="$1"
  [[ -f "$path" && -s "$path" && ! -L "$path" ]]
}

is_owned_by_root() {
  local owner_uid

  owner_uid="$(stat -c '%u' -- "$1")" || return 1

  [[ "$owner_uid" == "0" ]]
}

is_root_controlled_directory() {
  local path="$1"
  local mode

  is_real_directory "$path" || return 1

  [[ "$(stat -c '%u:%g' -- "$path")" == "0:0" ]] ||
    return 1

  mode="$(stat -c '%a' -- "$path")" || return 1

  (( (8#$mode & 022) == 0 ))
}

validate_root(){
  [[ "$EUID" -eq 0 ]] ||
    fail "Este launcher exige root."
}

validate_sha() {
  local sha="${1:-}"

  [[ "$sha" =~ ^[0-9a-f]{40}$ ]] ||
    fail "Informe um SHA Git válido."
}

validate_symlink() {
  local symlink="$1"

  [[ -L "$symlink" ]] ||
    fail "Link simbólico não encontrado: $symlink"
}

validate_commit_ancestor() {
  local git_user="$1"
  local repo="$2"
  local sha="$3"
  local branch="$4"

  if [[ "$(id -un)" == "$git_user" ]]; then
    git -C "$repo" \
      merge-base --is-ancestor "$sha" "$branch" ||
      fail "Commit não pertence ao histórico de $branch."

    return 0
  fi

  [[ "$EUID" -eq 0 ]] ||
    fail "Somente root pode executar Git como $git_user."

  runuser -u "$git_user" -- \
    git -C "$repo" \
    merge-base --is-ancestor "$sha" "$branch" ||
    fail "Falha ao validar commit como $git_user."
}

is_root_controlled_file() {
  local path="$1"
  local mode

  is_regular_file "$path" || return 1
  [[ "$(stat -c '%u:%g:%h' -- "$path")" == "0:0:1" ]] || return 1
  mode="$(stat -c '%a' -- "$path")" || return 1
  (( (8#$mode & 022) == 0 ))
}

deploy_lock_path() {
  local root="$1" name="$2" dry_run="$3"
  local path="$root/.$name.lock"

  command -v flock >/dev/null || fail "flock não está disponível."
  [[ "$(realpath -e -- "$root")" == "$root" ]] || fail "Caminho de deploy inseguro."
  is_root_controlled_directory "$root" || fail "Diretório de deploy inseguro."

  if ! is_path_available "$path" || (( dry_run )); then
    is_root_controlled_file "$path" || fail "Arquivo de lock ausente ou inseguro: $path"
  fi

  printf '%s\n' "$path"
}

lock_deploy() {
  local path
  path="$(deploy_lock_path "$1" deploy "$2")" || fail "Lock de deploy inválido."
  if (( $2 )); then
    exec 8<"$path"
  else
    exec 8<>"$path"
  fi
  flock -n 8 || fail "Outro deploy, ativação ou manutenção está em andamento."
}

lock_staging() {
  is_real_directory "$1" || fail "Diretório de staging inválido."
  exec 7<"$1" || fail "Não foi possível abrir o diretório de staging."
  flock -n 7 || fail "Outra preparação ou limpeza de staging está em andamento."
}

require_running_release() {
  local root="$1" release="$2"
  local pid status sha="${2##*/}"

  validate_sha "$sha"
  [[ "$release" == "$root/releases/$sha" ]] ||
    fail "Caminho da release esperada inválido."

  if [[ ! -L "$root/current" ]] || ! is_owned_by_root "$root/current"; then
    fail "Current inválido."
  fi
  [[ "$(readlink -- "$root/current")" == "$release" &&
     "$(realpath -e -- "$root/current")" == "$release" ]] ||
    fail "Current não aponta para a release esperada."

  systemctl is-active --quiet controle-financeiro-api.service ||
    fail "Serviço da API inativo."

  pid="$(systemctl show controle-financeiro-api.service -p MainPID --value)" ||
    fail "Não foi possível consultar o PID da API."

  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || fail "MainPID da API ausente ou inválido."
  [[ "$(readlink -- "/proc/$pid/cwd")" == "$release" ]] ||
    fail "O diretório do processo da API diverge de current."

  status="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
    --connect-timeout 2 --max-time 5 http://127.0.0.1:3000/health)" ||
    fail "O health check da API falhou."

  [[ "$status" == 200 ]] || fail "Health check inválido."
  systemctl is-active --quiet controle-financeiro-api.service &&
    [[ "$(readlink -- "/proc/$pid/cwd")" == "$release" &&
       "$(systemctl show controle-financeiro-api.service -p MainPID --value)" == "$pid" ]] ||
    fail "Serviço ou processo alterado durante a verificação."
}

record_activation() {
  local release="$1" previous="$2"
  local temporary

  [[ "$previous" =~ ^[0-9a-f]{40}$ && "$previous" != "${release##*/}" ]] || return 1
  temporary="$(mktemp "$release/.activated.XXXXXX")" || return 1
  if ! printf '%s\n' "$previous" > "$temporary" ||
     ! chown root:root -- "$temporary" ||
     ! chmod 0600 -- "$temporary" ||
     ! mv -T -- "$temporary" "$release/.activated"; then
    rm -f -- "$temporary"
    return 1
  fi
}
