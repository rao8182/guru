#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
MOBILE_DIR="$ROOT_DIR/mobile"
BACKEND_ENV="$BACKEND_DIR/.env"
MOBILE_ENV="$MOBILE_DIR/.env"

print_help() {
  cat <<'HELP'
Usage: ./run_tool.sh <command>

Commands:
  setup      Install deps, prepare env files, run Prisma generate + db push
  backend    Start backend server only
  mobile     Start Expo mobile app only
  ingest     Run CSV ingestion once using CSV_FILE_PATH
  dev        Start backend (background) + mobile (foreground)
  help       Show this help
HELP
}

require_cmd() {
  local cmd="$1"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Missing required command: $cmd"
    exit 1
  fi
}

has_env_key() {
  local file="$1"
  local key="$2"
  [[ -f "$file" ]] && grep -q "^${key}=" "$file"
}

get_env_value() {
  local file="$1"
  local key="$2"
  if [[ ! -f "$file" ]]; then
    echo ""
    return
  fi
  awk -F= -v k="$key" '$1==k {v=substr($0, index($0,$2))} END {print v}' "$file" | tail -n 1
}

append_env_key_if_missing() {
  local file="$1"
  local key="$2"
  local value="$3"

  if ! has_env_key "$file" "$key"; then
    printf "%s=%s\n" "$key" "$value" >> "$file"
  fi
}

upsert_env_key() {
  local file="$1"
  local key="$2"
  local value="$3"

  local tmp
  tmp="$(mktemp)"
  awk -F= -v k="$key" -v v="$value" '
    BEGIN {seen=0}
    $1==k {
      if (seen==0) {
        print k "=" v
        seen=1
      }
      next
    }
    {print}
    END {
      if (seen==0) {
        print k "=" v
      }
    }
  ' "$file" > "$tmp"
  mv "$tmp" "$file"
}

find_csv_path() {
  local file
  while IFS= read -r -d '' file; do
    echo "$file"
    return
  done < <(find "$ROOT_DIR" -maxdepth 1 -type f -name '*.csv' -print0)

  echo ""
}

check_postgres() {
  if ! command -v psql >/dev/null 2>&1; then
    echo "PostgreSQL client not found. Install with: brew install postgresql"
    exit 1
  fi

  if command -v pg_isready >/dev/null 2>&1; then
    if ! pg_isready -q; then
      echo "PostgreSQL is not running. Start it with: brew services start postgresql"
      exit 1
    fi
  fi
}

ensure_backend_env() {
  if [[ ! -f "$BACKEND_ENV" ]]; then
    cp "$BACKEND_DIR/.env.example" "$BACKEND_ENV"
    echo "Created backend/.env from .env.example"
  fi

  local default_db_url="postgresql://$(whoami)@localhost:5432/cattle_shorts?schema=public"
  append_env_key_if_missing "$BACKEND_ENV" "DATABASE_URL" "$default_db_url"
  append_env_key_if_missing "$BACKEND_ENV" "PORT" "4000"
  append_env_key_if_missing "$BACKEND_ENV" "AUTO_SEED" "true"

  local current_db_url
  current_db_url="$(get_env_value "$BACKEND_ENV" "DATABASE_URL")"
  if [[ "$current_db_url" == *"postgresql://postgres:postgres@"* ]]; then
    upsert_env_key "$BACKEND_ENV" "DATABASE_URL" "$default_db_url"
    echo "Updated DATABASE_URL to local user URL: $default_db_url"
  fi

  local csv_path
  csv_path="$(find_csv_path)"

  if [[ -n "$csv_path" ]]; then
    upsert_env_key "$BACKEND_ENV" "CSV_FILE_PATH" "$csv_path"
    echo "Using CSV_FILE_PATH=$csv_path"
  else
    echo "No CSV found at project root. Put your CSV in: $ROOT_DIR"
    exit 1
  fi

  local openai_value
  openai_value="$(get_env_value "$BACKEND_ENV" "OPENAI_API_KEY")"
  local fallback_value
  fallback_value="$(get_env_value "$BACKEND_ENV" "ALLOW_TEMPLATE_FALLBACK")"

  if [[ -z "$openai_value" ]]; then
    if [[ "${fallback_value,,}" == "true" ]]; then
      echo "OPENAI_API_KEY is empty. Template fallback mode is enabled."
      return
    fi

    if [[ -t 0 ]]; then
      read -r -s -p "Enter OPENAI_API_KEY (input hidden): " entered_key
      echo ""
      if [[ -n "${entered_key:-}" ]]; then
        upsert_env_key "$BACKEND_ENV" "OPENAI_API_KEY" "$entered_key"
        echo "Saved OPENAI_API_KEY in backend/.env"
      else
        echo "OPENAI_API_KEY is empty in backend/.env"
        echo "Add your key to: $BACKEND_ENV"
      fi
    else
      echo "OPENAI_API_KEY is empty in backend/.env"
      echo "Add your key to: $BACKEND_ENV"
    fi
  fi
}

ensure_mobile_env() {
  if [[ ! -f "$MOBILE_ENV" ]]; then
    cp "$MOBILE_DIR/.env.example" "$MOBILE_ENV"
    echo "Created mobile/.env from .env.example"
  fi

  cat > "$MOBILE_ENV" <<EOF_ENV
EXPO_PUBLIC_API_URL=http://localhost:4000
EOF_ENV
  echo "Set EXPO_PUBLIC_API_URL in mobile/.env"
}

run_setup() {
  require_cmd npm
  require_cmd npx
  check_postgres

  ensure_backend_env
  ensure_mobile_env

  echo "Installing backend dependencies..."
  (cd "$BACKEND_DIR" && npm install)

  echo "Installing mobile dependencies..."
  (cd "$MOBILE_DIR" && npm install)

  echo "Running Prisma generate + db push..."
  (cd "$BACKEND_DIR" && npx prisma generate && npx prisma db push)

  echo "Setup complete."
  echo "Run: ./run_tool.sh dev"
}

run_backend() {
  require_cmd npm
  ensure_backend_env
  (cd "$BACKEND_DIR" && npm run dev)
}

run_mobile() {
  require_cmd npm
  ensure_mobile_env
  (cd "$MOBILE_DIR" && npm run start)
}

run_ingest() {
  require_cmd npm
  ensure_backend_env
  (cd "$BACKEND_DIR" && npm run ingest)
}

run_dev() {
  require_cmd npm
  ensure_backend_env
  ensure_mobile_env

  local backend_log="$BACKEND_DIR/.backend-dev.log"

  echo "Starting backend..."
  (
    cd "$BACKEND_DIR"
    npm run dev > "$backend_log" 2>&1
  ) &
  BACKEND_PID=$!

  cleanup() {
    if kill -0 "$BACKEND_PID" >/dev/null 2>&1; then
      kill "$BACKEND_PID" >/dev/null 2>&1 || true
    fi
  }

  trap cleanup EXIT INT TERM

  local ready="false"
  for _ in {1..20}; do
    if curl -fsS "http://localhost:4000/health" >/dev/null 2>&1; then
      ready="true"
      break
    fi

    if ! kill -0 "$BACKEND_PID" >/dev/null 2>&1; then
      break
    fi

    sleep 1
  done

  if [[ "$ready" != "true" ]]; then
    echo "Backend failed to become ready on http://localhost:4000/health"
    echo "Recent backend logs:"
    tail -n 80 "$backend_log" || true
    exit 1
  fi

  echo "Backend is ready at http://localhost:4000"
  echo "Starting mobile app..."
  (cd "$MOBILE_DIR" && npm run start)
}

main() {
  local cmd="${1:-help}"

  case "$cmd" in
    setup)
      run_setup
      ;;
    backend)
      run_backend
      ;;
    mobile)
      run_mobile
      ;;
    ingest)
      run_ingest
      ;;
    dev)
      run_dev
      ;;
    help|--help|-h)
      print_help
      ;;
    *)
      echo "Unknown command: $cmd"
      print_help
      exit 1
      ;;
  esac
}

main "$@"
