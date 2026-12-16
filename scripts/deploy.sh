#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# VG Connect Admin — 一键部署（Debian 12/13）
#
#   cp .env.example .env    # 填好
#   sudo bash scripts/deploy.sh
#
# 会做：安装 Node 22/pnpm → 建 vgconnect 系统用户 → 复制代码和 .env 到
# /opt/vg-connect/admin → 安装依赖、构建、建表 → 安装并启动 systemd 服务
# → 首次部署时创建店主账号 → 打印宝塔站点（域名 + HTTPS + 反向代理）设置。
# 后台默认只监听 127.0.0.1，外部统一通过宝塔的 HTTPS 域名访问。
# 可以重复运行（相当于用当前文件夹里的代码重新部署一次）。
#
# 选项：
#   -y, --yes          不提问，全部用默认值（适合自动化）
#   --skip-firewall    HOST 不是 127.0.0.1 时，不配置防火墙
#   --skip-backup      重新部署时不备份数据库
# 环境变量（配合 -y 使用）：
#   VG_ADMIN_DOMAIN=admin.vgconnect.ca          后台域名（写入 NEXTAUTH_URL / BASE_URL）
#   VG_ALLOWED_NETS="192.168.1.0/24,10.0.0.5"   仅 HOST 改成对外地址时：允许访问的网段/IP
#   VG_OWNER_EMAIL=you@example.com  VG_OWNER_NAME="Your Name"
# ─────────────────────────────────────────────────────────────────────────────

# shellcheck source-path=SCRIPTDIR
SRC_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# shellcheck source=deploy/admin-common.sh
source "$SRC_DIR/scripts/deploy/admin-common.sh"
# shellcheck source=deploy/lib.sh
source "$SRC_DIR/scripts/deploy/lib.sh"

SKIP_FIREWALL=0
for arg in "$@"; do
  case $arg in
    -y | --yes) ASSUME_YES=1 ;;
    --skip-firewall) SKIP_FIREWALL=1 ;;
    --skip-backup) SKIP_BACKUP=1 ;;
    -h | --help)
      awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"
      exit 0
      ;;
    *) die "未知选项：$arg（用 --help 查看）" ;;
  esac
done

# Only used when HOST was changed to a non-loopback address (e.g. 0.0.0.0)
setup_firewall() {
  step "防火墙：只允许指定网段访问后台端口 $APP_PORT"
  if is_bt_panel; then
    warn "检测到宝塔面板：防火墙交给宝塔管理，脚本不改动。请在宝塔里设置："
    cat <<MSG

  宝塔面板 → 安全 → 系统防火墙（确保已开启）→ 添加端口规则
    端口：$APP_PORT      协议：TCP      策略：允许
    来源：你的局域网网段，例如 192.168.1.0/24（前后台分开部署时，再加一条前台服务器的 IP）
  不要添加「所有 IP」都能访问 $APP_PORT 的规则，也不要在路由器上转发这个端口。

MSG
    return
  fi

  local virt
  virt=$(systemd-detect-virt --container 2>/dev/null || true)
  if [[ $virt == lxc || $virt == lxc-libvirt ]]; then
    warn "检测到 LXC 容器：容器里通常不能使用 nftables。"
    warn "请在 Proxmox 界面给这个容器开启防火墙，只放行局域网访问 TCP $APP_PORT。"
    return
  fi

  local nets=${VG_ALLOWED_NETS:-}
  if [[ -z $nets ]]; then
    # Suggest the LAN(s) this machine is directly on (skips Docker bridges)
    local detected=""
    if command -v ip >/dev/null 2>&1; then
      detected=$(ip -o -4 route show scope link 2>/dev/null |
        awk '$1 ~ /\// && $1 !~ /^(172\.1[7-9]|172\.2[0-9]|172\.3[01])\./ {print $1}' |
        paste -sd, -) || detected=""
    fi
    nets=$(ask "允许访问后台的网段/IP，逗号分隔（前后台分开部署时加上前台服务器的 IP）" "$detected")
  fi
  nets=$(tr -d ' ' <<<"$nets")
  [[ -n $nets ]] || {
    warn "没有填写网段，只允许本机访问。"
  }

  apt_install nftables
  local elements="127.0.0.1${nets:+, ${nets//,/, }}"
  local conf=$NFT_CONF
  install -d -m 0755 /etc/nftables.d
  sed -E -e "s|^([[:space:]]*elements = \{ )127\.0\.0\.1, 192\.168\.1\.0/24( \})|\1$elements\2|" \
    -e "s/tcp dport 3001 /tcp dport $APP_PORT /g" \
    "$CURRENT/deploy/vg-connect-admin.nft" >"$conf.new"
  grep -qF "$elements" "$conf.new" || die "生成防火墙规则失败"
  nft -c -f "$conf.new" || die "防火墙规则检查没通过：$conf.new"
  mv "$conf.new" "$conf"
  chmod 0644 "$conf"

  # Load at boot (Debian's nftables service reads /etc/nftables.conf)
  grep -q 'include "/etc/nftables.d/\*.nft"' /etc/nftables.conf 2>/dev/null ||
    printf '\ninclude "/etc/nftables.d/*.nft"\n' >>/etc/nftables.conf
  systemctl enable nftables >/dev/null 2>&1 || true
  # Apply only our own table now — the rest of your ruleset is left alone
  nft -f "$conf"
  ok "已放行：$elements（其余来源无法连接 $APP_PORT）"
}

create_owner_if_missing() {
  step "店主账号"
  local rc=0
  as_svc "$CURRENT" corepack pnpm --silent create-admin --check-owner || rc=$?
  if ((rc == 0)); then
    ok "已有店主账号，跳过"
    return
  elif ((rc != 3)); then
    die "检查账号时出错（数据库连不上？）"
  fi
  local email name
  email=${VG_OWNER_EMAIL:-$(ask "店主邮箱（用于登录后台）" "")}
  if [[ -z $email ]]; then
    warn "没有填邮箱，跳过。之后可以运行："
    warn "  cd $CURRENT && sudo -u $SVC_USER -H corepack pnpm create-admin --email 你的邮箱 --name \"名字\""
    return
  fi
  name=${VG_OWNER_NAME:-$(ask "店主名字" "Owner")}
  as_svc "$CURRENT" corepack pnpm --silent create-admin --email "$email" --name "$name"
}

main() {
  require_root "$@"
  require_debian
  check_source_dir
  take_lock

  step "准备系统环境"
  apt_install curl ca-certificates tar
  ensure_node
  ensure_user

  step "配置"
  install_env
  validate_env "$SHARED/.env" "${REQUIRED_ENV[@]}"
  load_ports
  ensure_data_key
  ensure_customer_site_url
  configure_public_url
  check_admin_urls
  check_admin_exposure

  release_flow

  create_owner_if_missing
  check_public_site
  if is_loopback_host; then
    bt_admin_instructions
  elif [[ $SKIP_FIREWALL == 1 ]]; then
    warn "已按 --skip-firewall 跳过防火墙"
  else
    setup_firewall
  fi

  step "完成"
  ok "后台地址：$(env_get NEXTAUTH_URL "$SHARED/.env")"
  info "查看日志：journalctl -u $SERVICE -f"
  info "以后更新：cd $SRC_DIR && sudo bash scripts/update.sh"
}

main "$@"
