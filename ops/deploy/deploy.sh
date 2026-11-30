#!/usr/bin/env bash

set -Eeuo pipefail

# shellcheck source=ops/deploy/lib/common.sh
source "$(dirname -- "${BASH_SOURCE[0]}")/lib/common.sh"

prepare_release() {
  local sha="$1"
  local script="$SCRIPT_DIR/prepare-release.sh"

  is_regular_file "$script" ||
    fail "Script de preparação não encontrado ou inválido."

  log "Preparando release ${sha:0:12}..."

  runuser -u controle-deploy -- \
    /usr/bin/bash "$script" "$sha" ||
    fail "Falha na preparação da release."

  log "Preparação concluída."
}

publish_release() {
  local sha="$1"
  local script="$SCRIPT_DIR/publish-release.sh"

  is_regular_file "$script" ||
    fail "Script de publicação não encontrado ou inválido."

  is_owned_by_root "$script" ||
    fail "Script de publicação não pertence ao root."

  log "Publicando release ${sha:0:12}..."

  /usr/bin/bash "$script" "$sha" ||
    fail "Falha na publicação da release."

  log "Publicação concluída."
}

run_migrations() {
  local sha="$1"
  local release="$DEPLOY_ROOT/releases/$sha"
  local cli="$release/node_modules/typeorm/cli.js"
  local data_source="$release/dist/typeorm/data-source.js"

  is_root_controlled_directory "$release" ||
    fail "Release não é controlada pelo root."

  is_nonempty_file "$cli" ||
    fail "CLI do TypeORM ausente ou inválida."

  is_nonempty_file "$data_source" ||
    fail "DataSource compilado ausente ou inválido."

  log "Executando migrations da release ${sha:0:12}..."

  systemd-run \
    --wait \
    --collect \
    --pipe \
    -p "Type=exec" \
    -p "RuntimeMaxSec=300s" \
    -p "User=controle-api" \
    -p "Group=controle-api" \
    -p "WorkingDirectory=$release" \
    -p "EnvironmentFile=/run/controle-financeiro-api/app.env" \
    "$CF_RUNTIME_BIN/node" "$cli" \
      migration:run \
      -d "$data_source" ||
    fail "Falha na execução das migrations."

  log "Migrations concluídas."
}

activate_published_release() (
  local sha="$1"
  local script="$SCRIPT_DIR/activate-release.sh"

  is_root_controlled_file "$script" ||
    fail "Script de ativação ausente ou inseguro."

  # The subshell inherits the open deploy lock and isolates the rollback traps.
  # shellcheck source=ops/deploy/activate-release.sh
  source "$script"
  activate_with_deploy_lock "$DEPLOY_ROOT" "$sha"
)

ensure_published_release() {
  local sha="$1"
  local release="$DEPLOY_ROOT/releases/$sha"

  if is_path_available "$release"; then
    log "Release ainda não publicada. Preparando..."

    prepare_release "$sha"
    publish_release "$sha"

    return 0
  fi

  log "Release já existe. Validando..."

  is_root_controlled_directory "$release" ||
    fail "Release existente possui permissões inválidas."

  is_regular_file "$release/.release-sha" ||
    fail "Identificador da release ausente ou inválido."

  [[ "$(< "$release/.release-sha")" == "$sha" ]] ||
    fail "Identificador não corresponde ao SHA solicitado."

  is_nonempty_file "$release/dist/src/infra/config/main.js" ||
    fail "Entrypoint NestJS ausente ou inválido."

  is_nonempty_file "$release/dist/typeorm/data-source.js" ||
    fail "DataSource compilado ausente ou inválido."

  is_nonempty_file "$release/node_modules/typeorm/cli.js" ||
    fail "CLI do TypeORM ausente ou inválida."

  log "Release existente validada. Reutilizando."
}

cleanup_after_deploy() (
  case "${CF_DEPLOY_CLEANUP-0}" in
    0)
      log "Limpeza automática desabilitada."
      exit 0
      ;;
    1)
      log "Limpeza automática habilitada. Iniciando limpeza..."
      ;;
    *)
      log "AVISO: CF_DEPLOY_CLEANUP inválido. Limpeza automática desabilitada."
      exit 0
      ;;
  esac

  local script="$SCRIPT_DIR/cleanup-deploy.sh"

  is_root_controlled_file "$script" ||
    fail "Script de limpeza ausente ou inseguro."

  # shellcheck source=ops/deploy/cleanup-deploy.sh
  source "$script"
  cleanup_deploy "$DEPLOY_ROOT" /opt/controle-financeiro-api 0 "$DEPLOY_SHA"
)

main() {
  local DEPLOY_SHA="${1:-}"
  local DEPLOY_ROOT="/opt/controle-financeiro-deploy"
  local SCRIPT_DIR

  validate_root
  validate_sha "$DEPLOY_SHA"

  SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P
  )" || fail "Não foi possível identificar o diretório dos scripts."

  lock_deploy "$DEPLOY_ROOT" 0

  log "Iniciando deploy da release ${DEPLOY_SHA:0:12}..."

  ensure_published_release "$DEPLOY_SHA"
  validate_symlink "$DEPLOY_ROOT/current"

  if [[ "$(readlink -- "$DEPLOY_ROOT/current")" == "$DEPLOY_ROOT/releases/$DEPLOY_SHA" ]]; then
    require_running_release "$DEPLOY_ROOT" "$DEPLOY_ROOT/releases/$DEPLOY_SHA"
    log "Deploy já concluído anteriormente."
  else
    run_migrations "$DEPLOY_SHA"
    activate_published_release "$DEPLOY_SHA"
    log "Deploy da release ${DEPLOY_SHA:0:12} concluído."
  fi

  # Capture the exit status without disabling errexit inside the cleanup subshell.
  local cleanup_status=0
  cleanup_after_deploy &
  wait "$!" || cleanup_status=$?
  if (( cleanup_status != 0 )); then
    log "AVISO: limpeza falhou (status $cleanup_status). Deploy permanece concluído."
  fi
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
