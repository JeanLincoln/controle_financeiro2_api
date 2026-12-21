#!/usr/bin/env bash
set -euo pipefail

for command in initdb pg_ctl createdb; do
  if ! command -v "$command" >/dev/null; then
    printf 'Binário do PostgreSQL ausente no PATH: %s\n' "$command" >&2
    exit 1
  fi
done

umask 077
test_cluster="$(mktemp -d /tmp/controle-financeiro-pg.XXXXXX)"
test_data="$test_cluster/data"
test_log="$test_cluster/server.log"
test_port=55432
test_user=controle_financeiro_runner
test_database=controle_financeiro_test

cleanup_test_cluster() {
  local result=$?
  if [[ -f "$test_data/postmaster.pid" ]]; then
    if ! pg_ctl -D "$test_data" -m fast -w stop >/dev/null; then
      printf 'Não foi possível encerrar o PostgreSQL de teste. Diretório preservado: %s\n' "$test_cluster" >&2
      exit 1
    fi
  fi

  if [[ "$result" != 0 && -f "$test_log" ]]; then
    cat "$test_log" >&2
  fi

  rm -rf -- "$test_cluster"
}

trap cleanup_test_cluster EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

initdb -D "$test_data" --username="$test_user" --auth=trust --no-locale --encoding=UTF8 >/dev/null
pg_ctl -D "$test_data" -l "$test_log" -w start \
  -o "-c listen_addresses='' -c unix_socket_directories=$test_cluster -c port=$test_port" >/dev/null

env -i PATH="$PATH" createdb --no-password --host="$test_cluster" --port="$test_port" \
  --username="$test_user" --maintenance-db=postgres "$test_database"

C02A_POSTGRES_SOCKET="$test_cluster" TZ=UTC TRANSACTION_LEGACY_TIMEZONE=UTC \
  pnpm exec jest --runInBand --no-cache --testRegex='\.postgres\.ts$' "$@"
