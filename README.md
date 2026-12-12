# 🦖 DinoGarden — Antigravity 莫蘭迪恐龍靈感花園

結合 **Antigravity MCP App Sidecar / Global View** 與 **自然語言 Skill** 的靈感收集器：
用會沿著沙漠賽道奔跑的 **2D 經典像素 Chrome Dino ＋ 10 款 3D 變裝配件** 在莫蘭迪四象限花園裡管理日常靈感，支援拖曳換象限、一鍵延期／降級／Done，並以 **Google Sheets** 作為必要雲端資料庫即時同步。

## 特色
- **莫蘭迪像素賽道美學**：固定溫潤耐看的莫蘭迪色系，搭配多株像素仙人掌與雙層捲動 X 軸賽道，恐龍平穩奔跑不彈跳；快過期（≤ 3 天）時會跑到右側緊急區並加快雙腳邁步頻率提醒你。
- **10 款 3D 變裝配件**：魔法師、冬日滑冰、夏威夷吉他、派對壽星、積木龍、街頭滑板、奧運衝浪、太空探險、貝雷帽畫家、耳機工程師。
- **本機獨立試算表 & 絕不進 Repo**：每台電腦的試算表 ID、快取 `state.json` 與 OAuth `token.json` 都存在各自本機的 Antigravity `${PLUGIN_DATA}` 目錄；新電腦授權時會自動建立專屬的 `DinoGarden - My Ideas (<電腦名稱>)`，互不干擾。
- **GitHub 自動偵測與更新**：乾淨工作區的安裝機器會在啟動時自動 `git pull --ff-only`，開啟畫面也會即時偵測遠端新 commit 並顯示 `⬆️ 更新` 按鈕。

## 另一台電腦 / 分享給朋友 3 步驟啟用
1. **Clone 並安裝 Python 依賴**（Repo 已內含建置好的 `ui/dist/app.html`，免裝 Node 也能用）：
   ```bash
   git clone https://github.com/wty1143/dino-garden.git ~/.gemini/antigravity/scratch/dino-garden
   cd ~/.gemini/antigravity/scratch/dino-garden
   python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
   ln -sfn "$(pwd)" ~/.gemini/config/plugins/dino-garden
   ```
2. **準備 Google OAuth 憑證（必要條件）**：
   將 Google Cloud Desktop OAuth 憑證放至 `~/.config/gspread/credentials.json`（或 plugin 的 `${PLUGIN_DATA}/client_secret.json`）。
3. **開啟並自動建表**：
   打開 Antigravity 右側邊欄 `+` → 點選 **DinoGarden** → 點擊 **「🔐 授權 Google 帳號並自動建立試算表」**，系統即會為這台電腦自動建立 `DinoGarden - My Ideas (<主機名稱>)` 試算表並進入花園！
