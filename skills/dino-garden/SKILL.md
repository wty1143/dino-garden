---
name: dino-garden
description: >-
  捕捉、整理、延期、降級、完成或復活使用者的日常靈感，並管理 DinoGarden 莫蘭迪恐龍四象限花園與 Google Sheets 同步。
  當使用者說「記一個靈感」、「有個 idea 想存起來」、「打開 DinoGarden」、「看看快過期的靈感」、
  「把靈感延期 / 降級 / 關掉 / 復活」或詢問目前還有哪些靈感時使用。
---

# DinoGarden 莫蘭迪恐龍靈感花園

使用 `dino-garden_garden` MCP server 工具來記錄與管理使用者的靈感。
**Google Sheets 是 DinoGarden 的必要條件**：首次使用時必須先完成 Google Sheets 授權，系統會自動為這台電腦建立名為 **DinoGarden - My Ideas (<主機名稱>)** 的試算表，並將試算表 ID 記錄於本機 `${PLUGIN_DATA}/state.json`。

## 觸發與執行流程

### 1. 新增靈感（「記一個靈感：...」、「有個 idea 想記下來」）
1. 從使用者的描述萃取出以下欄位：
   - `title`（必填）：簡潔明確的靈感標題。
   - `notes`：背景脈絡、參考來源或細節（沒有就留空 `""`）。
   - `priority`：依急迫／重要程度判定 `P0` | `P1` | `P2` | `P3`（未指定時預設 `"P2"`）。
   - `ttl_days`：有效期限天數（未指定時預設 `14`；若使用者說「這週內 / 3 天內」則對應 `3` 或 `7`）。
   - `outfit`：依靈感主題自動挑選最合適的 10 款恐龍穿搭之一（亦可依使用者指定）：
     - `coder` / `artist` / `astro` / `wizard` / `street` / `surfer` / `aloha` / `skater` / `party` / `brick`。
   - `tags`：1–3 個簡短分類標籤（選填）。
2. 呼叫 `dino-garden_garden` 的 `add_idea`。若回傳 `requires_sheet_setup: true`，呼叫 `open_dino_garden` 引導使用者先完成 Google Sheets 授權。
3. 成功後呼叫 `open_dino_garden` 開啟或更新右側 Sidecar 視窗。

### 2. 延期 / 降級 / 編輯 / 換裝 / 關閉 / 復活靈感
- 先呼叫 `list_ideas`（或 `list_ideas(include_done=True)` 找已完成項目）取得目標 `idea_id`。
- 延期／調優先級／換裝／加標籤：呼叫 `update_idea(idea_id=..., priority=..., extend_days=..., outfit=..., tags=...)`。
- 關掉／標記完成：呼叫 `complete_idea(idea_id=...)`。
- 從化石博物館復活：呼叫 `reopen_idea(idea_id=..., extend_days=7)`。
- 操作完成後呼叫 `open_dino_garden` 刷新花園畫面。

### 3. 查看 / 同步花園
- 打開花園或查看快過期靈感：呼叫 `open_dino_garden` 與 `list_ideas`。
- 雙向同步 Google Sheets：呼叫 `sync_dino_garden`。
