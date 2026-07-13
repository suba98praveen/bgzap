// Homepage.js
(function () {
  if (typeof fabric === "undefined") {
    console.error("Fabric.js is required before Homepage.js");
    return;
  }

  const $ = id => document.getElementById(id);
  const on = (el, ev, fn) => {
    if (el) el.addEventListener(ev, fn);
  };

  const API_URL = "";

  function trackEvent(eventName, params = {}) {
    if (typeof window.gtag !== "function") return;

    window.gtag("event", eventName, {
      app_name: "BG Remover Kit",
      ...params
    });
  }

  const canvas = new fabric.Canvas("editCanvas", {
    backgroundColor: "#ffffff",
    preserveObjectStacking: true,
    selection: true
  });

  let currentMode = "select";
  let zoomLevel = 1;

  let history = [];
  let historyIndex = -1;
  let isRestoring = false;
  let historyTimer = null;

  let isTransparentBg = false;
  let lastBgMode = "fit";
  let lastSelectedImg = null;
  let lastPointer = null;

  let cropTarget = null;
  let cropRect = null;

  let manualBgActive = false;
  let manualBgMode = "remove";
  let manualBgTarget = null;
  let manualBgIsPainting = false;

  let eraserIsDragging = false;
  let eraserLastPoint = null;
  let eraserDidErase = false;
let rasterDrawLayer = null;

let isUpscaling = false;
let isRemovingBackground = false;

let processingTimer = null;
let processingStartedAt = 0;
let fakeProgress = 0;
let activeProcessingController = null;
let activeProcessingType = "";

function formatElapsed(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function ensureProcessingOverlay() {
  let overlay = document.getElementById("processingOverlay");

  if (overlay) return overlay;

  overlay = document.createElement("div");
  overlay.id = "processingOverlay";

  overlay.innerHTML = `
    <div class="processing-card">
      <div class="processing-spinner"></div>
      <h3 id="processingTitle">Processing...</h3>
      <p id="processingSubtitle">Please wait</p>
      <p id="processingWindowNote" class="processing-window-note">
        Please do not close this window. Stay on this page until processing finishes.
      </p>

      <div class="processing-progress-wrap">
        <div id="processingProgressBar" class="processing-progress-bar"></div>
      </div>

      <div class="processing-meta">
        <span id="processingPercent">0%</span>
      </div>

      <button id="processingCancelBtn" class="processing-cancel-btn" type="button">
        Cancel
      </button>
    </div>
  `;

  const style = document.createElement("style");
  style.innerHTML = `
    #processingOverlay {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.72);
      backdrop-filter: blur(6px);
      z-index: 999999;
      align-items: center;
      justify-content: center;
    }

    #processingOverlay.active {
      display: flex;
    }

    .processing-card {
      width: 340px;
      max-width: 90%;
      background: #1a1a2e;
      border: 1px solid #2a2a3e;
      border-radius: 20px;
      padding: 28px 24px;
      text-align: center;
      color: #fff;
      box-shadow: 0 30px 90px rgba(0,0,0,0.65);
    }

    .processing-spinner {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      border: 5px solid #2d2d50;
      border-top-color: #6c5aff;
      margin: 0 auto 18px;
      animation: processingSpin 0.9s linear infinite;
    }

    @keyframes processingSpin {
      to { transform: rotate(360deg); }
    }

    .processing-card h3 {
      font-size: 19px;
      margin-bottom: 8px;
    }

    .processing-card p {
      color: #94a3b8;
      font-size: 13px;
      margin-bottom: 12px;
    }

    .processing-window-note {
      margin: -2px 0 18px;
      padding: 9px 10px;
      border-radius: 10px;
      background: rgba(108, 90, 255, 0.12);
      color: #d9d6ff !important;
      font-size: 12px !important;
      line-height: 1.45;
      border: 1px solid rgba(108, 90, 255, 0.25);
    }

    .processing-progress-wrap {
      width: 100%;
      height: 10px;
      background: #26263a;
      border-radius: 999px;
      overflow: hidden;
      margin-bottom: 10px;
    }

    .processing-progress-bar {
      width: 0%;
      height: 100%;
      background: linear-gradient(135deg, #6b5cff, #4338ff);
      border-radius: 999px;
      transition: width 0.35s ease;
    }

    .processing-meta {
      display: flex;
      justify-content: center;
      color: #cbd5e1;
      font-size: 12px;
    }

    .processing-cancel-btn {
      width: 100%;
      margin-top: 16px;
      padding: 10px 14px;
      border: 1px solid rgba(255, 107, 107, 0.45);
      border-radius: 12px;
      background: rgba(255, 107, 107, 0.12);
      color: #ffb4b4;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: 0.2s ease;
    }

    .processing-cancel-btn:hover {
      background: rgba(255, 107, 107, 0.22);
      border-color: rgba(255, 107, 107, 0.75);
      color: #ffffff;
    }

    .processing-cancel-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
  `;

  document.head.appendChild(style);
  document.body.appendChild(overlay);

  const cancelBtn = overlay.querySelector("#processingCancelBtn");
  if (cancelBtn) {
    cancelBtn.addEventListener("click", cancelActiveProcessing);
  }

  return overlay;
}


function cancelActiveProcessing() {
  if (!activeProcessingController) {
    hideProcessingOverlay();
    showNotification("Processing cancelled.");
    return;
  }

  try {
    activeProcessingController.abort();
  } catch (e) {
    console.warn("Abort failed", e);
  }

  activeProcessingController = null;
  activeProcessingType = "";

  isRemovingBackground = false;
  isUpscaling = false;
  setAiButtonsDisabled(false);
  hideProcessingOverlay("Processing cancelled.");
}

function createProcessingController(type) {
  if (activeProcessingController) {
    try {
      activeProcessingController.abort();
    } catch (e) {
      console.warn("Previous abort failed", e);
    }
  }

  activeProcessingController = new AbortController();
  activeProcessingType = type || "processing";

  return activeProcessingController;
}

function clearProcessingController(controller) {
  if (!controller || controller === activeProcessingController) {
    activeProcessingController = null;
    activeProcessingType = "";
  }
}

function showProcessingOverlay(title, subtitle, cancelLabel = "Cancel", windowNote = "Please do not close this window. Stay on this page until processing finishes.") {
  const overlay = ensureProcessingOverlay();

  const titleEl = document.getElementById("processingTitle");
  const subtitleEl = document.getElementById("processingSubtitle");
  const percentEl = document.getElementById("processingPercent");
  const barEl = document.getElementById("processingProgressBar");
  const cancelBtn = document.getElementById("processingCancelBtn");
  const windowNoteEl = document.getElementById("processingWindowNote");

  if (titleEl) titleEl.textContent = title || "Processing...";
  if (subtitleEl) subtitleEl.textContent = subtitle || "Please wait until complete";
  if (windowNoteEl) windowNoteEl.textContent = windowNote;
  if (cancelBtn) {
    cancelBtn.textContent = cancelLabel || "Cancel";
    cancelBtn.disabled = false;
  }

  processingStartedAt = Date.now();
  fakeProgress = 3;

  if (percentEl) percentEl.textContent = "3%";
  if (barEl) barEl.style.width = "3%";

  overlay.classList.add("active");

  clearInterval(processingTimer);

  processingTimer = setInterval(() => {
    const elapsed = Date.now() - processingStartedAt;

    // Fake progress: slowly goes up to 95%, then waits until real request completes
    if (fakeProgress < 95) {
      fakeProgress += elapsed > 30000 ? 1 : 2;
      fakeProgress = Math.min(fakeProgress, 95);
    }

    if (percentEl) percentEl.textContent = `${fakeProgress}%`;
    if (barEl) barEl.style.width = `${fakeProgress}%`;
  }, 1000);
}


function setAiButtonsDisabled(disabled) {
  const removeBtn = $("removeBgBtn");
  const upscaleImageBtn = $("upscaleImageBtn");
  const uploadBtn = $("uploadImageBtn");

  [removeBtn, upscaleImageBtn, uploadBtn].forEach(btn => {
    if (!btn) return;
    btn.disabled = disabled;
    btn.style.opacity = disabled ? "0.55" : "";
    btn.style.cursor = disabled ? "not-allowed" : "";
  });

  document.querySelectorAll("#upscaleOptions .upscale-option").forEach(btn => {
    btn.disabled = disabled;
    btn.style.opacity = disabled ? "0.55" : "";
    btn.style.cursor = disabled ? "not-allowed" : "";
  });
}

function getUpscaleWaitMessage(factor) {
  if (factor >= 4) {
    return "4x upscaling is CPU-heavy and may take longer on this server. Please wait or tap cancel to stop the request.";
  }

  if (factor >= 2) {
    return "2x upscaling can take a little longer. Please wait or tap cancel to stop the request.";
  }

  return "Please wait until processing is complete.";
}

function hideProcessingOverlay(successMessage) {
  const overlay = document.getElementById("processingOverlay");
  const percentEl = document.getElementById("processingPercent");
  const barEl = document.getElementById("processingProgressBar");

  clearInterval(processingTimer);
  processingTimer = null;

  if (percentEl) percentEl.textContent = "100%";
  if (barEl) barEl.style.width = "100%";

  setTimeout(() => {
    if (overlay) overlay.classList.remove("active");
    if (successMessage) showNotification(successMessage);
  }, 400);
}

  let layerSingleClickTimer = null;
  let draggedLayerObj = null;

  const MAX_HISTORY = 100;

  function fixWrapper() {
    const w = canvas.wrapperEl;
    if (!w) return;

    const canvasWrapper = document.querySelector(".canvas-wrapper");
    const logicalWidth = canvas.getWidth();
    const logicalHeight = canvas.getHeight();

    let availableWidth = logicalWidth;

    if (canvasWrapper) {
      const wrapperWidth = canvasWrapper.clientWidth || logicalWidth;
      availableWidth = Math.max(260, wrapperWidth - 16);
    }

    const displayScale = Math.min(1, availableWidth / logicalWidth);
    const displayWidth = Math.round(logicalWidth * displayScale);
    const displayHeight = Math.round(logicalHeight * displayScale);

    w.style.padding = "0";
    w.style.margin = "0 auto";
    w.style.border = "none";
    w.style.boxShadow = "none";
    w.style.background = "transparent";
    w.style.borderRadius = "12px";
    w.style.display = "block";
    w.style.position = "relative";
    w.style.overflow = "hidden";
    w.style.setProperty("width", displayWidth + "px", "important");
    w.style.setProperty("height", displayHeight + "px", "important");
    w.style.setProperty("max-width", "100%", "important");
    w.style.flex = "0 0 auto";

    [canvas.lowerCanvasEl, canvas.upperCanvasEl].forEach(el => {
      if (!el) return;
      el.style.margin = "0";
      el.style.padding = "0";
      el.style.borderRadius = "12px";
      el.style.display = "block";
      el.style.left = "0";
      el.style.top = "0";
      el.style.setProperty("width", displayWidth + "px", "important");
      el.style.setProperty("height", displayHeight + "px", "important");
      el.style.setProperty("max-width", "100%", "important");
    });

    canvas.calcOffset();
  }

  function fitCanvasToMobile() {
    fixWrapper();
    canvas.calcOffset();
    canvas.requestRenderAll();
    refreshBrushCursor();
  }

  function showNotification(msg) {
    const old = document.querySelector(".notification-toast");
    if (old) old.remove();

    const t = document.createElement("div");
    t.className = "notification-toast";
    t.textContent = msg;
    document.body.appendChild(t);

    setTimeout(() => {
      t.style.opacity = "0";
      t.style.transform = "translateY(20px)";
      setTimeout(() => t.remove(), 300);
    }, 2500);
  }

  function isTyping(t) {
    if (!t) return false;
    const tag = t.tagName ? t.tagName.toLowerCase() : "";
    return tag === "input" || tag === "textarea" || tag === "select" || t.isContentEditable;
  }

  function getClientPoint(e) {
    const src = e && e.touches && e.touches.length ? e.touches[0] : e;
    return {
      clientX: src ? src.clientX : 0,
      clientY: src ? src.clientY : 0
    };
  }

  function getRawPointer(e) {
    canvas.calcOffset();

    const upper = canvas.upperCanvasEl || canvas.getElement();
    const rect = upper.getBoundingClientRect();
    const c = getClientPoint(e);

    const sx = rect.width ? upper.width / rect.width : 1;
    const sy = rect.height ? upper.height / rect.height : 1;

    return new fabric.Point(
      (c.clientX - rect.left) * sx,
      (c.clientY - rect.top) * sy
    );
  }

  function getCanvasPointer(e) {
    const raw = getRawPointer(e);
    const vp = canvas.viewportTransform || fabric.iMatrix;

    return fabric.util.transformPoint(
      raw,
      fabric.util.invertTransform(vp)
    );
  }

  function isBgObj(obj) {
    return obj && obj.isBackgroundImage === true;
  }

  function getBgObj() {
    return canvas.getObjects().find(o => isBgObj(o)) || null;
  }

  function getActiveImg() {
    const o = canvas.getActiveObject();
    return o && o.type === "image" ? o : null;
  }

  function getPreferredImg() {
    const active = getActiveImg();
    if (active) return active;

    if (
      lastSelectedImg &&
      lastSelectedImg.type === "image" &&
      canvas.getObjects().includes(lastSelectedImg)
    ) {
      return lastSelectedImg;
    }

    const imgs = canvas
      .getObjects()
      .filter(o => o.type === "image" && !o.tempCropOverlay);

    return imgs.length ? imgs[imgs.length - 1] : null;
  }

  function normalizeImgMeta(img, src, restore) {
    img.set({
      sourceSrc: src,
      restoreSource: restore || src,
      lockScalingFlip: true,
      objectCaching: false
    });

    img._sourceSrc = src;
    img._restoreSource = restore || src;
  }

  function ensureBgAtBack() {
    if (isRestoring) return;
    const bg = getBgObj();
    if (bg) canvas.sendToBack(bg);
  }

  function getHistoryJSON() {
    return JSON.stringify(
      canvas.toJSON([
        "id",
        "name",
        "selectable",
        "evented",
        "isBackgroundImage",
        "sourceSrc",
        "restoreSource",
        "isDrawPath",
        "isRasterDrawLayer",
        "lockMovementX",
        "lockMovementY",
        "lockScalingX",
        "lockScalingY",
        "lockRotation",
        "hasControls",
        "hasBorders",
        "cropX",
        "cropY",
        "erasable",
        "eraser"
      ])
    );
  }

  function updateUndoRedo() {
    if ($("undoBtn")) $("undoBtn").disabled = historyIndex <= 0;
    if ($("redoBtn")) $("redoBtn").disabled = historyIndex >= history.length - 1;
  }

  function saveHistory() {
    if (isRestoring || cropRect) return;

    try {
      const json = getHistoryJSON();
      if (history[historyIndex] === json) return;

      history = history.slice(0, historyIndex + 1);
      history.push(json);

      if (history.length > MAX_HISTORY) history.shift();

      historyIndex = history.length - 1;
      updateUndoRedo();
    } catch (e) {
      console.warn("History save error", e);
    }
  }

  function queueSave() {
    if (isRestoring || cropRect) return;
    clearTimeout(historyTimer);
    historyTimer = setTimeout(saveHistory, 80);
  }

  function restoreHistory(idx) {
    if (idx < 0 || idx >= history.length) return;

    cancelCrop(false);
    stopManualBgEdit(false, false);

    try {
      isRestoring = true;
      historyIndex = idx;

      canvas.loadFromJSON(JSON.parse(history[idx]), () => {
        isRestoring = false;
        rasterDrawLayer = null;

        canvas.renderAll();
        updateLayerList();
        updateProperties();
        updateUndoRedo();
      });
    } catch (e) {
      isRestoring = false;
      console.warn(e);
    }
  }

  function undo() {
    if (historyIndex > 0) {
      restoreHistory(historyIndex - 1);
      showNotification("↩️ Undo");
    } else {
      showNotification("⚠️ Nothing to undo");
    }
  }

  function redo() {
    if (historyIndex < history.length - 1) {
      restoreHistory(historyIndex + 1);
      showNotification("↪️ Redo");
    } else {
      showNotification("⚠️ Nothing to redo");
    }
  }

  on($("undoBtn"), "click", undo);
  on($("redoBtn"), "click", redo);

  function clearBrushCursor() {
    if (canvas.contextTop) canvas.clearContext(canvas.contextTop);
  }

  function getBrushRadius() {
    if (
      manualBgActive &&
      (currentMode === "manualRemove" || currentMode === "manualRecover")
    ) {
      return $("manualBrushSize")
        ? parseInt($("manualBrushSize").value, 10) || 24
        : 24;
    }

    if (currentMode === "erase") {
      return $("brushSize") ? parseInt($("brushSize").value, 10) || 8 : 8;
    }

    return 0;
  }

  function drawBrushCursor(e) {
    if (currentMode === "draw") return;

    clearBrushCursor();

    if (
      !e ||
      !["manualRemove", "manualRecover", "erase"].includes(currentMode) ||
      !canvas.contextTop
    ) {
      return;
    }

    const raw = getRawPointer(e);
    const r = Math.max(2, getBrushRadius() * zoomLevel);
    const ctx = canvas.contextTop;

    ctx.save();
    ctx.beginPath();
    ctx.arc(raw.x, raw.y, r, 0, Math.PI * 2);

    if (currentMode === "manualRemove") {
      ctx.strokeStyle = "rgba(255,100,100,0.95)";
    } else if (currentMode === "manualRecover") {
      ctx.strokeStyle = "rgba(52,211,153,0.95)";
    } else {
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
    }

    ctx.lineWidth = 2;
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 4;
    ctx.stroke();
    ctx.restore();
  }

  function refreshBrushCursor() {
    if (lastPointer) drawBrushCursor(lastPointer);
  }

  function updateBrushSize() {
    const size = $("brushSize")
      ? parseInt($("brushSize").value, 10) || 8
      : 8;

    if ($("brushSizeLabel")) $("brushSizeLabel").textContent = size;

    if (canvas.freeDrawingBrush) canvas.freeDrawingBrush.width = size;

    refreshBrushCursor();
  }

  on($("brushSize"), "input", updateBrushSize);

  function getDrawObjects() {
    return canvas.getObjects().filter(o => o.isDrawPath === true);
  }

  function rasterizeDrawingsForErasing() {
    const drawObjs = getDrawObjects();

    if (!drawObjs.length) {
      rasterDrawLayer = null;
      return null;
    }

    if (
      drawObjs.length === 1 &&
      drawObjs[0].isRasterDrawLayer === true &&
      drawObjs[0]._eraseCanvas
    ) {
      rasterDrawLayer = drawObjs[0];
      return rasterDrawLayer;
    }

    const off = document.createElement("canvas");
    off.width = canvas.getWidth();
    off.height = canvas.getHeight();

    const ctx = off.getContext("2d");
    ctx.clearRect(0, 0, off.width, off.height);

    drawObjs.forEach(obj => {
      try {
        ctx.save();
        obj.render(ctx);
        ctx.restore();
      } catch (e) {
        console.warn("Drawing rasterize failed", e);
      }
    });

    const allObjects = canvas.getObjects();
    const indexes = drawObjs
      .map(o => allObjects.indexOf(o))
      .filter(i => i >= 0);

    const firstIndex = indexes.length
      ? Math.min(...indexes)
      : canvas.getObjects().length;

    drawObjs.forEach(obj => {
      if (canvas.getObjects().includes(obj)) canvas.remove(obj);
    });

    rasterDrawLayer = new fabric.Image(off, {
      left: 0,
      top: 0,
      originX: "left",
      originY: "top",
      scaleX: 1,
      scaleY: 1,
      selectable: false,
      evented: false,
      objectCaching: false,
      name: "Pen Drawing",
      isDrawPath: true,
      isRasterDrawLayer: true,
      erasable: false
    });

    rasterDrawLayer._eraseCanvas = off;

    canvas.add(rasterDrawLayer);

    if (firstIndex >= 0 && canvas.moveTo) {
      canvas.moveTo(rasterDrawLayer, firstIndex);
    }

    canvas.requestRenderAll();
    updateLayerList();

    return rasterDrawLayer;
  }

  function activateEraserBrush() {
    eraserIsDragging = false;
    eraserLastPoint = null;
    eraserDidErase = false;

    canvas.isDrawingMode = false;
    canvas.selection = false;
    canvas.defaultCursor = "crosshair";
    canvas.discardActiveObject();

    canvas.forEachObject(o => {
      o.selectable = false;
      o.evented = false;
      o.erasable = false;
    });

    rasterizeDrawingsForErasing();

    showNotification("🧽 Eraser active. Click and drag to erase touched drawing area only.");
  }

  function eraseRasterDrawingAt(fromPoint, toPoint) {
    const layer = rasterDrawLayer || rasterizeDrawingsForErasing();

    if (!layer || !layer._eraseCanvas) return;

    const brushSize = $("brushSize")
      ? parseInt($("brushSize").value, 10) || 8
      : 8;

    const radius = Math.max(2, brushSize / Math.max(zoomLevel, 0.01));
    const ctx = layer._eraseCanvas.getContext("2d");

    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = radius * 2;

    ctx.beginPath();
    ctx.moveTo(fromPoint.x, fromPoint.y);
    ctx.lineTo(toPoint.x, toPoint.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(toPoint.x, toPoint.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (layer.setElement) {
      layer.setElement(layer._eraseCanvas);
    } else {
      layer._element = layer._eraseCanvas;
      layer._originalElement = layer._eraseCanvas;
    }

    layer.dirty = true;
    layer.setCoords();

    canvas.requestRenderAll();
    eraserDidErase = true;
  }

  function setToolMode(mode) {
    clearBrushCursor();
    cancelCrop(false);

    if (mode === "manualRemove" || mode === "manualRecover") {
      startManualBgEdit(mode);
      return;
    }

    if (mode === "manualStop") {
      stopManualBgEdit(true);
      return;
    }

    stopManualBgEdit(false, false);

    currentMode = mode;

    document.querySelectorAll(".tool-btn[data-tool]").forEach(b => {
      b.classList.remove("active");
    });

    const active = document.querySelector(`.tool-btn[data-tool="${mode}"]`);
    if (active) active.classList.add("active");

    canvas.isDrawingMode = false;
    canvas.selection = true;
    canvas.defaultCursor = "default";

    canvas.forEachObject(o => {
      o.erasable = false;

      if (!isBgObj(o)) {
        o.selectable = true;
        o.evented = true;
      }
    });

    if (mode === "select") {
      canvas.selection = true;
      canvas.defaultCursor = "default";
    }

    if (mode === "move") {
      canvas.selection = false;
      canvas.defaultCursor = "grab";
    }

    if (mode === "draw") {
      rasterDrawLayer = null;
      eraserIsDragging = false;
      eraserLastPoint = null;
      eraserDidErase = false;

      canvas.selection = false;
      canvas.isDrawingMode = true;
      canvas.defaultCursor = "crosshair";

      canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
      canvas.freeDrawingBrush.color = $("drawColor")
        ? $("drawColor").value
        : "#6c5aff";

      canvas.freeDrawingBrush.width = $("brushSize")
        ? parseInt($("brushSize").value, 10) || 8
        : 8;

      canvas.forEachObject(o => {
        if (!isBgObj(o)) {
          o.selectable = false;
          o.evented = false;
        }
      });
    }

    if (mode === "text") {
      canvas.selection = false;
      canvas.defaultCursor = "text";
    }

    if (mode === "erase") {
      activateEraserBrush();
    }

    canvas.renderAll();
    refreshBrushCursor();
  }

  document.querySelectorAll(".tool-btn[data-tool]").forEach(b => {
    b.addEventListener("click", () => {
      if (
        [
          "shapeGalleryBtn",
          "manualRemoveBtn",
          "manualRecoverBtn",
          "manualStopBtn"
        ].includes(b.id)
      ) {
        return;
      }

      setToolMode(b.dataset.tool);
    });
  });

  function updateDrawBrush() {
    if (!canvas.freeDrawingBrush || currentMode !== "draw") {
      canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    }

    canvas.freeDrawingBrush.color = $("drawColor")
      ? $("drawColor").value
      : "#6c5aff";

    canvas.freeDrawingBrush.width = $("brushSize")
      ? parseInt($("brushSize").value, 10) || 8
      : 8;
  }

  on($("drawColor"), "input", updateDrawBrush);

  canvas.on("path:created", e => {
    const path = e.path;

    if (path) {
      path.set({
        isDrawPath: true,
        name: "Pen Drawing",
        selectable: true,
        evented: true,
        erasable: false
      });
    }

    rasterDrawLayer = null;

    saveHistory();
    updateLayerList();
    updateProperties();
    updateDrawBrush();

    showNotification("✏️ Drawing added");
  });

  canvas.on("mouse:down", opt => {
    if (
      manualBgActive &&
      (currentMode === "manualRemove" || currentMode === "manualRecover")
    ) {
      manualBgIsPainting = true;
      paintManualBg(opt.e);
      return;
    }

    if (currentMode === "erase") {
      eraserIsDragging = true;
      eraserDidErase = false;

      const p = getCanvasPointer(opt.e);
      eraserLastPoint = p;

      eraseRasterDrawingAt(p, p);
      return;
    }

    if (currentMode === "text") {
      const p = getCanvasPointer(opt.e);

      const text = new fabric.IText("Edit me", {
        left: p.x - 20,
        top: p.y - 20,
        fontSize: $("fontSize")
          ? parseInt($("fontSize").value, 10) || 32
          : 32,
        fontFamily: $("fontFamily") ? $("fontFamily").value : "Arial",
        fill: $("fontColor") ? $("fontColor").value : "#000000",
        selectable: true,
        evented: true,
        name: "Text"
      });

      canvas.add(text);
      canvas.setActiveObject(text);
      canvas.renderAll();

      saveHistory();
      updateLayerList();
      updateProperties();

      setToolMode("select");
    }
  });

  canvas.on("mouse:move", opt => {
    lastPointer = opt.e;
    drawBrushCursor(opt.e);

    if (currentMode === "erase") {
      if (eraserIsDragging && eraserLastPoint) {
        const p = getCanvasPointer(opt.e);
        eraseRasterDrawingAt(eraserLastPoint, p);
        eraserLastPoint = p;
      }

      return;
    }

    if (
      manualBgActive &&
      (currentMode === "manualRemove" || currentMode === "manualRecover") &&
      manualBgIsPainting
    ) {
      paintManualBg(opt.e);
    }
  });

  canvas.on("mouse:out", () => {
    lastPointer = null;
    clearBrushCursor();
  });

  canvas.on("mouse:up", () => {
    if (currentMode === "erase") {
      if (eraserIsDragging) {
        eraserIsDragging = false;
        eraserLastPoint = null;

        if (eraserDidErase) {
          eraserDidErase = false;

          saveHistory();
          updateLayerList();
          updateProperties();

          showNotification("✅ Drawing area erased");
        }
      }

      return;
    }

    if (
      manualBgActive &&
      (currentMode === "manualRemove" || currentMode === "manualRecover")
    ) {
      if (manualBgIsPainting) {
        manualBgIsPainting = false;

        saveHistory();

        showNotification(
          manualBgMode === "remove"
            ? "✅ Manual remove applied"
            : "✅ Manual recover applied"
        );
      }
    }
  });

  function addImageFromSrc(src) {
    fabric.Image.fromURL(
      src,
      img => {
        const maxDim = 300;
        const scale = Math.min(maxDim / img.width, maxDim / img.height, 1);

        img.scale(scale);

        img.set({
          left: 50 + Math.random() * 200,
          top: 50 + Math.random() * 150,
          selectable: true,
          evented: true,
          objectCaching: false,
          lockScalingFlip: true,
          name: "Image"
        });

        normalizeImgMeta(img, src, src);

        canvas.add(img);
        canvas.setActiveObject(img);
        lastSelectedImg = img;

        canvas.renderAll();

        saveHistory();
        updateLayerList();
        updateProperties();

        showNotification("🖼️ Image uploaded");
      },
      { crossOrigin: "anonymous" }
    );
  }

  on($("uploadImageBtn"), "click", () => {
    trackEvent("upload_image_click");

    if ($("fileInput")) $("fileInput").click();
  });

  on($("fileInput"), "change", function (e) {
    const files = e.target.files;

    if (!files || !files.length) return;

    const imageFiles = Array.from(files).filter(file => file.type.startsWith("image/"));

    trackEvent("upload_image_selected", {
      file_count: files.length,
      image_count: imageFiles.length
    });

    imageFiles.forEach(file => {
      const reader = new FileReader();
      reader.onload = ev => addImageFromSrc(ev.target.result);
      reader.readAsDataURL(file);
    });

    this.value = "";
  });

  const upscaleOptions = $("upscaleOptions");
  const upscaleBtn = $("upscaleImageBtn");

  function closeUpscaleOptions() {
    if (upscaleOptions) upscaleOptions.classList.remove("active");
  }

  function getUpscaleTargetImage() {
    const active = canvas.getActiveObject();

    if (active && active.type === "image" && !active.tempCropOverlay) {
      lastSelectedImg = active;
      return active;
    }

    if (
      lastSelectedImg &&
      lastSelectedImg.type === "image" &&
      canvas.getObjects().includes(lastSelectedImg)
    ) {
      return lastSelectedImg;
    }

    const imgs = canvas
      .getObjects()
      .filter(o => o.type === "image" && !o.tempCropOverlay);

    if (!imgs.length) return null;

    lastSelectedImg = imgs[imgs.length - 1];
    canvas.setActiveObject(lastSelectedImg);

    return lastSelectedImg;
  }

  on(upscaleBtn, "click", e => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const img = getUpscaleTargetImage();

    if (!img) {
      showNotification("Please select an image to upscale.");
      closeUpscaleOptions();
      return;
    }

    canvas.setActiveObject(img);
    lastSelectedImg = img;
    canvas.requestRenderAll();

    if (upscaleOptions) upscaleOptions.classList.toggle("active");
  });

  document.addEventListener("click", e => {
    if (!upscaleOptions || !upscaleOptions.classList.contains("active")) return;

    const clickedInsideOptions = upscaleOptions.contains(e.target);
    const clickedUpscaleBtn = upscaleBtn && upscaleBtn.contains(e.target);

    if (!clickedInsideOptions && !clickedUpscaleBtn) closeUpscaleOptions();
  });

  on($("upscaleCancel"), "click", e => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    closeUpscaleOptions();
  });

  document.querySelectorAll("#upscaleOptions .upscale-option").forEach(btn => {
    btn.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();

      const factor = parseInt(btn.dataset.factor, 10);

      closeUpscaleOptions();

      if (!isNaN(factor)) performUpscale(factor);
    });
  });

  function getImageObjectDataURL(obj) {
    if (!obj || obj.type !== "image") return null;

    try {
      if (obj._editCanvas) return obj._editCanvas.toDataURL("image/png");

      const el = obj.getElement ? obj.getElement() : obj._element;

      if (el) {
        const w = Math.max(
          1,
          Math.round(obj.width || el.naturalWidth || el.width || 1)
        );

        const h = Math.max(
          1,
          Math.round(obj.height || el.naturalHeight || el.height || 1)
        );

        const tmp = document.createElement("canvas");
        tmp.width = w;
        tmp.height = h;

        const ctx = tmp.getContext("2d");

        ctx.drawImage(
          el,
          Math.max(0, Math.round(obj.cropX || 0)),
          Math.max(0, Math.round(obj.cropY || 0)),
          w,
          h,
          0,
          0,
          w,
          h
        );

        return tmp.toDataURL("image/png");
      }

      return obj.toDataURL
        ? obj.toDataURL({ format: "png" })
        : obj.getSrc
          ? obj.getSrc()
          : null;
    } catch (e) {
      try {
        return obj.toDataURL
          ? obj.toDataURL({ format: "png" })
          : obj.getSrc
            ? obj.getSrc()
            : null;
      } catch (err) {
        return null;
      }
    }
  }

  async function processImageWithBackend(src, options = {}) {
    const { removeBg = false, upscale = 1, imageType = "auto", signal = null } = options;

    if (!src) {
      throw new Error("Missing image source");
    }

    const sourceResponse = await fetch(src, signal ? { signal } : undefined);

    if (!sourceResponse.ok) {
      throw new Error("Could not read selected image");
    }

    const sourceBlob = await sourceResponse.blob();
    const formData = new FormData();

    formData.append("file", sourceBlob, "image.png");
    formData.append("remove_bg", removeBg ? "true" : "false");
    formData.append("upscale", String(upscale));
    formData.append("image_type", imageType);

    const response = await fetch(`${API_URL}/process-image`, {
      method: "POST",
      body: formData,
      signal
    });

    if (!response.ok) {
      let message = "Backend processing failed";

      try {
        const data = await response.json();
        message = data.error || message;
      } catch (e) {
        try {
          message = await response.text();
        } catch (err) {}
      }

      throw new Error(message);
    }

    const outputBlob = await response.blob();
    return URL.createObjectURL(outputBlob);
  }

  function replaceImageOnCanvas(oldObj, newSrc, newRestoreSrc, successMessage) {
    return new Promise((resolve, reject) => {
      if (!oldObj || oldObj.type !== "image") {
        reject(new Error("Selected object is not an image"));
        return;
      }

      const oldIndex = canvas.getObjects().indexOf(oldObj);
      const oldDisplayedWidth = Math.max(
        1,
        Math.abs((oldObj.width || 1) * (oldObj.scaleX || 1))
      );
      const oldDisplayedHeight = Math.max(
        1,
        Math.abs((oldObj.height || 1) * (oldObj.scaleY || 1))
      );
      const scaleSignX = oldObj.scaleX < 0 ? -1 : 1;
      const scaleSignY = oldObj.scaleY < 0 ? -1 : 1;

      const oldProps = {
        left: oldObj.left,
        top: oldObj.top,
        angle: oldObj.angle,
        flipX: oldObj.flipX,
        flipY: oldObj.flipY,
        opacity: oldObj.opacity,
        shadow: oldObj.shadow,
        name: oldObj.name || "Image",
        isBackgroundImage: oldObj.isBackgroundImage === true,
        selectable: oldObj.selectable !== false,
        evented: oldObj.evented !== false,
        hasControls: oldObj.hasControls !== false,
        hasBorders: oldObj.hasBorders !== false,
        lockMovementX: oldObj.lockMovementX || false,
        lockMovementY: oldObj.lockMovementY || false,
        lockScalingX: oldObj.lockScalingX || false,
        lockScalingY: oldObj.lockScalingY || false,
        lockRotation: oldObj.lockRotation || false,
        objectCaching: false,
        lockScalingFlip: true,
        cropX: 0,
        cropY: 0
      };

      fabric.Image.fromURL(
        newSrc,
        newImg => {
          const newW = Math.max(1, newImg.width || 1);
          const newH = Math.max(1, newImg.height || 1);

          newImg.set(oldProps);
          newImg.set({
            scaleX: scaleSignX * (oldDisplayedWidth / newW),
            scaleY: scaleSignY * (oldDisplayedHeight / newH)
          });

          normalizeImgMeta(newImg, newSrc, newRestoreSrc || newSrc);

          if (canvas.getObjects().includes(oldObj)) canvas.remove(oldObj);

          canvas.add(newImg);

          if (oldIndex >= 0 && canvas.moveTo) canvas.moveTo(newImg, oldIndex);
          if (newImg.isBackgroundImage) canvas.sendToBack(newImg);

          newImg.setCoords();
          canvas.setActiveObject(newImg);
          lastSelectedImg = newImg;

          canvas.renderAll();
          saveHistory();
          updateLayerList();
          updateProperties();

          if (successMessage) showNotification(successMessage);
          resolve(newImg);
        },
        { crossOrigin: "anonymous" }
      );
    });
  }

  async function performUpscale(factor) {
  if (isUpscaling) {
    showNotification("⏳ Upscale already running...");
    return;
  }

  const obj = getUpscaleTargetImage();

  if (!obj) {
    showNotification("Please select an image to upscale.");
    return;
  }

  if (factor === 1) {
    showNotification("Image remains at original size (1x).");
    return;
  }

  trackEvent("upscale_click", {
    upscale_factor: factor
  });

  isUpscaling = true;
  setAiButtonsDisabled(true);
  const controller = createProcessingController("upscale");

  showProcessingOverlay(
    `AI Upscaling ${factor}x...`,
    getUpscaleWaitMessage(factor),
    "Cancel Upscale",
    "Please do not close this window. Stay on this page until the image upscale finishes."
  );

  try {
    canvas.setActiveObject(obj);
    lastSelectedImg = obj;
    canvas.requestRenderAll();

    const currentSrc =
      getImageObjectDataURL(obj) ||
      obj.sourceSrc ||
      obj._sourceSrc ||
      (obj.getSrc ? obj.getSrc() : null);

    if (!currentSrc) {
      throw new Error("Could not read selected image");
    }

    const restoreSrc =
      obj.restoreSource ||
      obj._restoreSource ||
      obj.sourceSrc ||
      obj._sourceSrc ||
      currentSrc;

    const newSrc = await processImageWithBackend(currentSrc, {
      removeBg: false,
      upscale: factor,
      imageType: "auto",
      signal: controller.signal
    });

    let newRestoreSrc = newSrc;

    if (restoreSrc && restoreSrc !== currentSrc) {
      try {
        newRestoreSrc = await processImageWithBackend(restoreSrc, {
          removeBg: false,
          upscale: factor,
          imageType: "auto",
          signal: controller.signal
        });
      } catch (e) {
        console.warn("Restore source upscale failed", e);
        newRestoreSrc = restoreSrc;
      }
    }

    await replaceImageOnCanvas(
      obj,
      newSrc,
      newRestoreSrc,
      null
    );

    trackEvent("upscale_success", {
      upscale_factor: factor
    });

    hideProcessingOverlay(`✅ AI image upscaled ${factor}x successfully!`);
  } catch (e) {
    console.error(e);

    hideProcessingOverlay();

    if (e && e.name === "AbortError") {
      showNotification("Upscale cancelled.");
    } else {
      const message = e && e.message ? e.message : "Upscale failed";
      showNotification(`❌ ${message.slice(0, 180)}`);
    }
  } finally {
    clearProcessingController(controller);
    isUpscaling = false;
    setAiButtonsDisabled(false);
  }
}


  on($("removePersonBgBtn"), "click", () => {
    trackEvent("remove_person_bg_click", {
      bg_mode: "person"
    });
  });

  on($("removeBgBtn"), "click", async () => {
    if (isRemovingBackground || isUpscaling) {
      showNotification("⏳ Processing is already running in this tab. Please wait...");
      return;
    }

    const obj = getPreferredImg();

    if (!obj) {
      showNotification("Please select an image first.");
      return;
    }

    trackEvent("remove_bg_click", {
      bg_mode: "normal"
    });

    isRemovingBackground = true;
    setAiButtonsDisabled(true);
    const controller = createProcessingController("remove-bg");

    showProcessingOverlay(
      "Removing background...",
      "AI is removing the background. Please wait or tap cancel to stop this request.",
      "Cancel Remove BG",
      "Please do not close this window. Stay on this page until the background removal finishes."
    );

    try {
      canvas.setActiveObject(obj);
      lastSelectedImg = obj;
      canvas.requestRenderAll();

      const originalSrc =
        obj.restoreSource ||
        obj.sourceSrc ||
        obj._restoreSource ||
        obj._sourceSrc ||
        (obj.getSrc ? obj.getSrc() : null) ||
        obj.toDataURL();

      const currentSrc = getImageObjectDataURL(obj) || obj.toDataURL({ format: "png" });

      const newSrc = await processImageWithBackend(currentSrc, {
        removeBg: true,
        upscale: 1,
        imageType: "auto",
        signal: controller.signal
      });

      const newImg = await replaceImageOnCanvas(
        obj,
        newSrc,
        originalSrc,
        null
      );

      newImg.set({
        shadow: new fabric.Shadow({
          color: "rgba(0,0,0,0.15)",
          blur: 8,
          offsetX: 0,
          offsetY: 4
        })
      });

      newImg.setCoords();
      canvas.requestRenderAll();

      trackEvent("remove_bg_success", {
        bg_mode: "normal"
      });

      hideProcessingOverlay("✅ Background removed. Use Manual BG Edit to refine.");
    } catch (err) {
      console.error(err);
      hideProcessingOverlay();

      if (err && err.name === "AbortError") {
        showNotification("Background removal cancelled.");
      } else {
        const message = err && err.message ? err.message : "Failed. Backend running?";
        showNotification(`❌ ${message.slice(0, 180)}`);
      }
    } finally {
      clearProcessingController(controller);
      isRemovingBackground = false;
      setAiButtonsDisabled(false);
    }
  });

  function createEditCanvas(img) {
    const w = Math.max(1, Math.round(img.width || 1));
    const h = Math.max(1, Math.round(img.height || 1));

    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;

    const ctx = c.getContext("2d");
    const src = img._element || img.getElement();

    try {
      ctx.drawImage(src, img.cropX || 0, img.cropY || 0, w, h, 0, 0, w, h);
    } catch (e) {
      try {
        ctx.drawImage(src, 0, 0, w, h);
      } catch (err) {}
    }

    return c;
  }

  function loadRestore(src, w, h, cx, cy, cb) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w || 1));
    c.height = Math.max(1, Math.round(h || 1));

    const ctx = c.getContext("2d");

    if (!src) {
      cb(c);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        ctx.drawImage(
          img,
          Math.max(0, cx || 0),
          Math.max(0, cy || 0),
          c.width,
          c.height,
          0,
          0,
          c.width,
          c.height
        );
      } catch (e) {
        try {
          ctx.drawImage(img, 0, 0, c.width, c.height);
        } catch (err) {}
      }

      cb(c);
    };

    img.onerror = () => cb(c);
    img.src = src;
  }

  function prepareEditable(img, cb) {
    if (!img || img.type !== "image") {
      showNotification("Select an image first.");
      return;
    }

    if (img._editCanvas && img._restoreCanvas) {
      cb(img);
      return;
    }

    const cx = img.cropX || 0;
    const cy = img.cropY || 0;

    const edit = createEditCanvas(img);

    const restoreSrc =
      img.restoreSource ||
      img._restoreSource ||
      img.sourceSrc ||
      img._sourceSrc ||
      (img.getSrc ? img.getSrc() : null);

    loadRestore(restoreSrc, edit.width, edit.height, cx, cy, restore => {
      img._editCanvas = edit;
      img._restoreCanvas = restore;

      img.set({
        cropX: 0,
        cropY: 0,
        width: edit.width,
        height: edit.height,
        objectCaching: false
      });

      if (img.setElement) {
        img.setElement(edit);
      } else {
        img._element = edit;
        img._originalElement = edit;
      }

      img.setCoords();
      canvas.requestRenderAll();

      cb(img);
    });
  }

  function normalizeManualMode(mode) {
    return mode === "manualRecover" || mode === "recover" ? "recover" : "remove";
  }

  function getManualToolMode(mode) {
    return normalizeManualMode(mode) === "recover" ? "manualRecover" : "manualRemove";
  }

  function setManualActiveButton(mode) {
    const normalized = normalizeManualMode(mode);

    document.querySelectorAll(".tool-btn[data-tool]").forEach(b => {
      b.classList.remove("active");
    });

    const btn = $(normalized === "recover" ? "manualRecoverBtn" : "manualRemoveBtn");
    if (btn) btn.classList.add("active");
  }

  function startManualBgEdit(mode) {
    const normalizedMode = normalizeManualMode(mode);
    const img = getPreferredImg();

    if (!img) {
      showNotification("Select an image first.");
      return;
    }

    if (
      manualBgActive &&
      manualBgTarget === img &&
      manualBgMode === normalizedMode
    ) {
      stopManualBgEdit(true);
      return;
    }

    if (manualBgActive) {
      manualBgMode = normalizedMode;
      currentMode = getManualToolMode(normalizedMode);

      setManualActiveButton(normalizedMode);
      updateModeIndicator();

      canvas.isDrawingMode = false;
      canvas.selection = false;
      canvas.defaultCursor = "crosshair";

      showNotification(
        `🖌️ Switched to ${normalizedMode === "remove" ? "REMOVE" : "RECOVER"} mode`
      );

      refreshBrushCursor();
      return;
    }

    canvas.setActiveObject(img);
    lastSelectedImg = img;

    cancelCrop(false);

    prepareEditable(img, prepared => {
      manualBgTarget = prepared;
      manualBgActive = true;
      manualBgMode = normalizedMode;
      currentMode = getManualToolMode(normalizedMode);

      setManualActiveButton(normalizedMode);

      canvas.isDrawingMode = false;
      canvas.selection = false;
      canvas.defaultCursor = "crosshair";

      canvas.forEachObject(o => {
        o.selectable = false;
        o.evented = false;
      });

      prepared.selectable = false;
      prepared.evented = false;

      updateModeIndicator();

      canvas.discardActiveObject();
      canvas.requestRenderAll();

      showNotification(
        `🖌️ Manual ${normalizedMode === "remove" ? "REMOVE" : "RECOVER"} mode active`
      );

      refreshBrushCursor();
    });
  }

  function updateModeIndicator() {
    canvas
      .getObjects()
      .filter(o => o.name === "modeIndicator")
      .forEach(o => canvas.remove(o));

    if (!manualBgActive) return;

    const modeText = manualBgMode === "remove" ? "REMOVE" : "RECOVER";
    const color = manualBgMode === "remove" ? "#ff6b6b" : "#34d399";

    const indicator = new fabric.Text(`🖌️ ${modeText}`, {
      left: 10,
      top: 10,
      fontSize: 16,
      fill: color,
      fontWeight: "bold",
      selectable: false,
      evented: false,
      name: "modeIndicator"
    });

    canvas.add(indicator);
    canvas.bringToFront(indicator);
    canvas.renderAll();
  }

  function stopManualBgEdit(showMsg, switchToSelect = true) {
    clearBrushCursor();

    canvas
      .getObjects()
      .filter(o => o.name === "modeIndicator")
      .forEach(o => canvas.remove(o));

    const previousTarget = manualBgTarget;

    if (manualBgActive) {
      manualBgActive = false;
      manualBgIsPainting = false;
      manualBgTarget = null;

      canvas.selection = true;
      canvas.defaultCursor = "default";

      canvas.forEachObject(o => {
        if (!isBgObj(o) || !o.lockMovementX) {
          o.selectable = true;
          o.evented = true;
        }
      });

      if (previousTarget && canvas.getObjects().includes(previousTarget)) {
        previousTarget.selectable = true;
        previousTarget.evented = true;

        canvas.setActiveObject(previousTarget);
        lastSelectedImg = previousTarget;
      }

      canvas.requestRenderAll();

      if (showMsg) showNotification("✋ Manual BG Edit stopped");
    }

    if (switchToSelect && currentMode !== "select") {
      setToolMode("select");
    } else {
      canvas.requestRenderAll();
    }
  }

  function getLocalPoint(img, e) {
    const p = getCanvasPointer(e);
    const inv = fabric.util.invertTransform(img.calcTransformMatrix());
    const local = fabric.util.transformPoint(p, inv);

    return {
      x: local.x + (img.width || 0) / 2,
      y: local.y + (img.height || 0) / 2
    };
  }

  function paintManualBg(e) {
    const img = manualBgTarget;
    if (!img || !img._editCanvas) return;

    const pt = getLocalPoint(img, e);
    const x = pt.x;
    const y = pt.y;

    const w = img._editCanvas.width;
    const h = img._editCanvas.height;

    if (x < 0 || y < 0 || x > w || y > h) return;

    const brushSize = $("manualBrushSize")
      ? parseInt($("manualBrushSize").value, 10) || 24
      : 24;

    const avgScale =
      (Math.max(Math.abs(img.scaleX || 1), 0.01) +
        Math.max(Math.abs(img.scaleY || 1), 0.01)) /
      2;

    const radius = brushSize / avgScale;
    const ctx = img._editCanvas.getContext("2d");

    ctx.save();

    if (manualBgMode === "remove") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.clip();

      if (img._restoreCanvas) {
        ctx.drawImage(img._restoreCanvas, 0, 0, w, h);
      }
    }

    ctx.restore();

    if (img.setElement) {
      img.setElement(img._editCanvas);
    } else {
      img._element = img._editCanvas;
      img._originalElement = img._editCanvas;
    }

    img.setCoords();
    canvas.requestRenderAll();
  }

  on($("manualRemoveBtn"), "click", () => {
    if (manualBgActive && manualBgMode === "remove") {
      stopManualBgEdit(true);
      return;
    }

    startManualBgEdit("manualRemove");
  });

  on($("manualRecoverBtn"), "click", () => {
    if (manualBgActive && manualBgMode === "recover") {
      stopManualBgEdit(true);
      return;
    }

    startManualBgEdit("manualRecover");
  });

  on($("manualStopBtn"), "click", () => {
    stopManualBgEdit(true);
  });

  on($("manualBrushSize"), "input", function () {
    if ($("manualBrushSizeLabel")) {
      $("manualBrushSizeLabel").textContent = this.value;
    }

    refreshBrushCursor();
  });

  function startCrop() {
    const img = getPreferredImg();

    if (!img) {
      showNotification("Select an image first, then click Start Crop.");
      return;
    }

    if (Math.round(img.angle || 0) !== 0) {
      showNotification("Set rotation to 0 before crop.");
      return;
    }

    canvas.setActiveObject(img);
    lastSelectedImg = img;

    stopManualBgEdit(false, false);
    cancelCrop(false);

    cropTarget = img;

    const box = {
      left: img.left || 0,
      top: img.top || 0,
      width: Math.abs((img.width || 0) * (img.scaleX || 1)),
      height: Math.abs((img.height || 0) * (img.scaleY || 1))
    };

    cropRect = new fabric.Rect({
      left: box.left + box.width * 0.1,
      top: box.top + box.height * 0.1,
      width: box.width * 0.8,
      height: box.height * 0.8,
      fill: "rgba(108,90,255,0.18)",
      stroke: "#6c5aff",
      strokeWidth: 2,
      strokeDashArray: [8, 6],
      cornerColor: "#fff",
      cornerStrokeColor: "#6c5aff",
      borderColor: "#6c5aff",
      transparentCorners: false,
      selectable: true,
      evented: true,
      name: "Crop Area",
      tempCropOverlay: true,
      excludeFromExport: true
    });

    canvas.add(cropRect);
    canvas.bringToFront(cropRect);
    canvas.setActiveObject(cropRect);

    canvas.selection = false;
    currentMode = "crop";

    canvas.renderAll();

    showNotification("✂️ Crop box added. Move/resize it, then click Apply Crop.");
  }

  function applyCrop() {
    if (!cropTarget || !cropRect) {
      showNotification("Start crop first.");
      return;
    }

    const img = cropTarget;
    const rect = cropRect;

    if (Math.round(img.angle || 0) !== 0) {
      showNotification("Crop works when rotation is 0.");
      return;
    }

    const imgLeft = img.left || 0;
    const imgTop = img.top || 0;

    const imgSX = Math.abs(img.scaleX || 1);
    const imgSY = Math.abs(img.scaleY || 1);

    const rL = rect.left || 0;
    const rT = rect.top || 0;

    const rW = Math.abs((rect.width || 1) * (rect.scaleX || 1));
    const rH = Math.abs((rect.height || 1) * (rect.scaleY || 1));

    let lx = (rL - imgLeft) / imgSX;
    let ly = (rT - imgTop) / imgSY;

    let lw = rW / imgSX;
    let lh = rH / imgSY;

    const curCX = img.cropX || 0;
    const curCY = img.cropY || 0;

    lx = Math.max(0, Math.min(lx, img.width - 1));
    ly = Math.max(0, Math.min(ly, img.height - 1));

    lw = Math.max(5, Math.min(lw, img.width - lx));
    lh = Math.max(5, Math.min(lh, img.height - ly));

    canvas.remove(rect);

    cropRect = null;

    img.set({
      cropX: curCX + lx,
      cropY: curCY + ly,
      width: lw,
      height: lh,
      left: rL,
      top: rT,
      scaleX: rW / lw,
      scaleY: rH / lh
    });

    img._editCanvas = null;
    img._restoreCanvas = null;

    img.setCoords();

    cropTarget = null;

    canvas.setActiveObject(img);
    lastSelectedImg = img;

    setToolMode("select");

    canvas.renderAll();

    saveHistory();
    updateLayerList();
    updateProperties();

    showNotification("✅ Image cropped");
  }

  function cancelCrop(showMsg) {
    if (!cropRect) return;

    canvas.remove(cropRect);

    cropRect = null;
    cropTarget = null;

    canvas.selection = true;
    canvas.renderAll();

    updateLayerList();

    if (showMsg) showNotification("Crop cancelled");
  }

  on($("imageCropStartBtn"), "click", startCrop);
  on($("imageCropApplyBtn"), "click", applyCrop);
  on($("imageCropCancelBtn"), "click", () => cancelCrop(true));

  on($("flipHorizontalBtn"), "click", () => {
    const obj = canvas.getActiveObject();

    if (!obj || obj === cropRect) {
      showNotification("Select an object first.");
      return;
    }

    obj.set("flipX", !obj.flipX);
    obj.setCoords();

    if (obj.type === "image") lastSelectedImg = obj;

    canvas.renderAll();
    saveHistory();
    updateProperties();

    showNotification("↔️ Flipped H");
  });

  on($("flipVerticalBtn"), "click", () => {
    const obj = canvas.getActiveObject();

    if (!obj || obj === cropRect) {
      showNotification("Select an object first.");
      return;
    }

    obj.set("flipY", !obj.flipY);
    obj.setCoords();

    if (obj.type === "image") lastSelectedImg = obj;

    canvas.renderAll();
    saveHistory();
    updateProperties();

    showNotification("↕️ Flipped V");
  });

  on($("imageTransparency"), "input", function () {
    const obj = getPreferredImg();

    if (!obj) return;

    canvas.setActiveObject(obj);
    lastSelectedImg = obj;

    const v = parseFloat(this.value);

    obj.set("opacity", v);

    if ($("objOpacity")) $("objOpacity").value = v;

    if ($("imageTransparencyLabel")) {
      $("imageTransparencyLabel").textContent = Math.round(v * 100) + "%";
    }

    canvas.renderAll();
  });

  on($("imageTransparency"), "change", () => {
    saveHistory();
    showNotification("✅ Transparency updated");
  });

  function applyImageAdjustmentsAuto() {
    const obj = getPreferredImg();

    if (!obj || obj.type !== "image") return;

    canvas.setActiveObject(obj);
    lastSelectedImg = obj;

    const b = $("brightness") ? parseFloat($("brightness").value) || 0 : 0;
    const c = $("contrast") ? parseFloat($("contrast").value) || 0 : 0;
    const s = $("saturation") ? parseFloat($("saturation").value) || 1 : 1;

    obj.filters = [];

    if (b !== 0) {
      obj.filters.push(new fabric.Image.filters.Brightness({ brightness: b }));
    }

    if (c !== 0) {
      obj.filters.push(new fabric.Image.filters.Contrast({ contrast: c }));
    }

    if (s !== 1) {
      obj.filters.push(new fabric.Image.filters.Saturation({ saturation: s }));
    }

    obj.applyFilters();

    canvas.requestRenderAll();

    updateProperties();
    queueSave();
  }

  ["brightness", "contrast", "saturation"].forEach(id => {
    on($(id), "input", applyImageAdjustmentsAuto);
    on($(id), "change", saveHistory);
  });

  if ($("applyAdjustBtn")) $("applyAdjustBtn").style.display = "none";

  const shapeDefs = [
    { id: "rect", name: "Rectangle", svg: '<svg viewBox="0 0 64 64"><rect x="8" y="12" width="48" height="40" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>' },
    { id: "circle", name: "Circle", svg: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>' },
    { id: "triangle", name: "Triangle", svg: '<svg viewBox="0 0 64 64"><polygon points="32,8 8,56 56,56" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>' },
    { id: "ellipse", name: "Ellipse", svg: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="32" rx="28" ry="18" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>' },
    { id: "star", name: "Star", svg: '<svg viewBox="0 0 64 64"><polygon points="32,4 40,24 62,26 46,42 50,62 32,52 14,62 18,42 2,26 24,24" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>' },
    { id: "diamond", name: "Diamond", svg: '<svg viewBox="0 0 64 64"><polygon points="32,4 56,32 32,60 8,32" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>' },
    { id: "heart", name: "Heart", svg: '<svg viewBox="0 0 64 64"><path d="M32,56 C32,56 8,40 8,24 C8,12 18,8 24,16 C28,22 32,28 32,28 C32,28 36,22 40,16 C46,8 56,12 56,24 C56,40 32,56 32,56Z" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>' },
    { id: "cloud", name: "Cloud", svg: '<svg viewBox="0 0 64 64"><path d="M16,44 C8,44 4,38 4,32 C4,26 10,22 16,22 C18,16 24,12 32,12 C40,12 46,16 48,22 C54,22 60,26 60,32 C60,38 56,44 48,44 L16,44Z" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>' },
    { id: "line", name: "Line", svg: '<svg viewBox="0 0 64 64"><line x1="8" y1="56" x2="56" y2="8" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>' }
  ];

  function renderShapes() {
    const grid = $("shapesGrid");

    if (!grid) return;

    grid.innerHTML = "";

    shapeDefs.forEach(s => {
      const div = document.createElement("div");
      div.className = "shape-item";

      div.innerHTML = `
        <div style="color:${$("shapeColor") ? $("shapeColor").value : "#6c5aff"};width:42px;height:42px;display:flex;align-items:center;justify-content:center;">
          ${s.svg}
        </div>
        <span class="shape-name">${s.name}</span>
      `;

      div.addEventListener("click", () => {
        addShape(s.id);

        if ($("shapesModal")) $("shapesModal").classList.remove("active");
      });

      grid.appendChild(div);
    });
  }

  function addShape(type) {
    const fill = $("shapeColor") ? $("shapeColor").value : "#6c5aff";
    const border = $("borderSize") ? parseFloat($("borderSize").value) || 0 : 2;
    const stroke = border > 0 && $("borderColor") ? $("borderColor").value : null;

    const left = 100 + Math.random() * 200;
    const top = 100 + Math.random() * 150;

    let shape;

    if (type === "rect") {
      shape = new fabric.Rect({ left, top, width: 90, height: 65, fill, stroke, strokeWidth: border });
    } else if (type === "circle") {
      shape = new fabric.Circle({ left, top, radius: 45, fill, stroke, strokeWidth: border });
    } else if (type === "triangle") {
      shape = new fabric.Triangle({ left, top, width: 90, height: 80, fill, stroke, strokeWidth: border });
    } else if (type === "ellipse") {
      shape = new fabric.Ellipse({ left, top, rx: 55, ry: 35, fill, stroke, strokeWidth: border });
    } else if (type === "line") {
      shape = new fabric.Line([left, top, left + 100, top + 70], {
        stroke: fill,
        strokeWidth: border + 3,
        strokeLineCap: "round"
      });
    } else if (type === "diamond") {
      shape = new fabric.Polygon(
        [{ x: 0, y: -45 }, { x: 40, y: 0 }, { x: 0, y: 45 }, { x: -40, y: 0 }],
        { left, top, fill, stroke, strokeWidth: border }
      );
    } else if (type === "star") {
      const pts = [];

      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 45 : 22;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;

        pts.push({
          x: left + r * Math.cos(a),
          y: top + r * Math.sin(a)
        });
      }

      shape = new fabric.Polygon(pts, { fill, stroke, strokeWidth: border });
    } else if (type === "heart") {
      const pts = [];

      for (let i = 0; i <= 30; i++) {
        const t = (i / 30) * Math.PI * 2;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = -(
          13 * Math.cos(t) -
          5 * Math.cos(2 * t) -
          2 * Math.cos(3 * t) -
          Math.cos(4 * t)
        );

        pts.push({
          x: left + x * 1.8,
          y: top + y * 1.8
        });
      }

      shape = new fabric.Polygon(pts, { fill, stroke, strokeWidth: border });
    } else if (type === "cloud") {
      shape = new fabric.Polygon(
        [
          { x: -60, y: 0 },
          { x: -50, y: -20 },
          { x: -30, y: -35 },
          { x: -10, y: -40 },
          { x: 10, y: -35 },
          { x: 30, y: -40 },
          { x: 50, y: -30 },
          { x: 60, y: -10 },
          { x: 55, y: 10 },
          { x: 40, y: 20 },
          { x: -40, y: 20 },
          { x: -60, y: 10 }
        ],
        { left, top, fill, stroke, strokeWidth: border }
      );
    }

    if (!shape) return;

    shape.set({
      selectable: true,
      evented: true,
      name: type === "line" ? "Line" : "Shape"
    });

    canvas.add(shape);
    canvas.setActiveObject(shape);
    canvas.renderAll();

    saveHistory();
    updateLayerList();
    updateProperties();

    showNotification(`✅ ${type} added`);
  }

  on($("shapeGalleryBtn"), "click", () => {
    renderShapes();

    if ($("shapesModal")) $("shapesModal").classList.add("active");
  });

  on($("closeShapesModal"), "click", () => {
    if ($("shapesModal")) $("shapesModal").classList.remove("active");
  });

  on($("shapesModal"), "click", function (e) {
    if (e.target === this) this.classList.remove("active");
  });

  on($("borderSize"), "input", function () {
    if ($("borderSizeLabel")) $("borderSizeLabel").textContent = this.value;
  });

  function applyShapeStyle(fillToo, borderToo) {
    const obj = canvas.getActiveObject();

    if (!obj || obj === cropRect) {
      showNotification("Select a shape first.");
      return;
    }

    const props = {};

    if (fillToo) {
      props.fill = $("shapeColor") ? $("shapeColor").value : obj.fill;
    }

    if (borderToo) {
      const b = $("borderSize") ? parseFloat($("borderSize").value) || 0 : 0;

      props.strokeWidth = b;
      props.stroke = b === 0
        ? null
        : $("borderColor")
          ? $("borderColor").value
          : null;
    }

    obj.set(props);
    canvas.renderAll();
    saveHistory();

    showNotification("✅ Shape updated");
  }

  on($("borderApply"), "click", () => applyShapeStyle(false, true));
  on($("shapeColorApply"), "click", () => applyShapeStyle(true, false));
  on($("applyToSelectedShape"), "click", () => applyShapeStyle(true, true));

  function setBgColor(color, msg) {
    canvas.setBackgroundColor(color, () => {
      isTransparentBg = color === "transparent";

      if ($("bgTransparent")) {
        $("bgTransparent").style.border = isTransparentBg
          ? "2px solid #6c5aff"
          : "none";
      }

      if ($("bgColorInput") && color !== "transparent") {
        $("bgColorInput").value = color;
      }

      canvas.renderAll();
      saveHistory();

      showNotification(msg || "🎨 Background changed");
    });
  }

  on($("bgTransparent"), "click", () => {
    isTransparentBg = !isTransparentBg;

    setBgColor(
      isTransparentBg ? "transparent" : "#ffffff",
      isTransparentBg ? "✨ Transparent" : "🔲 White"
    );
  });

  on($("bgColorPicker"), "click", () => {
    if ($("bgColorInput")) $("bgColorInput").click();
  });

  on($("bgColorApplyBtn"), "click", () => {
    if ($("bgColorInput")) {
      setBgColor($("bgColorInput").value, "🎨 BG color applied");
    }
  });

  on($("bgColorInput"), "change", function () {
    setBgColor(this.value, "🎨 BG color applied");
  });

  on($("bgGradient"), "click", () => {
    const grad = new fabric.Gradient({
      type: "linear",
      coords: {
        x1: 0,
        y1: 0,
        x2: canvas.getWidth(),
        y2: canvas.getHeight()
      },
      colorStops: [
        { offset: 0, color: "#6c5aff" },
        { offset: 0.5, color: "#4338ff" },
        { offset: 1, color: "#1a1a2e" }
      ]
    });

    canvas.setBackgroundColor(grad, () => {
      isTransparentBg = false;

      if ($("bgTransparent")) $("bgTransparent").style.border = "none";

      canvas.renderAll();
      saveHistory();

      showNotification("🌈 Gradient BG");
    });
  });

  function applyBgMode(img, mode) {
    if (!img) return;

    const cw = canvas.getWidth();
    const ch = canvas.getHeight();

    const iw = img.width || 1;
    const ih = img.height || 1;

    img.set({
      originX: "left",
      originY: "top",
      angle: 0,
      flipX: false,
      flipY: false,
      cropX: 0,
      cropY: 0
    });

    if (mode === "cover") {
      const s = Math.max(cw / iw, ch / ih);

      img.scale(s);
      img.set({
        left: (cw - iw * s) / 2,
        top: (ch - ih * s) / 2
      });
    } else if (mode === "stretch") {
      img.set({
        left: 0,
        top: 0,
        scaleX: cw / iw,
        scaleY: ch / ih
      });
    } else if (mode === "original") {
      img.set({
        scaleX: 1,
        scaleY: 1,
        left: (cw - iw) / 2,
        top: (ch - ih) / 2
      });
    } else {
      const s = Math.min(cw / iw, ch / ih);

      img.scale(s);
      img.set({
        left: (cw - iw * s) / 2,
        top: (ch - ih * s) / 2
      });
    }

    img.setCoords();
  }

  function addBgImageFromSrc(src, mode = "fit") {
    lastBgMode = mode;

    fabric.Image.fromURL(
      src,
      img => {
        const existing = getBgObj();

        if (existing) canvas.remove(existing);

        img.set({
          id: "bg-" + Date.now(),
          name: "Background Image",
          isBackgroundImage: true,
          selectable: true,
          evented: true,
          hasControls: true,
          hasBorders: true,
          lockScalingFlip: true,
          objectCaching: false
        });

        normalizeImgMeta(img, src, src);
        applyBgMode(img, mode);

        canvas.add(img);
        canvas.sendToBack(img);
        canvas.setActiveObject(img);

        lastSelectedImg = img;

        canvas.renderAll();

        saveHistory();
        updateLayerList();
        updateProperties();

        showNotification("🖼️ BG image added. Drag/resize to crop manually.");
      },
      { crossOrigin: "anonymous" }
    );
  }

  function setSelectedImageAsBackground(mode = "fit", showMsg = true) {
    const img = getPreferredImg();

    if (!img) {
      return null;
    }

    const existing = getBgObj();

    if (existing && existing !== img) canvas.remove(existing);

    img.set({
      id: "bg-" + Date.now(),
      name: "Background Image",
      isBackgroundImage: true,
      selectable: true,
      evented: true,
      hasControls: true,
      hasBorders: true,
      lockScalingFlip: true,
      objectCaching: false
    });

    lastBgMode = mode;

    if ($("bgImageMode")) $("bgImageMode").value = mode;

    applyBgMode(img, mode);

    canvas.sendToBack(img);
    canvas.setActiveObject(img);

    lastSelectedImg = img;

    canvas.renderAll();

    saveHistory();
    updateLayerList();
    updateProperties();

    if (showMsg) showNotification("✅ Selected image set as background. Use Fit / Fill-Crop / Stretch to adjust background image.");

    return img;
  }

  function openBackgroundImageUpload() {
    const input = document.createElement("input");

    input.type = "file";
    input.accept = "image/*";

    input.onchange = e => {
      const file = e.target.files[0];

      if (!file) return;

      const reader = new FileReader();

      reader.onload = ev => {
        const mode = $("bgImageMode") ? $("bgImageMode").value : "fit";
        addBgImageFromSrc(ev.target.result, mode);
      };

      reader.readAsDataURL(file);
    };

    input.click();
  }

  function refitBg(mode) {
    const active = canvas.getActiveObject();
    let img = isBgObj(active) ? active : getBgObj();

    if (!img) {
      img = setSelectedImageAsBackground(mode, false);
    }

    if (!img) {
      showNotification("Select an image first, then use Image / Crop.");
      return;
    }

    lastBgMode = mode;

    if ($("bgImageMode")) $("bgImageMode").value = mode;

    applyBgMode(img, mode);

    canvas.sendToBack(img);
    canvas.setActiveObject(img);

    lastSelectedImg = img;

    canvas.renderAll();

    saveHistory();
    updateLayerList();
    updateProperties();

    showNotification("✅ BG mode applied");
  }

  on($("bgImageBtn"), "click", () => {
    const mode = $("bgImageMode") ? $("bgImageMode").value : "fit";
    const selectedBg = setSelectedImageAsBackground(mode, true);

    if (!selectedBg) {
      openBackgroundImageUpload();
    }
  });

  on($("bgImageMode"), "change", function () {
    refitBg(this.value);
  });

  on($("bgImageFitBtn"), "click", () => refitBg("fit"));
  on($("bgImageFillBtn"), "click", () => refitBg("cover"));
  on($("bgImageStretchBtn"), "click", () => refitBg("stretch"));

  on($("bgSetSelectedBtn"), "click", () => {
    const mode = $("bgImageMode") ? $("bgImageMode").value : "fit";
    const img = setSelectedImageAsBackground(mode, true);

    if (!img) {
      showNotification("Select an image first.");
    }
  });

  on($("lockBgBtn"), "click", () => {
    const bg = getBgObj();

    if (!bg) {
      showNotification("No BG image found.");
      return;
    }

    bg.set({
      selectable: false,
      evented: false,
      hasControls: false,
      hasBorders: false,
      lockMovementX: true,
      lockMovementY: true,
      lockScalingX: true,
      lockScalingY: true,
      lockRotation: true
    });

    canvas.discardActiveObject();
    canvas.renderAll();

    saveHistory();
    updateLayerList();

    showNotification("🔒 BG locked");
  });

  on($("unlockBgBtn"), "click", () => {
    const bg = getBgObj();

    if (!bg) {
      showNotification("No BG image found.");
      return;
    }

    bg.set({
      selectable: true,
      evented: true,
      hasControls: true,
      hasBorders: true,
      lockMovementX: false,
      lockMovementY: false,
      lockScalingX: false,
      lockScalingY: false,
      lockRotation: false
    });

    canvas.setActiveObject(bg);
    lastSelectedImg = bg;

    canvas.renderAll();

    saveHistory();
    updateLayerList();

    showNotification("✏️ BG editable");
  });

  on($("clearBgImageBtn"), "click", () => {
    const bg = getBgObj();

    if (!bg) {
      showNotification("No BG image found.");
      return;
    }

    canvas.remove(bg);
    canvas.discardActiveObject();

    canvas.renderAll();

    saveHistory();
    updateLayerList();

    showNotification("🗑️ BG removed");
  });

  function updateProperties() {
    const obj = canvas.getActiveObject();

    if (!obj || obj === cropRect) {
      ["posX", "posY", "objWidth", "objHeight", "objRotation"].forEach(id => {
        if ($(id)) $(id).value = 0;
      });

      if ($("objOpacity")) $("objOpacity").value = 1;

      return;
    }

    if (obj.type === "image") lastSelectedImg = obj;

    if ($("posX")) $("posX").value = Math.round(obj.left || 0);
    if ($("posY")) $("posY").value = Math.round(obj.top || 0);

    if ($("objWidth")) {
      $("objWidth").value = Math.round((obj.width || 0) * (obj.scaleX || 1));
    }

    if ($("objHeight")) {
      $("objHeight").value = Math.round((obj.height || 0) * (obj.scaleY || 1));
    }

    if ($("objRotation")) $("objRotation").value = Math.round(obj.angle || 0);
    if ($("objOpacity")) $("objOpacity").value = obj.opacity == null ? 1 : obj.opacity;

    if (obj.type === "image" && $("imageTransparency")) {
      const op = obj.opacity == null ? 1 : obj.opacity;

      $("imageTransparency").value = op;

      if ($("imageTransparencyLabel")) {
        $("imageTransparencyLabel").textContent = Math.round(op * 100) + "%";
      }
    }

    if ((obj.type === "i-text" || obj.type === "textbox") && $("fontFamily")) {
      if ($("fontFamily")) $("fontFamily").value = obj.fontFamily || "Arial";
      if ($("fontSize")) $("fontSize").value = obj.fontSize || 32;
      if ($("fontColor")) $("fontColor").value = obj.fill || "#000000";
    }

    if (
      obj.fill &&
      typeof obj.fill === "string" &&
      obj.fill !== "transparent" &&
      $("shapeColor")
    ) {
      $("shapeColor").value = obj.fill;
    }

    if (typeof obj.strokeWidth === "number" && $("borderSize")) {
      $("borderSize").value = obj.strokeWidth;

      if ($("borderSizeLabel")) {
        $("borderSizeLabel").textContent = obj.strokeWidth;
      }
    }

    if (obj.stroke && typeof obj.stroke === "string" && $("borderColor")) {
      $("borderColor").value = obj.stroke;
    }
  }

  canvas.on("selection:created", updateProperties);
  canvas.on("selection:updated", updateProperties);
  canvas.on("selection:cleared", updateProperties);

  ["posX", "posY", "objWidth", "objHeight", "objRotation"].forEach(id => {
    on($(id), "change", function () {
      const obj = canvas.getActiveObject();

      if (!obj || obj === cropRect) return;

      if (id === "posX") {
        obj.set("left", parseInt(this.value, 10) || 0);
      } else if (id === "posY") {
        obj.set("top", parseInt(this.value, 10) || 0);
      } else if (id === "objWidth") {
        obj.scaleToWidth(parseInt(this.value, 10) || 1);
      } else if (id === "objHeight") {
        obj.scaleToHeight(parseInt(this.value, 10) || 1);
      } else if (id === "objRotation") {
        obj.set("angle", parseInt(this.value, 10) || 0);
      }

      obj.setCoords();
      canvas.renderAll();

      saveHistory();
    });
  });

  on($("objOpacity"), "input", function () {
    const obj = canvas.getActiveObject();

    if (!obj || obj === cropRect) return;

    const v = parseFloat(this.value);

    obj.set("opacity", v);

    if (obj.type === "image" && $("imageTransparency")) {
      $("imageTransparency").value = v;

      if ($("imageTransparencyLabel")) {
        $("imageTransparencyLabel").textContent = Math.round(v * 100) + "%";
      }
    }

    canvas.renderAll();
  });

  on($("objOpacity"), "change", saveHistory);

  on($("fontFamily"), "change", function () {
    const obj = canvas.getActiveObject();

    if (obj && (obj.type === "i-text" || obj.type === "textbox")) {
      obj.set("fontFamily", this.value);
      canvas.renderAll();
      saveHistory();
    }
  });

  on($("fontSize"), "change", function () {
    const obj = canvas.getActiveObject();

    if (obj && (obj.type === "i-text" || obj.type === "textbox")) {
      obj.set("fontSize", parseInt(this.value, 10) || 32);
      canvas.renderAll();
      saveHistory();
    }
  });

  on($("fontColor"), "input", function () {
    const obj = canvas.getActiveObject();

    if (obj && (obj.type === "i-text" || obj.type === "textbox")) {
      obj.set("fill", this.value);
      canvas.renderAll();
      saveHistory();
    }
  });

  on($("boldBtn"), "click", () => {
    const obj = canvas.getActiveObject();

    if (obj && (obj.type === "i-text" || obj.type === "textbox")) {
      obj.set("fontWeight", obj.fontWeight === "bold" ? "normal" : "bold");
      canvas.renderAll();
      saveHistory();
    }
  });

  on($("italicBtn"), "click", () => {
    const obj = canvas.getActiveObject();

    if (obj && (obj.type === "i-text" || obj.type === "textbox")) {
      obj.set("fontStyle", obj.fontStyle === "italic" ? "normal" : "italic");
      canvas.renderAll();
      saveHistory();
    }
  });

  on($("underlineBtn"), "click", () => {
    const obj = canvas.getActiveObject();

    if (obj && (obj.type === "i-text" || obj.type === "textbox")) {
      obj.set("underline", !obj.underline);
      canvas.renderAll();
      saveHistory();
    }
  });

  on($("duplicateBtn"), "click", () => {
    const obj = canvas.getActiveObject();

    if (!obj || obj === cropRect) {
      showNotification("Select an object first.");
      return;
    }

    obj.clone(
      cloned => {
        cloned.set({
          left: (obj.left || 0) + 20,
          top: (obj.top || 0) + 20,
          selectable: true,
          evented: true,
          name: `${obj.name || "Layer"} Copy`
        });

        if (cloned.isBackgroundImage) {
          cloned.set({
            isBackgroundImage: false,
            name: "Image Copy"
          });
        }

        canvas.add(cloned);
        canvas.setActiveObject(cloned);

        if (cloned.type === "image") lastSelectedImg = cloned;

        canvas.renderAll();

        saveHistory();
        updateLayerList();
        updateProperties();

        showNotification("✅ Duplicated");
      },
      ["isDrawPath", "isRasterDrawLayer", "sourceSrc", "restoreSource"]
    );
  });

  on($("deleteBtn"), "click", () => {
    const obj = canvas.getActiveObject();

    if (!obj || obj === cropRect) {
      showNotification("Select an object first.");
      return;
    }

    canvas.remove(obj);
    canvas.discardActiveObject();

    if (obj === lastSelectedImg) lastSelectedImg = null;
    if (obj === rasterDrawLayer) rasterDrawLayer = null;

    canvas.renderAll();

    saveHistory();
    updateLayerList();
    updateProperties();

    showNotification("🗑️ Deleted");
  });

  function updateZoomDisplay() {
    if ($("zoomLevel")) {
      $("zoomLevel").textContent = Math.round(zoomLevel * 100) + "%";
    }
  }

  function applyZoom(z, pt) {
    zoomLevel = Math.min(Math.max(z, 0.3), 3);

    if (pt) {
      canvas.zoomToPoint(pt, zoomLevel);
    } else {
      canvas.setZoom(zoomLevel);
    }

    canvas.calcOffset();
    canvas.requestRenderAll();

    updateZoomDisplay();
    refreshBrushCursor();
  }

  function centerPoint() {
    return new fabric.Point(canvas.getWidth() / 2, canvas.getHeight() / 2);
  }

  on($("zoomInBtn"), "click", () => {
    applyZoom(zoomLevel + 0.1, centerPoint());
  });

  on($("zoomOutBtn"), "click", () => {
    applyZoom(zoomLevel - 0.1, centerPoint());
  });

  const wheelTarget = canvas.upperCanvasEl || canvas.getElement();

  if (wheelTarget) {
    wheelTarget.addEventListener(
      "wheel",
      e => {
        if (!e.ctrlKey) return;

        e.preventDefault();
        e.stopPropagation();

        const raw = getRawPointer(e);

        applyZoom(
          zoomLevel * (e.deltaY < 0 ? 1.1 : 0.9),
          new fabric.Point(raw.x, raw.y)
        );
      },
      { passive: false }
    );
  }

  on($("fitCanvasBtn"), "click", () => {
    const el = canvas.getElement();
    const container = el.parentElement;

    const cw = container.clientWidth - 20;
    const ch = container.clientHeight - 60;

    zoomLevel = Math.min(
      Math.max(Math.min(cw / canvas.getWidth(), ch / canvas.getHeight(), 1), 0.3),
      3
    );

    canvas.setViewportTransform([zoomLevel, 0, 0, zoomLevel, 0, 0]);
    canvas.calcOffset();
    canvas.requestRenderAll();

    updateZoomDisplay();
    refreshBrushCursor();
  });

  on($("applySizeBtn"), "click", () => {
    const w = $("canvasWidth")
      ? parseInt($("canvasWidth").value, 10) || 800
      : 800;

    const h = $("canvasHeight")
      ? parseInt($("canvasHeight").value, 10) || 500
      : 500;

    canvas.setWidth(w);
    canvas.setHeight(h);

    fixWrapper();

    const bg = getBgObj();

    if (bg) applyBgMode(bg, lastBgMode);

    canvas.renderAll();

    saveHistory();

    showNotification(`📐 Canvas ${w}×${h}`);
  });

  function getDefaultLayerName(obj) {
    if (!obj) return "Layer";

    if (isBgObj(obj)) return "Background Image";
    if (obj.isDrawPath) return "Pen Drawing";
    if (obj.type === "image") return "Image";
    if (obj.type === "i-text" || obj.type === "textbox") return "Text";
    if (obj.type === "line") return "Line";

    if (
      ["rect", "circle", "triangle", "ellipse", "polygon", "path"].includes(obj.type)
    ) {
      return "Shape";
    }

    return obj.type || "Layer";
  }

  function safeSelectLayerObject(obj) {
    if (!obj || !canvas.getObjects().includes(obj)) return;

    if (currentMode === "draw" || currentMode === "erase") {
      setToolMode("select");
    }

    canvas.setActiveObject(obj);

    if (obj.type === "image") {
      lastSelectedImg = obj;
    }

    canvas.renderAll();
    updateProperties();
  }

  function startLayerRename(div, obj, iconClass) {
    if (!obj) return;

    clearTimeout(layerSingleClickTimer);

    const currentName = obj.name || getDefaultLayerName(obj);

    div.innerHTML = "";
    div.draggable = false;

    const wrapper = document.createElement("span");
    wrapper.className = "layer-name-text";
    wrapper.style.display = "flex";
    wrapper.style.alignItems = "center";
    wrapper.style.width = "100%";
    wrapper.style.gap = "6px";

    const icon = document.createElement("i");
    icon.className = `fa-regular ${iconClass}`;

    const input = document.createElement("input");
    input.type = "text";
    input.value = currentName;
    input.className = "layer-rename-input";

    input.style.width = "100%";
    input.style.background = "#151526";
    input.style.border = "1px solid #6c5aff";
    input.style.borderRadius = "6px";
    input.style.color = "#ffffff";
    input.style.fontSize = "11px";
    input.style.padding = "4px 6px";
    input.style.outline = "none";

    wrapper.appendChild(icon);
    wrapper.appendChild(input);
    div.appendChild(wrapper);

    input.focus();
    input.select();

    let isDone = false;

    function finishRename(save) {
      if (isDone) return;
      isDone = true;

      const newName = input.value.trim();

      if (save && newName) {
        obj.set("name", newName);
        saveHistory();
        updateProperties();
        showNotification("✅ Layer renamed");
      }

      updateLayerList();
    }

    input.addEventListener("click", e => {
      e.stopPropagation();
    });

    input.addEventListener("mousedown", e => {
      e.stopPropagation();
    });

    input.addEventListener("pointerdown", e => {
      e.stopPropagation();
    });

    input.addEventListener("dblclick", e => {
      e.stopPropagation();
    });

    input.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        finishRename(true);
      }

      if (e.key === "Escape") {
        e.preventDefault();
        finishRename(false);
      }
    });

    input.addEventListener("blur", () => {
      finishRename(true);
    });
  }

  function updateLayerList() {
    const list = $("layerList");

    if (!list) return;

    const objs = canvas
      .getObjects()
      .filter(o => !o.tempCropOverlay && o.name !== "modeIndicator");

    list.innerHTML = "";

    objs
      .slice()
      .reverse()
      .forEach(obj => {
        const div = document.createElement("div");

        div.className = "layer-item" + (obj === canvas.getActiveObject() ? " active" : "");
        div.draggable = true;

        let icon = "fa-cube";

        if (isBgObj(obj)) icon = "fa-layer-group";
        else if (obj.type === "image") icon = "fa-image";
        else if (obj.type === "i-text" || obj.type === "textbox") icon = "fa-font";
        else if (obj.isDrawPath) icon = "fa-pen";
        else if (
          ["rect", "circle", "triangle", "ellipse", "polygon", "path", "line"].includes(obj.type)
        ) {
          icon = "fa-shapes";
        }

        const name = obj.name || getDefaultLayerName(obj);

        const nameWrap = document.createElement("span");
        nameWrap.className = "layer-name-text";

        const iconEl = document.createElement("i");
        iconEl.className = `fa-regular ${icon}`;

        const nameText = document.createElement("span");
        nameText.textContent = name;

        nameWrap.appendChild(iconEl);
        nameWrap.appendChild(document.createTextNode(" "));
        nameWrap.appendChild(nameText);

        const dragIcon = document.createElement("i");
        dragIcon.className = "fa-solid fa-grip-lines drag-handle";

        div.appendChild(nameWrap);
        div.appendChild(dragIcon);

        div.addEventListener("mousedown", e => {
          if (e.detail >= 2) {
            clearTimeout(layerSingleClickTimer);
          }
        });

        div.addEventListener("click", e => {
          clearTimeout(layerSingleClickTimer);

          layerSingleClickTimer = setTimeout(() => {
            safeSelectLayerObject(obj);
            updateLayerList();
          }, 320);
        });

        div.addEventListener("dblclick", e => {
          e.preventDefault();
          e.stopPropagation();

          clearTimeout(layerSingleClickTimer);

          safeSelectLayerObject(obj);
          startLayerRename(div, obj, icon);
        });

        div.addEventListener("dragstart", e => {
          clearTimeout(layerSingleClickTimer);

          draggedLayerObj = obj;
          div.classList.add("dragging");

          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", obj.name || getDefaultLayerName(obj));
          }
        });

        div.addEventListener("dragend", () => {
          draggedLayerObj = null;
          div.classList.remove("dragging");

          document.querySelectorAll(".layer-item.drag-over").forEach(el => {
            el.classList.remove("drag-over");
          });
        });

        div.addEventListener("dragenter", e => {
          e.preventDefault();
        });

        div.addEventListener("dragover", e => {
          e.preventDefault();

          if (!draggedLayerObj || draggedLayerObj === obj) return;

          div.classList.add("drag-over");

          if (e.dataTransfer) {
            e.dataTransfer.dropEffect = "move";
          }
        });

        div.addEventListener("dragleave", () => {
          div.classList.remove("drag-over");
        });

        div.addEventListener("drop", e => {
          e.preventDefault();
          e.stopPropagation();

          div.classList.remove("drag-over");

          if (!draggedLayerObj || draggedLayerObj === obj) return;

          const allObjects = canvas.getObjects();
          const targetIndex = allObjects.indexOf(obj);

          if (targetIndex === -1) return;

          canvas.moveTo(draggedLayerObj, targetIndex);
          ensureBgAtBack();

          safeSelectLayerObject(draggedLayerObj);

          draggedLayerObj = null;

          canvas.renderAll();
          saveHistory();
          updateLayerList();
          updateProperties();

          showNotification("✅ Layer moved");
        });

        list.appendChild(div);
      });
  }

  ["layerUp", "layerDown", "layerTop", "layerBottom"].forEach(id => {
    on($(id), "click", () => {
      const obj = canvas.getActiveObject();

      if (!obj || obj === cropRect) return;

      if (id === "layerUp") {
        canvas.bringForward(obj);
      } else if (id === "layerDown") {
        canvas.sendBackwards(obj);
      } else if (id === "layerTop") {
        canvas.bringToFront(obj);
      } else if (id === "layerBottom") {
        canvas.sendToBack(obj);
      }

      ensureBgAtBack();

      canvas.renderAll();

      saveHistory();
      updateLayerList();
    });
  });

  canvas.on("object:added", () => {
    ensureBgAtBack();
    updateLayerList();
    queueSave();
  });

  canvas.on("object:removed", () => {
    updateLayerList();
    queueSave();
  });

  canvas.on("object:modified", e => {
    if (e && e.target && e.target.type === "image") {
      lastSelectedImg = e.target;
    }

    ensureBgAtBack();
    updateLayerList();
    updateProperties();

    queueSave();
  });

  canvas.on("selection:created", e => {
    if (e.selected && e.selected[0] && e.selected[0].type === "image") {
      lastSelectedImg = e.selected[0];
    }

    updateLayerList();
  });

  canvas.on("selection:updated", e => {
    if (e.selected && e.selected[0] && e.selected[0].type === "image") {
      lastSelectedImg = e.selected[0];
    }

    updateLayerList();
  });

  canvas.on("selection:cleared", updateLayerList);

  document.addEventListener("keydown", e => {
    if (isTyping(e.target)) return;

    const key = e.key.toLowerCase();

    if (e.ctrlKey && key === "z") {
      e.preventDefault();
      undo();
      return;
    }

    if ((e.ctrlKey && key === "y") || (e.ctrlKey && e.shiftKey && key === "z")) {
      e.preventDefault();
      redo();
      return;
    }

    if (e.ctrlKey && key === "d") {
      e.preventDefault();

      if ($("duplicateBtn")) $("duplicateBtn").click();

      return;
    }

    if (e.key === "Delete" || e.key === "Backspace") {
      const obj = canvas.getActiveObject();

      if (
        obj &&
        obj !== cropRect &&
        currentMode !== "draw" &&
        currentMode !== "erase" &&
        !manualBgActive
      ) {
        canvas.remove(obj);
        canvas.discardActiveObject();

        if (obj === lastSelectedImg) lastSelectedImg = null;
        if (obj === rasterDrawLayer) rasterDrawLayer = null;

        canvas.renderAll();

        saveHistory();
        updateLayerList();
        updateProperties();

        showNotification("🗑️ Deleted");
      }
    }

    if (e.key === "Escape") {
      cancelCrop(true);
      stopManualBgEdit(true);
      setToolMode("select");
    }
  });

  const canvasEl = $("editCanvas");

  function handleCanvasImageDrop(e) {
    e.preventDefault();
    e.stopPropagation();

    const files = e.dataTransfer && e.dataTransfer.files;

    if (!files || !files.length) return;

    Array.from(files).forEach(file => {
      if (!file.type.startsWith("image/")) return;

      const reader = new FileReader();

      reader.onload = ev => {
        addImageFromSrc(ev.target.result);
      };

      reader.readAsDataURL(file);
    });
  }

  function enableCanvasImageDrop(target) {
    if (!target) return;

    ["dragenter", "dragover"].forEach(eventName => {
      target.addEventListener(eventName, e => {
        e.preventDefault();
        e.stopPropagation();

        if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      });
    });

    target.addEventListener("drop", handleCanvasImageDrop);
  }

  enableCanvasImageDrop(canvasEl);
  enableCanvasImageDrop(canvas.lowerCanvasEl);
  enableCanvasImageDrop(canvas.upperCanvasEl);
  enableCanvasImageDrop(canvas.wrapperEl);

  on($("resetCanvasBtn"), "click", () => {
    if (!confirm("Reset canvas?")) return;

    cancelCrop(false);
    stopManualBgEdit(false, false);
    closeUpscaleOptions();

    canvas.clear();

    lastSelectedImg = null;
    rasterDrawLayer = null;

    canvas.setBackgroundColor("#ffffff", () => {
      isTransparentBg = false;

      if ($("bgTransparent")) $("bgTransparent").style.border = "none";
      if ($("bgColorInput")) $("bgColorInput").value = "#ffffff";

      canvas.renderAll();

      saveHistory();
      updateLayerList();
      updateProperties();

      showNotification("🔄 Canvas reset");
    });
  });

  async function downloadFinal() {
    cancelCrop(false);
    stopManualBgEdit(false, false);
    closeUpscaleOptions();

    canvas.discardActiveObject();
    canvas.renderAll();

    const transparent = $("downloadTransparent")
      ? $("downloadTransparent").checked
      : true;

    const format = $("downloadFormat")
      ? $("downloadFormat").value
      : "png";

    const upscale = $("downloadUpscale")
      ? parseInt($("downloadUpscale").value, 10) || 1
      : 1;

    trackEvent("download_click", {
      format,
      upscale,
      transparent
    });

    const currentBg = canvas.backgroundColor;

    canvas.setBackgroundColor(
      transparent ? "transparent" : "#ffffff",
      () => canvas.renderAll()
    );

    await new Promise(r => setTimeout(r, 50));

    const dataURL = canvas.toDataURL({
      format: format === "jpg" ? "jpeg" : "png",
      multiplier: upscale
    });

    canvas.setBackgroundColor(
      currentBg || "#ffffff",
      () => canvas.renderAll()
    );

    const link = document.createElement("a");

    link.download = `design.${format === "jpg" ? "jpg" : "png"}`;
    link.href = dataURL;
    link.click();

    showNotification(`📥 Downloading ${format.toUpperCase()} ${upscale}x...`);
  }

  on($("downloadFinalBtnHero"), "click", downloadFinal);

  window.addEventListener("resize", fitCanvasToMobile);
  window.addEventListener("orientationchange", () => {
    setTimeout(fitCanvasToMobile, 250);
  });

  window.addEventListener(
    "scroll",
    () => {
      canvas.calcOffset();
    },
    true
  );

  setTimeout(() => {
    fixWrapper();
    updateLayerList();
    updateProperties();
    updateZoomDisplay();
    updateBrushSize();

    if ($("manualBrushSizeLabel") && $("manualBrushSize")) {
      $("manualBrushSizeLabel").textContent = $("manualBrushSize").value;
    }

    updateUndoRedo();
    saveHistory();

    console.log("✅ BG Remover Kit loaded with fixed layer select, rename, and drag reorder");
  }, 100);
})();