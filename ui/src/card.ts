import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import {
  OUTFITS,
  renderDinoSvg,
  type OutfitKey,
  type PriorityKey,
} from './sprites';

interface DraftItem {
  title: string;
  notes: string;
  priority: PriorityKey;
  ttl_days: number;
  outfit: OutfitKey;
  tags: string[];
  url?: string;
  source_conversation_id?: string;
  source_conversation_title?: string;
  checked: boolean;
}

interface CardPayload {
  version: string;
  source_mode: 'context' | 'story';
  sheet_ready: boolean;
  sheet: {
    spreadsheet_id: string;
    spreadsheet_url: string;
  };
  auth: {
    has_client_credentials: boolean;
    authorized: boolean;
    token_path?: string;
  };
  drafts: DraftItem[];
  created_ideas?: Array<{
    id: string;
    title: string;
    priority: PriorityKey;
    outfit: OutfitKey;
    quadrant: string;
    days_left: number;
  }>;
  auth_result?: { ok?: boolean; error?: string };
}

const app = new App({ name: 'DinoGarden Card', version: '0.4.0' }, {});

let payload: CardPayload | null = null;
let drafts: DraftItem[] = [];
let status: 'editing' | 'saving' | 'saved' | 'cancelled' = 'editing';
let errorMsg = '';
let createdList: NonNullable<CardPayload['created_ideas']> = [];

const root = document.getElementById('root')!;

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseTags(raw: string): string[] {
  return raw
    .split(/[,，\s#]+/)
    .map((t) => t.trim())
    .filter((t, i, arr) => t.length > 0 && arr.indexOf(t) === i);
}

function randomNextOutfit(current: OutfitKey): OutfitKey {
  const candidates = OUTFITS.map((o) => o.key).filter((k) => k !== current);
  return candidates[Math.floor(Math.random() * candidates.length)] || 'wizard';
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

function renderSingleForm(item: DraftItem): string {
  return `
    <div class="single-grid">
      <div class="dino-preview-col">
        <div class="dino-box">
          ${renderDinoSvg(item.priority, item.outfit, item.ttl_days <= 3, 62)}
        </div>
        <button type="button" class="mini-reroll" data-reroll="0" title="更換外觀">🎲</button>
      </div>

      <div class="fields-col">
        <input class="field-input title-in" data-field="title" data-idx="0" value="${esc(item.title)}" placeholder="靈感標題..." />
        <textarea class="field-input notes-in" rows="2" data-field="notes" data-idx="0" placeholder="補充說明或背景...">${esc(item.notes)}</textarea>

        <div class="inline-row">
          <div class="seg-pills">
            ${(['P0', 'P1', 'P2', 'P3'] as const)
              .map(
                (p) =>
                  `<button type="button" class="pill-opt ${item.priority === p ? 'active' : ''}" data-set-prio="${p}" data-idx="0">${p}</button>`,
              )
              .join('')}
          </div>

          <div class="ttl-group">
            ${[3, 7, 14, 30]
              .map(
                (d) =>
                  `<button type="button" class="pill-opt ${Number(item.ttl_days) === d ? 'active' : ''}" data-set-ttl="${d}" data-idx="0">${d}天</button>`,
              )
              .join('')}
            <input type="number" min="1" max="365" class="ttl-num" data-field="ttl_days" data-idx="0" value="${esc(item.ttl_days)}" title="自訂天數" />
          </div>
        </div>

        <div class="multi-sub-row">
          <input class="field-input tags-in" data-field="tags" data-idx="0" value="${esc((item.tags || []).join(', '))}" placeholder="#標籤（逗號分隔，選填）" />
          <input class="field-input" data-field="url" data-idx="0" value="${esc(item.url || '')}" placeholder="https:// 參考連結（選填）" />
        </div>
      </div>
    </div>
  `;
}

function renderMultiList(): string {
  return `
    <div class="multi-list">
      ${drafts
        .map(
          (item, idx) => `
          <div class="multi-item ${item.checked ? '' : 'unchecked'}">
            <label class="chk-wrap">
              <input type="checkbox" data-toggle-chk="${idx}" ${item.checked ? 'checked' : ''} />
            </label>
            <button type="button" class="mini-avatar-btn" data-reroll="${idx}" title="點擊隨機換恐龍穿搭">
              ${renderDinoSvg(item.priority, item.outfit, item.ttl_days <= 3, 40)}
            </button>
            <div class="multi-fields">
              <div class="multi-top-row">
                <input class="field-input sm title-in" data-field="title" data-idx="${idx}" value="${esc(item.title)}" placeholder="靈感標題" />
                <div class="seg-pills compact">
                  ${(['P0', 'P1', 'P2', 'P3'] as const)
                    .map(
                      (p) =>
                        `<button type="button" class="pill-opt ${item.priority === p ? 'active' : ''}" data-set-prio="${p}" data-idx="${idx}">${p}</button>`,
                    )
                    .join('')}
                </div>
                <select class="ttl-select" data-field="ttl_days" data-idx="${idx}">
                  ${[3, 7, 14, 30]
                    .map(
                      (d) =>
                        `<option value="${d}" ${Number(item.ttl_days) === d ? 'selected' : ''}>${d}天</option>`,
                    )
                    .join('')}
                  ${![3, 7, 14, 30].includes(Number(item.ttl_days))
                    ? `<option value="${esc(item.ttl_days)}" selected>${esc(item.ttl_days)}天</option>`
                    : ''}
                </select>
              </div>
              <div class="multi-sub-row">
                <input class="field-input sm" data-field="notes" data-idx="${idx}" value="${esc(item.notes)}" placeholder="備註..." />
                <input class="field-input sm tags-sm" data-field="tags" data-idx="${idx}" value="${esc((item.tags || []).join(', '))}" placeholder="#標籤" />
              </div>
            </div>
          </div>
        `,
        )
        .join('')}
    </div>
  `;
}

function render() {
  if (!payload) {
    root.innerHTML = `<div class="card-shell"><div class="loading">🦖 正在準備靈感預覽卡片...</div></div>`;
    return;
  }

  if (status === 'cancelled') {
    root.innerHTML = `
      <div class="card-shell done-shell">
        <span class="muted">已取消</span>
      </div>
    `;
    return;
  }

  if (status === 'saved') {
    const sheetUrl = payload.sheet?.spreadsheet_url;
    root.innerHTML = `
      <div class="card-shell saved-shell">
        <div class="saved-head">
          <span class="saved-title">已新增 ${createdList.length} 筆至 DinoGarden</span>
          ${sheetUrl ? `<button type="button" id="btn-card-sheet" class="link-btn">開啟試算表</button>` : ''}
        </div>
        <div class="saved-items">
          ${createdList
            .map(
              (c) => `
              <div class="saved-chip">
                ${renderDinoSvg(c.priority, c.outfit, c.days_left <= 3, 30)}
                <span class="chip-prio">${c.priority}</span>
                <span class="chip-title">${esc(c.title)}</span>
                <span class="chip-days">${c.days_left} 天</span>
              </div>
            `,
            )
            .join('')}
        </div>
      </div>
    `;
    document.getElementById('btn-card-sheet')?.addEventListener('click', async () => {
      if (sheetUrl) await app.openLink({ url: sheetUrl });
    });
    return;
  }

  const checkedCount = drafts.filter((d) => d.checked && d.title.trim().length > 0).length;
  const isMulti = drafts.length > 1;
  const headerText = isMulti ? `新增至 DinoGarden（${drafts.length}）` : '新增至 DinoGarden';

  root.innerHTML = `
    <div class="card-shell">
      <div class="card-head">
        <div class="card-title">${headerText}</div>
      </div>

      ${
        !payload.sheet_ready
          ? `
            <div class="auth-banner">
              <span>請先連結 Google Sheets</span>
              <button type="button" id="btn-card-auth" class="btn-primary sm">連結 Google Sheets</button>
            </div>
          `
          : ''
      }

      ${errorMsg ? `<div class="err-banner">${esc(errorMsg)}</div>` : ''}

      ${
        drafts.length === 0
          ? `<div class="empty-msg">沒有可新增的項目</div>`
          : isMulti
            ? renderMultiList()
            : renderSingleForm(drafts[0])
      }

      <div class="card-footer">
        <button type="button" id="btn-cancel" class="btn-cancel" ${status === 'saving' ? 'disabled' : ''}>取消</button>
        <button type="button" id="btn-confirm" class="btn-confirm" ${
          status === 'saving' || checkedCount === 0 || !payload.sheet_ready ? 'disabled' : ''
        }>
          ${
            status === 'saving'
              ? '儲存中...'
              : isMulti
                ? `新增 (${checkedCount})`
                : '新增'
          }
        </button>
      </div>
    </div>
  `;

  wireCardEvents();
}

function wireCardEvents() {
  document.getElementById('btn-card-auth')?.addEventListener('click', async () => {
    errorMsg = '';
    try {
      const res = await app.callServerTool({ name: 'app_start_google_auth', arguments: {} });
      if (res.structuredContent && payload) {
        const updated = res.structuredContent as unknown as CardPayload;
        payload.sheet_ready = updated.sheet_ready;
        payload.sheet = updated.sheet;
        payload.auth = updated.auth;
        if (updated.auth_result?.error) errorMsg = updated.auth_result.error;
      }
    } catch (e) {
      errorMsg = String(e);
    }
    render();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-reroll]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.reroll);
      if (drafts[idx]) {
        drafts[idx].outfit = randomNextOutfit(drafts[idx].outfit);
        render();
      }
    });
  });

  document.querySelectorAll<HTMLInputElement>('[data-toggle-chk]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const idx = Number(chk.dataset.toggleChk);
      if (drafts[idx]) {
        drafts[idx].checked = chk.checked;
        render();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-set-prio]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const p = btn.dataset.setPrio as PriorityKey;
      if (drafts[idx]) {
        drafts[idx].priority = p;
        render();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-set-ttl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const d = Number(btn.dataset.setTtl);
      if (drafts[idx]) {
        drafts[idx].ttl_days = d;
        render();
      }
    });
  });

  document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-field]').forEach((el) => {
    const syncField = () => {
      const idx = Number(el.dataset.idx);
      const field = el.dataset.field!;
      const item = drafts[idx];
      if (!item) return;
      if (field === 'title') item.title = el.value;
      else if (field === 'notes') item.notes = el.value;
      else if (field === 'tags') item.tags = parseTags(el.value);
      else if (field === 'url') item.url = el.value.trim();
      else if (field === 'ttl_days') item.ttl_days = Math.max(1, Number(el.value) || 14);

      // Update confirm button enabled state in-place without losing input focus
      const confirmBtn = document.getElementById('btn-confirm') as HTMLButtonElement | null;
      if (confirmBtn && payload) {
        const cnt = drafts.filter((d) => d.checked && d.title.trim().length > 0).length;
        confirmBtn.disabled = status === 'saving' || cnt === 0 || !payload.sheet_ready;
        if (drafts.length > 1) confirmBtn.textContent = `新增 (${cnt})`;
      }
    };
    el.addEventListener('input', syncField);
    el.addEventListener('change', syncField);
  });

  document.getElementById('btn-cancel')?.addEventListener('click', () => {
    status = 'cancelled';
    render();
  });

  document.getElementById('btn-confirm')?.addEventListener('click', async () => {
    const toCreate = drafts
      .filter((d) => d.checked && d.title.trim().length > 0)
      .map((d) => ({
        title: d.title.trim(),
        notes: d.notes.trim(),
        priority: d.priority,
        ttl_days: Math.max(1, Number(d.ttl_days) || 14),
        outfit: d.outfit,
        tags: d.tags,
        url: d.url || '',
        source_conversation_id: d.source_conversation_id || '',
        source_conversation_title: d.source_conversation_title || '',
      }));
    if (toCreate.length === 0) return;

    status = 'saving';
    errorMsg = '';
    render();

    try {
      const res = await app.callServerTool({
        name: 'app_create_ideas_batch',
        arguments: { items: toCreate },
      });
      const sc = res.structuredContent as unknown as CardPayload | undefined;
      if (sc?.created_ideas && sc.created_ideas.length > 0) {
        createdList = sc.created_ideas;
        if (payload && sc.sheet) payload.sheet = sc.sheet;
        status = 'saved';
      } else {
        status = 'editing';
        errorMsg = '寫入失敗，請確認 Google Sheets 已連結。';
      }
    } catch (err) {
      status = 'editing';
      errorMsg = '新增失敗：' + String(err);
    }
    render();
  });
}

app.ontoolinput = () => {
  if (!payload) render();
};

app.ontoolresult = (result) => {
  if (result.structuredContent) {
    payload = result.structuredContent as unknown as CardPayload;
    drafts = (payload.drafts || []).map((d) => ({ ...d, checked: d.checked !== false }));
    status = 'editing';
    render();
  }
};

app.onhostcontextchanged = (ctx) => {
  applyTheme(ctx.theme, ctx.styles?.variables as Record<string, string> | undefined);
};

await app.connect();
const ctx = app.getHostContext();
applyTheme(ctx?.theme, ctx?.styles?.variables as Record<string, string> | undefined);
render();
