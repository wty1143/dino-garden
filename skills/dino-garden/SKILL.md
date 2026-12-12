---
name: dino-garden
description: >-
  透過 /dino-garden 在對話中產生可編輯靈感卡片（自動從目前對話抓 TODO，或將使用者說的一段故事轉成靈感欄位），
  並管理 DinoGarden 莫蘭迪恐龍四象限花園與 Google Sheets 同步。
  當使用者輸入 /dino-garden、說「記一個靈感」、「有個 idea 想存起來」、「打開 DinoGarden」、「看看快過期的靈感」、
  「把靈感延期 / 降級 / 關掉 / 復活」時使用。
---

# DinoGarden 莫蘭迪恐龍靈感花園

使用 `dino-garden_garden` MCP server 工具來記錄與管理使用者的靈感。
**Google Sheets 是 DinoGarden 的必要條件**：每台電腦都會在本機 `${PLUGIN_DATA}/state.json` 綁定一份專屬試算表 `DinoGarden - My Ideas (<主機名稱>)`。

## 核心新增流程：對話內預覽卡片 (`draft_idea_card`)

當使用者使用 `/dino-garden` 或要求新增靈感時，**不要直接默默寫入**，而是先呼叫 `draft_idea_card` 在對話中彈出可手動微調的莫蘭迪確認卡片（右下角有「取消」與「新增」按鈕）：

### 模式 1：使用者只輸入 `/dino-garden`（未附新靈感文字，或請你從對話找 TODO）
1. 掃描目前這段對話的上下文，找出 **1–3 個** 還沒處理的 TODO、待辦想法或延伸點子。
2. 為每筆填好：`title`、`notes`、`priority`（`P0`–`P3`）、`ttl_days`（預設 `14`，急件設 `3` 或 `7`）、`tags`（1–3 個簡短標籤）；`outfit` 可留空讓系統自動隨機挑選恐龍穿搭。
3. **務必帶入目前對話的 `Conversation ID`** 作為 `source_conversation_id` 參數，呼叫 `draft_idea_card(drafts=[...], source_mode="context", source_conversation_id="<current-conversation-id>")`。卡片會以多筆可勾選清單呈現在對話中，讓使用者微調後一鍵新增。

### 模式 2：使用者輸入 `/dino-garden <一段故事或想法>`
1. 從使用者的故事／描述萃取結構化欄位：`title`、`notes`、`priority`（未指定預設 `P2`）、`ttl_days`（未指定預設 `14`）、`tags`；`outfit` 留空由系統隨機選一隻恐龍（或依使用者指定）。
2. **務必帶入目前對話的 `Conversation ID`** 作為 `source_conversation_id`，呼叫 `draft_idea_card(drafts=[{...}], source_mode="story", source_conversation_id="<current-conversation-id>")`，在對話中顯示單筆預覽卡片，等使用者確認按「新增」或「取消」。

> 若使用者明確要求「直接幫我加進去不用確認」，才可直接呼叫 `add_idea`（同樣需帶入 `source_conversation_id`）。
> 若收到使用者請求某個靈感的原對話連結（例如點擊 Sidecar 的「💬 原對話」按鈕），請直接簡潔回覆可點擊的連結 `[前往原對話](conversation://<id>)`。

## 其他管理指令
- **打開花園 / 看快過期靈感**：呼叫 `open_dino_garden` 與 `list_ideas`。
- **延期 / 降級 / 編輯 / 換裝 / 標籤**：先用 `list_ideas` 找 `idea_id`，再呼叫 `update_idea`。
- **完成 / 關掉**：呼叫 `complete_idea(idea_id=...)`。
- **從化石博物館復活**：呼叫 `reopen_idea(idea_id=..., extend_days=7)`。
- **同步 Google Sheets**：呼叫 `sync_dino_garden`。
