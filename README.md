# 🦖 DinoGarden

**Antigravity MCP App + Skill Plugin**：以莫蘭迪像素 Chrome Dino（2D 經典像素恐龍 × 10 款 3D 變裝配件）打造的四象限靈感花園，搭配 `/dino-garden` 對話內可編輯預覽卡片與 Google Sheets 獨立同步。

- **GitHub**：https://github.com/wty1143/dino-garden
- **Version**：`v0.4.0`

---

## 一鍵安裝（給新電腦或 Antigravity Agent 執行）

Repo 已內含預先建置好的 `ui/dist/app.html` 與 `ui/dist/card.html`，**無須安裝 Node.js**，只要有 Python 3.10+ 與 `git` 即可完成安裝：

```bash
git clone https://github.com/wty1143/dino-garden.git ~/.gemini/antigravity/scratch/dino-garden
bash ~/.gemini/antigravity/scratch/dino-garden/scripts/install.sh
```

> **給 Antigravity Agent 的安裝提示**：
> 1. 執行上述兩行指令即可建立 `.venv`、安裝 `requirements.txt`、賦予 `bin/dino-garden-server` 執行權限並建立 symlink 至 `~/.gemini/config/plugins/dino-garden`。
> 2. 若當前 Antigravity 已在執行，可呼叫 `RefreshMcpServers`（`{"serverName": "dino-garden_garden"}`）立即載入。
> 3. 請勿在 Repo 內建立或提交任何 `state.json`、`token.json` 或 `client_secret.json`——所有本機資料皆由 Antigravity 自動隔離於 `${PLUGIN_DATA}`（`~/.gemini/antigravity/plugin_data/dino-garden/`）。

---

## 首次使用：連結 Google Sheets（必要條件）

1. 準備 Google Cloud Desktop OAuth 憑證檔（`credentials.json` / `client_secret.json`），放至以下任一位置：
   - `~/.config/gspread/credentials.json`
   - `~/.gemini/antigravity/plugin_data/dino-garden/client_secret.json`
2. 打開 Antigravity 右側邊欄 **`+`** → 點選 **DinoGarden** → 點擊 **「連結 Google Sheets」** 完成一次瀏覽器授權。
3. 系統會自動為**這台電腦**建立一份專屬試算表 **`DinoGarden - My Ideas (<主機名稱>)`**，並將 `spreadsheet_id` 記錄在本機 `state.json`。
   - 多台電腦即使登入同一個 Google 帳號，也會各自建立獨立試算表，互不干擾。

---

## 使用方式

### 1. 在對話中用 `/dino-garden` 新增靈感（對話內預覽卡片）
- **從目前對話抓 TODO**：直接輸入 `/dino-garden`，Agent 會掃描當前對話上下文，產出多筆可勾選的預覽卡片。
- **口述靈感或故事**：輸入 `/dino-garden 剛剛想到週末可以做一個...`，Agent 會萃取標題、備註、建議 Priority、期限、標籤並隨機配一隻恐龍。
- 卡片內可直接修改任何欄位、隨機換恐龍外觀（`🎲`），確認無誤按右下角 **「新增」** 或 **「取消」**。

### 2. 在 Sidecar / 全頁檢視管理花園
- **四象限動態賽道**：Y 軸為重要度（`P0`–`P3`），X 軸為有效期限；越快過期越往右側方格旗終點線奔跑（剩餘 ≤ 3 天加快雙腳邁步頻率）。
- **直覺操作**：直接拖曳恐龍換象限（附即時預覽與 5 秒復原）、點擊恐龍換 10 款配件、快速延期（`+3 / +7 / +30 天`）、編輯標籤、標記完成（同步 Google Sheets `status = done`）。
- **已完成歷史 & 過期整理**：點擊左上角 `DONE` 開啟已完成清單（支援一鍵還原）；有過期項目時可開啟批次清理流。

---

## GitHub 自動偵測與更新

- **啟動自動更新**：工作區乾淨（無本地修改）的電腦在每次 MCP Server 啟動時，會自動執行 `git pull --ff-only`（若 `requirements.txt` 有變動也會自動更新套件）。
- **介面即時提示**：開啟 DinoGarden 時會在背景檢查遠端新 commit，若有更新會於上方工具列顯示 **`⬆️ 更新 (+N)`** 按鈕，點一下即可拉取最新進度。

---

## 本機開發與測試

```bash
cd ~/.gemini/antigravity/scratch/dino-garden

# 執行 Python 單元測試
.venv/bin/pytest tests/ -v

# 若修改 ui/src/*.ts，重新打包 dist/app.html 與 dist/card.html
cd ui && npm install && npm run build
```
