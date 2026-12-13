#!/usr/bin/env bash
# Admin-specific pieces used by deploy.sh and update.sh.
# shellcheck disable=SC2034  # variables are read by lib.sh

APP="admin"
SERVICE=vg-connect-admin
DEFAULT_PORT=3001
DEFAULT_HOST=0.0.0.0
HEALTH_TIMEOUT=${HEALTH_TIMEOUT:-60}
SKIP_BACKUP=${SKIP_BACKUP:-0}

REQUIRED_ENV=(DATABASE_URL NEXTAUTH_SECRET NEXTAUTH_URL BASE_URL INTERNAL_API_KEY IP_HASH_SALT)

# GET /api/v1/health with the internal key (checks the app AND the database).
# The key goes through a 0600 temp file, not the command line.
health_check() {
  local hdr code
  hdr=$(mktemp)
  chmod 600 "$hdr"
  printf 'Authorization: Bearer %s\n' "$(env_get INTERNAL_API_KEY "$SHARED/.env")" >"$hdr"
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -H @"$hdr" "http://$CHECK_HOST:$APP_PORT/api/v1/health" || true)
  rm -f "$hdr"
  [[ $code == 200 ]]
}

# pg_dump with the connection details passed as PG* environment variables,
# so the database password never appears in the process list.
backup_database() {
  local file=$1 url
  url=$(env_get DATABASE_URL "$SHARED/.env")
  local -a kv
  # shellcheck disable=SC2016  # JS template string, not shell
  mapfile -d '' kv < <(node -e '
    const u = new URL(process.argv[1]);
    const out = {
      PGHOST: u.searchParams.get("host") || decodeURIComponent(u.hostname) || "localhost",
      PGPORT: u.port || "5432",
      PGUSER: decodeURIComponent(u.username),
      PGPASSWORD: decodeURIComponent(u.password),
      PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
      PGSSLMODE: u.searchParams.get("sslmode") || "prefer",
    };
    for (const [k, v] of Object.entries(out)) if (v) process.stdout.write(`${k}=${v}\0`);
  ' "$url")
  env "${kv[@]}" pg_dump --format=custom --no-owner --file="$file"
}

before_switch() { # $1 = new release, $2 = previous release ("" on first deploy)
  local new=$1 previous=$2
  if [[ -n $previous ]]; then
    step "备份数据库"
    if [[ $SKIP_BACKUP == 1 ]]; then
      warn "已按 --skip-backup 跳过备份"
    else
      apt_install postgresql-client
      install -d -o root -g root -m 0700 "$APP_DIR/backups"
      local file
      file="$APP_DIR/backups/vgconnect-$(date +%Y%m%d-%H%M%S).dump"
      if backup_database "$file"; then
        chmod 600 "$file"
        ok "已备份到 $file（$(du -h "$file" | cut -f1)）"
        ROLLBACK_NOTE=" 注意：数据库迁移不会自动撤销；如需恢复数据，备份在 $file（用 pg_restore 恢复）。"
        # keep the newest KEEP_BACKUPS dumps
        find "$APP_DIR/backups" -name 'vgconnect-*.dump' -printf '%f\n' | sort -r |
          tail -n +$((KEEP_BACKUPS + 1)) | while read -r f; do rm -f "$APP_DIR/backups/$f"; done
      else
        rm -f "$file"
        rm -rf "$new"
        die "数据库备份失败，已停止更新（旧版本仍在运行）。
  常见原因：pg_dump 版本比数据库服务器旧。可从 apt.postgresql.org 安装对应版本的 postgresql-client，
  或确认风险后加 --skip-backup 重新运行。"
      fi
    fi
  fi

  step "更新数据库结构"
  if ! as_svc "$new" corepack pnpm db:deploy; then
    rm -rf "$new"
    die "数据库迁移失败，没有切换版本（旧版本仍在运行）。"
  fi
  ok "数据库结构已是最新"
}

NFT_CONF=/etc/nftables.d/vg-connect-admin.nft
is_bt_panel() { [[ -d /www/server/panel ]] || command -v bt >/dev/null 2>&1; }

# The sign-in URL must use the same port, or login redirects go to the old one
check_admin_urls() {
  local key url
  for key in NEXTAUTH_URL BASE_URL; do
    url=$(env_get "$key" "$SHARED/.env")
    if [[ $url =~ ^https?://[^/]+:([0-9]+) && ${BASH_REMATCH[1]} != "$APP_PORT" ]]; then
      warn "$key=$url 的端口是 ${BASH_REMATCH[1]}，但 PORT=$APP_PORT。登录后会跳到错误的端口，请把它改成 :$APP_PORT"
    fi
  done
}

# If PORT changed since the last deploy, move the firewall rule with it
# (otherwise the new port would be left open to everyone).
sync_firewall_port() {
  local changed=0
  port_changed && changed=1

  if [[ -f $NFT_CONF ]] && ! is_bt_panel; then
    # Compare with the rule itself, so this also works after older deploys
    local rule_port
    rule_port=$(sed -nE 's/.*tcp dport ([0-9]+) drop.*/\1/p' "$NFT_CONF" | head -n 1)
    if [[ -n $rule_port && $rule_port != "$APP_PORT" ]]; then
      step "端口从 $rule_port 改成了 $APP_PORT：更新防火墙规则"
      sed -E "s/tcp dport [0-9]+ /tcp dport $APP_PORT /g" "$NFT_CONF" >"$NFT_CONF.new"
      nft -c -f "$NFT_CONF.new" || die "防火墙规则检查没通过：$NFT_CONF.new"
      mv "$NFT_CONF.new" "$NFT_CONF"
      nft -f "$NFT_CONF"
      ok "防火墙规则已改到新端口 $APP_PORT（旧端口 $rule_port 不再放行）"
      changed=1
      PREVIOUS_PORT=${PREVIOUS_PORT:-$rule_port}
    fi
  elif ((changed)) && is_bt_panel; then
    step "端口从 $PREVIOUS_PORT 改成了 $APP_PORT"
    warn "请在宝塔「安全」里把放行规则从 $PREVIOUS_PORT 改成 $APP_PORT（来源仍只填局域网）"
  fi

  if ((changed)); then
    warn "前台 .env 里的 ADMIN_API_URL 也要改成新端口 :$APP_PORT，然后更新前台"
  fi
}
