import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import {
  MORANDI_THEME,
  OUTFITS,
  renderDinoSvg,
  renderDioramaScenery,
  type OutfitKey,
  type PriorityKey,
} from './sprites';

interface IdeaItem {
  id: string;
  title: string;
  notes: string;
  priority: PriorityKey;
  outfit: OutfitKey;
  created_at: string;
  expires_at: string;
  ttl_days: number;
  status: 'active' | 'done';
  done_at: string | null;
  tags: string[];
  sheet_row: number | null;
  updated_at: string;
  days_left: number;
  is_urgent: boolean;
  is_expired: boolean;
  quadrant: 'Q1' | 'Q2' | 'Q3' | 'Q4';
}

interface GardenPayload {
  version: string;
  palette: 'morandi';
  default_ttl_days: number;
  urgent_threshold_days: number;
  sheet_ready: boolean;
  requires_sheet_setup?: boolean;
  stats: {
    active_count: number;
    urgent_count: number;
    expired_count: number;
    total_done: number;
  };
  sheet: {
    spreadsheet_id: string;
    spreadsheet_url: string;
    sheet_title: string;
    last_synced_at: string | null;
  };
  auth: {
    has_client_credentials: boolean;
    authorized: boolean;
    client_credentials_path: string | null;
  };
  ideas: IdeaItem[];
  selected_id?: string;
  sync_result?: { synced?: boolean; reason?: string; spreadsheet_url?: string };
  auth_result?: { ok?: boolean; error?: string };
  update_info?: {
    has_remote?: boolean;
    update_available?: boolean;
    behind_count?: number;
    latest_message?: string;
    dirty?: boolean;
  };
  update_result?: { ok?: boolean; updated?: boolean; message?: string; error?: string };
}

interface PhysPos {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dragging: boolean;
}

const app = new App({ name: 'DinoGarden', version: '0.2.0' }, {});

let state: GardenPayload | null = null;
let updateInfo: GardenPayload['update_info'] | null = null;
let selectedId: string | null = null;
let narrowMode: 'lanes' | 'quadrant' = 'quadrant';
let showAddModal = false;
let editingText = false;
let busy = false;
let toastMsg = '';
let toastTimer: number | null = null;
let frameTick = 0;
let lastSwap = 0;

const phys = new Map<string, PhysPos>();
const root = document.getElementById('root')!;

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg: string) {
  toastMsg = msg;
  const el = document.getElementById('toast-pill');
  if (el) {
    el.textContent = msg;
    el.classList.add('visible');
  }
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastMsg = '';
    const t = document.getElementById('toast-pill');
    if (t) t.classList.remove('visible');
  }, 3200);
}

function isNarrow(): boolean {
  return window.innerWidth < 520;
}

function targetRange(idea: IdeaItem): { baseX: number; yMin: number; yMax: number } {
  const thresh = state?.urgent_threshold_days ?? 3;
  const ttl = Math.max(1, idea.ttl_days || 14);
  let baseX: number;
  if (idea.days_left <= thresh) {
    const clamped = Math.max(0, Math.min(thresh, idea.days_left));
    const ratio = 1 - clamped / Math.max(0.5, thresh);
    baseX = 56 + ratio * 33;
  } else {
    const ratio = 1 - Math.min(1, (idea.days_left - thresh) / Math.max(1, ttl - thresh));
    baseX = 11 + ratio * 33;
  }
  const yBands: Record<PriorityKey, [number, number]> = {
    P0: [15, 24],
    P1: [32, 42],
    P2: [58, 70],
    P3: [77, 86],
  };
  const [yMin, yMax] = yBands[idea.priority] || [50, 60];
  return { baseX, yMin, yMax };
}

function syncPhysicsWithIdeas(ideas: IdeaItem[]) {
  const activeIds = new Set(ideas.map((i) => i.id));
  for (const key of phys.keys()) {
    if (!activeIds.has(key)) phys.delete(key);
  }
  for (const idea of ideas) {
    if (!phys.has(idea.id)) {
      const { baseX, yMin, yMax } = targetRange(idea);
      phys.set(idea.id, {
        x: baseX + (Math.random() - 0.5) * 4,
        y: yMin + Math.random() * (yMax - yMin),
        vx: (Math.random() - 0.5) * 0.04,
        vy: (Math.random() - 0.5) * 0.03,
        dragging: false,
      });
    }
  }
}

function applyTheme(theme?: 'light' | 'dark', vars?: Record<string, string>) {
  if (theme) {
    applyDocumentTheme(theme);
    document.documentElement.setAttribute('data-theme', theme);
  }
  if (vars) {
    applyHostStyleVariables(vars);
  }
}

function formatDaysLeft(idea: IdeaItem): string {
  if (idea.is_expired) {
    return `☄️ 已過期 ${Math.abs(idea.days_left).toFixed(1)} 天`;
  }
  if (idea.is_urgent) {
    return `🔥 剩 ${idea.days_left.toFixed(1)} 天`;
  }
  return `剩 ${idea.days_left.toFixed(1)} 天`;
}

async function callServer(name: string, args: Record<string, unknown> = {}) {
  busy = true;
  renderStatusBar();
  try {
    const res = await app.callServerTool({ name, arguments: args });
    if (res.structuredContent) {
      applyServerPayload(res.structuredContent as unknown as GardenPayload);
    }
    return res;
  } catch (err) {
    showToast('操作失敗：' + String(err));
    return null;
  } finally {
    busy = false;
    renderStatusBar();
  }
}

function applyServerPayload(payload: GardenPayload) {
  state = payload;
  if (payload.update_info !== undefined) {
    updateInfo = payload.update_info;
  }
  syncPhysicsWithIdeas(payload.ideas || []);
  if (payload.selected_id && payload.ideas.some((i) => i.id === payload.selected_id)) {
    selectedId = payload.selected_id;
  } else if (selectedId && !payload.ideas.some((i) => i.id === selectedId)) {
    selectedId = payload.ideas[0]?.id ?? null;
    editingText = false;
  } else if (!selectedId && payload.ideas.length > 0) {
    selectedId = payload.ideas[0].id;
  }
  render();
}

function renderStatusBar() {
  const pill = document.getElementById('busy-indicator');
  if (pill) pill.style.opacity = busy ? '1' : '0';
}

function renderSheetButton(payload: GardenPayload): string {
  const { auth, sheet, sheet_ready } = payload;
  if (sheet_ready && sheet.spreadsheet_url) {
    return `
      <div class="btn-group">
        <button id="btn-open-sheet" class="pill-btn pill-success" title="開啟 Google Sheets">
          📊 Sheet 已連結
        </button>
        <button id="btn-sync-sheet" class="icon-btn" title="雙向同步 Google Sheets">🔄</button>
      </div>
    `;
  }
  if (auth.authorized) {
    return `
      <button id="btn-sync-sheet" class="pill-btn pill-warn" title="自動建立並連結 DinoGarden 試算表">
        📊 建立專屬試算表
      </button>
    `;
  }
  return `
    <button id="btn-auth-sheet" class="pill-btn pill-warn" title="必須先連結 Google Sheets">
      🔐 連結 Google Sheets
    </button>
  `;
}

function renderOnboardingGate(payload: GardenPayload): string {
  const { auth } = payload;
  return `
    <div class="onboarding-card">
      <div class="onboard-scene">
        <div class="onboard-dino sprite-wrap">
          ${renderDinoSvg('P1', 'wizard', false, 72)}
        </div>
        <div class="onboard-track">
          <div class="diorama-track"></div>
        </div>
      </div>

      <h2 class="onboard-title">歡迎來到 DinoGarden！請先連結 Google Sheets</h2>
      <p class="onboard-desc">
        Google Sheets 是 DinoGarden 的必要雲端資料庫：每台電腦都會在本機 <code>state.json</code> 綁定一份專屬試算表（若尚未存在，授權後會自動為你建立 <strong>DinoGarden - My Ideas</strong>）。
      </p>

      ${
        auth.authorized
          ? `
            <button id="btn-gate-create-sheet" class="btn-primary lg">
              📊 自動建立 DinoGarden 試算表並開始使用
            </button>
          `
          : auth.has_client_credentials
            ? `
              <button id="btn-gate-auth" class="btn-primary lg">
                🔐 授權 Google 帳號並自動建立試算表
              </button>
              <p class="onboard-hint">已偵測到本機 OAuth 憑證，點擊後僅需在瀏覽器同意一次權限即可。</p>
            `
            : `
              <div class="cred-box">
                <div class="cred-title">尚未偵測到 Google OAuth 憑證</div>
                <p>若你是從他人分享取得此 Plugin，請將 Google Cloud Desktop OAuth 憑證放至以下任一路徑：</p>
                <code class="path-box">~/.config/gspread/credentials.json</code>
                <code class="path-box">${esc(auth.token_path.replace(/token\.json$/, 'client_secret.json'))}</code>
                <button id="btn-gate-recheck" class="btn-outline">↻ 放好了，重新檢查憑證</button>
              </div>
            `
      }
    </div>
  `;
}

function renderQuadrantCanvas(payload: GardenPayload): string {
  const compact = isNarrow();

  return `
    <div class="garden-wrap">
      <div class="axis-top">
        <span>← 時間充裕（不急）</span>
        <span class="axis-mid">${compact ? '莫蘭迪恐龍賽道' : esc(MORANDI_THEME.tagline)}</span>
        <span>快過期（≤ ${payload.urgent_threshold_days} 天）→</span>
      </div>
      <div id="quadrant-canvas" class="quadrant-canvas ${compact ? 'is-compact' : ''}">
        <div class="scenery-layer">${renderDioramaScenery()}</div>
        <div class="quad-grid">
          ${(['Q2', 'Q1', 'Q4', 'Q3'] as const)
            .map((q) => {
              const cfg = MORANDI_THEME.quads[q];
              const sub =
                q === 'Q2'
                  ? 'P0–P1 · 不急'
                  : q === 'Q1'
                    ? 'P0–P1 · 急'
                    : q === 'Q4'
                      ? 'P2–P3 · 不急'
                      : 'P2–P3 · 急';
              return `
                <div class="quad-zone quad-${q}" style="background:${cfg.bg}">
                  <div class="quad-head">
                    <span class="quad-pill" style="background:${cfg.pillBg};color:${cfg.pillText}">
                      ${esc(compact ? cfg.shortName : cfg.name)}
                    </span>
                    <span class="quad-sub">${sub}</span>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
        <div class="axis-left">重要度 (P3 → P0) ↑</div>
        <div id="creature-layer" class="creature-layer">
          ${payload.ideas
            .map((idea) => {
              const p = phys.get(idea.id) || { x: 50, y: 50 };
              const sel = idea.id === selectedId;
              const size = compact ? 38 : undefined;
              return `
                <div class="creature-node ${sel ? 'is-selected' : ''}"
                     data-id="${esc(idea.id)}"
                     style="left:${p.x}%;top:${p.y}%">
                  <div class="sprite-wrap">
                    ${sel ? '<div class="sel-ring"></div>' : ''}
                    ${idea.is_expired ? '<span class="expired-badge">☄️</span>' : ''}
                    ${renderDinoSvg(idea.priority, idea.outfit, idea.is_urgent, size)}
                  </div>
                  <div class="creature-label ${sel ? 'is-selected' : ''}">${esc(idea.title)}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;
}

function renderLanesView(payload: GardenPayload): string {
  const order: Array<'Q1' | 'Q2' | 'Q3' | 'Q4'> = ['Q1', 'Q2', 'Q3', 'Q4'];
  return `
    <div class="lanes-wrap">
      ${order
        .map((q) => {
          const cfg = MORANDI_THEME.quads[q];
          const items = payload.ideas.filter((i) => i.quadrant === q);
          return `
            <div class="lane-card" style="background:${cfg.bg}">
              <div class="lane-head">
                <span class="quad-pill" style="background:${cfg.pillBg};color:${cfg.pillText}">${esc(cfg.name)}</span>
                <span class="lane-count">${items.length}</span>
              </div>
              ${
                items.length === 0
                  ? '<div class="lane-empty">目前沒有靈感恐龍在這裡～</div>'
                  : `<div class="lane-items">${items
                      .map((idea) => {
                        const sel = idea.id === selectedId;
                        return `
                          <button class="lane-item ${sel ? 'is-selected' : ''}" data-select="${esc(idea.id)}">
                            <div class="lane-avatar">${renderDinoSvg(idea.priority, idea.outfit, idea.is_urgent, 36)}</div>
                            <div class="lane-meta">
                              <div class="lane-title">${esc(idea.title)}</div>
                              <div class="lane-sub">${idea.priority} · ${formatDaysLeft(idea)}</div>
                            </div>
                          </button>
                        `;
                      })
                      .join('')}</div>`
              }
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderInspector(payload: GardenPayload): string {
  const idea = payload.ideas.find((i) => i.id === selectedId);
  if (!idea) {
    return `
      <div class="inspector-card empty">
        <div class="empty-emoji">🦖</div>
        <div class="empty-text">
          花園裡還沒有靈感恐龍，點右上角「+ 新靈感」或直接對我說「記一個靈感：...」就能孵化第一隻恐龍！
        </div>
      </div>
    `;
  }

  const pct = Math.max(5, Math.min(100, (idea.days_left / Math.max(1, idea.ttl_days)) * 100));
  const barColor = idea.is_urgent ? 'var(--danger)' : idea.days_left <= 7 ? 'var(--warn)' : 'var(--ok)';

  return `
    <div class="inspector-card">
      <div class="insp-top">
        <span class="insp-kicker">靈感恐龍卡片</span>
        <div class="insp-top-right">
          <button id="btn-toggle-edit" class="mini-btn" title="編輯文字">${editingText ? '取消' : '✏️ 編輯'}</button>
          <span class="insp-badge">${esc(idea.id)} · ${idea.priority}</span>
        </div>
      </div>

      ${
        editingText
          ? `
            <form id="edit-idea-form" class="edit-form">
              <input id="edit-title" class="text-input" value="${esc(idea.title)}" placeholder="靈感標題" required />
              <textarea id="edit-notes" class="text-input" rows="2" placeholder="補充說明...">${esc(idea.notes)}</textarea>
              <div class="edit-actions">
                <button type="submit" class="btn-primary sm">儲存文字</button>
              </div>
            </form>
          `
          : `
            <div class="insp-hero">
              <div class="insp-avatar">
                ${renderDinoSvg(idea.priority, idea.outfit, idea.is_urgent, 56)}
              </div>
              <div class="insp-info">
                <h3 class="insp-title">${esc(idea.title)}</h3>
                <p class="insp-notes">${idea.notes ? esc(idea.notes) : '（沒有額外備註）'}</p>
              </div>
            </div>
          `
      }

      <div class="insp-section">
        <div class="section-label">變裝配件（10 款 Accessory Packs）</div>
        <div class="outfit-grid">
          ${OUTFITS.map(
            (o) => `
              <button class="outfit-btn ${idea.outfit === o.key ? 'active' : ''}"
                      data-outfit="${o.key}" title="${esc(o.label)}">
                ${o.emoji}
              </button>
            `,
          ).join('')}
        </div>
      </div>

      <div class="expiry-box">
        <div class="expiry-row">
          <span class="muted">有效期限</span>
          <span class="expiry-val ${idea.is_urgent ? 'urgent' : ''}">${formatDaysLeft(idea)}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%;background:${barColor}"></div>
        </div>
      </div>

      <div class="insp-section">
        <div class="section-label">重要度 (Priority)</div>
        <div class="prio-grid">
          ${(['P0', 'P1', 'P2', 'P3'] as const)
            .map(
              (p) => `
                <button class="prio-btn ${idea.priority === p ? 'active' : ''}" data-prio="${p}">${p}</button>
              `,
            )
            .join('')}
        </div>
      </div>

      <div class="action-row">
        <button id="btn-extend" class="btn-outline">⏳ 延期 +7 天</button>
        <button id="btn-demote" class="btn-outline" ${idea.priority === 'P3' ? 'disabled' : ''}>⬇️ 降一級</button>
      </div>

      <button id="btn-done" class="btn-done">
        ✨ 完成 / 關掉它（同步 Google Sheets → done）
      </button>
    </div>
  `;
}

function renderAddModal(payload: GardenPayload): string {
  if (!showAddModal) return '';
  return `
    <div id="modal-backdrop" class="modal-backdrop">
      <div class="modal-card">
        <div class="modal-head">
          <h3>🦖 孵化新的靈感恐龍</h3>
          <button id="btn-close-modal" class="icon-btn">✕</button>
        </div>
        <form id="add-idea-form" class="modal-form">
          <label class="field">
            <span>靈感標題 *</span>
            <input id="new-title" class="text-input" placeholder="例如：做一個像素風恐龍番茄鐘" required autofocus />
          </label>
          <label class="field">
            <span>補充細節</span>
            <textarea id="new-notes" class="text-input" rows="2" placeholder="記錄想法來源或執行方向..."></textarea>
          </label>
          <div class="field-row">
            <label class="field">
              <span>重要度</span>
              <select id="new-priority" class="text-input">
                <option value="P0">P0（最關鍵）</option>
                <option value="P1">P1（重要）</option>
                <option value="P2" selected>P2（一般）</option>
                <option value="P3">P3（隨手記）</option>
              </select>
            </label>
            <label class="field">
              <span>有效天數</span>
              <input id="new-ttl" type="number" min="1" max="365" value="${payload.default_ttl_days || 14}" class="text-input" />
            </label>
          </div>
          <label class="field">
            <span>恐龍穿搭</span>
            <select id="new-outfit" class="text-input">
              ${OUTFITS.map((o) => `<option value="${o.key}">${o.emoji} ${o.label}</option>`).join('')}
            </select>
          </label>
          <div class="modal-actions">
            <button type="button" id="btn-cancel-modal" class="btn-outline">取消</button>
            <button type="submit" class="btn-primary">放進花園</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function render() {
  if (!state) {
    root.innerHTML = `<div class="loading-box">🦖 正在喚醒 DinoGarden...</div>`;
    return;
  }

  const narrow = isNarrow();
  const useLanes = narrow && narrowMode === 'lanes';
  const hiScore = String(state.stats.total_done * 10 + state.ideas.length).padStart(5, '0');
  const doneStr = String(state.stats.total_done).padStart(2, '0');

  root.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-title">🦖 DinoGarden</span>
          <span id="busy-indicator" class="busy-dot" title="同步中"></span>
          <div class="scoreboard">
            <span class="muted">HI</span>
            <strong>${hiScore}</strong>
            <span class="sep">|</span>
            <span class="ok-txt">DONE ${doneStr}</span>
          </div>
        </div>

        <div class="toolbar">
          ${
            narrow && state.sheet_ready
              ? `<div class="seg-group">
                   <button class="seg-btn ${narrowMode === 'quadrant' ? 'active' : ''}" data-nmode="quadrant">⊞ 花園</button>
                   <button class="seg-btn ${narrowMode === 'lanes' ? 'active' : ''}" data-nmode="lanes">☰ 清單</button>
                 </div>`
              : ''
          }
          ${
            updateInfo?.update_available
              ? `<button id="btn-apply-update" class="pill-btn pill-warn" title="${esc(updateInfo.latest_message || 'GitHub 有新版本')}">
                   ⬆️ 更新 (+${updateInfo.behind_count || 1})
                 </button>`
              : ''
          }
          ${renderSheetButton(state)}
          <button id="btn-open-add" class="btn-primary sm" ${state.sheet_ready ? '' : 'disabled title="請先連結 Google Sheets"'}>+ 新靈感</button>
        </div>
      </header>

      ${
        !state.sheet_ready
          ? renderOnboardingGate(state)
          : `
            <main class="main-grid ${narrow ? 'is-narrow' : ''}">
              <section class="garden-col">
                ${useLanes ? renderLanesView(state) : renderQuadrantCanvas(state)}
              </section>
              <aside class="inspector-col">
                ${renderInspector(state)}
              </aside>
            </main>
          `
      }

      <div id="toast-pill" class="toast-pill ${toastMsg ? 'visible' : ''}">${esc(toastMsg)}</div>
      ${renderAddModal(state)}
    </div>
  `;

  wireEvents();
}

function wireEvents() {
  if (!state) return;

  document.querySelectorAll<HTMLButtonElement>('[data-nmode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      narrowMode = btn.dataset.nmode as 'lanes' | 'quadrant';
      render();
    });
  });

  document.getElementById('btn-open-sheet')?.addEventListener('click', async () => {
    const url = state?.sheet?.spreadsheet_url;
    if (url) {
      await app.openLink({ url });
    }
  });

  document.getElementById('btn-apply-update')?.addEventListener('click', async () => {
    showToast('正在從 GitHub 拉取最新版本...');
    const res = await callServer('app_apply_update');
    const ur = (res?.structuredContent as unknown as GardenPayload | undefined)?.update_result;
    if (ur?.ok) {
      showToast('✅ ' + (ur.message || '更新完成！'));
    } else if (ur?.error) {
      showToast('⚠️ ' + ur.error);
    }
  });

  const handleSync = async () => {
    const res = await callServer('app_sync_sheets');
    const sr = (res?.structuredContent as unknown as GardenPayload | undefined)?.sync_result;
    if (sr?.synced) {
      showToast('📊 已與 Google Sheets 完成雙向同步');
    } else {
      showToast('同步失敗：' + (sr?.reason || '請先授權 Google Sheets'));
    }
  };
  document.getElementById('btn-sync-sheet')?.addEventListener('click', handleSync);
  document.getElementById('btn-gate-create-sheet')?.addEventListener('click', handleSync);

  const handleAuth = async () => {
    showToast('請在瀏覽器完成 Google Sheets 授權...');
    const res = await callServer('app_start_google_auth');
    const ar = (res?.structuredContent as unknown as GardenPayload | undefined)?.auth_result;
    if (ar?.ok) {
      showToast('✅ Google Sheets 已連結並自動建立試算表！');
    } else if (ar?.error) {
      showToast(ar.error);
    }
  };
  document.getElementById('btn-auth-sheet')?.addEventListener('click', handleAuth);
  document.getElementById('btn-gate-auth')?.addEventListener('click', handleAuth);

  document.getElementById('btn-gate-recheck')?.addEventListener('click', async () => {
    await callServer('app_get_state');
  });

  document.getElementById('btn-open-add')?.addEventListener('click', () => {
    if (!state?.sheet_ready) return;
    showAddModal = true;
    render();
  });
  document.getElementById('btn-close-modal')?.addEventListener('click', () => {
    showAddModal = false;
    render();
  });
  document.getElementById('btn-cancel-modal')?.addEventListener('click', () => {
    showAddModal = false;
    render();
  });

  document.getElementById('add-idea-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = (document.getElementById('new-title') as HTMLInputElement).value.trim();
    const notes = (document.getElementById('new-notes') as HTMLTextAreaElement).value.trim();
    const priority = (document.getElementById('new-priority') as HTMLSelectElement).value as PriorityKey;
    const ttlDays = Number((document.getElementById('new-ttl') as HTMLInputElement).value || 14);
    const outfit = (document.getElementById('new-outfit') as HTMLSelectElement).value as OutfitKey;
    if (!title) return;
    showAddModal = false;
    await callServer('app_create_idea', {
      title,
      notes,
      priority,
      ttl_days: ttlDays,
      outfit,
    });
    showToast(`🦖 已孵化「${title}」並寫入 Google Sheets！`);
  });

  document.querySelectorAll<HTMLElement>('[data-select]').forEach((el) => {
    el.addEventListener('click', () => {
      selectedId = el.dataset.select || null;
      editingText = false;
      render();
    });
  });

  document.getElementById('btn-toggle-edit')?.addEventListener('click', () => {
    editingText = !editingText;
    render();
  });

  document.getElementById('edit-idea-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selectedId) return;
    const title = (document.getElementById('edit-title') as HTMLInputElement).value.trim();
    const notes = (document.getElementById('edit-notes') as HTMLTextAreaElement).value.trim();
    editingText = false;
    await callServer('app_update_idea', { idea_id: selectedId, title, notes });
    showToast('✏️ 已更新並同步至 Google Sheets');
  });

  document.querySelectorAll<HTMLButtonElement>('[data-outfit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!selectedId) return;
      const outfit = btn.dataset.outfit as OutfitKey;
      const idea = state?.ideas.find((i) => i.id === selectedId);
      if (idea) idea.outfit = outfit;
      render();
      await callServer('app_update_idea', { idea_id: selectedId, outfit });
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-prio]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!selectedId) return;
      const priority = btn.dataset.prio as PriorityKey;
      const idea = state?.ideas.find((i) => i.id === selectedId);
      if (idea) idea.priority = priority;
      render();
      await callServer('app_update_idea', { idea_id: selectedId, priority });
    });
  });

  document.getElementById('btn-extend')?.addEventListener('click', async () => {
    if (!selectedId) return;
    await callServer('app_update_idea', { idea_id: selectedId, extend_days: 7 });
    showToast('⏳ 已延期 +7 天，恐龍沿賽道往左走回安全區！');
  });

  document.getElementById('btn-demote')?.addEventListener('click', async () => {
    if (!selectedId || !state) return;
    const idea = state.ideas.find((i) => i.id === selectedId);
    if (!idea) return;
    const order: PriorityKey[] = ['P0', 'P1', 'P2', 'P3'];
    const idx = order.indexOf(idea.priority);
    if (idx >= 0 && idx < 3) {
      const nextP = order[idx + 1];
      await callServer('app_update_idea', { idea_id: selectedId, priority: nextP });
      showToast(`⬇️ 已降級為 ${nextP}`);
    }
  });

  document.getElementById('btn-done')?.addEventListener('click', async () => {
    if (!selectedId || !state) return;
    const targetId = selectedId;
    const node = document.querySelector<HTMLElement>(`.creature-node[data-id="${targetId}"]`);
    if (node) node.classList.add('pop-done');
    window.setTimeout(async () => {
      await callServer('app_complete_idea', { idea_id: targetId });
      showToast('✨ 完成！Google Sheets 已標記為 done');
    }, 360);
  });

  // Drag & Drop handlers
  document.querySelectorAll<HTMLElement>('.creature-node').forEach((el) => {
    const id = el.dataset.id!;
    let sx = 0;
    let sy = 0;
    let moved = false;

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      sx = e.clientX;
      sy = e.clientY;
      moved = false;
      const p = phys.get(id);
      if (p) p.dragging = true;
      el.classList.add('dragging');
    });

    el.addEventListener('pointermove', (e) => {
      const p = phys.get(id);
      const canvas = document.getElementById('quadrant-canvas');
      if (!p || !p.dragging || !canvas) return;
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 4) moved = true;
      const rect = canvas.getBoundingClientRect();
      p.x = Math.max(7, Math.min(93, ((e.clientX - rect.left) / rect.width) * 100));
      p.y = Math.max(11, Math.min(89, ((e.clientY - rect.top) / rect.height) * 100));
      el.style.left = `${p.x}%`;
      el.style.top = `${p.y}%`;
    });

    el.addEventListener('pointerup', async () => {
      const p = phys.get(id);
      if (!p || !p.dragging) return;
      p.dragging = false;
      el.classList.remove('dragging');
      selectedId = id;
      editingText = false;

      if (moved && state) {
        const idea = state.ideas.find((i) => i.id === id);
        if (idea) {
          let newP: PriorityKey = 'P2';
          if (p.y < 25) newP = 'P0';
          else if (p.y < 50) newP = 'P1';
          else if (p.y < 75) newP = 'P2';
          else newP = 'P3';

          const nowUrgent = p.x >= 50;
          const oldUrgent = idea.is_urgent;
          const args: Record<string, unknown> = { idea_id: id, priority: newP };
          if (nowUrgent !== oldUrgent) {
            args.set_days_left = nowUrgent ? 2.0 : 10.0;
          }

          idea.priority = newP;
          if (nowUrgent !== oldUrgent) {
            idea.days_left = nowUrgent ? 2.0 : 10.0;
            idea.is_urgent = nowUrgent;
          }
          render();
          await callServer('app_update_idea', args);
          showToast(`已移動至 ${newP}${nowUrgent ? '（緊急）' : '（安全區）'}`);
          return;
        }
      }
      render();
    });
  });
}

// Grounded 2-frame leg stride loop (zero vertical bouncing!)
function tick(ts: number) {
  if (state) {
    if (ts - lastSwap > 95) {
      lastSwap = ts;
      frameTick += 1;
      document.querySelectorAll<HTMLElement>('.sprite-wrap').forEach((wrap) => {
        const node = wrap.closest<HTMLElement>('.creature-node');
        if (!node) {
          // Onboarding dino gentle stroll
          wrap.classList.toggle('frame-b', Math.floor(frameTick / 4) % 2 === 0);
          return;
        }
        const idea = state?.ideas.find((i) => i.id === node.dataset.id);
        if (!idea) return;
        const phase = idea.is_urgent
          ? frameTick % 2 === 0
          : Math.floor(frameTick / 4) % 2 === 0;
        wrap.classList.toggle('frame-b', phase);
      });
    }

    if (state.sheet_ready && (!isNarrow() || narrowMode === 'quadrant')) {
      document.querySelectorAll<HTMLElement>('.creature-node').forEach((el) => {
        const id = el.dataset.id!;
        const idea = state?.ideas.find((i) => i.id === id);
        const p = phys.get(id);
        if (!idea || !p || p.dragging) return;

        const { baseX, yMin, yMax } = targetRange(idea);
        const speed = idea.is_urgent ? 0.042 : 0.02;

        p.vx += (Math.random() - 0.5) * 0.007;
        p.vy += (Math.random() - 0.5) * 0.006;
        p.vx += (baseX - p.x) * 0.0028;
        p.vy += ((yMin + yMax) / 2 - p.y) * 0.0028;

        p.vx = Math.max(-speed, Math.min(speed, p.vx * 0.96));
        p.vy = Math.max(-speed, Math.min(speed, p.vy * 0.96));

        p.x = Math.max(7, Math.min(93, p.x + p.vx));
        p.y = Math.max(yMin - 2, Math.min(yMax + 2, p.y + p.vy));

        el.style.left = `${p.x}%`;
        el.style.top = `${p.y}%`;
      });
    }
  }
  requestAnimationFrame(tick);
}

app.ontoolinput = () => {
  if (!state) render();
};

app.ontoolresult = (result) => {
  if (result.structuredContent) {
    applyServerPayload(result.structuredContent as unknown as GardenPayload);
  }
};

app.onhostcontextchanged = (ctx) => {
  applyTheme(ctx.theme, ctx.styles?.variables as Record<string, string> | undefined);
};

window.addEventListener('resize', () => {
  if (state) render();
});

await app.connect();
const ctx = app.getHostContext();
applyTheme(ctx?.theme, ctx?.styles?.variables as Record<string, string> | undefined);

if (!state) {
  await callServer('app_get_state');
}
render();
requestAnimationFrame(tick);

// Non-blocking background check for GitHub updates
void app
  .callServerTool({ name: 'app_check_update', arguments: {} })
  .then((res) => {
    if (res.structuredContent) {
      const p = res.structuredContent as unknown as GardenPayload;
      if (p.update_info) {
        updateInfo = p.update_info;
        render();
      }
    }
  })
  .catch(() => {});
