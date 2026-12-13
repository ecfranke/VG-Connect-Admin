# VG Connect Admin

后台 + 内部 API。完整说明见上一级目录的 `README.md`。

```bash
pnpm install
pnpm db:deploy        # 建表（生产也用这个）
pnpm db:seed          # 可选：示例数据
pnpm create-admin --email you@example.com --name "Owner"
pnpm dev              # http://localhost:3001
```

内部接口（只给前台服务器用，需 `Authorization: Bearer $INTERNAL_API_KEY`）：

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | /api/v1/catalog | 已发布的运营商、套餐、优惠、门店、网站设置 |
| POST | /api/v1/inquiries | 提交询单（校验 + 限速） |
| GET | /api/v1/health | 健康检查 |

## 部署到服务器（Debian 12/13）

```bash
cp .env.example .env    # 填好
sudo bash scripts/deploy.sh   # 一键部署
sudo bash scripts/update.sh   # 以后一键更新（失败自动回滚）
```

详细说明见上一级目录的 `README.md`。
