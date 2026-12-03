# Information Architecture: PMer

## Site Map

- 首頁 `/` — 今日提醒（小）＋工作室時程（大）；錨點 `#schedule`
- 專案 `/projects`
  - 專案詳情 `/projects/[id]?tab=plan|schedule|client|work`
    - plan：里程碑（預設）
    - schedule：成員分配
    - client：客戶時程表／分享／報價
    - work：任務清單
  - （redirect）`/projects/[id]/schedule` → `/projects/[id]?tab=schedule`
- 我的工作 `/tasks` — 跨專案分配＋待辦（次入口；首頁已有提醒）
- 客戶 `/clients`、`/clients/[id]` — 主檔＋報價／合約／發票
- 成員 `/team`
- 設定 `/settings`、`/settings/services`
- （redirect）`/schedule` → `/?focus=schedule#schedule`
- （降級／仍可直連）`/quotations` `/contracts` `/invoices` `/collaboration` — 側欄不再一級列出
- 公開客戶頁 `/c/[token]`
- （V2）客戶登入 `/client/login`、進度與 feedback

## Navigation Model

- **Primary**：總覽、專案、我的工作、客戶、成員
- **Utility**：設定（底欄／側欄底部）
- **Mobile bottom**：總覽、專案、客戶、我的工作、設定（時程在總覽內，不重複）
- **Secondary**：專案內 tab；客戶詳情內商業文件

## Content Hierarchy

### 首頁
1. 工作室時程（主面積）
2. 今日提醒（短清單）
3. 檢視身分（admin only）

### 專案詳情
1. 計畫（里程碑）
2. 時程（分配）
3. 客戶（時程表＋報價）
4. 工作（任務）

## User Flows

### 調整工作室排程
1. 開 `/`
2. 在大時程改分配（拖拉允許清單或日期面板）
3. 衝突則提示並回滾

### 為專案 plan 里程碑
1. `/projects/[id]?tab=plan`
2. 新增／編輯里程碑節點
3. 客戶視圖可預覽時程表

### 快速報價
1. 專案「客戶」或 `/clients/[id]`
2. 新報價 → 勾服務庫 → 預覽 → 發布到 hub

### 客戶看進度（V1）
1. 取得 `/c/{token}`
2. 看里程碑進度／報價

## Naming Conventions

| Concept | Label in UI |
|---------|-------------|
| project | 專案 |
| milestone | 里程碑 |
| allocation | 分配 |
| task | 任務 |
| personal todo | 待辦 |
| client schedule | 客戶時程表 |
| client hub | 客戶頁面 |

## URL Strategy

- 專案視圖：`?tab=plan|schedule|client|work`（相容舊 `gantt`→schedule、`milestones`→plan、`tasks`→work）
- 首頁聚焦時程：`/?focus=schedule#schedule`

## 按鈕 → 寫入／導向

| 使用者動作 | 只准寫入 | 導向 |
|------------|----------|------|
| 總覽「新增分配」、拖拉改分配 | `allocations` | 留在總覽時程 |
| 今日提醒點一列（分配） | 不寫入 | `/projects/[id]?tab=schedule` |
| 今日提醒點專案名／僅待辦 | 不寫入 | `/projects/[id]?tab=plan` |
| 今日提醒空狀態 | 不寫入 | `#schedule` 或 `/tasks` |
| 計畫：套用公版、新增／改里程碑 | `project_milestones` | 留在計畫 |
| 時程：新增分配、改分配日期 | `allocations` | 留在時程（不准改里程碑） |
| 客戶：分享時程表、快速報價、公開 | `quotations`（hub 可 ensure） | 留在客戶視圖；合約／發票進客戶詳情 |
| 工作：新增任務 | 專案任務 | 留在工作 |
| 我的工作點分配列 | 不寫入 | `/projects/[id]?tab=schedule` |
| 個人待辦 | `member_personal_tasks` | 有專案則計畫，否則我的工作 |

舊路徑 `/schedule`、`/projects/[id]/schedule`、`/collaboration` 只 redirect，不再當主入口。`/quotations` `/contracts` `/invoices` 可直連查全部，頁內不得再把它們當成主 CTA。
