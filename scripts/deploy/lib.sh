#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# VG Connect — shared deploy/update helpers.
# The same file lives in VG_Connect_Admin and VG_Connect_Web; keep them in sync.
#
# Layout on the server (one per app: "admin" or "web"):
#   /opt/vg-connect/<app>/releases/<timestamp>/   one folder per deployed version
#   /opt/vg-connect/<app>/current -> releases/…   what systemd runs
#   /opt/vg-connect/<app>/shared/.env             config, linked into each release
#   /opt/vg-connect/<app>/backups/                database dumps (admin only)
#
# A new version is built next to the running one, then switched in with one
# atomic symlink change. If it fails its health check, we switch back.
# ─────────────────────────────────────────────────────────────────────────────

set -Eeuo pipefail

BASE_DIR=/opt/vg-connect
SVC_USER=vgconnect
NODE_MAJOR=22
KEEP_RELEASES=3
# shellcheck disable=SC2034  # used by the admin scripts
KEEP_BACKUPS=10

# Set by the calling script: APP (admin|web), SERVICE, SRC_DIR, HEALTH_TIMEOUT,
# DEFAULT_PORT, DEFAULT_HOST (used when .env has no PORT / HOST)
APP_DIR="$BASE_DIR/$APP"
RELEASES="$APP_DIR/releases"
SHARED="$APP_DIR/shared"
CURRENT="$APP_DIR/current"

ASSUME_YES=${ASSUME_YES:-0}

# ── Output ───────────────────────────────────────────────────────────────────
if [[ -t 1 ]]; then
  C_B=$'\e[1m' C_DIM=$'\e[2m' C_G=$'\e[32m' C_Y=$'\e[33m' C_R=$'\e[31m' C_C=$'\e[36m' C_0=$'\e[0m'
else
  C_B='' C_DIM='' C_G='' C_Y='' C_R='' C_C='' C_0=''
fi
step() { printf '\n%s==>%s %s%s%s\n' "$C_C" "$C_0" "$C_B" "$*" "$C_0"; }
ok() { printf '  %s✓%s %s\n' "$C_G" "$C_0" "$*"; }
info() { printf '  %s%s%s\n' "$C_DIM" "$*" "$C_0"; }
warn() { printf '  %s!%s %s\n' "$C_Y" "$C_0" "$*" >&2; }
die() {
  printf '\n%s✗ %s%s\n' "$C_R" "$*" "$C_0" >&2
  exit 1
}

on_error() {
  local code=$? line=${BASH_LINENO[0]:-?}
  printf '\n%s✗ 第 %s 行的命令失败（退出码 %s）。正在运行的旧版本没有受影响。%s\n' "$C_R" "$line" "$code" "$C_0" >&2
}
trap on_error ERR

# ask "问题" "默认值" → prints the answer (default when -y or no terminal)
ask() {
  local prompt=$1 default=${2:-} reply
  if [[ $ASSUME_YES == 1 || ! -t 0 ]]; then
    printf '%s' "$default"
    return
  fi
  if [[ -n $default ]]; then
    read -r -p "  $prompt [$default]: " reply </dev/tty
  else
    read -r -p "  $prompt: " reply </dev/tty
  fi
  printf '%s' "${reply:-$default}"
}

confirm() { # confirm "问题" → 0 = yes
  local a
  a=$(ask "$1 (y/N)" "${2:-n}")
  [[ $a =~ ^[Yy] ]]
}

# ── Preflight ────────────────────────────────────────────────────────────────
require_root() {
  [[ $EUID -eq 0 ]] || die "请用 sudo 运行：sudo bash $0 $*"
}

require_debian() {
  # shellcheck disable=SC1091
  . /etc/os-release
  if [[ ${ID:-} != debian && ${ID_LIKE:-} != *debian* ]]; then
    warn "这个脚本是为 Debian 12/13 写的，当前系统是 ${PRETTY_NAME:-未知}，继续但不保证可用。"
  fi
}

check_source_dir() {
  [[ -f $SRC_DIR/package.json ]] || die "找不到 $SRC_DIR/package.json"
  case "$SRC_DIR/" in
    "$APP_DIR"/*) die "源代码目录不能放在 $APP_DIR 里面，请 clone 到别处（例如 ~/）" ;;
  esac
}

take_lock() {
  mkdir -p /run/lock
  exec 9>"/run/lock/vg-connect-$APP.lock"
  flock -n 9 || die "另一个 $APP 的部署或更新正在进行中。"
}

# ── System setup ─────────────────────────────────────────────────────────────
apt_install() {
  local missing=()
  local pkg
  for pkg in "$@"; do
    dpkg -s "$pkg" >/dev/null 2>&1 || missing+=("$pkg")
  done
  ((${#missing[@]} == 0)) && return 0
  info "安装系统软件包：${missing[*]}"
  DEBIAN_FRONTEND=noninteractive apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${missing[@]}" >/dev/null
}

ensure_node() {
  # The systemd units run /usr/bin/node, so that exact binary must be Node 22+
  # (a Node from nvm etc. in your own PATH isn't visible to the service).
  local have=0
  if [[ -x /usr/bin/node ]]; then
    have=$(/usr/bin/node -p 'process.versions.node.split(".")[0]')
  fi
  if ((have >= NODE_MAJOR)); then
    ok "Node.js $(/usr/bin/node -v)"
  else
    info "安装 Node.js $NODE_MAJOR（NodeSource 官方软件源，带签名校验）"
    apt_install curl ca-certificates gnupg
    install -d -m 0755 /etc/apt/keyrings
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key |
      gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
    echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_$NODE_MAJOR.x nodistro main" \
      >/etc/apt/sources.list.d/nodesource.list
    DEBIAN_FRONTEND=noninteractive apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs >/dev/null
    ok "Node.js $(/usr/bin/node -v)"
  fi
  [[ -x /usr/bin/corepack ]] || die "找不到 /usr/bin/corepack（Node 22 应自带）"
  /usr/bin/corepack enable >/dev/null 2>&1 || true
  ok "pnpm（通过 corepack，版本由 package.json 固定）"
}

ensure_user() {
  if id "$SVC_USER" >/dev/null 2>&1; then
    ok "系统用户 $SVC_USER 已存在"
  else
    useradd --system --user-group --home-dir "$BASE_DIR" --create-home \
      --shell /usr/sbin/nologin "$SVC_USER"
    ok "已创建系统用户 $SVC_USER（不能登录）"
  fi
  install -d -o "$SVC_USER" -g "$SVC_USER" -m 0750 "$BASE_DIR" "$APP_DIR" "$RELEASES"
  install -d -o "$SVC_USER" -g "$SVC_USER" -m 0700 "$SHARED"
}

# Run a command as the service user inside a directory
# shellcheck disable=SC2016  # $1/$@ are meant to expand inside the child bash
as_svc() {
  local dir=$1
  shift
  # Clean environment, but keep proxy / extra-CA settings if this server needs them
  local -a pass=()
  local v
  for v in HTTP_PROXY HTTPS_PROXY NO_PROXY http_proxy https_proxy no_proxy NODE_EXTRA_CA_CERTS; do
    [[ -n ${!v:-} ]] && pass+=("$v=${!v}")
  done
  runuser -u "$SVC_USER" -- env -i \
    HOME="$BASE_DIR" PATH="/usr/local/bin:/usr/bin:/bin" LANG=C.UTF-8 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NEXT_TELEMETRY_DISABLED=1 CI=1 \
    "${pass[@]}" \
    bash -c 'cd "$1" && shift && exec "$@"' _ "$dir" "$@"
}

# ── .env helpers ─────────────────────────────────────────────────────────────
env_get() { # env_get KEY FILE  — same rules as scripts/next.mjs
  local line val
  line=$(grep -E "^[[:space:]]*(export[[:space:]]+)?$1=" "$2" 2>/dev/null | tail -n 1) || true
  val=${line#*=}
  val=${val%$'\r'}
  val=${val#"${val%%[![:space:]]*}"} # trim leading spaces
  if [[ $val =~ ^\"([^\"]*)\"([[:space:]]+#.*)?[[:space:]]*$ ]]; then
    val=${BASH_REMATCH[1]} # "value"  # comment
  elif [[ $val =~ ^\'([^\']*)\'([[:space:]]+#.*)?[[:space:]]*$ ]]; then
    val=${BASH_REMATCH[1]} # 'value'  # comment
  else
    val=$(sed -E 's/[[:space:]]+#.*$//; s/[[:space:]]+$//' <<<"$val") # value  # comment
  fi
  printf '%s' "$val"
}

env_set() { # env_set KEY VALUE FILE
  local key=$1 value=$2 file=$3 tmp
  tmp=$(mktemp)
  if grep -qE "^[[:space:]]*$key=" "$file"; then
    awk -v k="$key" -v v="$value" 'BEGIN{FS=OFS="="} $0 ~ "^[[:space:]]*"k"=" {print k"="v; next} {print}' "$file" >"$tmp"
  else
    cat "$file" >"$tmp"
    printf '%s=%s\n' "$key" "$value" >>"$tmp"
  fi
  cat "$tmp" >"$file"
  rm -f "$tmp"
}

# validate_env FILE KEY...   (keys must be set and not left as placeholders)
validate_env() {
  local file=$1
  shift
  local bad=() key val
  for key in "$@"; do
    val=$(env_get "$key" "$file")
    if [[ -z $val || $val == *change_me* ]]; then
      bad+=("$key")
    fi
  done
  if ((${#bad[@]})); then
    die "$file 里这些设置还没填：${bad[*]}"
  fi
  val=$(env_get INTERNAL_API_KEY "$file")
  ((${#val} >= 32)) || die "INTERNAL_API_KEY 至少要 32 个字符（用 openssl rand -hex 32 生成）"
  ok ".env 检查通过"
}

# First deploy copies SRC_DIR/.env → shared/.env. Later runs keep shared/.env
# unless you confirm replacing it.
install_env() {
  local src="$SRC_DIR/.env" dst="$SHARED/.env"
  if [[ ! -f $dst ]]; then
    [[ -f $src ]] || die "请先在 $SRC_DIR 里 cp .env.example .env 并填好，再运行"
    install -o "$SVC_USER" -g "$SVC_USER" -m 0600 "$src" "$dst"
    ok "已复制 .env 到 $dst（权限 600）"
  elif [[ -f $src ]] && ! cmp -s "$src" "$dst"; then
    if confirm "服务器上的 $dst 和 $src 不一样，用后者覆盖吗？"; then
      cp -a "$dst" "$dst.bak.$(date +%Y%m%d-%H%M%S)"
      install -o "$SVC_USER" -g "$SVC_USER" -m 0600 "$src" "$dst"
      ok "已更新 $dst（旧文件已备份）"
    else
      info "保留服务器上现有的 $dst"
    fi
  else
    ok "使用 $dst"
  fi
}

# ── Port / listen address (from PORT / HOST in shared/.env) ─────────────────
# Sets APP_PORT, APP_HOST and CHECK_HOST (where health checks connect).
# shellcheck disable=SC2034  # CHECK_HOST is read by the app-specific health_check
load_ports() {
  APP_PORT=$(env_get PORT "$SHARED/.env")
  APP_PORT=${APP_PORT:-$DEFAULT_PORT}
  APP_HOST=$(env_get HOST "$SHARED/.env")
  APP_HOST=${APP_HOST:-$DEFAULT_HOST}
  if ! [[ $APP_PORT =~ ^[0-9]+$ ]] || ((APP_PORT < 1 || APP_PORT > 65535)); then
    die ".env 里的 PORT 不正确：$APP_PORT（应为 1–65535 的数字）"
  fi
  [[ $APP_HOST =~ ^[A-Za-z0-9.:-]+$ ]] || die ".env 里的 HOST 不正确：$APP_HOST"
  case $APP_HOST in
    0.0.0.0 | :: | "[::]") CHECK_HOST=127.0.0.1 ;;
    *:*) CHECK_HOST="[$APP_HOST]" ;; # IPv6 literal
    *) CHECK_HOST=$APP_HOST ;;
  esac
  ok "监听 ${APP_HOST}:${APP_PORT}"
}

# Remember the port of the last successful deploy, to spot changes.
# Sets PREVIOUS_PORT when it differs.
# shellcheck disable=SC2034  # PREVIOUS_PORT is read by the app-specific scripts
port_changed() {
  local last=""
  if [[ -f $APP_DIR/.deployed-port ]]; then
    last=$(<"$APP_DIR/.deployed-port")
  elif [[ -f /etc/systemd/system/$SERVICE.service ]]; then
    # Deployed by an older version of these scripts: the port was in the unit
    last=$(sed -nE 's/^Environment=PORT=([0-9]+).*/\1/p' "/etc/systemd/system/$SERVICE.service" | tail -n 1)
  fi
  [[ -n $last && $last != "$APP_PORT" ]] && {
    PREVIOUS_PORT=$last
    return 0
  }
  return 1
}
save_port() { printf '%s\n' "$APP_PORT" >"$APP_DIR/.deployed-port"; }

# ── Releases ─────────────────────────────────────────────────────────────────
current_release() { [[ -L $CURRENT ]] && readlink -f "$CURRENT" || true; }

stage_release() { # → prints the new release dir
  local dir
  dir="$RELEASES/$(date +%Y%m%d-%H%M%S)"
  install -d -o "$SVC_USER" -g "$SVC_USER" -m 0750 "$dir"
  tar -C "$SRC_DIR" \
    --exclude=./node_modules --exclude=./.next --exclude=./.git \
    --exclude=./.env --exclude='./.env.*.local' --exclude='./*.tsbuildinfo' \
    -cf - . | tar -C "$dir" -xf -
  ln -s ../../shared/.env "$dir/.env"
  chown -R "$SVC_USER:$SVC_USER" "$dir"
  printf '%s' "$dir"
}

build_release() {
  local dir=$1
  info "安装依赖…"
  if ! as_svc "$dir" corepack pnpm install --frozen-lockfile --reporter=silent; then
    rm -rf "$dir"
    die "安装依赖失败。旧版本仍在运行，没有任何改动。"
  fi
  info "构建中（大约 1–3 分钟）…"
  install -d -m 0750 "$APP_DIR/logs"
  local log
  log="$APP_DIR/logs/build-$(basename "$dir").log"
  if ! as_svc "$dir" corepack pnpm build >"$log" 2>&1; then
    tail -n 30 "$log" >&2
    rm -rf "$dir"
    die "构建失败（完整日志：$log）。旧版本仍在运行，没有任何改动。"
  fi
  # keep the 10 newest build logs
  find "$APP_DIR/logs" -name 'build-*.log' -printf '%f\n' | sort -r | tail -n +11 |
    while read -r f; do rm -f "$APP_DIR/logs/$f"; done
  ok "构建完成"
}

switch_to() { # atomic symlink swap
  ln -sfn "releases/$(basename "$1")" "$APP_DIR/.current.tmp"
  mv -Tf "$APP_DIR/.current.tmp" "$CURRENT"
}

install_unit() {
  local unit="$CURRENT/deploy/$SERVICE.service"
  [[ -f $unit ]] || die "找不到 $unit"
  if ! cmp -s "$unit" "/etc/systemd/system/$SERVICE.service"; then
    install -m 0644 "$unit" "/etc/systemd/system/$SERVICE.service"
    systemctl daemon-reload
    ok "已安装 systemd 服务 $SERVICE"
  fi
  systemctl enable "$SERVICE" >/dev/null 2>&1
  install_extra_units
}

# Extra units shipped as deploy/$SERVICE-*.service / .timer (e.g. the daily
# housekeeping timer): installed when changed, timers enabled and started
install_extra_units() {
  local f name changed=0
  for f in "$CURRENT"/deploy/"$SERVICE"-*.service "$CURRENT"/deploy/"$SERVICE"-*.timer; do
    [[ -f $f ]] || continue
    name=$(basename "$f")
    if ! cmp -s "$f" "/etc/systemd/system/$name"; then
      install -m 0644 "$f" "/etc/systemd/system/$name"
      changed=1
      ok "已安装 $name"
    fi
  done
  ((changed)) && systemctl daemon-reload
  for f in "$CURRENT"/deploy/"$SERVICE"-*.timer; do
    [[ -f $f ]] || continue
    systemctl enable --now "$(basename "$f")" >/dev/null 2>&1 || warn "无法启动 $(basename "$f")"
  done
}

wait_healthy() {
  local i
  for ((i = 0; i < HEALTH_TIMEOUT; i++)); do
    if health_check; then return 0; fi
    sleep 1
  done
  return 1
}

prune_releases() {
  local keep_dir
  keep_dir=$(current_release)
  local old
  # newest first; skip the newest KEEP_RELEASES and never delete the live one
  mapfile -t old < <(find "$RELEASES" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -r | tail -n +$((KEEP_RELEASES + 1)))
  local name
  for name in "${old[@]}"; do
    [[ "$RELEASES/$name" == "$keep_dir" ]] && continue
    rm -rf "${RELEASES:?}/$name"
  done
}

# Full build → (app hooks) → switch → restart → health check → rollback if bad
release_flow() {
  local previous new
  previous=$(current_release)

  step "构建新版本"
  new=$(stage_release)
  info "版本目录：$new"
  build_release "$new"

  if declare -F before_switch >/dev/null; then
    before_switch "$new" "$previous"
  fi

  step "切换到新版本并重启"
  switch_to "$new"
  # A failed restart must roll back too (not abort with "current" left on $new)
  local started=1
  { install_unit && systemctl restart "$SERVICE"; } || started=0

  if ((started)) && wait_healthy; then
    ok "健康检查通过"
  else
    if ((started)); then
      warn "新版本在 ${HEALTH_TIMEOUT} 秒内没有通过健康检查"
    else
      warn "systemd 没能启动新版本"
    fi
    journalctl -u "$SERVICE" -n 30 --no-pager >&2 2>/dev/null || true
    if [[ -n $previous && -d $previous ]]; then
      switch_to "$previous"
      install_unit
      systemctl restart "$SERVICE"
      rm -rf "$new"
      if wait_healthy; then
        die "已自动回滚到上一个版本（$(basename "$previous")），网站继续运行。${ROLLBACK_NOTE:-}"
      fi
      die "回滚后旧版本也没有通过健康检查，请查看：journalctl -u $SERVICE -n 100"
    fi
    die "首次部署没有启动成功，请查看：journalctl -u $SERVICE -n 100"
  fi

  save_port
  prune_releases
  ok "当前版本：$(basename "$new")"
}

# Pull the latest code as the person who ran sudo (their Git credentials)
git_pull_source() {
  [[ -d $SRC_DIR/.git ]] || {
    warn "$SRC_DIR 不是 Git 仓库，跳过 git pull，直接部署当前文件"
    return
  }
  local who=${SUDO_USER:-root}
  step "拉取最新代码（以 $who 的身份）"
  local before after
  before=$(runuser -u "$who" -- git -C "$SRC_DIR" rev-parse --short HEAD)
  runuser -u "$who" -- git -C "$SRC_DIR" pull --ff-only ||
    die "git pull 失败（本地有冲突或分支已分叉）。处理好后再运行，或加 --no-pull 部署当前文件。"
  after=$(runuser -u "$who" -- git -C "$SRC_DIR" rev-parse --short HEAD)
  if [[ $before == "$after" ]]; then
    ok "已经是最新代码（$after）"
  else
    ok "$before → $after"
  fi
}
