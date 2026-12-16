#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# VG Connect Admin — 一键更新
#
#   sudo bash scripts/update.sh
#
# 会做：git pull（用你自己的 Git 账号）→ 在旁边构建新版本 → 备份数据库
# → 更新数据库结构 → 切换并重启 → 健康检查；不通过就自动切回上一个版本。
# 构建期间旧版本照常运行；任何一步失败，旧版本都不受影响。
#
# 选项：
#   --no-pull       不执行 git pull，直接部署当前文件夹里的代码
#   --skip-backup   不备份数据库（不建议）
#   -y, --yes       不提问
# ─────────────────────────────────────────────────────────────────────────────

# shellcheck source-path=SCRIPTDIR
SRC_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# shellcheck source=deploy/admin-common.sh
source "$SRC_DIR/scripts/deploy/admin-common.sh"
# shellcheck source=deploy/lib.sh
source "$SRC_DIR/scripts/deploy/lib.sh"

PULL=1
for arg in "$@"; do
  case $arg in
    --no-pull) PULL=0 ;;
    --skip-backup) SKIP_BACKUP=1 ;;
    -y | --yes) ASSUME_YES=1 ;;
    -h | --help)
      awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"
      exit 0
      ;;
    *) die "未知选项：$arg（用 --help 查看）" ;;
  esac
done

main() {
  require_root "$@"
  check_source_dir
  [[ -L $CURRENT ]] || die "还没有部署过，请先运行：sudo bash scripts/deploy.sh"
  take_lock

  if [[ $PULL == 1 ]]; then git_pull_source; fi
  ensure_node >/dev/null
  validate_env "$SHARED/.env" "${REQUIRED_ENV[@]}"
  load_ports
  ensure_data_key
  ensure_customer_site_url
  check_admin_urls
  check_admin_exposure
  sync_firewall_port

  release_flow
  check_public_site

  step "更新完成"
  info "查看日志：journalctl -u $SERVICE -f"
}

main "$@"
