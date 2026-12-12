---
name: dino-garden
description: >-
  捕捉、整理、延期或完成使用者的日常靈感，並管理 DinoGarden 莫蘭迪恐龍四象限花園與 Google Sheets 同步。
  當使用者說「記一個靈感」、「有個 idea 想存起來」、「打開 DinoGarden」、「看看快過期的靈感」、
  「把靈感延期 / 降級 / 關掉」或詢問目前還有哪些靈感時使用。
---

# DinoGarden 莫蘭迪恐龍靈感花園

使用 `dino-garden_garden` MCP server 工具來記錄與管理使用者的靈感。
**Google Sheets 是 DinoGarden 的必要條件**：首次使用時必須先完成 Google Sheets 授權，系統會自動為這台電腦建立名為 **DinoGarden - My Ideas** 的試算表，並將試算表 ID 記錄於本機 `${PLUGIN_DATA}/state.json`。

## 觸發與執行流程

### 1. 新增靈感（「記一個靈感：...」、「有個 idea 想記下來」）
1. 從使用者的描述萃取出以下欄位：
   - `title`（必填）：簡潔明確的靈感標題。
   - `notes`：背景脈絡、參考來源或細節（沒有就留空 `""`）。
   - `priority`：依急迫／重要程度判定 `P0` | `P1` | `P2` | `P3`（未指定時預設 `"P2"`）。
   - `ttl_days`：有效期限天數（未指定時預設 `14`；若使用者說「這週內 / 3 天內」則對應 `3` 或 `7`）。
   - `outfit`：依靈感主題自動挑選最合適的 10 款恐龍穿搭之一（亦可依使用者指定）：
     - `coder`：寫程式、自動化、App、Side Project
     - `artist`：設計、繪畫、排版、視覺創作
     - `astro`：天馬行空、登月級遠大計畫、AI 新點子
     - `wizard`：魔法般的小工具、黑科技、Prompt 技巧
     - `street`：酷炫實驗、潮流點子、快速原型
     - `surfer`：運動、戶外、健康、衝刺挑戰
     - `aloha`：旅行、生活風格、美食咖啡、放鬆計畫
     - `skater`：冬日、居家生活、親子活動
     - `party`：慶祝、聚會、活動企劃、禮物點子
     - `brick`：硬體、積木、DIY、模組化拼裝
   - `tags`：1–3 個簡短分類標籤（選填）。
2. 呼叫 `dino-garden_garden` 的 `add_idea` 工具新增靈感。
   - 若回傳 `requires_sheet_setup: true`（尚未連結 Google Sheets），立即呼叫 `open_dino_garden` 打開右側 Sidecar，並請使用者在面板點選 **「🔐 授權 Google 帳號並自動建立試算表」**；待使用者完成後再重新執行 `add_idea`。
3. 成功後呼叫 `open_dino_garden`（無參數 `{}`）開啟或更新右側 Sidecar 視窗，讓使用者直接看到新孵化的小恐龍在賽道上跑動。

### 2. 查看 / 打開花園（「打開 DinoGarden」、「最近有哪些快過期的靈感？」）
- 呼叫 `open_dino_garden` 開啟 Sidecar 花園（同時可用 `list_ideas` 取得文字摘要），特別列出 `is_urgent`（剩餘 ≤ 3 天）或 `is_expired` 的靈感提醒使用者。

### 3. 同步 Google Sheets（「幫我同步 DinoGarden」、「建立靈感試算表」）
- 呼叫 `sync_dino_garden`。
- 若回傳 `not_authenticated`，請呼叫 `open_dino_garden` 引導使用者在面板中完成 Google Sheets 授權與建表。
