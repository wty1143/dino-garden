import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import {
  MORANDI_THEME,
  OUTFITS,
  renderDinoEggSvg,
  renderDinoSvg,
  renderDioramaScenery,
  renderFossilSvg,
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
  git_commit?: string;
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
    token_path?: string;
  };
  ideas: IdeaItem[];
  done_ideas?: IdeaItem[];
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
  facingLeft: boolean;
  dragging: boolean;
}

interface UndoAction {
  label: string;
  run: () => Promise<void>;
}

const app = new App({ name: 'DinoGarden', version: '0.3.0' }, {});

let state: GardenPayload | null = null;
let updateInfo: GardenPayload['update_info'] | null = null;
let selectedId: string | null = null;
let narrowMode: 'lanes' | 'quadrant' = 'quadrant';
let showAddModal = false;
let showFossilModal = false;
let showTriageModal = false;
let triageSkippedIds = new Set<string>();
let editingText = false;
let filterMode: 'all' | 'urgent' | 'expired' | string = 'all';
let searchQuery = '';
let busy = false;
let toastMsg = '';
let toastUndo: UndoAction | null = null;
let toastTimer: number | null = null;
let lastNarrowState = window.innerWidth < 520;
let resizeTimer: number | null = null;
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

function isNarrow(): boolean {
  return window.innerWidth < 520;
}

function showToast(msg: string, undo?: UndoAction) {
  toastMsg = msg;
  toastUndo = undo ?? null;
  renderToastInPlace();
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastMsg = '';
    toastUndo = null;
    renderToastInPlace();
  }, undo ? 5500 : 3200);
}

function renderToastInPlace() {
  const el = document.getElementById('toast-pill');
  if (!el) return;
  if (!toastMsg) {
    el.classList.remove('visible');
    return;
  }
  el.innerHTML = `
    <span>${esc(toastMsg)}</span>
    ${toastUndo ? `<button id="btn-toast-undo" class="toast-undo-btn">${esc(toastUndo.label)}</button>` : ''}
  `;
  el.classList.add('visible');
  document.getElementById('btn-toast-undo')?.addEventListener('click', async () => {
    const action = toastUndo;
    toastMsg = '';
    toastUndo = null;
    renderToastInPlace();
    if (action) await action.run();
  });
}

function parseTagsInput(raw: string): string[] {
  return raw
    .split(/[,，\s#]+/)
    .map((t) => t.trim())
    .filter((t, idx, arr) => t.length > 0 && arr.indexOf(t) === idx);
}

function matchesFilter(idea: IdeaItem): boolean {
  if (filterMode === 'urgent' && !idea.is_urgent) return false;
  if (filterMode === 'expired' && !idea.is_expired) return false;
  if (filterMode.startsWith('tag:')) {
    const tag = filterMode.slice(4);
    if (!(idea.tags || []).includes(tag)) return false;
  }
  const q = searchQuery.trim().toLowerCase();
  if (q) {
    const hay = `${idea.title} ${idea.notes} ${(idea.tags || []).join(' ')} ${idea.priority}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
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
    P0: [15, 25],
    P1: [32, 43],
    P2: [58, 70],
    P3: [77, 87],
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
        x: Math.max(8, Math.min(92, baseX + (Math.random() - 0.5) * 8)),
        y: yMin + Math.random() * (yMax - yMin),
        vx: (Math.random() - 0.5) * 0.04,
        vy: (Math.random() - 0.5) * 0.03,
        facingLeft: false,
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

function spawnConfetti(xPct: number, yPct: number) {
  const canvas = document.getElementById('quadrant-canvas');
  if (!canvas) return;
  const colors = ['#c77368', '#83a08d', '#e2bd6b', '#7ea8be', '#9e8fb2'];
  for (let i = 0; i < 8; i++) {
    const bit = document.createElement('div');
    bit.className = 'confetti-bit';
    bit.style.left = `${xPct}%`;
    bit.style.top = `${yPct}%`;
    bit.style.background = colors[i % colors.length];
    const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.4;
    const dist = 28 + Math.random() * 26;
    bit.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    bit.style.setProperty('--dy', `${Math.sin(angle) * dist - 18}px`);
    canvas.appendChild(bit);
    window.setTimeout(() => bit.remove(), 600);
  }
}

function bumpScoreboard() {
  const sb = document.getElementById('btn-open-fossils');
  if (!sb) return;
  sb.classList.add('bump');
  window.setTimeout(() => sb.classList.remove('bump'), 220);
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
  const doneBtn = document.getElementById('btn-done') as HTMLButtonElement | null;
  if (doneBtn) doneBtn.disabled = busy;
}

function injectUpdateButtonInPlace() {
  const slot = document.getElementById('update-slot');
  if (!slot) return;
  if (updateInfo?.update_available) {
    slot.innerHTML = `
      <button id="btn-apply-update" class="pill-btn pill-warn" title="${esc(updateInfo.latest_message || 'GitHub 有新版本')}">
        ⬆️ 更新 (+${updateInfo.behind_count || 1})
      </button>
    `;
    document.getElementById('btn-apply-update')?.addEventListener('click', handleApplyUpdate);
  } else {
    slot.innerHTML = '';
  }
}

async function handleApplyUpdate() {
  showToast('正在從 GitHub 拉取最新版本...');
  const res = await callServer('app_apply_update');
  const ur = (res?.structuredContent as unknown as GardenPayload | undefined)?.update_result;
  if (ur?.ok) {
    showToast('✅ ' + (ur.message || '更新完成！'));
  } else if (ur?.error) {
    showToast('⚠️ ' + ur.error);
  }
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

function renderFilterBar(payload: GardenPayload): string {
  if (!payload.sheet_ready || payload.ideas.length === 0) return '';
  const tagCounts = new Map<string, number>();
  for (const idea of payload.ideas) {
    for (const tag of idea.tags || []) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }
  const topTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);

  return `
    <div class="filter-bar">
      <div class="filter-chips">
        <button class="chip-btn ${filterMode === 'all' ? 'active' : ''}" data-filter="all">全部 (${payload.ideas.length})</button>
        <button class="chip-btn ${filterMode === 'urgent' ? 'active' : ''}" data-filter="urgent">🔥 緊急 (${payload.stats.urgent_count})</button>
        ${
          payload.stats.expired_count > 0
            ? `<button class="chip-btn ${filterMode === 'expired' ? 'active' : ''}" data-filter="expired">☄️ 已過期 (${payload.stats.expired_count})</button>`
            : ''
        }
        ${topTags
          .map(
            (t) => `
              <button class="chip-btn ${filterMode === `tag:${t}` ? 'active' : ''}" data-filter="tag:${esc(t)}">#${esc(t)}</button>
            `,
          )
          .join('')}
      </div>
      <input id="search-input" class="search-input" type="search" value="${esc(searchQuery)}" placeholder="🔍 搜尋靈感或 #標籤..." />
    </div>
  `;
}

function renderOnboardingGate(payload: GardenPayload): string {
  const { auth } = payload;
  const fallbackSecretPath = (auth.token_path ?? '~/.gemini/antigravity/plugin_data/dino-garden/token.json').replace(
    /token\.json$/,
    'client_secret.json',
  );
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
                <code class="path-box">${esc(fallbackSecretPath)}</code>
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
        <div class="scenery-layer">${renderDioramaScenery(payload.stats.expired_count)}</div>
        <div class="drag-guides">
          <div class="guide-line" style="top:25%"></div>
          <span class="guide-label" style="top:13%">P0</span>
          <span class="guide-label" style="top:37%">P1</span>
          <div class="guide-line" style="top:75%"></div>
          <span class="guide-label" style="top:63%">P2</span>
          <span class="guide-label" style="top:87%">P3</span>
        </div>
        <div id="drag-preview-pill" class="drag-preview-pill"></div>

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
                <div class="quad-zone quad-${q}" data-quad="${q}" style="background:${cfg.bg}">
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

        ${
          payload.ideas.length === 0
            ? `
              <button id="btn-empty-egg" class="empty-egg-btn" title="點擊孵化第一隻恐龍">
                <div class="egg-wobble">${renderDinoEggSvg(54)}</div>
                <span class="egg-caption">花園空空的，點這顆恐龍蛋孵化第一個靈感！</span>
              </button>
            `
            : ''
        }

        <div id="creature-layer" class="creature-layer">
          ${payload.ideas
            .map((idea) => {
              const p = phys.get(idea.id) || { x: 50, y: 50, facingLeft: false };
              const sel = idea.id === selectedId;
              const dimmed = !matchesFilter(idea);
              const size = compact ? 38 : undefined;
              return `
                <div class="creature-node ${sel ? 'is-selected' : ''} ${dimmed ? 'is-dimmed' : ''} ${idea.is_expired ? 'is-expired' : ''}"
                     data-id="${esc(idea.id)}"
                     style="left:${p.x}%;top:${p.y}%">
                  <div class="sprite-wrap ${p.facingLeft ? 'facing-left' : ''}">
                    ${sel ? '<div class="sel-ring"></div>' : ''}
                    ${idea.is_expired ? '<span class="expired-badge">☄️</span>' : ''}
                    ${renderDinoSvg(idea.priority, idea.outfit, idea.is_urgent, size)}
                  </div>
                  <div class="creature-label ${sel ? 'is-selected' : ''} ${idea.is_expired ? 'is-expired' : ''}">${esc(idea.title)}</div>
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
                        const dimmed = !matchesFilter(idea);
                        return `
                          <div class="lane-row ${sel ? 'is-selected' : ''} ${dimmed ? 'is-dimmed' : ''}">
                            <button class="lane-item-btn" data-select="${esc(idea.id)}">
                              <div class="lane-avatar">${renderDinoSvg(idea.priority, idea.outfit, idea.is_urgent, 34)}</div>
                              <div class="lane-meta">
                                <div class="lane-title">${esc(idea.title)}</div>
                                <div class="lane-sub">${idea.priority} · ${formatDaysLeft(idea)}</div>
                              </div>
                            </button>
                            <div class="lane-quick">
                              <button class="quick-mini" data-quick-ext="${esc(idea.id)}" title="延期 +7 天">+7d</button>
                              <button class="quick-mini ok" data-quick-done="${esc(idea.id)}" title="標記 Done">✓</button>
                            </div>
                          </div>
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
          花園裡還沒有靈感恐龍，點右上角「+ 新靈感」（或按鍵盤 <code>N</code>）即可孵化第一隻恐龍！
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
          <button id="btn-toggle-edit" class="mini-btn" title="編輯文字 (E)">${editingText ? '取消' : '✏️ 編輯'}</button>
          <span class="insp-badge">${esc(idea.id)} · ${idea.priority}</span>
        </div>
      </div>

      ${
        editingText
          ? `
            <form id="edit-idea-form" class="edit-form">
              <input id="edit-title" class="text-input" value="${esc(idea.title)}" placeholder="靈感標題" required />
              <textarea id="edit-notes" class="text-input" rows="2" placeholder="補充說明...">${esc(idea.notes)}</textarea>
              <input id="edit-tags" class="text-input" value="${esc((idea.tags || []).join(', '))}" placeholder="標籤（逗號分隔，如 side-project, ui）" />
              <div class="edit-actions">
                <button type="submit" class="btn-primary sm">儲存變更</button>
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
            ${
              idea.tags && idea.tags.length > 0
                ? `<div class="tag-row">${idea.tags.map((t) => `<span class="tag-pill">#${esc(t)}</span>`).join('')}</div>`
                : ''
            }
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

      <div class="insp-section">
        <div class="section-label">快速延期 / 降級</div>
        <div class="snooze-row">
          <button class="btn-outline" data-extend="3">⏳ +3d</button>
          <button class="btn-outline" data-extend="7">⏳ +7d</button>
          <button class="btn-outline" data-extend="30">⏳ +30d</button>
          <button id="btn-demote" class="btn-outline" ${idea.priority === 'P3' ? 'disabled' : ''} title="降低一級 Priority">⬇️</button>
        </div>
      </div>

      <button id="btn-done" class="btn-done" ${busy ? 'disabled' : ''}>
        ✨ 完成 / 關掉它（同步 Google Sheets → done）
      </button>

      <div class="shortcut-hint">快捷鍵：N 新增 · E 編輯 · ←→ 切換恐龍 · Esc 關閉</div>
    </div>
  `;
}

function renderAddModal(payload: GardenPayload): string {
  if (!showAddModal) return '';
  return `
    <div id="modal-backdrop" class="modal-backdrop" data-close-modal="add">
      <div class="modal-card">
        <div class="modal-head">
          <h3>🦖 孵化新的靈感恐龍</h3>
          <button id="btn-close-modal" class="icon-btn">✕</button>
        </div>
        <form id="add-idea-form" class="modal-form">
          <label class="field">
            <span>靈感標題 *</span>
            <input id="new-title" class="text-input" placeholder="例如：做一個像素風恐龍番茄鐘" required />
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
          <div class="field-row">
            <label class="field">
              <span>恐龍穿搭</span>
              <select id="new-outfit" class="text-input">
                ${OUTFITS.map((o) => `<option value="${o.key}">${o.emoji} ${o.label}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span>標籤 (選填)</span>
              <input id="new-tags" class="text-input" placeholder="side-project, ui" />
            </label>
          </div>
          <div class="modal-actions">
            <button type="button" id="btn-cancel-modal" class="btn-outline">取消</button>
            <button type="submit" class="btn-primary">放進花園</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderFossilModal(payload: GardenPayload): string {
  if (!showFossilModal) return '';
  const doneList = payload.done_ideas || [];
  return `
    <div id="fossil-backdrop" class="modal-backdrop" data-close-modal="fossil">
      <div class="modal-card">
        <div class="modal-head">
          <h3>🦴 恐龍化石博物館（已完成 ${payload.stats.total_done} 筆）</h3>
          <button id="btn-close-fossil" class="icon-btn">✕</button>
        </div>
        ${
          doneList.length === 0
            ? '<div class="empty-text" style="padding:18px 0;text-align:center;">目前還沒有恐龍化石，完成第一個靈感就會展示在這裡！</div>'
            : `<div class="fossil-list">${doneList
                .map((item) => {
                  const dateStr = (item.done_at || item.updated_at || '').slice(0, 10);
                  return `
                    <div class="fossil-item">
                      ${renderFossilSvg(36)}
                      <div class="fossil-meta">
                        <div class="fossil-title">${esc(item.title)}</div>
                        <div class="fossil-sub">${item.priority} · 完成於 ${esc(dateStr || '—')}</div>
                      </div>
                      <button class="mini-btn" data-reopen="${esc(item.id)}" title="復活回花園並給 +7 天">🥚 復活</button>
                    </div>
                  `;
                })
                .join('')}</div>`
        }
      </div>
    </div>
  `;
}

function renderTriageModal(payload: GardenPayload): string {
  if (!showTriageModal) return '';
  const expired = payload.ideas.filter((i) => i.is_expired && !triageSkippedIds.has(i.id));
  const current = expired[0];
  return `
    <div id="triage-backdrop" class="modal-backdrop" data-close-modal="triage">
      <div class="modal-card">
        <div class="modal-head">
          <h3>☄️ 過期靈感清理儀式（剩 ${expired.length} 隻）</h3>
          <button id="btn-close-triage" class="icon-btn">✕</button>
        </div>
        ${
          !current
            ? `
              <div class="triage-hero">
                <div style="font-size:28px;">🌿</div>
                <strong>所有過期恐龍都已處理完畢！</strong>
                <button id="btn-finish-triage" class="btn-primary sm">回到花園</button>
              </div>
            `
            : `
              <div class="triage-hero">
                ${renderDinoSvg(current.priority, current.outfit, true, 64)}
                <strong>${esc(current.title)}</strong>
                <div class="muted" style="font-size:12px;">${current.notes ? esc(current.notes) : '（無備註）'}</div>
                <div class="expiry-val urgent">${current.priority} · ${formatDaysLeft(current)}</div>
              </div>
              <div class="triage-actions">
                <button id="btn-triage-ext" class="btn-outline" data-tid="${esc(current.id)}">⏳ 延期 +7 天復活</button>
                <button id="btn-triage-demote" class="btn-outline" data-tid="${esc(current.id)}">⬇️ 降級並 +14 天</button>
                <button id="btn-triage-done" class="btn-done" data-tid="${esc(current.id)}">🦴 送進化石館 (Done)</button>
                <button id="btn-triage-skip" class="btn-outline" data-tid="${esc(current.id)}">略過這隻 →</button>
              </div>
            `
        }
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
          <button id="btn-open-fossils" class="scoreboard-btn" title="點擊開啟恐龍化石博物館（已完成歷史）">
            <span class="muted">HI</span>
            <strong>${hiScore}</strong>
            <span class="sep">|</span>
            <span class="ok-txt">🦴 DONE ${doneStr}</span>
          </button>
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
            state.sheet_ready && state.stats.expired_count > 0
              ? `<button id="btn-open-triage" class="pill-btn pill-danger" title="快速批次整理過期靈感">
                   ☄️ 清理過期 (${state.stats.expired_count})
                 </button>`
              : ''
          }
          <span id="update-slot"></span>
          ${renderSheetButton(state)}
          <button id="btn-open-add" class="btn-primary sm" ${state.sheet_ready ? '' : 'disabled title="請先連結 Google Sheets"'}>+ 新靈感</button>
        </div>
      </header>

      ${renderFilterBar(state)}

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

      <div id="toast-pill" class="toast-pill"></div>
      ${renderAddModal(state)}
      ${renderFossilModal(state)}
      ${renderTriageModal(state)}
    </div>
  `;

  injectUpdateButtonInPlace();
  renderToastInPlace();
  wireEvents();

  // Focus active form input cleanly
  if (showAddModal) {
    (document.getElementById('new-title') as HTMLInputElement | null)?.focus();
  } else if (editingText) {
    (document.getElementById('edit-title') as HTMLInputElement | null)?.focus();
  }
}

async function completeWithUndo(idea: IdeaItem) {
  if (busy) return;
  const targetId = idea.id;
  const pos = phys.get(targetId);
  if (pos) spawnConfetti(pos.x, pos.y);
  const node = document.querySelector<HTMLElement>(`.creature-node[data-id="${targetId}"]`);
  if (node) node.classList.add('pop-done');

  window.setTimeout(async () => {
    await callServer('app_complete_idea', { idea_id: targetId });
    bumpScoreboard();
    showToast(`✨ 已完成「${idea.title}」`, {
      label: '↩️ 復原',
      run: async () => {
        await callServer('app_reopen_idea', { idea_id: targetId });
        showToast(`🥚 已將「${idea.title}」救回花園！`);
      },
    });
  }, 340);
}

function wireEvents() {
  if (!state) return;

  document.querySelectorAll<HTMLButtonElement>('[data-nmode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      narrowMode = btn.dataset.nmode as 'lanes' | 'quadrant';
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterMode = btn.dataset.filter || 'all';
      render();
    });
  });

  const searchEl = document.getElementById('search-input') as HTMLInputElement | null;
  searchEl?.addEventListener('input', () => {
    searchQuery = searchEl.value;
    // Update dimming in-place so search input never loses focus!
    document.querySelectorAll<HTMLElement>('.creature-node').forEach((el) => {
      const idea = state?.ideas.find((i) => i.id === el.dataset.id);
      if (idea) el.classList.toggle('is-dimmed', !matchesFilter(idea));
    });
    document.querySelectorAll<HTMLElement>('.lane-row').forEach((row) => {
      const id = row.querySelector<HTMLElement>('[data-select]')?.dataset.select;
      const idea = state?.ideas.find((i) => i.id === id);
      if (idea) row.classList.toggle('is-dimmed', !matchesFilter(idea));
    });
  });

  document.getElementById('btn-open-fossils')?.addEventListener('click', () => {
    showFossilModal = true;
    render();
  });
  document.getElementById('btn-close-fossil')?.addEventListener('click', () => {
    showFossilModal = false;
    render();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-reopen]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.reopen!;
      showFossilModal = false;
      await callServer('app_reopen_idea', { idea_id: id, extend_days: 7 });
      showToast('🥚 恐龍已復活回到花園（+7 天）！');
    });
  });

  document.getElementById('btn-open-triage')?.addEventListener('click', () => {
    triageSkippedIds.clear();
    showTriageModal = true;
    render();
  });
  document.getElementById('btn-close-triage')?.addEventListener('click', () => {
    showTriageModal = false;
    render();
  });
  document.getElementById('btn-finish-triage')?.addEventListener('click', () => {
    showTriageModal = false;
    render();
  });
  document.getElementById('btn-triage-ext')?.addEventListener('click', async (e) => {
    const id = (e.currentTarget as HTMLElement).dataset.tid!;
    await callServer('app_update_idea', { idea_id: id, extend_days: 7 });
    showToast('⏳ 已延期 +7 天復活！');
  });
  document.getElementById('btn-triage-demote')?.addEventListener('click', async (e) => {
    const id = (e.currentTarget as HTMLElement).dataset.tid!;
    const idea = state?.ideas.find((i) => i.id === id);
    const order: PriorityKey[] = ['P0', 'P1', 'P2', 'P3'];
    const idx = idea ? order.indexOf(idea.priority) : 2;
    const nextP = order[Math.min(3, idx + 1)];
    await callServer('app_update_idea', { idea_id: id, priority: nextP, extend_days: 14 });
    showToast(`⬇️ 已降級為 ${nextP} 並延期 +14 天`);
  });
  document.getElementById('btn-triage-done')?.addEventListener('click', async (e) => {
    const id = (e.currentTarget as HTMLElement).dataset.tid!;
    await callServer('app_complete_idea', { idea_id: id });
    bumpScoreboard();
    showToast('🦴 已送進化石博物館！');
  });
  document.getElementById('btn-triage-skip')?.addEventListener('click', (e) => {
    const id = (e.currentTarget as HTMLElement).dataset.tid!;
    triageSkippedIds.add(id);
    render();
  });

  // Close modals on backdrop click
  document.querySelectorAll<HTMLElement>('[data-close-modal]').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target !== backdrop) return;
      const which = backdrop.dataset.closeModal;
      if (which === 'add') showAddModal = false;
      if (which === 'fossil') showFossilModal = false;
      if (which === 'triage') showTriageModal = false;
      render();
    });
  });

  document.getElementById('btn-open-sheet')?.addEventListener('click', async () => {
    const url = state?.sheet?.spreadsheet_url;
    if (url) await app.openLink({ url });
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

  const openAdd = () => {
    if (!state?.sheet_ready) return;
    showAddModal = true;
    render();
  };
  document.getElementById('btn-open-add')?.addEventListener('click', openAdd);
  document.getElementById('btn-empty-egg')?.addEventListener('click', openAdd);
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
    const tags = parseTagsInput((document.getElementById('new-tags') as HTMLInputElement).value || '');
    if (!title) return;
    showAddModal = false;
    await callServer('app_create_idea', {
      title,
      notes,
      priority,
      ttl_days: ttlDays,
      outfit,
      tags,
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

  document.querySelectorAll<HTMLButtonElement>('[data-quick-ext]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.quickExt!;
      await callServer('app_update_idea', { idea_id: id, extend_days: 7 });
      showToast('⏳ 已延期 +7 天');
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-quick-done]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.quickDone!;
      const idea = state?.ideas.find((i) => i.id === id);
      if (idea) await completeWithUndo(idea);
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
    const tags = parseTagsInput((document.getElementById('edit-tags') as HTMLInputElement).value || '');
    editingText = false;
    await callServer('app_update_idea', { idea_id: selectedId, title, notes, tags });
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

  document.querySelectorAll<HTMLButtonElement>('[data-extend]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!selectedId) return;
      const days = Number(btn.dataset.extend || 7);
      await callServer('app_update_idea', { idea_id: selectedId, extend_days: days });
      showToast(`⏳ 已延期 +${days} 天，恐龍轉身走回安全區！`);
    });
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
    const idea = state.ideas.find((i) => i.id === selectedId);
    if (idea) await completeWithUndo(idea);
  });

  // Drag & Drop handlers with live quadrant highlight, preview pill, pointercancel & Undo
  document.querySelectorAll<HTMLElement>('.creature-node').forEach((el) => {
    const id = el.dataset.id!;
    let sx = 0;
    let sy = 0;
    let moved = false;

    const clearDragVisuals = () => {
      const p = phys.get(id);
      if (p) p.dragging = false;
      el.classList.remove('dragging');
      document.getElementById('quadrant-canvas')?.classList.remove('is-dragging');
      document.querySelectorAll('.quad-zone.drop-target').forEach((z) => z.classList.remove('drop-target'));
      document.getElementById('drag-preview-pill')?.classList.remove('visible');
    };

    const computeDropTarget = (xPct: number, yPct: number) => {
      let prio: PriorityKey = 'P2';
      if (yPct < 25) prio = 'P0';
      else if (yPct < 50) prio = 'P1';
      else if (yPct < 75) prio = 'P2';
      else prio = 'P3';
      const urgent = xPct >= 50;
      const quad =
        prio === 'P0' || prio === 'P1'
          ? urgent
            ? 'Q1'
            : 'Q2'
          : urgent
            ? 'Q3'
            : 'Q4';
      return { prio, urgent, quad };
    };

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
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 4) {
        moved = true;
        canvas.classList.add('is-dragging');
      }
      const rect = canvas.getBoundingClientRect();
      p.x = Math.max(7, Math.min(93, ((e.clientX - rect.left) / rect.width) * 100));
      p.y = Math.max(11, Math.min(89, ((e.clientY - rect.top) / rect.height) * 100));
      el.style.left = `${p.x}%`;
      el.style.top = `${p.y}%`;

      if (moved) {
        const idea = state?.ideas.find((i) => i.id === id);
        const { prio, urgent, quad } = computeDropTarget(p.x, p.y);
        document.querySelectorAll<HTMLElement>('.quad-zone').forEach((z) => {
          z.classList.toggle('drop-target', z.dataset.quad === quad);
        });
        const pill = document.getElementById('drag-preview-pill');
        if (pill && idea) {
          const crossed = urgent !== idea.is_urgent;
          const timeText = crossed
            ? urgent
              ? '緊急 (2天)'
              : '安全區 (10天)'
            : '維持原期限';
          pill.textContent = `釋放 → ${prio} · ${timeText}`;
          pill.style.left = `${p.x}%`;
          pill.style.top = `${p.y}%`;
          pill.classList.add('visible');
        }
      }
    });

    el.addEventListener('pointercancel', () => {
      clearDragVisuals();
    });

    el.addEventListener('pointerup', async () => {
      const p = phys.get(id);
      if (!p || !p.dragging) return;
      const dropX = p.x;
      const dropY = p.y;
      clearDragVisuals();

      const prevSelected = selectedId;
      selectedId = id;
      editingText = false;

      if (moved && state) {
        const idea = state.ideas.find((i) => i.id === id);
        if (idea) {
          const { prio: newP, urgent: nowUrgent } = computeDropTarget(dropX, dropY);
          const oldP = idea.priority;
          const oldExpiresAt = idea.expires_at;
          const oldUrgent = idea.is_urgent;

          if (newP === oldP && nowUrgent === oldUrgent) {
            if (prevSelected !== selectedId) render();
            return;
          }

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
          showToast(
            `已移動至 ${newP}${nowUrgent !== oldUrgent ? (nowUrgent ? '（緊急 2 天）' : '（安全區 10 天）') : ''}`,
            {
              label: '↩️ 復原',
              run: async () => {
                await callServer('app_update_idea', {
                  idea_id: id,
                  priority: oldP,
                  expires_at: oldExpiresAt,
                });
                showToast('已復原先前位置與期限');
              },
            },
          );
          return;
        }
      }

      if (prevSelected !== selectedId) {
        render();
      }
    });
  });
}

// Grounded 2-frame leg stride + pairwise collision avoidance + facing direction flip!
function tick(ts: number) {
  if (state) {
    if (ts - lastSwap > 95) {
      lastSwap = ts;
      frameTick += 1;
      document.querySelectorAll<HTMLElement>('.sprite-wrap').forEach((wrap) => {
        const node = wrap.closest<HTMLElement>('.creature-node');
        if (!node) {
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
      const activeIdeas = state.ideas;
      // Compute gentle pairwise separation so crowded dinos spread cleanly
      for (let i = 0; i < activeIdeas.length; i++) {
        const a = phys.get(activeIdeas[i].id);
        if (!a || a.dragging) continue;
        for (let j = i + 1; j < activeIdeas.length; j++) {
          const b = phys.get(activeIdeas[j].id);
          if (!b || b.dragging) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const minDx = 11.5;
          const minDy = 10.5;
          if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
            const pushX = (dx === 0 ? (Math.random() - 0.5) : Math.sign(dx)) * 0.018;
            const pushY = (dy === 0 ? (Math.random() - 0.5) : Math.sign(dy)) * 0.014;
            a.vx += pushX;
            a.vy += pushY;
            b.vx -= pushX;
            b.vy -= pushY;
          }
        }
      }

      document.querySelectorAll<HTMLElement>('.creature-node').forEach((el) => {
        const id = el.dataset.id!;
        const idea = state?.ideas.find((i) => i.id === id);
        const p = phys.get(id);
        if (!idea || !p || p.dragging) return;

        const { baseX, yMin, yMax } = targetRange(idea);
        const speed = idea.is_urgent ? 0.042 : 0.022;

        p.vx += (Math.random() - 0.5) * 0.006;
        p.vy += (Math.random() - 0.5) * 0.005;
        p.vx += (baseX - p.x) * 0.0024;
        p.vy += ((yMin + yMax) / 2 - p.y) * 0.0026;

        p.vx = Math.max(-speed, Math.min(speed, p.vx * 0.95));
        p.vy = Math.max(-speed, Math.min(speed, p.vy * 0.95));

        p.x = Math.max(7, Math.min(93, p.x + p.vx));
        p.y = Math.max(yMin - 3, Math.min(yMax + 3, p.y + p.vy));

        // Flip facing direction smoothly based on horizontal velocity
        if (p.vx < -0.008) p.facingLeft = true;
        else if (p.vx > 0.008) p.facingLeft = false;

        el.style.left = `${p.x}%`;
        el.style.top = `${p.y}%`;
        const wrap = el.querySelector('.sprite-wrap');
        if (wrap) wrap.classList.toggle('facing-left', p.facingLeft);
      });
    }
  }
  requestAnimationFrame(tick);
}

// Global keyboard shortcuts (N, E, Esc, Arrow keys)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (showAddModal || showFossilModal || showTriageModal || editingText) {
      showAddModal = false;
      showFossilModal = false;
      showTriageModal = false;
      editingText = false;
      render();
    }
    return;
  }

  const tag = (document.activeElement?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if (!state?.sheet_ready) return;

  if (e.key === 'n' || e.key === 'N') {
    e.preventDefault();
    showAddModal = true;
    render();
  } else if ((e.key === 'e' || e.key === 'E') && selectedId) {
    e.preventDefault();
    editingText = !editingText;
    render();
  } else if (
    (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') &&
    state.ideas.length > 0
  ) {
    e.preventDefault();
    const ids = state.ideas.map((i) => i.id);
    const curIdx = selectedId ? ids.indexOf(selectedId) : -1;
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const nextIdx = (curIdx + step + ids.length) % ids.length;
    selectedId = ids[nextIdx];
    editingText = false;
    render();
  }
});

// Debounced resize that only re-renders when crossing narrow breakpoint (never wipes typing!)
window.addEventListener('resize', () => {
  if (resizeTimer) window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    const nowNarrow = isNarrow();
    if (nowNarrow !== lastNarrowState) {
      lastNarrowState = nowNarrow;
      if (state && !showAddModal && !editingText) {
        render();
      }
    }
  }, 150);
});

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

await app.connect();
const ctx = app.getHostContext();
applyTheme(ctx?.theme, ctx?.styles?.variables as Record<string, string> | undefined);

if (!state) {
  await callServer('app_get_state');
}
render();
requestAnimationFrame(tick);

// Non-blocking background check for GitHub updates (updates slot in-place without clobbering forms!)
void app
  .callServerTool({ name: 'app_check_update', arguments: {} })
  .then((res) => {
    if (res.structuredContent) {
      const p = res.structuredContent as unknown as GardenPayload;
      if (p.update_info) {
        updateInfo = p.update_info;
        injectUpdateButtonInPlace();
      }
    }
  })
  .catch(() => {});
