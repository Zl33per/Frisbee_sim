(function () {
  "use strict";

  const MAX_PER_TEAM = 10;
  const STORAGE_KEY = "frisbee_tactics_v1";
  const EXPORT_FORMAT = "frisbee-tactic-v1";
  const PLAYBACK_SPEED_KEY = "frisbee_playback_speed_v1";
  const SAMPLE_MS = 40;
  const GIF_PALETTE_BASE = [
    "#1f6f3d", "#237844", "#27814a", "#2b8a50", "#2f9357", "#339c5d", "#37a564", "#3bae6a",
    "#83d483", "#7bc878", "#72bc6d", "#69b062", "#60a457", "#57984c", "#4e8c41", "#458036",
    "#ffffff", "#f6f7f9", "#e9edf2", "#d7dde6", "#bfc8d4", "#9aa5b4", "#717d8c", "#44505f",
    "#ff3b30", "#f2554c", "#d92f25", "#b8221b", "#8e1814", "#ffd7d4", "#ffb6b0", "#ff9189",
    "#007aff", "#2f8cff", "#5ea5ff", "#8fc0ff", "#005fcc", "#004799", "#d8e9ff", "#b7d4ff",
    "#ff9500", "#ffb340", "#ffd089", "#34c759", "#5fd37b", "#89e0a0", "#111111", "#2f2f2f",
    "#4f4f4f", "#6d6d6d", "#8b8b8b", "#aaaaaa", "#c7c7c7", "#e0e0e0", "#f5f5f5", "#fafafa",
  ];
  const GIF_PALETTE = buildGifPalette();

  const field = document.getElementById("field");
  const entitiesLayer = document.getElementById("entitiesLayer");
  const statusText = document.getElementById("statusText");
  const branchHint = document.getElementById("branchHint");
  const recDot = document.getElementById("recDot");

  const btnRecord = document.getElementById("btnRecord");
  const btnFork = document.getElementById("btnFork");
  const btnEndBranch = document.getElementById("btnEndBranch");
  const btnSave = document.getElementById("btnSave");
  const btnPlay = document.getElementById("btnPlay");
  const btnStopPlay = document.getElementById("btnStopPlay");
  const btnLibrary = document.getElementById("btnLibrary");
  const btnExport = document.getElementById("btnExport");
  const btnImport = document.getElementById("btnImport");
  const importFile = document.getElementById("importFile");

  const addRed = document.getElementById("addRed");
  const removeRed = document.getElementById("removeRed");
  const addBlue = document.getElementById("addBlue");
  const removeBlue = document.getElementById("removeBlue");

  const libraryPanel = document.getElementById("libraryPanel");
  const libraryBackdrop = document.getElementById("libraryBackdrop");
  const tacticList = document.getElementById("tacticList");
  const libraryEmpty = document.getElementById("libraryEmpty");

  const saveModal = document.getElementById("saveModal");
  const saveNameInput = document.getElementById("saveNameInput");
  const saveCancel = document.getElementById("saveCancel");
  const saveConfirm = document.getElementById("saveConfirm");

  const playModal = document.getElementById("playModal");
  const playPathInput = document.getElementById("playPathInput");
  const playStepMode = document.getElementById("playStepMode");
  const playCancel = document.getElementById("playCancel");
  const playStart = document.getElementById("playStart");
  const playSpeedSlider = document.getElementById("playSpeedSlider");
  const playSpeedLabel = document.getElementById("playSpeedLabel");
  const playPathHint = document.getElementById("playPathHint");
  const exportModal = document.getElementById("exportModal");
  const exportCancel = document.getElementById("exportCancel");
  const exportJsonOption = document.getElementById("exportJsonOption");
  const exportGifOption = document.getElementById("exportGifOption");
  const exportVideoOption = document.getElementById("exportVideoOption");

  // btnExitForkUp is kept in HTML but hidden via JS - we no longer use it
  const btnExitForkUp = document.getElementById("btnExitForkUp");
  const btnPausePlay = document.getElementById("btnPausePlay");
  const btnRewindOne = document.getElementById("btnRewindOne");

  const forkOverlay = document.getElementById("forkOverlay");
  const forkBadge = document.getElementById("forkBadge");
  const forkQuestion = document.getElementById("forkQuestion");
  const forkOptionsHint = document.getElementById("forkOptionsHint");
  const forkChoiceButtons = document.getElementById("forkChoiceButtons");

  // Hide the "exit fork up" button - functionality is now automatic
  if (btnExitForkUp) btnExitForkUp.hidden = true;

  const discSvg =
    '<svg class="disc-icon" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#fff" stroke="#c7c7cc" stroke-width="1.2"/><path d="M8 16c2.5-4 13.5-4 16 0-2.5 4-13.5 4-16 0z" fill="none" stroke="#ff9500" stroke-width="1.4"/><ellipse cx="16" cy="16" rx="10" ry="4" fill="none" stroke="#34c759" stroke-width="1"/></svg>';

  let redNumbers = [];
  let blueNumbers = [];
  let recording = false;
  let recordTimer = null;
  let rootNode = null;
  let currentNode = null;
  let lastTacticTree = null;
  let currentTacticName = "";
  // Track whether the current lastTacticTree has been saved
  let tacticSaved = false;

  let playing = false;
  let playFinished = false; // true after playback ends naturally (not stopped)
  let playAbort = null;
  let playStepModeActive = false;
  let playPathQueue = [];
  let playbackPaused = false;
  let activeScrub = null;
  let exportInProgress = false;
  let mediaExportSession = null;

  function createNode(parent) {
    return {
      frames: [],
      forkIndex: null,
      branches: Object.create(null),
      nextBranchId: 1,
      parent: parent || null,
      hasMoved: false,
    };
  }

  function cloneNodeData(n) {
    return {
      frames: n.frames.map((f) => JSON.parse(JSON.stringify(f))),
      forkIndex: n.forkIndex,
      branches: {},
      nextBranchId: n.nextBranchId,
      parent: null,
      hasMoved: n.hasMoved || false,
    };
  }

  function deepCloneTree(node, parent) {
    const c = cloneNodeData(node);
    c.parent = parent;
    for (const k of Object.keys(node.branches)) {
      c.branches[k] = deepCloneTree(node.branches[k], c);
    }
    return c;
  }

  function findNearestAncestorFork(node) {
    while (node) {
      if (node.forkIndex != null) return node;
      node = node.parent;
    }
    return null;
  }

  function findBranchKey(host, child) {
    if (!host || !host.branches) return null;
    return Object.keys(host.branches).find((key) => host.branches[key] === child) || null;
  }

  function isBranchFreshEmpty(node) {
    return node && node.frames && node.frames.length > 0 && !node.hasMoved;
  }

  function recordActiveScrubFrame(frame) {
    if (!activeScrub || !activeScrub.timeline) return;
    activeScrub.timeline.push(JSON.parse(JSON.stringify(frame)));
    activeScrub.displayIdx = activeScrub.timeline.length - 1;
    activeScrub.nextIdx = activeScrub.displayIdx + 1;
    if (activeScrub.timeline.length === 1) updatePlaybackControls();
  }

  function serializeTree(node) {
    const o = {
      frames: node.frames,
      forkIndex: node.forkIndex,
      nextBranchId: node.nextBranchId,
      branches: {},
    };
    for (const k of Object.keys(node.branches)) {
      o.branches[k] = serializeTree(node.branches[k]);
    }
    return o;
  }

  function sanitizeFilename(name) {
    const s = String(name || "")
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .trim();
    return s || "tactic";
  }

  function hexToRgb(hex) {
    const raw = String(hex || "").replace("#", "");
    const text = raw.length === 3 ? raw.replace(/./g, (x) => x + x) : raw;
    const num = parseInt(text, 16);
    return {
      r: (num >> 16) & 0xff,
      g: (num >> 8) & 0xff,
      b: num & 0xff,
    };
  }

  function buildGifPalette() {
    const palette = GIF_PALETTE_BASE.map(hexToRgb);
    while (palette.length < 256) palette.push({ r: 255, g: 255, b: 255 });
    return palette.slice(0, 256);
  }

  function cloneFrame(frame) {
    return JSON.parse(JSON.stringify(frame));
  }

  function pause(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function isValidTacticPayload(data) {
    if (!data || typeof data !== "object") return false;
    if (data.format != null && data.format !== EXPORT_FORMAT) return false;
    const tree = data.tree;
    if (!tree || typeof tree !== "object" || !Array.isArray(tree.frames)) return false;
    return true;
  }

  function openExportModal() {
    if (!lastTacticTree || !lastTacticTree.frames.length) return;
    closePlayModal();
    exportModal.hidden = false;
  }

  function closeExportModal() {
    exportModal.hidden = true;
  }

  function startMediaExport(format) {
    if (!lastTacticTree || !lastTacticTree.frames.length || playing || recording || exportInProgress) return;
    runPlayback({ exportFormat: format });
  }

  function createMediaExportSession(format) {
    const isGif = format === "gif";
    return {
      format,
      width: isGif ? 640 : 800,
      height: isGif ? 480 : 600,
      frames: [],
      stoppedEarly: false,
      name: currentTacticName || "未命名战术",
    };
  }

  function captureMediaFrame(frame, delayMs) {
    if (!mediaExportSession || !frame) return;
    mediaExportSession.frames.push({
      state: cloneFrame(frame),
      delayMs: Math.max(20, Math.round(delayMs || SAMPLE_MS)),
    });
  }

  function renderExportFrame(ctx, frame, width, height) {
    if (!ctx || !frame) return;
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = "#2b8a50";
    ctx.fillRect(0, 0, width, height);

    const stripeCount = 8;
    const stripeWidth = width / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#2f9357" : "#27814a";
      ctx.fillRect(i * stripeWidth, 0, stripeWidth, height);
    }

    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = Math.max(2, width * 0.0025);
    ctx.beginPath();
    ctx.moveTo(width / 2, height * 0.08);
    ctx.lineTo(width / 2, height * 0.92);
    ctx.stroke();

    const endzoneTop = height * 0.1;
    const endzoneHeight = height * 0.8;
    const endzoneWidth = width * 0.12;
    const endzoneRadius = 10;
    fillRoundRect(ctx, width * 0.03, endzoneTop, endzoneWidth, endzoneHeight, endzoneRadius, "#237844");
    fillRoundRect(ctx, width * 0.85, endzoneTop, endzoneWidth, endzoneHeight, endzoneRadius, "#237844");
    ctx.strokeStyle = "rgba(255,255,255,0.3)";
    ctx.setLineDash([8, 6]);
    strokeRoundRect(ctx, width * 0.03, endzoneTop, endzoneWidth, endzoneHeight, endzoneRadius);
    strokeRoundRect(
      ctx,
      width * 0.85,
      endzoneTop,
      endzoneWidth,
      endzoneHeight,
      endzoneRadius
    );
    ctx.setLineDash([]);

    const playerRadius = Math.max(18, Math.round(width * 0.0275));
    const discRadius = playerRadius;

    Object.keys(frame.red || {})
      .map(Number)
      .sort((a, b) => a - b)
      .forEach((n) => drawPlayer(ctx, frame.red[String(n)], String(n), "#ff3b30", playerRadius, width, height));

    Object.keys(frame.blue || {})
      .map(Number)
      .sort((a, b) => a - b)
      .forEach((n) => drawPlayer(ctx, frame.blue[String(n)], String(n), "#007aff", playerRadius, width, height));

    if (frame.disc) drawDisc(ctx, frame.disc, discRadius, width, height);
  }

  function strokeRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.stroke();
  }

  function fillRoundRect(ctx, x, y, w, h, r, fill) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawPlayer(ctx, pos, label, color, radius, width, height) {
    if (!pos) return;
    const x = (pos.x / 100) * width;
    const y = (pos.y / 100) * height;
    ctx.save();
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.strokeStyle = "rgba(255,255,255,0.96)";
    ctx.lineWidth = 3;
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `600 ${Math.max(16, Math.round(radius * 0.95))}px "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y + 1);
    ctx.restore();
  }

  function drawDisc(ctx, pos, radius, width, height) {
    const x = (pos.x / 100) * width;
    const y = (pos.y / 100) * height;
    ctx.save();
    ctx.beginPath();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "rgba(0,0,0,0.12)";
    ctx.lineWidth = 3;
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.strokeStyle = "#b8bec7";
    ctx.lineWidth = Math.max(2, radius * 0.14);
    ctx.ellipse(x, y, radius * 0.62, radius * 0.24, Math.PI / 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  async function exportMediaSession(session) {
    if (!session || !session.frames.length) return;
    exportInProgress = true;
    updateExportImportUi();
    branchHint.textContent = `正在导出${session.format === "gif" ? " GIF" : "视频"}...`;
    try {
      const normalized = normalizeExportSession(session);
      const tail = normalized.frames[normalized.frames.length - 1];
      if (tail) tail.delayMs += 600;
      const safeName = sanitizeFilename(normalized.name);
      if (normalized.format === "gif") {
        const blob = await exportFramesToGif(normalized);
        downloadBlob(blob, safeName + ".gif");
        branchHint.textContent = `已导出「${safeName}.gif」`;
      } else {
        const blob = await exportFramesToVideo(normalized);
        downloadBlob(blob, safeName + ".webm");
        branchHint.textContent = `已导出「${safeName}.webm」`;
      }
    } finally {
      exportInProgress = false;
      mediaExportSession = null;
      updateExportImportUi();
    }
  }

  async function exportFramesToVideo(session) {
    if (typeof MediaRecorder === "undefined") {
      throw new Error("当前浏览器不支持视频导出");
    }
    const canvas = document.createElement("canvas");
    canvas.width = session.width;
    canvas.height = session.height;
    const ctx = canvas.getContext("2d");
    const stream = canvas.captureStream(25);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm")
        ? "video/webm"
        : "";
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = () => reject(recorder.error || new Error("视频导出失败"));
    });
    recorder.start();
    for (const frame of session.frames) {
      renderExportFrame(ctx, frame.state, session.width, session.height);
      await pause(frame.delayMs);
    }
    await pause(80);
    recorder.stop();
    await stopped;
    return new Blob(chunks, { type: mimeType || "video/webm" });
  }

  function normalizeExportSession(session) {
    if (!session || session.format !== "gif" || session.frames.length <= 120) return session;
    const targetFrames = 120;
    const step = Math.ceil(session.frames.length / targetFrames);
    const reduced = [];
    for (let i = 0; i < session.frames.length; i += step) {
      const chunk = session.frames.slice(i, Math.min(session.frames.length, i + step));
      const last = chunk[chunk.length - 1];
      reduced.push({
        state: cloneFrame(last.state),
        delayMs: chunk.reduce((sum, frame) => sum + frame.delayMs, 0),
      });
    }
    return {
      ...session,
      frames: reduced,
    };
  }

  async function exportFramesToGif(session) {
    const canvas = document.createElement("canvas");
    canvas.width = session.width;
    canvas.height = session.height;
    const ctx = canvas.getContext("2d");
    const encoder = new GifEncoder(session.width, session.height);
    for (let i = 0; i < session.frames.length; i++) {
      const frame = session.frames[i];
      renderExportFrame(ctx, frame.state, session.width, session.height);
      const image = ctx.getImageData(0, 0, session.width, session.height);
      encoder.addFrame(image.data, frame.delayMs);
      if ((i + 1) % 4 === 0) {
        branchHint.textContent = `正在导出 GIF... ${i + 1}/${session.frames.length}`;
        await pause(0);
      }
    }
    return encoder.finish();
  }

  class GifEncoder {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.bytes = [];
      this.started = false;
      this.writeHeader();
    }

    writeHeader() {
      if (this.started) return;
      this.started = true;
      this.writeString("GIF89a");
      this.writeShort(this.width);
      this.writeShort(this.height);
      this.writeByte(0xf7);
      this.writeByte(0);
      this.writeByte(0);
      this.writePalette();
      this.writeNetscapeLoop();
    }

    writePalette() {
      for (let i = 0; i < GIF_PALETTE.length; i++) {
        const c = GIF_PALETTE[i];
        this.writeByte(c.r);
        this.writeByte(c.g);
        this.writeByte(c.b);
      }
    }

    writeNetscapeLoop() {
      this.writeByte(0x21);
      this.writeByte(0xff);
      this.writeByte(11);
      this.writeString("NETSCAPE2.0");
      this.writeByte(3);
      this.writeByte(1);
      this.writeShort(0);
      this.writeByte(0);
    }

    addFrame(rgba, delayMs) {
      const colorCache = new Map();
      const indexed = new Uint8Array(this.width * this.height);
      for (let src = 0, dst = 0; src < rgba.length; src += 4, dst++) {
        indexed[dst] = nearestGifPaletteIndex(rgba[src], rgba[src + 1], rgba[src + 2], colorCache);
      }
      this.writeGraphicControlExtension(delayMs);
      this.writeImageDescriptor();
      this.writeImageData(indexed);
    }

    writeGraphicControlExtension(delayMs) {
      const delayCs = Math.max(2, Math.round(delayMs / 10));
      this.writeByte(0x21);
      this.writeByte(0xf9);
      this.writeByte(4);
      this.writeByte(0);
      this.writeShort(delayCs);
      this.writeByte(0);
      this.writeByte(0);
    }

    writeImageDescriptor() {
      this.writeByte(0x2c);
      this.writeShort(0);
      this.writeShort(0);
      this.writeShort(this.width);
      this.writeShort(this.height);
      this.writeByte(0);
    }

    writeImageData(indexedPixels) {
      const minCodeSize = 8;
      this.writeByte(minCodeSize);
      const compressed = lzwEncode(indexedPixels, minCodeSize);
      for (let i = 0; i < compressed.length; i += 255) {
        const size = Math.min(255, compressed.length - i);
        this.writeByte(size);
        for (let j = 0; j < size; j++) this.writeByte(compressed[i + j]);
      }
      this.writeByte(0);
    }

    finish() {
      this.writeByte(0x3b);
      return new Blob([new Uint8Array(this.bytes)], { type: "image/gif" });
    }

    writeByte(v) {
      this.bytes.push(v & 0xff);
    }

    writeShort(v) {
      this.writeByte(v & 0xff);
      this.writeByte((v >> 8) & 0xff);
    }

    writeString(str) {
      for (let i = 0; i < str.length; i++) this.writeByte(str.charCodeAt(i));
    }
  }

  function nearestGifPaletteIndex(r, g, b, cache) {
    const key = (r << 16) | (g << 8) | b;
    if (cache && cache.has(key)) return cache.get(key);
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < GIF_PALETTE.length; i++) {
      const c = GIF_PALETTE[i];
      const dr = r - c.r;
      const dg = g - c.g;
      const db = b - c.b;
      const distance = dr * dr + dg * dg + db * db;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
        if (distance === 0) break;
      }
    }
    if (cache) cache.set(key, bestIndex);
    return bestIndex;
  }

  function lzwEncode(indexedPixels, colorDepth) {
    const clearCode = 1 << colorDepth;
    const endCode = clearCode + 1;
    const minCodeSize = colorDepth + 1;
    let codeSize = minCodeSize;
    let nextCode = endCode + 1;
    const out = [];
    let bitBuffer = 0;
    let bitCount = 0;

    function emit(code) {
      bitBuffer |= code << bitCount;
      bitCount += codeSize;
      while (bitCount >= 8) {
        out.push(bitBuffer & 0xff);
        bitBuffer >>= 8;
        bitCount -= 8;
      }
    }

    function resetState() {
      nextCode = endCode + 1;
      codeSize = minCodeSize;
    }

    emit(clearCode);
    resetState();
    let hasPrev = false;

    for (let i = 0; i < indexedPixels.length; i++) {
      emit(indexedPixels[i]);
      if (hasPrev) {
        nextCode++;
        if (nextCode === 4096) {
          emit(clearCode);
          resetState();
          hasPrev = false;
          continue;
        }
        if (nextCode === 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        hasPrev = true;
      }
    }

    emit(endCode);
    if (bitCount > 0) {
      out.push(bitBuffer & 0xff);
    }
    return out;
  }

  function lzwEncodeOld(indexedPixels, colorDepth) {
    const clearCode = 1 << colorDepth;
    const endCode = clearCode + 1;
    let codeSize = colorDepth + 1;
    let dict = new Map();
    let nextCode = endCode + 1;
    const out = [];
    let bitBuffer = 0;
    let bitCount = 0;

    function emit(code) {
      bitBuffer |= code << bitCount;
      bitCount += codeSize;
      while (bitCount >= 8) {
        out.push(bitBuffer & 0xff);
        bitBuffer >>= 8;
        bitCount -= 8;
      }
    }

    function resetDict() {
      dict = new Map();
      nextCode = endCode + 1;
      codeSize = colorDepth + 1;
    }

    function lookupSequence(seq) {
      return seq.indexOf(",") === -1 ? parseInt(seq, 10) : dict.get(seq);
    }

    emit(clearCode);
    resetDict();
    let prefix = String(indexedPixels[0]);

    for (let i = 1; i < indexedPixels.length; i++) {
      const k = indexedPixels[i];
      const key = prefix + "," + k;
      if (dict.has(key)) {
        prefix = key;
        continue;
      }

      emit(lookupSequence(prefix));
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode === 1 << codeSize && codeSize < 12) codeSize++;
      } else {
        emit(clearCode);
        resetDict();
      }
      prefix = String(k);
    }

    emit(lookupSequence(prefix));
    emit(endCode);
    if (bitCount > 0) out.push(bitBuffer & 0xff);
    return out;
  }

  function deserializeTree(data, parent) {
    const n = createNode(parent);
    n.frames = data.frames || [];
    n.forkIndex = data.forkIndex == null ? null : data.forkIndex;
    n.nextBranchId = data.nextBranchId || 1;
    for (const k of Object.keys(data.branches || {})) {
      n.branches[k] = deserializeTree(data.branches[k], n);
    }
    return n;
  }

  function pctToStyle(xPct, yPct) {
    return { left: xPct + "%", top: yPct + "%" };
  }

  function getFieldRect() {
    return field.getBoundingClientRect();
  }

  function clientToPct(clientX, clientY) {
    const r = getFieldRect();
    const x = ((clientX - r.left) / r.width) * 100;
    const y = ((clientY - r.top) / r.height) * 100;
    return {
      x: Math.min(100, Math.max(0, x)),
      y: Math.min(100, Math.max(0, y)),
    };
  }

  function elementPct(el) {
    const left = parseFloat(el.style.left);
    const top = parseFloat(el.style.top);
    return { x: left, y: top };
  }

  function captureState() {
    const discEl = entitiesLayer.querySelector('[data-kind="disc"]');
    const state = {
      disc: elementPct(discEl),
      red: {},
      blue: {},
    };
    entitiesLayer.querySelectorAll('[data-kind="red"]').forEach((el) => {
      const n = el.dataset.num;
      state.red[n] = elementPct(el);
    });
    entitiesLayer.querySelectorAll('[data-kind="blue"]').forEach((el) => {
      const n = el.dataset.num;
      state.blue[n] = elementPct(el);
    });
    return state;
  }

  function applyState(state) {
    const discEl = entitiesLayer.querySelector('[data-kind="disc"]');
    if (discEl && state.disc) Object.assign(discEl.style, pctToStyle(state.disc.x, state.disc.y));
    for (const k of Object.keys(state.red || {})) {
      const el = entitiesLayer.querySelector(`[data-kind="red"][data-num="${k}"]`);
      if (el) Object.assign(el.style, pctToStyle(state.red[k].x, state.red[k].y));
    }
    for (const k of Object.keys(state.blue || {})) {
      const el = entitiesLayer.querySelector(`[data-kind="blue"][data-num="${k}"]`);
      if (el) Object.assign(el.style, pctToStyle(state.blue[k].x, state.blue[k].y));
    }
  }

  function ensureDisc() {
    if (entitiesLayer.querySelector('[data-kind="disc"]')) return;
    const el = document.createElement("div");
    el.className = "entity entity--disc";
    el.dataset.kind = "disc";
    el.innerHTML = discSvg;
    Object.assign(el.style, pctToStyle(50, 50));
    bindDrag(el);
    entitiesLayer.appendChild(el);
  }

  function addPlayer(team) {
    const nums = team === "red" ? redNumbers : blueNumbers;
    if (nums.length >= MAX_PER_TEAM) return;
    let n = 1;
    while (nums.includes(n)) n++;
    nums.push(n);
    nums.sort((a, b) => a - b);
    const el = document.createElement("div");
    el.className = "entity " + (team === "red" ? "entity--red" : "entity--blue");
    el.dataset.kind = team;
    el.dataset.num = String(n);
    el.textContent = String(n);
    const y = 12 + (nums.length - 1) * 8;
    const x = team === "red" ? 12 : 88;
    Object.assign(el.style, pctToStyle(x, y));
    bindDrag(el);
    entitiesLayer.appendChild(el);
    updateStatus();
  }

  function removePlayer(team) {
    const nums = team === "red" ? redNumbers : blueNumbers;
    if (!nums.length) return;
    const last = nums[nums.length - 1];
    nums.pop();
    const el = entitiesLayer.querySelector(`[data-kind="${team}"][data-num="${last}"]`);
    if (el) el.remove();
    updateStatus();
  }

  function rebuildEntitiesFromState(state) {
    entitiesLayer.querySelectorAll('[data-kind="red"],[data-kind="blue"]').forEach((e) => e.remove());
    redNumbers = [];
    blueNumbers = [];
    const rk = Object.keys(state.red || {})
      .map(Number)
      .sort((a, b) => a - b);
    const bk = Object.keys(state.blue || {})
      .map(Number)
      .sort((a, b) => a - b);
    rk.forEach((n) => {
      redNumbers.push(n);
      const el = document.createElement("div");
      el.className = "entity entity--red";
      el.dataset.kind = "red";
      el.dataset.num = String(n);
      el.textContent = String(n);
      bindDrag(el);
      entitiesLayer.appendChild(el);
    });
    bk.forEach((n) => {
      blueNumbers.push(n);
      const el = document.createElement("div");
      el.className = "entity entity--blue";
      el.dataset.kind = "blue";
      el.dataset.num = String(n);
      el.textContent = String(n);
      bindDrag(el);
      entitiesLayer.appendChild(el);
    });
    ensureDisc();
    applyState(state);
  }

  function firstFrameOfTree(node) {
    if (node && node.frames && node.frames.length) return node.frames[0];
    return null;
  }

  function buildTimelineFromPath(root, pathDigits) {
    const out = [];
    let n = root;
    let qi = 0;
    const path = pathDigits || [];
    if (!n || !n.frames.length) return { ok: false, error: "战术为空", timeline: [] };
    while (n) {
      if (n.forkIndex == null) {
        for (const f of n.frames) out.push(JSON.parse(JSON.stringify(f)));
        if (qi < path.length) {
          return { ok: false, error: "路径过长：按该路径已无更多分叉", timeline: [] };
        }
        return { ok: true, timeline: out };
      }
      const head = n.frames.slice(0, n.forkIndex + 1);
      for (const f of head) out.push(JSON.parse(JSON.stringify(f)));
      const c = path[qi];
      if (c == null) {
        return {
          ok: false,
          error: `路径不足：此处起至少还需 ${qi + 1} 段数字（当前第 ${qi + 1} 个分叉）`,
          timeline: [],
        };
      }
      const keys = Object.keys(n.branches).map(Number);
      if (!keys.includes(c)) {
        const opts = keys.sort((a, b) => a - b).join("、");
        return {
          ok: false,
          error: `第 ${qi + 1} 个分叉处不存在分支 ${c}，可选：${opts}`,
          timeline: [],
        };
      }
      n = n.branches[String(c)];
      if (!n || !n.frames.length) {
        return { ok: false, error: `分支 ${c} 无有效片段`, timeline: [] };
      }
      qi++;
    }
    return { ok: false, error: "路径与战术树不匹配", timeline: [] };
  }

  function updatePlayPathHint() {
    if (!playPathHint) return;
    if (!lastTacticTree || !lastTacticTree.frames.length) {
      playPathHint.textContent = "";
      return;
    }
    const segments = parsePath(playPathInput.value);
    const lines = [];
    let node = lastTacticTree;
    let si = 0;
    while (node && node.forkIndex != null && Object.keys(node.branches).length) {
      const keys = Object.keys(node.branches)
        .map(Number)
        .sort((a, b) => a - b);
      const minK = keys[0];
      const maxK = keys[keys.length - 1];
      const nth = si + 1;
      const chosen = segments[si];
      let line = `第${nth}个分叉：编号 ${minK}～${maxK}（共 ${keys.length} 条）`;
      if (chosen != null) {
        line += keys.includes(chosen)
          ? `，已按 ${chosen} 继续推演`
          : ` — 警告：「${chosen}」不在可选范围内`;
      }
      lines.push(line);
      if (chosen == null || !keys.includes(chosen)) break;
      node = node.branches[String(chosen)];
      si++;
    }
    if (!lines.length) {
      playPathHint.textContent =
        lastTacticTree.forkIndex == null
          ? "本战术无分叉，可不填路径。"
          : "从第一个分叉起，将逐条显示各层允许的分支编号范围。";
    } else {
      playPathHint.textContent = lines.join(" ");
    }
    const stepOn = playStepMode && playStepMode.checked;
    const tryBuild = buildTimelineFromPath(lastTacticTree, segments);
    if (!stepOn && tryBuild.ok && tryBuild.timeline.length) {
      playPathHint.textContent +=
        " 当前设置可预演完整时间轴：播放中可暂停，并用「回退」回到先前帧。";
    } else if (lastTacticTree.forkIndex != null && (stepOn || !tryBuild.ok)) {
      playPathHint.textContent +=
        " 分步或点选分叉时仅支持暂停；要可回退到任意帧，请填齐各层分支数字并取消强制分步。";
    }
  }

  function bindDrag(el) {
    let ptrId = null;
    const onMove = (e) => {
      if (e.pointerId !== ptrId || playing) return;
      const p = clientToPct(e.clientX, e.clientY);
      Object.assign(el.style, pctToStyle(p.x, p.y));
      if (recording && currentNode) currentNode.hasMoved = true;
    };
    const onUp = (e) => {
      if (e.pointerId !== ptrId) return;
      ptrId = null;
      el.releasePointerCapture(e.pointerId);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
    el.addEventListener("pointerdown", (e) => {
      if (playing) return;
      e.preventDefault();
      ptrId = e.pointerId;
      el.setPointerCapture(ptrId);
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onUp);
    });
  }

  function updateExportImportUi() {
    const hasTactic = !!(lastTacticTree && lastTacticTree.frames && lastTacticTree.frames.length);
    btnExport.disabled = !hasTactic || playing || recording || exportInProgress;
    btnImport.disabled = playing || recording || exportInProgress;
  }

  function updatePlaybackControls() {
    if (!btnPausePlay) return;
    // Allow pause/rewind controls when playing OR when finished (scrub still available)
    const activeOrFinished = playing || playFinished;
    btnPausePlay.disabled = !playing; // pause only makes sense while playing
    const scrub = activeScrub && activeScrub.timeline && activeScrub.timeline.length;
    // Rewind buttons: enabled when scrub data exists (even after playback ends)
    btnRewindOne.disabled = !scrub;
    btnPausePlay.textContent = playbackPaused ? "继续" : "暂停";
    // Stop button: only enabled while playing
    btnStopPlay.disabled = !playing;
  }

  function setPlayingUi(on) {
    playing = on;
    entitiesLayer.querySelectorAll(".entity").forEach((el) => {
      el.classList.toggle("playing", on);
    });
    btnRecord.disabled = on;
    btnFork.disabled = on || !recording;
    btnEndBranch.disabled = on || !recording;
    btnSave.disabled = on || !lastTacticTree || !lastTacticTree.frames.length;
    addRed.disabled = on;
    removeRed.disabled = on;
    addBlue.disabled = on;
    removeBlue.disabled = on;
    btnStopPlay.disabled = !on;
    if (!on) {
      playbackPaused = false;
      // Do NOT clear activeScrub here - keep it so rewind works after finish
    }
    updatePlaybackControls();
    updateExportImportUi();
  }

  function updateStatus() {
    const r = redNumbers.length;
    const b = blueNumbers.length;
    if (recording) {
      statusText.textContent = `录制中 · 红${r} 蓝${b}`;
    } else if (playing) {
      statusText.textContent = "播放中";
    } else {
      statusText.textContent = `编辑模式 · 红${r} 蓝${b}`;
    }
  }

  function updateBranchHint() {
    if (!recording || !currentNode) {
      branchHint.textContent = "";
      return;
    }
    const pid = currentNode.parent;
    if (pid && pid.forkIndex != null) {
      const keys = Object.keys(pid.branches).map(Number).sort((a, b) => a - b);
      const idx = keys.findIndex((k) => pid.branches[k] === currentNode);
      branchHint.textContent =
        idx >= 0 ? `当前分叉下：第 ${keys[idx]} 条分支` : "";
    } else {
      branchHint.textContent = currentNode.parent ? "" : "主路径录制中（未分叉）";
    }
  }

  function tickRecord() {
    if (!recording || !currentNode || playing) return;
    const st = captureState();
    currentNode.frames.push(st);
  }

  // Ask user whether to save unsaved tactic, return promise resolving to:
  // "save" | "discard" | "cancel"
  function askSaveUnsaved() {
    return new Promise((resolve) => {
      const name = currentTacticName || "未命名战术";
      const result = window.confirm(
        `当前战术「${name}」尚未保存，是否保存？\n\n确定 = 保存后继续\n取消 = 不保存，直接丢弃`
      );
      resolve(result ? "save" : "discard");
    });
  }

  async function startRecording() {
    // If there's an unsaved tactic, ask user
    const hasTactic = !!(lastTacticTree && lastTacticTree.frames && lastTacticTree.frames.length);
    if (hasTactic && !tacticSaved) {
      const choice = await askSaveUnsaved();
      if (choice === "save") {
        // Open save modal and wait for it to complete before starting recording
        openSaveModal(true);
        return; // recording will be started after save is confirmed/cancelled
      }
      // discard: clear tactic and proceed
    }
    doStartRecording();
  }

  // pendingRecordAfterSave flag: if true, start recording after save modal closes
  let pendingRecordAfterSave = false;

  function openSaveModal(pendingRecord) {
    if (!lastTacticTree || !lastTacticTree.frames.length) return;
    pendingRecordAfterSave = !!pendingRecord;
    saveNameInput.value = currentTacticName || "未命名战术";
    saveModal.hidden = false;
    saveNameInput.focus();
  }

  function closeSaveModal() {
    saveModal.hidden = true;
    if (pendingRecordAfterSave) {
      pendingRecordAfterSave = false;
      doStartRecording();
    }
  }

  function confirmSave() {
    const name = (saveNameInput.value || "").trim() || "未命名战术";
    const list = loadLibrary().filter((t) => t.name !== name);
    list.push({
      name,
      savedAt: Date.now(),
      tree: serializeTree(lastTacticTree),
    });
    list.sort((a, b) => b.savedAt - a.savedAt);
    saveLibrary(list);
    currentTacticName = name;
    tacticSaved = true;
    branchHint.textContent = `已保存「${name}」`;
    updateExportImportUi();
    closeSaveModal();
  }

  function doStartRecording() {
    ensureDisc();
    if (!redNumbers.length && !blueNumbers.length) {
      addPlayer("red");
      addPlayer("blue");
    } else {
      ensureDisc();
    }
    // Clear any previous tactic state
    lastTacticTree = null;
    tacticSaved = false;
    playFinished = false;
    activeScrub = null;
    btnPlay.disabled = true;

    recording = true;
    rootNode = createNode(null);
    currentNode = rootNode;
    recDot.classList.add("on");
    btnRecord.textContent = "停止录制";
    btnRecord.innerHTML = '<span class="rec-dot on" id="recDot"></span>停止录制';
    // Re-grab recDot reference since we replaced innerHTML
    const newRecDot = document.getElementById("recDot");

    btnFork.disabled = false;
    btnEndBranch.disabled = true;
    btnSave.disabled = false;
    recordTimer = setInterval(tickRecord, SAMPLE_MS);
    tickRecord();
    updateStatus();
    updateBranchHint();
    updatePlaybackControls();
    updateExportImportUi();
  }

  function stopRecording() {
    recording = false;
    const rd = document.getElementById("recDot");
    if (rd) rd.classList.remove("on");
    btnRecord.textContent = "录制";
    btnRecord.innerHTML = '<span class="rec-dot" id="recDot"></span>录制';

    btnFork.disabled = true;
    btnEndBranch.disabled = true;
    if (recordTimer) {
      clearInterval(recordTimer);
      recordTimer = null;
    }
    lastTacticTree = deepCloneTree(rootNode, null);
    tacticSaved = false;
    btnPlay.disabled = !lastTacticTree || !lastTacticTree.frames.length;
    currentTacticName = "";
    updateStatus();
    branchHint.textContent = lastTacticTree
      ? "录制已停止，可保存或播放"
      : "";
    updateExportImportUi();
    updatePlaybackControls();
  }

  function onFork() {
    if (!recording || !currentNode || playing) return;
    if (currentNode.frames.length < 1) {
      branchHint.textContent = "请先拖动队员产生至少一帧再设分叉";
      return;
    }
    currentNode.forkIndex = currentNode.frames.length - 1;
    const bid = currentNode.nextBranchId++;
    const child = createNode(currentNode);
    currentNode.branches[String(bid)] = child;
    currentNode = child;
    btnEndBranch.disabled = false;
    branchHint.textContent = `已设分叉，正在录制第 ${bid} 条分支`;
    updateBranchHint();
  }

  /**
   * End current branch and automatically move up to the nearest ancestor
   * that still has an open fork (i.e., the parent fork node), creating a
   * new sibling branch there.
   *
   * Behavior:
   * - If current node is a child of a fork node (parent.forkIndex != null),
   *   create a new sibling branch under the same parent (same as before).
   * - If the current node IS a fork node (it has been forked itself and we
   *   called "结束该分叉" while sitting at a child), we walk up the parent
   *   chain to find the nearest ancestor fork, and create a new branch there.
   *   This means: ending a sub-fork automatically pops up to the parent fork.
   */
  function onEndBranch() {
    if (!recording || playing) return;

    const parent = currentNode.parent;
    if (!parent || parent.forkIndex == null) {
      branchHint.textContent = "当前不在分支上，无法结束分叉";
      return;
    }

    const forkHost = parent;

    // If the current branch has not been changed since it was created,
    // treat this as an intent to exit the current fork and move up one level.
    if (isBranchFreshEmpty(currentNode)) {
      const branchKey = findBranchKey(forkHost, currentNode);
      if (branchKey != null) delete forkHost.branches[branchKey];
      if (!Object.keys(forkHost.branches).length) {
        forkHost.forkIndex = null;
        forkHost.nextBranchId = 1;
      }
      const upperForkHost = findNearestAncestorFork(forkHost.parent);
      if (!upperForkHost) {
        branchHint.textContent = "已到最外层分叉，无法继续结束父分叉";
        return;
      }
      const bid = upperForkHost.nextBranchId++;
      const sibling = createNode(upperForkHost);
      upperForkHost.branches[String(bid)] = sibling;
      currentNode = sibling;
      const snap = upperForkHost.frames[upperForkHost.forkIndex];
      if (snap) applyState(snap);
      tickRecord();
      branchHint.textContent = `已结束父分叉，开始录制第 ${bid} 条分支`;
      updateBranchHint();
      return;
    }

    const bid = forkHost.nextBranchId++;
    const sibling = createNode(forkHost);
    forkHost.branches[String(bid)] = sibling;
    currentNode = sibling;
    const snap = forkHost.frames[forkHost.forkIndex];
    if (snap) applyState(snap);
    tickRecord();

    const grandparent = forkHost.parent;
    const isNested = grandparent && grandparent.forkIndex != null;
    if (isNested) {
      branchHint.textContent = `已结束子分叉，回到上层：开始录制第 ${bid} 条分支（再次点击"结束该分叉"可继续向上层）`;
    } else {
      branchHint.textContent = `已结束上一分支，开始录制第 ${bid} 条分支`;
    }
    updateBranchHint();
  }

  function loadLibrary() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveLibrary(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function exportTacticJson() {
    if (!lastTacticTree || !lastTacticTree.frames.length) return;
    const payload = {
      format: EXPORT_FORMAT,
      name: currentTacticName || "未命名战术",
      savedAt: Date.now(),
      tree: serializeTree(lastTacticTree),
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = sanitizeFilename(payload.name) + ".json";
    a.click();
    URL.revokeObjectURL(url);
    branchHint.textContent = `已导出「${payload.name}.json」`;
  }

  function applyImportedTactic(data) {
    const treeData = data.tree;
    lastTacticTree = deserializeTree(treeData, null);
    currentTacticName = (data.name && String(data.name).trim()) || "导入的战术";
    tacticSaved = true; // imported = treat as saved
    btnPlay.disabled = !lastTacticTree.frames.length;
    const first = firstFrameOfTree(lastTacticTree);
    if (first) rebuildEntitiesFromState(first);
    branchHint.textContent = `已导入「${currentTacticName}」`;
    updateExportImportUi();
  }

  function importTacticFromFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || ""));
        if (!isValidTacticPayload(data)) {
          throw new Error(
            "不是有效的战术 JSON（需包含 tree，且 tree.frames 为数组；可选 format: frisbee-tactic-v1）"
          );
        }
        if (!data.tree.frames.length) {
          throw new Error("战术数据为空");
        }
        applyImportedTactic(data);
      } catch (err) {
        const msg = err instanceof SyntaxError ? "JSON 解析失败" : err.message || String(err);
        window.alert("导入失败：" + msg);
      }
    };
    reader.onerror = () => window.alert("读取文件失败");
    reader.readAsText(file, "utf-8");
  }

  function syncPlaybackSpeedLabel() {
    const v = parseFloat(playSpeedSlider.value);
    const n = Number.isFinite(v) ? v : 1;
    const rounded = Math.round(n * 100) / 100;
    playSpeedLabel.textContent = rounded + "×";
  }

  function loadPlaybackSpeedPreference() {
    try {
      const raw = localStorage.getItem(PLAYBACK_SPEED_KEY);
      if (raw == null) return;
      const v = parseFloat(raw);
      if (Number.isFinite(v) && v >= 0.25 && v <= 2.5) {
        playSpeedSlider.value = String(v);
      }
    } catch {}
    syncPlaybackSpeedLabel();
  }

  function renderLibrary() {
    const list = loadLibrary();
    tacticList.innerHTML = "";
    libraryEmpty.style.display = list.length ? "none" : "block";
    const fmt = (t) => {
      const d = new Date(t);
      return d.toLocaleString();
    };
    list.forEach((item) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="name"></span><span class="meta"></span><span class="row-actions"></span>`;
      li.querySelector(".name").textContent = item.name;
      li.querySelector(".meta").textContent = fmt(item.savedAt);
      const actions = li.querySelector(".row-actions");
      const bPlay = document.createElement("button");
      bPlay.type = "button";
      bPlay.className = "btn btn--primary btn-mini";
      bPlay.textContent = "播放";
      bPlay.addEventListener("click", () => {
        libraryPanel.hidden = true;
        lastTacticTree = deserializeTree(item.tree, null);
        currentTacticName = item.name;
        tacticSaved = true;
        btnPlay.disabled = false;
        updateExportImportUi();
        openPlayModal();
      });
      const bDel = document.createElement("button");
      bDel.type = "button";
      bDel.className = "btn btn--secondary btn-mini";
      bDel.textContent = "删除";
      bDel.addEventListener("click", () => {
        const next = loadLibrary().filter((x) => x.name !== item.name);
        saveLibrary(next);
        renderLibrary();
      });
      actions.appendChild(bPlay);
      actions.appendChild(bDel);
      tacticList.appendChild(li);
    });
  }

  function openPlayModal() {
    playPathInput.value = "";
    playStepMode.checked = false;
    loadPlaybackSpeedPreference();
    playModal.hidden = false;
    updatePlayPathHint();
  }

  function closePlayModal() {
    playModal.hidden = true;
  }

  function parsePath(str) {
    if (!str || !String(str).trim()) return [];
    return String(str)
      .trim()
      .split(/[.\s]+/)
      .filter(Boolean)
      .map((x) => parseInt(x, 10))
      .filter((n) => !isNaN(n) && n >= 1);
  }

  function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(new DOMException("aborted", "AbortError"));
      const t = setTimeout(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(t);
        reject(new DOMException("aborted", "AbortError"));
      };
      signal.addEventListener("abort", onAbort);
    });
  }

  async function animateFrames(frames, signal, frameMs, recordScrub = false) {
    const ms = frameMs != null && frameMs > 0 ? frameMs : SAMPLE_MS;
    if (!frames.length) return;
    if (recordScrub) recordActiveScrubFrame(frames[0]);
    applyState(frames[0]);
    captureMediaFrame(frames[0], ms);
    for (let i = 1; i < frames.length; i++) {
      while (playbackPaused) await sleep(80, signal);
      if (signal.aborted) return;
      await sleep(ms, signal);
      if (signal.aborted) return;
      while (playbackPaused) await sleep(80, signal);
      if (signal.aborted) return;
      applyState(frames[i]);
      if (recordScrub) recordActiveScrubFrame(frames[i]);
      captureMediaFrame(frames[i], ms);
    }
  }

  async function playTimelineWithScrub(scrub, signal, frameMs) {
    const tl = scrub.timeline;
    if (!tl.length) return;
    scrub.displayIdx = 0;
    scrub.nextIdx = 1;
    applyState(tl[0]);
    captureMediaFrame(tl[0], frameMs);
    while (scrub.nextIdx < tl.length) {
      while (playbackPaused) await sleep(80, signal);
      if (signal.aborted) return;
      await sleep(frameMs, signal);
      if (signal.aborted) return;
      while (playbackPaused) await sleep(80, signal);
      if (signal.aborted) return;
      applyState(tl[scrub.nextIdx]);
      captureMediaFrame(tl[scrub.nextIdx], frameMs);
      scrub.displayIdx = scrub.nextIdx;
      scrub.nextIdx++;
    }
    // Playback reached the end naturally - mark as finished but keep scrub
    scrub.displayIdx = tl.length - 1;
  }

  async function playNodeDepthFirst(node, pathQueue, signal, frameMs, ctx) {
    if (!ctx) ctx = { forkIndex: 0 };
    if (!node || !node.frames.length) return;
    const fi = node.forkIndex;
    if (fi == null) {
      await animateFrames(node.frames, signal, frameMs, true);
      return;
    }
    const head = node.frames.slice(0, fi + 1);
    await animateFrames(head, signal, frameMs, true);
    if (signal.aborted) return;
    const keys = Object.keys(node.branches).map(Number).sort((a, b) => a - b);
    if (!keys.length) return;
    ctx.forkIndex += 1;
    const forkNum = ctx.forkIndex;
    let choice;
    if (playStepModeActive) {
      choice = await waitForkChoice(keys, signal, forkNum);
    } else if (pathQueue.length > 0) {
      choice = pathQueue.shift();
      if (!keys.includes(choice)) choice = keys[0];
    } else {
      // 默认连续播放时，自动选择第 1 条分支
      choice = keys[0];
    }
    const next = node.branches[String(choice)];
    if (next) await playNodeDepthFirst(next, pathQueue, signal, frameMs, ctx);
  }

  function waitForkChoice(keys, signal, forkNumber) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(new DOMException("aborted", "AbortError"));
      forkOverlay.hidden = false;
      if (forkBadge) forkBadge.textContent = `第 ${forkNumber} 个分叉`;
      if (forkQuestion) forkQuestion.textContent = "请选择要走哪一条分支？";
      if (forkOptionsHint) {
        forkOptionsHint.textContent =
          keys.length > 1
            ? `本处共有 ${keys.length} 条分支，可选编号：${keys.join("、")}`
            : `本处仅有 1 条分支`;
      }
      forkChoiceButtons.innerHTML = "";
      const clean = () => {
        forkOverlay.hidden = true;
        forkChoiceButtons.innerHTML = "";
        if (forkOptionsHint) forkOptionsHint.textContent = "";
      };
      keys.forEach((k) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "fork-choice-btn";
        b.setAttribute("aria-label", `选择分支 ${k}`);
        b.innerHTML = `<span class="fork-choice-btn__num">${k}</span><span class="fork-choice-btn__label">分支 ${k}</span>`;
        b.addEventListener("click", () => {
          clean();
          resolve(k);
        });
        forkChoiceButtons.appendChild(b);
      });
      const onAbort = () => {
        clean();
        reject(new DOMException("aborted", "AbortError"));
      };
      signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  async function runPlayback(options = {}) {
    if (!lastTacticTree) return;
    const exportFormat = options.exportFormat || null;
    const pathDigits = exportFormat ? [] : parsePath(playPathInput.value);
    const step = exportFormat ? true : playStepMode.checked;
    let useTimeline = false;
    let timeline = null;
    if (!step) {
      if (pathDigits.length > 0) {
        const built = buildTimelineFromPath(lastTacticTree, pathDigits);
        if (!built.ok) {
          window.alert(built.error);
          return;
        }
        timeline = built.timeline;
        useTimeline = timeline.length > 0;
      } else {
        const built0 = buildTimelineFromPath(lastTacticTree, []);
        if (built0.ok && built0.timeline.length) {
          timeline = built0.timeline;
          useTimeline = true;
        }
      }
    }
    const first = firstFrameOfTree(lastTacticTree);
    if (first) rebuildEntitiesFromState(first);
    const ac = new AbortController();
    playAbort = ac;
    playbackPaused = false;
    playFinished = false;
    // Prepare scrub timeline for playback
    activeScrub = null;
    mediaExportSession = exportFormat ? createMediaExportSession(exportFormat) : null;
    closePlayModal();
    closeExportModal();
    setPlayingUi(true);
    updateStatus();
    playStepModeActive = step;
    playPathQueue = pathDigits.slice();
    const speed = parseFloat(playSpeedSlider.value);
    const sp = Number.isFinite(speed) && speed > 0 ? speed : 1;
    const frameMs = SAMPLE_MS / sp;
    try {
      if (useTimeline && timeline) {
        activeScrub = { timeline };
        updatePlaybackControls();
        await playTimelineWithScrub(activeScrub, ac.signal, frameMs);
      } else {
        activeScrub = { timeline: [], displayIdx: 0, nextIdx: 1 };
        updatePlaybackControls();
        await playNodeDepthFirst(lastTacticTree, playPathQueue, ac.signal, frameMs, {
          forkIndex: 0,
        });
      }
    } catch (e) {
      if (e.name !== "AbortError") console.error(e);
    }
    // Determine if we finished naturally vs. were stopped
    const wasAborted = ac.signal.aborted;
    playbackPaused = false;
    setPlayingUi(false);

    if (!wasAborted && activeScrub && activeScrub.timeline) {
      // Natural finish: keep scrub so rewind buttons remain usable
      playFinished = true;
      branchHint.textContent = currentTacticName
        ? `战术「${currentTacticName}」播放结束 · 可使用回退按钮回看`
        : "播放结束 · 可使用回退按钮回看";
    } else {
      // Stopped manually: clear scrub
      activeScrub = null;
      playFinished = false;
      branchHint.textContent = currentTacticName ? `战术「${currentTacticName}」已停止` : "已停止";
    }
    updateStatus();
    playAbort = null;
    updatePlaybackControls();
    if (mediaExportSession) {
      mediaExportSession.stoppedEarly = wasAborted;
      try {
        await exportMediaSession(mediaExportSession);
      } catch (err) {
        mediaExportSession = null;
        exportInProgress = false;
        updateExportImportUi();
        window.alert((err && err.message) || "导出失败");
      }
    }
  }

  function stopPlayback() {
    if (playAbort) playAbort.abort();
    forkOverlay.hidden = true;
    activeScrub = null;
    playFinished = false;
    playbackPaused = false;
    updatePlaybackControls();
  }

  // ---- Event listeners ----

  btnRecord.addEventListener("click", () => {
    if (playing) return;
    if (recording) {
      stopRecording();
    } else {
      startRecording();
    }
  });

  btnFork.addEventListener("click", onFork);
  btnEndBranch.addEventListener("click", onEndBranch);

  // btnExitForkUp is hidden; keep listener harmless
  if (btnExitForkUp) btnExitForkUp.addEventListener("click", () => {});

  btnPausePlay.addEventListener("click", () => {
    if (!playing) return;
    playbackPaused = !playbackPaused;
    updatePlaybackControls();
  });

  btnRewindOne.addEventListener("click", () => {
    if (!activeScrub || !activeScrub.timeline) return;
    if (activeScrub.displayIdx === undefined) activeScrub.displayIdx = activeScrub.timeline.length - 1;
    // Pause if currently playing
    if (playing) playbackPaused = true;
    if (activeScrub.displayIdx <= 0) return;
    activeScrub.displayIdx -= 1;
    activeScrub.nextIdx = activeScrub.displayIdx + 1;
    applyState(activeScrub.timeline[activeScrub.displayIdx]);
    updatePlaybackControls();
  });

  playPathInput.addEventListener("input", updatePlayPathHint);
  playStepMode.addEventListener("change", updatePlayPathHint);

  btnSave.addEventListener("click", () => {
    if (recording) {
      branchHint.textContent = "请先停止录制再保存";
      return;
    }
    openSaveModal(false);
  });

  saveCancel.addEventListener("click", () => {
    if (pendingRecordAfterSave) {
      // User cancelled save dialog that appeared before recording — discard tactic and start fresh
      pendingRecordAfterSave = false;
      saveModal.hidden = true;
      doStartRecording();
    } else {
      closeSaveModal();
    }
  });
  saveConfirm.addEventListener("click", confirmSave);

  btnExport.addEventListener("click", () => openExportModal());
  exportCancel.addEventListener("click", closeExportModal);
  exportJsonOption.addEventListener("click", () => {
    closeExportModal();
    exportTacticJson();
  });
  exportGifOption.addEventListener("click", () => startMediaExport("gif"));
  exportVideoOption.addEventListener("click", () => startMediaExport("video"));
  btnImport.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", () => {
    const f = importFile.files && importFile.files[0];
    importFile.value = "";
    if (f) importTacticFromFile(f);
  });

  playSpeedSlider.addEventListener("input", () => {
    syncPlaybackSpeedLabel();
    try {
      localStorage.setItem(PLAYBACK_SPEED_KEY, playSpeedSlider.value);
    } catch {}
  });

  btnLibrary.addEventListener("click", () => {
    renderLibrary();
    libraryPanel.hidden = false;
  });
  libraryBackdrop.addEventListener("click", () => {
    libraryPanel.hidden = true;
  });

  btnPlay.addEventListener("click", () => {
    if (!lastTacticTree || playing) return;
    openPlayModal();
  });
  playCancel.addEventListener("click", closePlayModal);
  playStart.addEventListener("click", () => {
    runPlayback();
  });

  btnStopPlay.addEventListener("click", stopPlayback);

  addRed.addEventListener("click", () => addPlayer("red"));
  removeRed.addEventListener("click", () => removePlayer("red"));
  addBlue.addEventListener("click", () => addPlayer("blue"));
  removeBlue.addEventListener("click", () => removePlayer("blue"));

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!saveModal.hidden) {
        if (pendingRecordAfterSave) {
          pendingRecordAfterSave = false;
          saveModal.hidden = true;
          doStartRecording();
        } else {
          closeSaveModal();
        }
      }
      if (!playModal.hidden) closePlayModal();
      if (!exportModal.hidden) closeExportModal();
      if (!libraryPanel.hidden) libraryPanel.hidden = true;
    }
  });

  ensureDisc();
  updateStatus();
  btnPlay.disabled = true;
  loadPlaybackSpeedPreference();
  updateExportImportUi();
  updatePlaybackControls();
})();
