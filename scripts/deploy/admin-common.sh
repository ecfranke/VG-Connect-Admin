#!/usr/bin/env bash
# Admin-specific pieces used by deploy.sh and update.sh.
# shellcheck disable=SC2034  # variables are read by lib.sh

APP="admin"
SERVICE=vg-connect-admin
DEFAULT_PORT=3001
DEFAULT_HOST=127.0.0.1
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

# Connection details from DATABASE_URL as PG* environment variables, so the
# database password never appears in the process list. Fills PG_ENV.
load_pg_env() {
  local url
  url=$(env_get DATABASE_URL "$SHARED/.env")
  # shellcheck disable=SC2016  # JS template string, not shell
  mapfile -d '' PG_ENV < <(node -e '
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
}

# Major version of a pg_dump binary ("pg_dump (PostgreSQL) 18.0 ..." → 18)
pg_dump_major() {
  "$1" --version 2>/dev/null | sed -nE 's/^pg_dump \(PostgreSQL\) ([0-9]+).*/\1/p' | head -n 1
}

# The newest pg_dump on this machine that is at least version $1:
# Debian/PGDG packages, 宝塔's PostgreSQL, a source build, or the one in PATH.
find_pg_dump() {
  local need=$1 best="" best_major=0 cand major
  for cand in /usr/lib/postgresql/*/bin/pg_dump /www/server/pgsql/bin/pg_dump \
    /usr/local/pgsql/bin/pg_dump "$(command -v pg_dump 2>/dev/null || true)"; do
    [[ -n $cand && -x $cand ]] || continue
    major=$(pg_dump_major "$cand")
    [[ -n $major ]] || continue
    if ((major >= need && major > best_major)); then
      best=$cand
      best_major=$major
    fi
  done
  printf '%s' "$best" # empty when none qualifies (always succeeds)
}

# PostgreSQL's official apt repository (apt.postgresql.org), the same way
# https://wiki.postgresql.org/wiki/Apt sets it up. Only added when the
# needed postgresql-client-N isn't available from the sources you already have.
add_pgdg_repo() {
  local codename key=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
  # shellcheck disable=SC1091
  codename=$(. /etc/os-release && printf '%s' "$VERSION_CODENAME")
  [[ -n $codename ]] || die "无法识别系统版本，不能添加 PostgreSQL 官方软件源"
  info "添加 PostgreSQL 官方软件源（apt.postgresql.org，$codename-pgdg）"
  apt_install curl ca-certificates
  install -d -m 0755 /usr/share/postgresql-common/pgdg
  curl -fsSL -o "$key.tmp" https://www.postgresql.org/media/keys/ACCC4CF8.asc ||
    die "下载 PostgreSQL 软件源签名密钥失败"
  mv "$key.tmp" "$key"
  cat >/etc/apt/sources.list.d/pgdg.sources <<SRC
Types: deb
URIs: https://apt.postgresql.org/pub/repos/apt
Suites: $codename-pgdg
Architectures: $(dpkg --print-architecture)
Components: main
Signed-By: $key
SRC
  DEBIAN_FRONTEND=noninteractive apt-get update -qq
}

apt_has_candidate() {
  apt-cache policy "$1" 2>/dev/null | grep -qE 'Candidate: [0-9]'
}

# Makes sure PG_DUMP points at a pg_dump that can back up this server:
# pg_dump refuses servers newer than itself (e.g. server 18, Debian 13's 17).
ensure_pg_dump() {
  apt_install postgresql-client
  load_pg_env
  local num major
  num=$(env "${PG_ENV[@]}" psql -XtAq -c 'show server_version_num' 2>/dev/null | tr -d '[:space:]') || true
  [[ $num =~ ^[0-9]+$ ]] || die "连不上数据库，无法备份。请检查 .env 里的 DATABASE_URL。"
  major=$((num / 10000))

  PG_DUMP=$(find_pg_dump "$major")
  if [[ -n $PG_DUMP ]]; then
    ok "备份工具：$PG_DUMP（PostgreSQL $(pg_dump_major "$PG_DUMP")，数据库是 $major）"
    return
  fi

  info "数据库是 PostgreSQL $major，需要同版本的 pg_dump：安装 postgresql-client-$major"
  if ! apt_has_candidate "postgresql-client-$major"; then
    DEBIAN_FRONTEND=noninteractive apt-get update -qq || true
  fi
  if ! apt_has_candidate "postgresql-client-$major"; then
    add_pgdg_repo
  fi
  apt_has_candidate "postgresql-client-$major" ||
    die "软件源里没有 postgresql-client-$major。可加 --skip-backup 跳过备份（不建议）。"
  apt_install "postgresql-client-$major"

  PG_DUMP=$(find_pg_dump "$major")
  [[ -n $PG_DUMP ]] || die "装好了 postgresql-client-$major，但仍找不到 $major 版的 pg_dump"
  ok "备份工具：$PG_DUMP（PostgreSQL $major）"
}

backup_database() {
  local file=$1
  env "${PG_ENV[@]}" "$PG_DUMP" --format=custom --no-owner --file="$file"
}

before_switch() { # $1 = new release, $2 = previous release ("" on first deploy)
  local new=$1 previous=$2
  if [[ -n $previous ]]; then
    step "备份数据库"
    if [[ $SKIP_BACKUP == 1 ]]; then
      warn "已按 --skip-backup 跳过备份"
    else
      ensure_pg_dump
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
        die "数据库备份失败，已停止更新（旧版本仍在运行）。上面是 pg_dump 的报错。
  确认风险后可加 --skip-backup 重新运行。"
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
  elif ((changed)) && is_bt_panel && ! is_loopback_host; then
    step "端口从 $PREVIOUS_PORT 改成了 $APP_PORT"
    warn "请在宝塔「安全」里把放行规则从 $PREVIOUS_PORT 改成 $APP_PORT（来源仍只填局域网）"
  fi

  if ((changed)); then
    warn "前台 .env 里的 ADMIN_API_URL 也要改成新端口 :$APP_PORT，然后更新前台"
  fi
}

# ── External access through 宝塔 Nginx ──────────────────────────────────────
is_loopback_host() {
  case ${1:-$APP_HOST} in
    127.* | localhost | ::1 | "[::1]") return 0 ;;
    *) return 1 ;;
  esac
}

# Domain → NEXTAUTH_URL / BASE_URL (https) and ADMIN_TRUST_PROXY=true.
# Runs BEFORE the build: the domain is baked into the Server Actions allow-list.
configure_public_url() {
  step "后台外部访问地址"
  local current domain
  current=$(env_get NEXTAUTH_URL "$SHARED/.env")
  local suggested=""
  if [[ $current =~ ^https://([^/:]+) ]]; then suggested=${BASH_REMATCH[1]}; fi
  domain=${VG_ADMIN_DOMAIN:-$(ask "后台域名，例如 admin.vgconnect.ca（留空 = 不改 .env）" "$suggested")}
  domain=$(tr '[:upper:]' '[:lower:]' <<<"${domain// /}")
  domain=${domain#https://}
  domain=${domain#http://}
  domain=${domain%%/*}
  ADMIN_DOMAIN=$domain

  if [[ -n $domain ]]; then
    [[ $domain =~ ^[a-z0-9.-]+$ ]] || die "域名格式不正确：$domain"
    local key
    for key in NEXTAUTH_URL BASE_URL; do
      if [[ $(env_get "$key" "$SHARED/.env") != "https://$domain" ]]; then
        env_set "$key" "https://$domain" "$SHARED/.env"
        ok "$key=https://$domain"
      fi
    done
  elif [[ ! $current =~ ^https:// ]]; then
    warn "NEXTAUTH_URL=$current 不是 https 地址：通行密钥（Passkey）将无法使用，登录 Cookie 也不会加密传输。"
  fi

  if is_loopback_host && [[ $(env_get ADMIN_TRUST_PROXY "$SHARED/.env") != true ]]; then
    env_set ADMIN_TRUST_PROXY true "$SHARED/.env"
    ok "ADMIN_TRUST_PROXY=true（宝塔 Nginx 会把访客真实 IP 传给后台，用于按 IP 限制登录）"
  fi
}

check_admin_exposure() {
  if ! is_loopback_host; then
    warn "HOST=$APP_HOST：后台监听在对外地址，别人可以绕过宝塔直接连 $APP_PORT 端口，"
    warn "而且 ADMIN_TRUST_PROXY=true 时登录限速拿到的 IP 可能是伪造的。除非确实需要，请改回 HOST=127.0.0.1"
  fi
  if is_loopback_host && [[ ! $(env_get NEXTAUTH_URL "$SHARED/.env") =~ ^https:// ]]; then
    warn "后台只在本机监听，但 NEXTAUTH_URL 不是 https 域名：外部无法登录。"
    warn "运行一次 sudo bash scripts/deploy.sh 按提示填后台域名，或手动改 $SHARED/.env"
  fi
  if is_loopback_host && port_changed; then
    warn "端口从 $PREVIOUS_PORT 改成了 $APP_PORT：请在宝塔「反向代理」里把目标 URL 改成 http://127.0.0.1:$APP_PORT"
  fi
}

bt_admin_instructions() {
  step "对外访问（宝塔 Nginx 反向代理 + HTTPS）"
  if ! is_bt_panel; then
    warn "没有检测到宝塔面板（/www/server/panel）。下面的设置在装好宝塔后填写。"
  fi
  local show=${ADMIN_DOMAIN:-后台域名}

  cat <<MSG

  ${C_B}请在宝塔面板里完成以下设置（脚本不会改动宝塔）：${C_0}

  1. 网站 → 添加站点
       域名：$show
       PHP 版本选「纯静态」，不需要数据库和 FTP
  2. 站点设置 → SSL → Let's Encrypt → 申请，然后打开「强制 HTTPS」
  3. 站点设置 → 反向代理 → 添加反向代理
       代理名称：vg-connect-admin
       目标 URL：http://127.0.0.1:$APP_PORT
       发送域名：\$host   （宝塔会自动填成 127.0.0.1 / localhost，请手动改成 \$host）
  4. 站点设置 → 配置文件，在 server { } 里任意位置加一行：

       location ^~ /api/v1/ { return 404; }

     （/api/v1 只给前台网站在本机调用，不应该从外网访问）
  5. DNS 把 $show 指向这台服务器，路由器转发 80 / 443。
     端口 $APP_PORT 只在本机监听：不需要、也不要在宝塔「安全」里放行它。
     如果以前为局域网访问放行过 $APP_PORT，现在可以删掉那条规则。

  前台和后台在同一台服务器时，前台 .env 保持 ADMIN_API_URL=http://127.0.0.1:$APP_PORT。
  参考配置：$SRC_DIR/deploy/bt-nginx-admin.conf

  ${C_B}完成后：${C_0}用 https://$show 登录 →「安全」里按需打开两步验证和按 IP 限制登录。
MSG
}

# After you save in the admin it pings PUBLIC_SITE_URL so the website updates
# at once. A wrong address fails silently and changes take ~60 s — check it.
check_public_site() {
  local url key hdr code
  url=$(env_get PUBLIC_SITE_URL "$SHARED/.env")
  key=$(env_get INTERNAL_API_KEY "$SHARED/.env")
  if [[ -z $url ]]; then
    warn "没有设置 PUBLIC_SITE_URL：后台保存后，前台要等 60 秒才会更新。"
    return
  fi
  hdr=$(mktemp)
  chmod 600 "$hdr"
  printf 'Authorization: Bearer %s\n' "$key" >"$hdr"
  local body
  body=$(mktemp)
  code=$(curl -s -o "$body" -w '%{http_code}' --max-time 5 -X POST -H @"$hdr" "${url%/}/api/revalidate" || true)
  rm -f "$hdr"
  # Only the website answers {"ok":true}; anything else is the wrong server
  if [[ $code == 200 ]] && ! grep -q '"ok":true' "$body"; then code=wrong; fi
  rm -f "$body"
  case $code in
    200) ok "能通知前台刷新（$url）：后台保存后前台立即更新" ;;
    401) warn "前台拒绝了刷新通知：两边的 INTERNAL_API_KEY 不一致。前台要等 60 秒才会更新。" ;;
    000) warn "连不上 PUBLIC_SITE_URL=$url ——后台保存后前台要等 60 秒才更新。"
         warn "同一台服务器时应填 http://127.0.0.1:<前台 .env 里的 PORT>（前台还没部署的话，部署完再检查）" ;;
    wrong) warn "PUBLIC_SITE_URL=$url 不是前台网站（可能填成了后台地址）：请改成 http://127.0.0.1:<前台 PORT>" ;;
    *) warn "PUBLIC_SITE_URL=$url 的 /api/revalidate 返回 $code：请确认它指向前台网站（http://127.0.0.1:<前台 PORT>）" ;;
  esac
}

# Customer ID / credit card numbers are encrypted with DATA_ENCRYPTION_KEY.
# Create one if it's missing (never replace an existing key: old data would
# become unreadable).
ensure_data_key() {
  local current
  current=$(env_get DATA_ENCRYPTION_KEY "$SHARED/.env")
  if [[ -n $current && $current != *change_me* ]]; then
    local bytes
    bytes=$(node -e 'process.stdout.write(String(Buffer.from(process.argv[1], "base64").length))' "$current")
    [[ $bytes == 32 ]] || die "DATA_ENCRYPTION_KEY 不正确（应为 32 字节的 base64，用 openssl rand -base64 32 生成）"
    return
  fi
  local key
  key=$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("base64"))')
  env_set DATA_ENCRYPTION_KEY "$key" "$SHARED/.env"
  ok "已生成 DATA_ENCRYPTION_KEY（用于加密客户证件号和信用卡号）"
  warn "请把 $SHARED/.env 里的 DATA_ENCRYPTION_KEY 另外保存一份：丢失或更改后，已保存的证件号将无法读取。"
}

# Customer links need the website's public address (https://…), not the
# internal one in PUBLIC_SITE_URL. If it's missing, copy SITE_URL from the
# website's settings on this server.
ensure_customer_site_url() {
  local current web_env="$BASE_DIR/web/shared/.env" url=""
  current=$(env_get CUSTOMER_SITE_URL "$SHARED/.env")
  [[ -n $current ]] && return
  [[ -f $web_env ]] && url=$(env_get SITE_URL "$web_env")
  if [[ $url == https://* ]]; then
    env_set CUSTOMER_SITE_URL "$url" "$SHARED/.env"
    ok "已设置 CUSTOMER_SITE_URL=$url（顾客打开填写链接用的网址）"
  else
    warn "没有设置 CUSTOMER_SITE_URL：员工发给顾客的填写链接需要网站的公网地址。"
    warn "请在 $SHARED/.env 加一行 CUSTOMER_SITE_URL=https://你的网站域名 ，然后重启后台。"
  fi
}
