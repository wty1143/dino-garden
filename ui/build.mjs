import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const result = await esbuild.build({
  entryPoints: ['src/app.ts'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  write: false,
});

const jsCode = result.outputFiles[0].text;

const html = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>DinoGarden</title>
  <style>
    :root {
      --bg: var(--color-background-primary, #f6f5f2);
      --card: var(--color-background-secondary, #ffffff);
      --surface: var(--color-background-tertiary, rgba(24, 24, 27, 0.04));
      --border: var(--color-border-primary, rgba(24, 24, 27, 0.12));
      --border-soft: var(--color-border-secondary, rgba(24, 24, 27, 0.08));
      --ink: var(--color-text-primary, #1f2328);
      --muted: var(--color-text-secondary, #64748b);
      --accent: var(--color-ring-primary, #5e7a67);
      --accent-fg: #ffffff;
      --ok: var(--color-text-success, #16a34a);
      --ok-fg: #ffffff;
      --warn: var(--color-text-warning, #c27803);
      --danger: var(--color-text-danger, #c75146);
      --q1-bg: rgba(198, 127, 114, 0.24);
      --q1-text: #9c473a;
      --q2-bg: rgba(138, 162, 146, 0.24);
      --q2-text: #466350;
      --q3-bg: rgba(209, 174, 125, 0.26);
      --q3-text: #85602d;
      --q4-bg: rgba(142, 164, 184, 0.24);
      --q4-text: #476075;
      --font: var(--font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang TC", "Noto Sans TC", sans-serif);
      --mono: ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace;
    }

    html[data-theme="dark"] {
      --bg: var(--color-background-primary, #121316);
      --card: var(--color-background-secondary, #1a1c20);
      --surface: var(--color-background-tertiary, rgba(255, 255, 255, 0.05));
      --border: var(--color-border-primary, rgba(255, 255, 255, 0.12));
      --border-soft: var(--color-border-secondary, rgba(255, 255, 255, 0.08));
      --ink: var(--color-text-primary, #f1f5f9);
      --muted: var(--color-text-secondary, #94a3b8);
      --accent: var(--color-ring-primary, #83a08d);
      --accent-fg: #0b1610;
      --ok: var(--color-text-success, #34d399);
      --ok-fg: #052e16;
      --warn: var(--color-text-warning, #fbbf24);
      --danger: var(--color-text-danger, #f28b82);
      --q1-bg: rgba(198, 127, 114, 0.24);
      --q1-text: #f0aba0;
      --q2-bg: rgba(138, 162, 146, 0.24);
      --q2-text: #b7d2bf;
      --q3-bg: rgba(209, 174, 125, 0.24);
      --q3-text: #ebd0a7;
      --q4-bg: rgba(142, 164, 184, 0.22);
      --q4-text: #b9d0e4;
    }

    * { box-sizing: border-box; user-select: none; }
    body {
      margin: 0;
      padding: 12px;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--font);
      font-size: 13px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
    }

    input, textarea, select { user-select: text; font-family: inherit; }

    .loading-box {
      padding: 40px 16px;
      text-align: center;
      color: var(--muted);
      font-size: 13px;
    }

    .app-shell {
      max-width: 1400px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 10px 14px;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .brand-title {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
    .busy-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: var(--accent);
      opacity: 0;
      transition: opacity 0.2s ease;
    }
    .scoreboard-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 9px;
      border-radius: 8px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      font-family: var(--mono);
      font-size: 12px;
      color: var(--ink);
      cursor: pointer;
      transition: border-color 0.16s ease, transform 0.16s ease;
    }
    .scoreboard-btn:hover { border-color: var(--accent); }
    .scoreboard-btn.bump { transform: scale(1.08); }
    .scoreboard-btn .sep { color: var(--border); }
    .scoreboard-btn .ok-txt { color: var(--ok); font-weight: 700; }
    .muted { color: var(--muted); }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .seg-group {
      display: inline-flex;
      padding: 2px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      border-radius: 9px;
      gap: 2px;
    }
    .seg-btn {
      border: none;
      background: transparent;
      color: var(--muted);
      padding: 5px 10px;
      border-radius: 7px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .seg-btn.active {
      background: var(--card);
      color: var(--ink);
      box-shadow: 0 1px 2px rgba(0,0,0,0.08);
    }

    .btn-group { display: inline-flex; align-items: center; gap: 4px; }

    .pill-btn {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      padding: 5px 10px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .pill-btn.pill-success { color: var(--ok); border-color: color-mix(in srgb, var(--ok) 40%, transparent); }
    .pill-btn.pill-warn { color: var(--warn); border-color: color-mix(in srgb, var(--warn) 45%, transparent); }
    .pill-btn.pill-danger { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 48%, transparent); }
    .pill-btn.pill-ice { color: var(--q4-text); border-color: color-mix(in srgb, var(--q4-text) 42%, transparent); }

    .icon-btn {
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--ink);
      width: 28px;
      height: 28px;
      border-radius: 8px;
      font-size: 12px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    @keyframes spin360 {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    .refresh-btn.is-spinning svg {
      animation: spin360 0.75s linear infinite;
    }

    .btn-primary {
      border: none;
      background: var(--accent);
      color: var(--accent-fg);
      padding: 8px 14px;
      border-radius: 9px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-primary.sm { padding: 6px 12px; }
    .btn-primary.lg { padding: 11px 18px; font-size: 13px; border-radius: 11px; }
    .btn-primary:hover:not(:disabled) { opacity: 0.92; }
    .btn-primary:disabled { opacity: 0.45; cursor: not-allowed; }

    /* Search & Filter Bar */
    .filter-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 10px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 11px;
    }
    .filter-chips {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
    }
    .chip-btn {
      border: 1px solid var(--border-soft);
      background: var(--surface);
      color: var(--muted);
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .chip-btn.active {
      background: var(--accent);
      color: var(--accent-fg);
      border-color: transparent;
    }
    .search-input {
      width: 170px;
      max-width: 100%;
      padding: 4px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--ink);
      font-size: 12px;
    }

    /* Onboarding Prerequisite Gate */
    .onboarding-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 28px 20px;
      max-width: 560px;
      margin: 12px auto;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
    }
    .onboard-scene {
      width: 240px;
      position: relative;
      padding-bottom: 12px;
      display: flex;
      justify-content: center;
    }
    .onboard-track { position: absolute; left: 0; right: 0; bottom: 0; height: 12px; }
    .onboard-title { margin: 0; font-size: 17px; font-weight: 700; }
    .onboard-desc { margin: 0; font-size: 13px; color: var(--muted); line-height: 1.6; max-width: 460px; }
    .onboard-hint { margin: 0; font-size: 12px; color: var(--muted); }
    .cred-box {
      width: 100%;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      border-radius: 12px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      text-align: left;
      font-size: 12px;
    }
    .cred-box p { margin: 0; color: var(--muted); }
    .cred-title { font-weight: 700; color: var(--warn); font-size: 13px; }

    .main-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 300px;
      gap: 12px;
      align-items: start;
    }
    .main-grid.is-narrow { grid-template-columns: minmax(0, 1fr); }
    @media (max-width: 860px) {
      .main-grid { grid-template-columns: minmax(0, 1fr); }
    }

    .garden-wrap { display: flex; flex-direction: column; gap: 6px; }
    .axis-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: var(--muted);
      padding: 0 4px;
      gap: 8px;
    }
    .axis-mid {
      color: var(--ink);
      font-weight: 600;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .quadrant-canvas {
      position: relative;
      height: clamp(560px, calc(100vh - 150px), 800px);
      border-radius: 16px;
      border: 1px solid var(--border);
      background: var(--card);
      overflow: hidden;
    }
    .quadrant-canvas.is-compact { height: clamp(440px, 58vh, 580px); }

    .scenery-layer {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 1;
    }
    .finish-danger-strip {
      position: absolute;
      top: 0;
      bottom: 0;
      right: 0;
      width: 68px;
      background: linear-gradient(90deg, transparent, rgba(199, 115, 104, 0.22));
    }
    .finish-checker-line {
      position: absolute;
      top: 0;
      bottom: 0;
      right: 0;
      width: 10px;
      opacity: 0.45;
      background-image: conic-gradient(
        rgba(243, 240, 232, 0.9) 90deg,
        rgba(44, 48, 53, 0.85) 90deg 180deg,
        rgba(243, 240, 232, 0.9) 180deg 270deg,
        rgba(44, 48, 53, 0.85) 270deg
      );
      background-size: 10px 10px;
      border-left: 1px solid rgba(199, 115, 104, 0.4);
    }
    .finish-flag {
      position: absolute;
      right: 8px;
      z-index: 2;
      opacity: 0.92;
      transform: scaleX(-1);
    }
    .finish-flag-mid { bottom: calc(50% - 2px); }
    .finish-flag-bot { bottom: 11px; }

    .sky-moon { position: absolute; top: 38px; right: 44%; opacity: 0.6; }
    .sky-meteor { position: absolute; top: 44px; right: 12%; font-size: 15px; opacity: 0.5; }
    .garden-flower { position: absolute; bottom: 13px; left: 16%; opacity: 0.78; }

    .scenery-cloud { position: absolute; color: var(--ink); opacity: 0.16; }
    .scenery-cloud-a { top: 42px; left: 12%; }
    .scenery-cloud-b { top: 56px; right: 16%; }

    .scenery-cactus { position: absolute; opacity: 0.74; }
    .cactus-mid-1 { bottom: calc(50% - 1px); left: 17%; }
    .cactus-mid-2 { bottom: calc(50% - 1px); left: 45%; }
    .cactus-mid-3 { bottom: calc(50% - 1px); right: 16%; }
    .cactus-bot-1 { bottom: 11px; left: 4%; }
    .cactus-bot-2 { bottom: 11px; left: 26%; }
    .cactus-bot-3 { bottom: 11px; left: 52%; }
    .cactus-bot-4 { bottom: 11px; right: 24%; }
    .cactus-bot-5 { bottom: 11px; right: 7%; }

    @keyframes scrollTrack {
      from { background-position: 0 0; }
      to { background-position: -72px 0; }
    }
    @keyframes scrollPebbles {
      from { background-position: 0 0; }
      to { background-position: -120px 0; }
    }

    .x-race-lane {
      position: absolute;
      top: 50%;
      left: 0;
      right: 0;
      height: 16px;
      transform: translateY(-50%);
      pointer-events: none;
    }
    .x-race-dashes {
      position: absolute;
      top: 7px;
      left: 0;
      right: 0;
      height: 2px;
      color: var(--ink);
      opacity: 0.25;
      background-image: repeating-linear-gradient(
        90deg,
        currentColor 0px, currentColor 10px,
        transparent 10px, transparent 22px,
        currentColor 22px, currentColor 26px,
        transparent 26px, transparent 36px
      );
      animation: scrollTrack 2.1s linear infinite;
    }
    .x-race-pebbles {
      position: absolute;
      top: 11px;
      left: 0;
      right: 0;
      height: 3px;
      color: var(--ink);
      opacity: 0.16;
      background-image: radial-gradient(circle, currentColor 1.2px, transparent 1.3px);
      background-size: 40px 3px;
      animation: scrollPebbles 3.2s linear infinite;
    }
    .x-race-flag {
      position: absolute;
      right: 8px;
      top: -8px;
      font-size: 14px;
      opacity: 0.65;
    }

    .diorama-track {
      position: absolute;
      bottom: 12px;
      left: 0;
      right: 0;
      height: 2px;
      color: var(--ink);
      opacity: 0.24;
      background-image: repeating-linear-gradient(
        90deg,
        currentColor 0px, currentColor 8px,
        transparent 8px, transparent 18px,
        currentColor 18px, currentColor 21px,
        transparent 21px, transparent 36px
      );
      animation: scrollTrack 2.4s linear infinite;
    }
    .diorama-pebbles {
      position: absolute;
      bottom: 7px;
      left: 0;
      right: 0;
      height: 3px;
      color: var(--ink);
      opacity: 0.16;
      background-image: radial-gradient(circle, currentColor 1.2px, transparent 1.3px);
      background-size: 60px 3px;
      animation: scrollPebbles 3.6s linear infinite;
    }

    /* Drag guide overlay */
    .drag-guides {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 4;
      opacity: 0;
      transition: opacity 0.16s ease;
    }
    .quadrant-canvas.is-dragging .drag-guides { opacity: 1; }
    .guide-line {
      position: absolute;
      left: 0;
      right: 0;
      border-top: 1px dotted var(--accent);
      opacity: 0.45;
    }
    .guide-label {
      position: absolute;
      right: 10px;
      transform: translateY(-50%);
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 700;
      color: var(--accent);
      opacity: 0.7;
    }

    .drag-preview-pill {
      position: absolute;
      transform: translate(-50%, -140%);
      padding: 3px 9px;
      border-radius: 999px;
      background: var(--ink);
      color: var(--bg);
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
      pointer-events: none;
      z-index: 60;
      display: none;
    }
    .drag-preview-pill.visible { display: block; }

    .quad-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      grid-template-rows: 1fr 1fr;
      width: 100%;
      height: 100%;
      position: relative;
      z-index: 2;
    }
    .quad-zone {
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      transition: box-shadow 0.16s ease;
    }
    .quad-zone.drop-target {
      box-shadow: inset 0 0 0 2.5px var(--accent);
    }
    .quad-Q2 { border-right: 1px dashed var(--border); }
    .quad-Q4 { border-right: 1px dashed var(--border); }
    .quad-Q1, .quad-Q3 { padding-right: 22px; }
    .quad-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .quad-pill {
      font-size: 12px;
      font-weight: 700;
      padding: 2px 9px;
      border-radius: 999px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .quad-sub {
      font-size: 12px;
      font-family: var(--mono);
      color: var(--muted);
      white-space: nowrap;
    }
    .is-compact .quad-sub { display: none; }

    .axis-left {
      position: absolute;
      left: 8px;
      top: 50%;
      transform: translateY(-50%) rotate(-90deg);
      transform-origin: left center;
      font-size: 12px;
      color: var(--muted);
      opacity: 0.7;
      pointer-events: none;
      z-index: 3;
    }

    /* Empty Garden Egg */
    @keyframes eggWobble {
      0%, 100% { transform: rotate(-4deg); }
      50% { transform: rotate(4deg); }
    }
    .empty-egg-btn {
      position: absolute;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      z-index: 12;
      background: var(--card);
      border: 1px dashed var(--border);
      border-radius: 18px;
      padding: 14px 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      color: var(--ink);
      box-shadow: 0 8px 24px rgba(0,0,0,0.08);
    }
    .empty-egg-btn:hover { border-color: var(--accent); }
    .egg-wobble { animation: eggWobble 2.4s ease-in-out infinite; }
    .egg-caption { font-size: 12px; font-weight: 600; color: var(--muted); }

    .creature-layer {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 10;
    }
    .creature-node {
      position: absolute;
      transform: translate(-50%, -50%);
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      align-items: center;
      cursor: grab;
      touch-action: none;
      z-index: 10;
      transition: opacity 0.2s ease;
    }
    .creature-node.is-dimmed { opacity: 0.18; }
    .creature-node:hover { z-index: 30; filter: drop-shadow(0 8px 14px rgba(0,0,0,0.22)); }
    .creature-node.is-selected { z-index: 40; }
    .creature-node.dragging { cursor: grabbing; z-index: 50; filter: drop-shadow(0 14px 24px rgba(0,0,0,0.32)); }

    .sprite-wrap { position: relative; }
    .sprite-wrap.facing-left .dino-svg { transform: scaleX(-1); }

    @keyframes expiredPulse {
      0%, 100% { box-shadow: 0 0 0 0 rgba(199, 115, 104, 0.35); }
      50% { box-shadow: 0 0 0 8px rgba(199, 115, 104, 0); }
    }
    .creature-node.is-expired .sprite-wrap {
      border-radius: 999px;
      animation: expiredPulse 2s ease-in-out infinite;
    }

    .sel-ring {
      position: absolute;
      inset: -6px;
      border-radius: 14px;
      border: 2px solid var(--accent);
      background: color-mix(in srgb, var(--accent) 12%, transparent);
    }
    .expired-badge {
      position: absolute;
      top: -8px;
      right: -10px;
      font-size: 13px;
    }

    /* Grounded 2-frame leg stride (zero bouncing!) */
    .leg-f1 { display: block; }
    .leg-f2 { display: none; }
    .frame-b .leg-f1 { display: none; }
    .frame-b .leg-f2 { display: block; }

    @keyframes popDone {
      0% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
      45% { transform: translate(-50%, -92%) scale(1.2); opacity: 1; }
      100% { transform: translate(-50%, -150%) scale(0.35); opacity: 0; }
    }
    .pop-done {
      animation: popDone 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards !important;
      pointer-events: none;
    }

    @keyframes confettiFly {
      0% { transform: translate(0, 0) scale(1); opacity: 1; }
      100% { transform: translate(var(--dx), var(--dy)) scale(0.3); opacity: 0; }
    }
    .confetti-bit {
      position: absolute;
      width: 6px;
      height: 6px;
      border-radius: 1px;
      pointer-events: none;
      z-index: 70;
      animation: confettiFly 0.55s ease-out forwards;
    }

    .creature-label {
      margin-top: 2px;
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      max-width: 140px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      background: var(--card);
      color: var(--ink);
      border: 1px solid var(--border);
      box-shadow: 0 2px 6px rgba(0,0,0,0.08);
    }
    .creature-label.is-expired { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 45%, transparent); }
    .creature-label.is-selected {
      background: var(--accent);
      color: var(--accent-fg);
      border-color: transparent;
    }

    /* Narrow Sidecar Lanes with Quick Actions */
    .lanes-wrap { display: flex; flex-direction: column; gap: 8px; }
    .lane-card {
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .lane-head { display: flex; justify-content: space-between; align-items: center; }
    .lane-count { font-family: var(--mono); font-size: 12px; color: var(--muted); }
    .lane-empty { font-size: 12px; color: var(--muted); opacity: 0.7; padding: 2px 4px; }
    .lane-items { display: flex; flex-direction: column; gap: 6px; }
    .lane-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 5px 7px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--card);
    }
    .lane-row.is-selected { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
    .lane-row.is-dimmed { opacity: 0.3; }
    .lane-item-btn {
      flex: 1;
      min-width: 0;
      border: none;
      background: transparent;
      color: var(--ink);
      text-align: left;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0;
      cursor: pointer;
    }
    .lane-avatar { width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .lane-meta { min-width: 0; flex: 1; }
    .lane-title { font-size: 12px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .lane-sub { font-size: 12px; color: var(--muted); font-family: var(--mono); }
    .lane-quick { display: flex; gap: 4px; flex-shrink: 0; }
    .quick-mini {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      border-radius: 6px;
      padding: 3px 6px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .quick-mini.ok { color: var(--ok); }

    /* Inspector Card */
    .inspector-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 11px;
    }
    .inspector-card.empty { text-align: center; padding: 28px 16px; }
    .empty-emoji { font-size: 28px; }
    .empty-text { font-size: 12px; color: var(--muted); }

    .insp-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .insp-kicker { font-size: 12px; font-weight: 700; color: var(--muted); }
    .insp-top-right { display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; flex-shrink: 0; }
    .insp-badge {
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .mini-btn {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 12px;
      line-height: 1.2;
      white-space: nowrap;
      flex-shrink: 0;
      cursor: pointer;
    }

    .insp-hero { display: flex; align-items: center; gap: 12px; }
    .insp-avatar {
      width: 64px;
      height: 64px;
      border-radius: 14px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .insp-info { min-width: 0; flex: 1; }
    .insp-title { margin: 0; font-size: 14px; font-weight: 700; line-height: 1.35; word-break: break-word; }
    .insp-notes { margin: 4px 0 0; font-size: 12px; color: var(--muted); word-break: break-word; }

    .meta-links {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .meta-link-btn {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      border-radius: 8px;
      padding: 4px 9px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      max-width: 100%;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .meta-link-btn:hover { border-color: var(--accent); }

    .tag-row { display: flex; flex-wrap: wrap; gap: 5px; }
    .tag-pill {
      font-size: 12px;
      padding: 1px 8px;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      color: var(--muted);
    }

    .insp-section { display: flex; flex-direction: column; gap: 6px; }
    .section-label { font-size: 12px; color: var(--muted); font-weight: 600; }

    .outfit-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
    .outfit-btn {
      border: 1px solid var(--border);
      background: var(--surface);
      border-radius: 8px;
      padding: 6px 0;
      font-size: 15px;
      cursor: pointer;
    }
    .outfit-btn.active { background: var(--accent); border-color: var(--accent); }

    .expiry-box {
      background: var(--surface);
      border: 1px solid var(--border-soft);
      border-radius: 10px;
      padding: 9px 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .expiry-row { display: flex; justify-content: space-between; font-size: 12px; }
    .expiry-val { font-family: var(--mono); font-weight: 700; }
    .expiry-val.urgent { color: var(--danger); }
    .progress-track { width: 100%; height: 6px; border-radius: 999px; background: var(--border); overflow: hidden; }
    .progress-fill { height: 100%; border-radius: 999px; transition: width 0.25s ease; }

    .prio-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .prio-btn {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      border-radius: 7px;
      padding: 6px 0;
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .prio-btn.active { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }

    .snooze-row { display: grid; grid-template-columns: 1fr 1fr 1fr auto auto; gap: 6px; }
    .btn-outline {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      padding: 7px 8px;
      border-radius: 9px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-outline:disabled { opacity: 0.45; cursor: not-allowed; }
    .footer-actions {
      display: flex;
      gap: 8px;
    }
    .footer-actions > * { flex: 1; }
    .btn-launch {
      border: 1px solid var(--accent);
      background: color-mix(in srgb, var(--accent) 14%, var(--surface));
      color: var(--ink);
      padding: 10px 10px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-launch:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 24%, var(--surface)); }
    .btn-launch:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-done {
      border: none;
      background: var(--ok);
      color: var(--ok-fg);
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-done:hover:not(:disabled) { opacity: 0.92; }
    .btn-done:disabled { opacity: 0.5; cursor: not-allowed; }

    .shortcut-hint {
      font-size: 12px;
      color: var(--muted);
      opacity: 0.75;
      text-align: center;
    }

    /* Forms & Modals */
    .edit-form, .modal-form { display: flex; flex-direction: column; gap: 10px; }
    .edit-actions { display: flex; justify-content: flex-end; gap: 6px; }
    .text-input {
      width: 100%;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--ink);
      font-size: 13px;
    }
    .field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; }
    .field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }

    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.48);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 100;
    }
    .modal-card {
      width: 100%;
      max-width: 440px;
      max-height: 82vh;
      overflow-y: auto;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 20px 48px rgba(0,0,0,0.28);
    }
    .modal-head { display: flex; justify-content: space-between; align-items: center; }
    .modal-head h3 { margin: 0; font-size: 15px; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
    .path-box {
      display: block;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--card);
      border: 1px solid var(--border-soft);
      font-family: var(--mono);
      font-size: 12px;
      word-break: break-all;
    }

    /* Fossil Collection Grid & Icebox */
    .collection-box {
      background: var(--surface);
      border: 1px solid var(--border-soft);
      border-radius: 12px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .collection-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      font-weight: 700;
    }
    .collection-count { font-family: var(--mono); color: var(--accent); }
    .collection-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 6px;
    }
    .col-slot {
      position: relative;
      height: 36px;
      border-radius: 9px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 17px;
      background: var(--card);
      border: 1px solid var(--border-soft);
    }
    .col-slot.locked {
      opacity: 0.28;
      filter: grayscale(1);
    }
    .col-slot.unlocked {
      border-color: var(--accent);
      background: color-mix(in srgb, var(--accent) 14%, var(--card));
    }
    .col-cnt {
      position: absolute;
      right: 4px;
      bottom: 1px;
      font-family: var(--mono);
      font-size: 10px;
      font-weight: 700;
      color: var(--accent);
    }
    .frozen-row {
      border-color: color-mix(in srgb, var(--q4-text) 35%, transparent);
    }

    /* Fossil Archive List */
    .fossil-list { display: flex; flex-direction: column; gap: 8px; }
    .fossil-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
    }
    .fossil-meta { flex: 1; min-width: 0; }
    .fossil-title { font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .fossil-sub { font-size: 12px; color: var(--muted); font-family: var(--mono); }

    /* Meteor Triage */
    .triage-hero {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 8px;
      padding: 10px;
      border-radius: 12px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
    }
    .triage-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }

    /* Toast with Undo Button */
    .toast-pill {
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%) translateY(16px);
      background: var(--ink);
      color: var(--bg);
      padding: 7px 14px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      opacity: 0;
      pointer-events: none;
      transition: all 0.2s ease;
      z-index: 120;
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }
    .toast-pill.visible {
      opacity: 1;
      pointer-events: auto;
      transform: translateX(-50%) translateY(0);
    }
    .toast-undo-btn {
      border: none;
      background: var(--accent);
      color: var(--accent-fg);
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module">${jsCode}</script>
</body>
</html>
`;

fs.mkdirSync(path.resolve('dist'), { recursive: true });
fs.writeFileSync(path.resolve('dist/app.html'), html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built dist/app.html (${kb} KiB)`);

// Build Inline Conversation Confirmation Card (dist/card.html)
const cardResult = await esbuild.build({
  entryPoints: ['src/card.ts'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  write: false,
});

const cardJs = cardResult.outputFiles[0].text;

const cardHtml = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>DinoGarden Card</title>
  <style>
    :root {
      --bg: var(--color-background-primary, #f6f5f2);
      --card: var(--color-background-secondary, #ffffff);
      --surface: var(--color-background-tertiary, rgba(24, 24, 27, 0.04));
      --border: var(--color-border-primary, rgba(24, 24, 27, 0.14));
      --border-soft: var(--color-border-secondary, rgba(24, 24, 27, 0.08));
      --ink: var(--color-text-primary, #1f2328);
      --muted: var(--color-text-secondary, #64748b);
      --accent: var(--color-ring-primary, #5e7a67);
      --accent-fg: #ffffff;
      --ok: var(--color-text-success, #16a34a);
      --warn: var(--color-text-warning, #c27803);
      --danger: var(--color-text-danger, #c75146);
      --font: var(--font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang TC", "Noto Sans TC", sans-serif);
      --mono: ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace;
    }

    html[data-theme="dark"] {
      --bg: var(--color-background-primary, #121316);
      --card: var(--color-background-secondary, #1a1c20);
      --surface: var(--color-background-tertiary, rgba(255, 255, 255, 0.06));
      --border: var(--color-border-primary, rgba(255, 255, 255, 0.13));
      --border-soft: var(--color-border-secondary, rgba(255, 255, 255, 0.08));
      --ink: var(--color-text-primary, #f1f5f9);
      --muted: var(--color-text-secondary, #94a3b8);
      --accent: var(--color-ring-primary, #83a08d);
      --accent-fg: #0b1610;
      --ok: var(--color-text-success, #34d399);
      --warn: var(--color-text-warning, #fbbf24);
      --danger: var(--color-text-danger, #f28b82);
    }

    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 6px 2px;
      background: transparent;
      color: var(--ink);
      font-family: var(--font);
      font-size: 13px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
    }
    input, textarea, select { font-family: inherit; }

    .card-shell {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 11px;
    }
    .done-shell { padding: 11px 14px; font-size: 12px; }
    .saved-shell { border-color: color-mix(in srgb, var(--ok) 45%, var(--border)); }

    .loading, .empty-msg { padding: 12px 4px; color: var(--muted); font-size: 12px; }
    .muted { color: var(--muted); }

    .card-head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--border-soft);
    }
    .card-title { font-size: 14px; font-weight: 700; }
    .card-sub { font-size: 12px; color: var(--muted); }

    .auth-banner, .err-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 9px;
      font-size: 12px;
      background: var(--surface);
      border: 1px solid color-mix(in srgb, var(--warn) 45%, transparent);
    }
    .err-banner {
      color: var(--danger);
      border-color: color-mix(in srgb, var(--danger) 45%, transparent);
    }

    /* Single Draft Form */
    .single-grid {
      display: flex;
      gap: 14px;
      align-items: flex-start;
    }
    @media (max-width: 480px) {
      .single-grid { flex-direction: column; align-items: stretch; }
      .dino-preview-col { flex-direction: row !important; justify-content: flex-start !important; }
    }
    .dino-preview-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .dino-box {
      width: 78px;
      height: 78px;
      border-radius: 14px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .mini-reroll {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      border-radius: 8px;
      padding: 3px 8px;
      font-size: 12px;
      cursor: pointer;
    }

    .fields-col {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .field-input {
      width: 100%;
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--ink);
      font-size: 13px;
    }
    .field-input.sm { padding: 5px 8px; font-size: 12px; }
    .field-input.title-in { font-weight: 700; }

    .inline-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .seg-pills {
      display: inline-flex;
      gap: 4px;
    }
    .seg-pills.compact { gap: 2px; }
    .pill-opt {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      border-radius: 7px;
      padding: 4px 8px;
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .seg-pills.compact .pill-opt { padding: 3px 6px; }
    .pill-opt.active {
      background: var(--accent);
      color: var(--accent-fg);
      border-color: var(--accent);
    }

    .ttl-group {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .ttl-num {
      width: 54px;
      padding: 4px 6px;
      border-radius: 7px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--ink);
      font-family: var(--mono);
      font-size: 12px;
      text-align: center;
    }

    /* Multi Draft Checklist */
    .multi-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .multi-item {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      transition: opacity 0.16s ease;
    }
    .multi-item.unchecked { opacity: 0.45; }
    .chk-wrap { padding-top: 8px; cursor: pointer; }
    .chk-wrap input { width: 15px; height: 15px; accent-color: var(--accent); cursor: pointer; }
    .mini-avatar-btn {
      border: 1px solid var(--border-soft);
      background: var(--card);
      border-radius: 10px;
      width: 46px;
      height: 46px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      cursor: pointer;
    }
    .multi-fields {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .multi-top-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .multi-top-row .title-in { flex: 1; min-width: 140px; }
    .ttl-select {
      padding: 4px 6px;
      border-radius: 7px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--ink);
      font-family: var(--mono);
      font-size: 12px;
    }
    .multi-sub-row {
      display: grid;
      grid-template-columns: 1fr 120px;
      gap: 6px;
    }
    @media (max-width: 480px) {
      .multi-sub-row { grid-template-columns: 1fr; }
    }

    /* Footer Buttons */
    .card-footer {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 8px;
      padding-top: 4px;
    }
    .btn-cancel {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      padding: 7px 14px;
      border-radius: 9px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-confirm, .btn-primary {
      border: none;
      background: var(--accent);
      color: var(--accent-fg);
      padding: 7px 16px;
      border-radius: 9px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-primary.sm { padding: 5px 10px; }
    .btn-confirm:disabled, .btn-cancel:disabled { opacity: 0.45; cursor: not-allowed; }

    /* Saved Receipt */
    .saved-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .saved-title { font-size: 13px; font-weight: 700; color: var(--ok); }
    .link-btn {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      border-radius: 7px;
      padding: 4px 9px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .saved-items {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .saved-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px 4px 6px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      font-size: 12px;
    }
    .chip-prio { font-family: var(--mono); font-weight: 700; color: var(--accent); }
    .chip-title { font-weight: 600; }
    .chip-days { font-family: var(--mono); color: var(--muted); }

    /* Leg frame static default for inline card */
    .leg-f1 { display: block; }
    .leg-f2 { display: none; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module">${cardJs}</script>
</body>
</html>
`;

fs.writeFileSync(path.resolve('dist/card.html'), cardHtml, 'utf8');
const cardKb = (Buffer.byteLength(cardHtml, 'utf8') / 1024).toFixed(1);
console.log(`Built dist/card.html (${cardKb} KiB)`);
