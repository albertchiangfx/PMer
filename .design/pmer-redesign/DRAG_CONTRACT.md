# 拖拉契約（Drag Contract）

## 允許清單（改資料拖拉）

| Surface | 允許 | 寫入目標 |
|---------|------|----------|
| 工作室時程（`SchedulePanel` / `StudioProjectsGantt` 內分配 bar） | 是（V1） | `allocations` only |
| 專案甘特成員分配（`Gantt.jsx`） | 是（V1） | `allocations` only |
| 專案里程碑時間線（`ProjectMilestoneTimeline`） | 暫緩：優先日期面板；拖移需通過縮放測項後再開 | `project_milestones` |
| 瀏覽用橫向拖曳捲動 | 是（非改資料） | 無 |
| Task／time_allocations 拖拉 | 否 | — |

## 規則

1. Pointer→日期一律經 `frontend/lib/schedule/timeline-geometry.js`
2. 寫入一律經對應 API helper；mouseup 才 commit
3. Zoom 變更取消進行中 drag
4. 衝突／失敗回滾並提示
5. 雙擊／選取 → 日期表單備援
6. 瀏覽拖與改期拖互斥

## 手動測項

- Zoom 50%／100%／200% 下拖移 bar，日期誤差 ≤ 0 天（對齊格線）
- 有橫向捲動偏移時同上
- 拖移中按 zoom 控制 → drag 取消、資料不變
- 衝突分配 → toast／alert、UI 回原
