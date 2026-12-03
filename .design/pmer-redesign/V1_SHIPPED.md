# V1 已落地摘要（對齊重設計計畫）

## 完成項目

- IA／名詞／拖拉契約：`.design/pmer-redesign/`
- 側欄：總覽／專案／我的工作／客戶／成員（商業文件降級）
- `/schedule`、`/projects/[id]/schedule` redirect 合併
- 專案視圖：計畫／時程／客戶／工作（預設計畫）
- 首頁：小塊今日提醒＋大塊工作室時程（`#schedule`）
- 單一真相：今日／我的工作以 `allocations` 為主
- 拖拉契約：`timeline-geometry`、`commit-allocation`；里程碑時間線暫 readOnly
- 客戶時程表面板＋列印／分享
- 專案客戶 tab 快速報價
- 客戶登入 `/client/login`、入口 `/client/portal`、feedback；Admin 於客戶詳情建帳號
- DB migration：`20261203_client_auth_feedback.sql`

## 使用提示

- 內部：開首頁看時程；專案預設「計畫」編里程碑日期
- 對客：公開 `/c/{token}` 或登入 `/client/login`
- Admin：客戶詳情 →「客戶登入帳號」建立 email／密碼
