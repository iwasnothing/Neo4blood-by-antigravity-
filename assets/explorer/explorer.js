(() => {
  "use strict";

  const DB_NAME = "neo4j";
  const PALETTE = [
    "#38bdf8", // Sky
    "#fb7185", // Rose
    "#10b981", // Emerald
    "#f97316", // Coral
    "#a78bfa", // Violet
    "#facc15", // Amber
    "#2dd4bf", // Teal
    "#e879f9", // Fuchsia
  ];

  const state = {
    nodes: new Map(),       // id -> { id, elementId, labels, properties, x, y, vx, vy, pinned }
    rels: new Map(),        // id -> { id, elementId, type, startNodeId, endNodeId, properties }
    labelColors: new Map(), // label -> hex
    labelCaptions: new Map(), // label -> propertyKey
    selected: null,         // { kind: 'node'|'rel', id }
    hoveredNodeId: null,
    physicsOn: true,
    cam: { x: 0, y: 0, scale: 1 },
    draggingNode: null,
    panning: false,
    lastMouse: { x: 0, y: 0 },
    lastResponse: null,
    history: [],
    schema: null,
  };

  // DOM refs
  const canvas = document.getElementById("graph-canvas");
  const ctx = canvas.getContext("2d");
  const cypherInput = document.getElementById("cypher-input");
  const btnRun = document.getElementById("btn-run-query");
  const btnSample = document.getElementById("btn-load-sample");
  const btnEmptySample = document.getElementById("btn-empty-load-sample");
  const btnRefresh = document.getElementById("btn-refresh-schema");
  const presetSelect = document.getElementById("query-presets");
  const errBanner = document.getElementById("error-banner");
  const errCode = document.getElementById("error-code");
  const errMsg = document.getElementById("error-message");
  const btnCloseErr = document.getElementById("btn-close-error");
  const statusDb = document.getElementById("status-db");
  const statusCounts = document.getElementById("status-counts");
  const statusTiming = document.getElementById("status-timing");
  const resultSummary = document.getElementById("result-summary");
  const canvasEmpty = document.getElementById("canvas-empty");
  const inspectorBody = document.getElementById("inspector-body");
  const inspectorKind = document.getElementById("inspector-kind");
  const tableContainer = document.getElementById("table-container");
  const jsonContainer = document.getElementById("json-container");

  function colorForLabel(label) {
    if (!label) return "#64748b";
    if (!state.labelColors.has(label)) {
      const idx = state.labelColors.size % PALETTE.length;
      state.labelColors.set(label, PALETTE[idx]);
    }
    return state.labelColors.get(label);
  }

  function nodeColor(node) {
    const primary = node.labels && node.labels.length > 0 ? node.labels[0] : "";
    return colorForLabel(primary);
  }

  function nodeCaption(node) {
    const primary = node.labels && node.labels.length > 0 ? node.labels[0] : "";
    const props = node.properties || {};
    const preferred = state.labelCaptions.get(primary);
    if (preferred && props[preferred] !== undefined) {
      return String(props[preferred]);
    }
    for (const k of ["name", "title", "label", "id", "code"]) {
      if (props[k] !== undefined) return String(props[k]);
    }
    const keys = Object.keys(props);
    if (keys.length > 0) return String(props[keys[0]]);
    return primary ? `${primary} #${node.id}` : `#${node.id}`;
  }

  function showError(code, message) {
    errCode.textContent = code || "Error";
    errMsg.textContent = message || "Query failed";
    errBanner.classList.remove("hidden");
  }

  function hideError() {
    errBanner.classList.add("hidden");
  }

  async function apiJson(path, options = {}) {
    const res = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const text = await res.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch (_) {
      throw { code: `HTTP ${res.status}`, message: text || "Invalid JSON response" };
    }
    if (!res.ok || (data.errors && data.errors.length > 0)) {
      const e = (data.errors && data.errors[0]) || { code: `HTTP ${res.status}`, message: "Request failed" };
      throw e;
    }
    return data;
  }

  function mergeGraphData(graph, replace = true) {
    if (replace) {
      state.nodes.clear();
      state.rels.clear();
      state.selected = null;
    }
    const incomingNodes = (graph && graph.nodes) || [];
    const incomingRels = (graph && graph.relationships) || [];
    const total = Math.max(incomingNodes.length, 1);
    incomingNodes.forEach((n, idx) => {
      const existing = state.nodes.get(n.id);
      if (existing) {
        existing.labels = n.labels || [];
        existing.properties = n.properties || {};
      } else {
        const angle = (2 * Math.PI * idx) / total;
        const radius = 120 + Math.min(total * 8, 180);
        state.nodes.set(n.id, {
          ...n,
          x: Math.cos(angle) * radius + (Math.random() - 0.5) * 30,
          y: Math.sin(angle) * radius + (Math.random() - 0.5) * 30,
          vx: 0,
          vy: 0,
          pinned: false,
        });
      }
      (n.labels || []).forEach(colorForLabel);
    });
    incomingRels.forEach((r) => {
      if (state.nodes.has(r.startNodeId) && state.nodes.has(r.endNodeId)) {
        state.rels.set(r.id, r);
      }
    });
    canvasEmpty.classList.toggle("hidden", state.nodes.size > 0);
    renderInspector();
    if (replace && state.nodes.size > 0) {
      setTimeout(fitToView, 120);
    }
  }

  function renderSchema(schema) {
    if (!schema) return;
    state.schema = schema;
    statusDb.textContent = `db: ${schema.database || DB_NAME}`;
    statusCounts.textContent = `${schema.nodeCount || 0} nodes · ${schema.relationshipCount || 0} rels`;

    const labelsEl = document.getElementById("schema-labels");
    labelsEl.innerHTML = "";
    if (!schema.labels || schema.labels.length === 0) {
      labelsEl.innerHTML = '<span class="empty-hint">No labels yet</span>';
    } else {
      schema.labels.forEach((l) => {
        const c = colorForLabel(l.name);
        const btn = document.createElement("button");
        btn.className = "chip";
        btn.style.background = `${c}26`;
        btn.style.borderColor = `${c}80`;
        btn.style.color = c;
        btn.innerHTML = `<span>${escapeHtml(l.name)}</span><span class="chip-count">${l.count}</span>`;
        btn.addEventListener("click", () => {
          const q = `MATCH (n:\`${l.name}\`) OPTIONAL MATCH (n)-[r]-(m) RETURN n, r, m LIMIT 50`;
          cypherInput.value = q;
          runQuery(q);
        });
        labelsEl.appendChild(btn);
      });
    }

    const rtypesEl = document.getElementById("schema-rel-types");
    rtypesEl.innerHTML = "";
    if (!schema.relationshipTypes || schema.relationshipTypes.length === 0) {
      rtypesEl.innerHTML = '<span class="empty-hint">No relationships yet</span>';
    } else {
      schema.relationshipTypes.forEach((rt) => {
        const btn = document.createElement("button");
        btn.className = "chip chip-rel";
        btn.innerHTML = `<span>:${escapeHtml(rt.name)}</span><span class="chip-count">${rt.count}</span>`;
        btn.addEventListener("click", () => {
          const q = `MATCH (a)-[r:\`${rt.name}\`]->(b) RETURN a, r, b LIMIT 50`;
          cypherInput.value = q;
          runQuery(q);
        });
        rtypesEl.appendChild(btn);
      });
    }

    const propsEl = document.getElementById("schema-props");
    propsEl.innerHTML = "";
    if (!schema.propertyKeys || schema.propertyKeys.length === 0) {
      propsEl.innerHTML = '<span class="empty-hint">None</span>';
    } else {
      schema.propertyKeys.forEach((pk) => {
        const span = document.createElement("span");
        span.className = "chip chip-prop";
        span.textContent = pk;
        propsEl.appendChild(span);
      });
    }

    const consEl = document.getElementById("schema-constraints");
    consEl.innerHTML = "";
    const allSchema = [
      ...(schema.constraints || []).map((c) => `CONSTRAINT ${c.name} (${c.entity}.${c.property} ${c.kind})`),
      ...(schema.indexes || []).map((i) => `INDEX ${i.name} (${i.label}.${i.property})`),
    ];
    if (allSchema.length === 0) {
      consEl.innerHTML = '<span class="empty-hint">None</span>';
    } else {
      allSchema.forEach((text) => {
        const div = document.createElement("div");
        div.className = "schema-item";
        div.textContent = text;
        consEl.appendChild(div);
      });
    }
  }

  function addHistory(stmt) {
    const clean = stmt.trim();
    if (!clean) return;
    state.history = [clean, ...state.history.filter((q) => q !== clean)].slice(0, 12);
    const el = document.getElementById("query-history");
    el.innerHTML = "";
    state.history.forEach((q) => {
      const item = document.createElement("div");
      item.className = "history-item";
      item.textContent = q;
      item.title = q;
      item.addEventListener("click", () => {
        cypherInput.value = q;
        runQuery(q);
      });
      el.appendChild(item);
    });
  }

  function renderTable(fields, rows) {
    if (!fields || fields.length === 0) {
      tableContainer.innerHTML = '<div class="empty-hint pad">Statement returned no tabular columns.</div>';
      return;
    }
    let html = '<table class="data-table"><thead><tr>';
    fields.forEach((f) => { html += `<th>${escapeHtml(f)}</th>`; });
    html += "</tr></thead><tbody>";
    (rows || []).forEach((row) => {
      html += "<tr>";
      row.forEach((cell) => {
        const formatted = typeof cell === "object" && cell !== null ? JSON.stringify(cell) : String(cell);
        html += `<td>${escapeHtml(formatted)}</td>`;
      });
      html += "</tr>";
    });
    html += "</tbody></table>";
    tableContainer.innerHTML = html;
  }

  function renderInspector() {
    if (!state.selected) {
      inspectorKind.textContent = "Graph Overview";
      inspectorBody.innerHTML = `
        <p class="inspector-placeholder">
          Showing <strong>${state.nodes.size}</strong> nodes and <strong>${state.rels.size}</strong> relationships.<br/><br/>
          Click any <strong>node</strong> or <strong>relationship</strong> on the canvas to inspect properties, customize label styles, or double-click a node to expand its neighbors.
        </p>`;
      return;
    }

    if (state.selected.kind === "node") {
      const node = state.nodes.get(state.selected.id);
      if (!node) { state.selected = null; renderInspector(); return; }
      inspectorKind.textContent = "Node";
      const primary = node.labels[0] || "";
      const c = nodeColor(node);
      const props = node.properties || {};
      const propKeys = Object.keys(props);

      let propsHtml = "";
      if (propKeys.length === 0) {
        propsHtml = '<div class="empty-hint">No properties</div>';
      } else {
        propsHtml = '<table class="prop-table">';
        propKeys.forEach((k) => {
          const val = typeof props[k] === "object" ? JSON.stringify(props[k]) : String(props[k]);
          propsHtml += `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(val)}</td></tr>`;
        });
        propsHtml += "</table>";
      }

      const labelChips = (node.labels || [])
        .map((l) => `<span class="chip" style="background:${colorForLabel(l)}26;border-color:${colorForLabel(l)}80;color:${colorForLabel(l)}">${escapeHtml(l)}</span>`)
        .join(" ");

      const swatches = PALETTE.map(
        (col) => `<button class="swatch ${col === c ? "active" : ""}" data-color="${col}" style="background:${col}" title="Set ${escapeHtml(primary)} color"></button>`
      ).join("");

      const captionOpts = ["", ...propKeys]
        .map((k) => `<option value="${escapeHtml(k)}" ${state.labelCaptions.get(primary) === k ? "selected" : ""}>${k || "(auto)"}</option>`)
        .join("");

      inspectorBody.innerHTML = `
        <div class="chip-list">${labelChips || '<span class="chip">Node</span>'}</div>
        <table class="prop-table">
          <tr><th>id</th><td>${node.id}</td></tr>
          <tr><th>elementId</th><td>${escapeHtml(node.elementId || "")}</td></tr>
        </table>
        <div>
          <div class="section-title">Properties</div>
          ${propsHtml}
        </div>
        <div class="inspector-actions">
          <button class="btn btn-primary btn-sm" id="btn-ins-expand">⤢ Expand Neighbors</button>
          <button class="btn btn-ghost btn-sm" id="btn-ins-focus">◎ Center</button>
          <button class="btn btn-ghost btn-sm" id="btn-ins-hide">✕ Hide</button>
        </div>
        ${primary ? `
        <div class="style-row">
          <div class="section-title" style="margin:0">Style :${escapeHtml(primary)}</div>
          <div class="swatch-row">${swatches}</div>
          <label style="font-size:11px;color:#94a3b8">Caption Property</label>
          <select class="caption-select" id="sel-caption">${captionOpts}</select>
        </div>` : ""}
      `;

      document.getElementById("btn-ins-expand").addEventListener("click", () => expandNode(node.id));
      document.getElementById("btn-ins-focus").addEventListener("click", () => {
        state.cam.x = -node.x * state.cam.scale;
        state.cam.y = -node.y * state.cam.scale;
      });
      document.getElementById("btn-ins-hide").addEventListener("click", () => {
        state.nodes.delete(node.id);
        for (const [rid, r] of state.rels.entries()) {
          if (r.startNodeId === node.id || r.endNodeId === node.id) state.rels.delete(rid);
        }
        state.selected = null;
        renderInspector();
      });
      inspectorBody.querySelectorAll(".swatch").forEach((sw) => {
        sw.addEventListener("click", () => {
          state.labelColors.set(primary, sw.dataset.color);
          renderSchema(state.schema);
          renderInspector();
        });
      });
      const selCap = document.getElementById("sel-caption");
      if (selCap) {
        selCap.addEventListener("change", () => {
          if (selCap.value) state.labelCaptions.set(primary, selCap.value);
          else state.labelCaptions.delete(primary);
        });
      }
      return;
    }

    if (state.selected.kind === "rel") {
      const rel = state.rels.get(state.selected.id);
      if (!rel) { state.selected = null; renderInspector(); return; }
      inspectorKind.textContent = "Relationship";
      const props = rel.properties || {};
      const propKeys = Object.keys(props);
      let propsHtml = propKeys.length === 0 ? '<div class="empty-hint">No properties</div>' : '<table class="prop-table">';
      if (propKeys.length > 0) {
        propKeys.forEach((k) => {
          propsHtml += `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(JSON.stringify(props[k]))}</td></tr>`;
        });
        propsHtml += "</table>";
      }
      inspectorBody.innerHTML = `
        <div><span class="chip chip-rel">:${escapeHtml(rel.type)}</span></div>
        <table class="prop-table">
          <tr><th>id</th><td>${rel.id}</td></tr>
          <tr><th>elementId</th><td>${escapeHtml(rel.elementId || "")}</td></tr>
          <tr><th>start → end</th><td>#${rel.startNodeId} → #${rel.endNodeId}</td></tr>
        </table>
        <div>
          <div class="section-title">Properties</div>
          ${propsHtml}
        </div>
      `;
    }
  }

  async function refreshSchema() {
    try {
      const schema = await apiJson(`/db/${DB_NAME}/explorer/schema`);
      renderSchema(schema);
    } catch (e) {
      showError(e.code, e.message);
    }
  }

  async function runQuery(statement) {
    const stmt = (statement !== undefined ? statement : cypherInput.value).trim();
    if (!stmt) return;
    hideError();
    statusTiming.textContent = "running…";
    try {
      const data = await apiJson(`/db/${DB_NAME}/explorer/query`, {
        method: "POST",
        body: JSON.stringify({ statement: stmt }),
      });
      state.lastResponse = data;
      addHistory(stmt);
      if (data.schema) renderSchema(data.schema);
      mergeGraphData(data.graph, true);
      renderTable(data.fields, data.rows);
      jsonContainer.textContent = JSON.stringify(data, null, 2);

      const gNodes = (data.graph && data.graph.nodes && data.graph.nodes.length) || 0;
      const gRels = (data.graph && data.graph.relationships && data.graph.relationships.length) || 0;
      const rowCount = (data.rows && data.rows.length) || 0;
      statusTiming.textContent = `${data.executionMs || 0} ms`;
      resultSummary.innerHTML = `<strong>${gNodes}</strong> nodes · <strong>${gRels}</strong> rels · <strong>${rowCount}</strong> rows`;

      // Automatically show Table view if query returned rows but zero graph entities
      if (gNodes === 0 && rowCount > 0) {
        switchView("table");
      } else if (gNodes > 0) {
        switchView("graph");
      }
    } catch (e) {
      statusTiming.textContent = "error";
      showError(e.code ? `${e.code} (${e.gqlStatus || ""})` : "Error", e.message);
    }
  }

  async function loadSampleMovies() {
    hideError();
    statusTiming.textContent = "seeding…";
    try {
      const data = await apiJson(`/db/${DB_NAME}/explorer/sample`, {
        method: "POST",
        body: "{}",
      });
      state.lastResponse = data;
      if (data.schema) renderSchema(data.schema);
      mergeGraphData(data.graph, true);
      jsonContainer.textContent = JSON.stringify(data, null, 2);
      const q = "MATCH (n) OPTIONAL MATCH (n)-[r]->(m) RETURN n, r, m LIMIT 100";
      cypherInput.value = q;
      addHistory(q);
      resultSummary.innerHTML = `Loaded Movies sample: <strong>${state.nodes.size}</strong> nodes · <strong>${state.rels.size}</strong> rels`;
      statusTiming.textContent = "sample loaded";
      switchView("graph");
    } catch (e) {
      showError(e.code, e.message);
    }
  }

  async function expandNode(nodeId) {
    hideError();
    try {
      const data = await apiJson(`/db/${DB_NAME}/explorer/expand`, {
        method: "POST",
        body: JSON.stringify({ nodeId, limit: 50 }),
      });
      const prevN = state.nodes.size;
      const prevR = state.rels.size;
      mergeGraphData(data.graph, false);
      const addedN = state.nodes.size - prevN;
      const addedR = state.rels.size - prevR;
      resultSummary.innerHTML = `Expanded #${nodeId}: +${addedN} nodes, +${addedR} rels (${state.nodes.size} total)`;
    } catch (e) {
      showError(e.code, e.message);
    }
  }

  function switchView(name) {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === name));
    document.querySelectorAll(".view-pane").forEach((p) => p.classList.toggle("active", p.id === `view-${name}`));
    if (name === "graph") resizeCanvas();
  }

  // Canvas & Force-Directed Physics Engine
  let dpr = window.devicePixelRatio || 1;
  let width = 800;
  let height = 600;
  const NODE_RADIUS = 24;

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    dpr = window.devicePixelRatio || 1;
    width = rect.width;
    height = rect.height;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - width / 2 - state.cam.x) / state.cam.scale,
      y: (sy - height / 2 - state.cam.y) / state.cam.scale,
    };
  }

  function fitToView() {
    if (state.nodes.size === 0) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of state.nodes.values()) {
      minX = Math.min(minX, n.x);
      maxX = Math.max(maxX, n.x);
      minY = Math.min(minY, n.y);
      maxY = Math.max(maxY, n.y);
    }
    const gw = Math.max(maxX - minX + 140, 180);
    const gh = Math.max(maxY - minY + 140, 180);
    const scale = Math.min(width / gw, height / gh, 1.45);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    state.cam.scale = Math.max(0.25, scale);
    state.cam.x = -cx * state.cam.scale;
    state.cam.y = -cy * state.cam.scale;
  }

  function stepPhysics() {
    if (!state.physicsOn || state.nodes.size === 0) return;
    const arr = Array.from(state.nodes.values());
    const repulsion = 5200;
    const springLen = 135;
    const springK = 0.018;
    const gravity = 0.008;
    const damping = 0.84;

    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      for (let j = i + 1; j < arr.length; j++) {
        const b = arr[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d2 = dx * dx + dy * dy + 0.01;
        let dist = Math.sqrt(d2);
        let f = repulsion / d2;
        let fx = (dx / dist) * f;
        let fy = (dy / dist) * f;
        if (!a.pinned && a !== state.draggingNode) { a.vx -= fx; a.vy -= fy; }
        if (!b.pinned && b !== state.draggingNode) { b.vx += fx; b.vy += fy; }
      }
    }

    for (const r of state.rels.values()) {
      const s = state.nodes.get(r.startNodeId);
      const t = state.nodes.get(r.endNodeId);
      if (!s || !t || s === t) continue;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const diff = (dist - springLen) * springK;
      const fx = (dx / dist) * diff;
      const fy = (dy / dist) * diff;
      if (!s.pinned && s !== state.draggingNode) { s.vx += fx; s.vy += fy; }
      if (!t.pinned && t !== state.draggingNode) { t.vx -= fx; t.vy -= fy; }
    }

    for (const n of arr) {
      if (n.pinned || n === state.draggingNode) { n.vx = 0; n.vy = 0; continue; }
      n.vx += -n.x * gravity;
      n.vy += -n.y * gravity;
      n.vx *= damping;
      n.vy *= damping;
      const speed = Math.hypot(n.vx, n.vy);
      if (speed > 18) { n.vx = (n.vx / speed) * 18; n.vy = (n.vy / speed) * 18; }
      n.x += n.vx;
      n.y += n.vy;
    }
  }

  function computeEdgeCurves() {
    const pairBuckets = new Map();
    for (const r of state.rels.values()) {
      const a = Math.min(r.startNodeId, r.endNodeId);
      const b = Math.max(r.startNodeId, r.endNodeId);
      const key = `${a}:${b}`;
      if (!pairBuckets.has(key)) pairBuckets.set(key, []);
      pairBuckets.get(key).push(r);
    }
    const curves = new Map();
    for (const list of pairBuckets.values()) {
      const n = list.length;
      list.forEach((r, idx) => {
        const offset = n === 1 ? 0 : (idx - (n - 1) / 2) * 34;
        const sign = r.startNodeId <= r.endNodeId ? 1 : -1;
        curves.set(r.id, offset * sign);
      });
    }
    return curves;
  }

  function drawGraph() {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    ctx.translate(width / 2 + state.cam.x, height / 2 + state.cam.y);
    ctx.scale(state.cam.scale, state.cam.scale);

    const curves = computeEdgeCurves();
    const hovered = state.hoveredNodeId;
    const neighborSet = new Set();
    if (hovered !== null) {
      neighborSet.add(hovered);
      for (const r of state.rels.values()) {
        if (r.startNodeId === hovered) neighborSet.add(r.endNodeId);
        if (r.endNodeId === hovered) neighborSet.add(r.startNodeId);
      }
    }

    // Draw relationships
    for (const r of state.rels.values()) {
      const s = state.nodes.get(r.startNodeId);
      const t = state.nodes.get(r.endNodeId);
      if (!s || !t) continue;
      const isSelected = state.selected && state.selected.kind === "rel" && state.selected.id === r.id;
      const isConnectedHover = hovered !== null && (r.startNodeId === hovered || r.endNodeId === hovered);
      const alpha = hovered !== null && !isConnectedHover ? 0.2 : 0.9;

      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.hypot(dx, dy) || 1;
      const curve = curves.get(r.id) || 0;
      const mx = (s.x + t.x) / 2 - (dy / dist) * curve;
      const my = (s.y + t.y) / 2 + (dx / dist) * curve;

      // Trim end at node circumference
      const tx = t.x - mx;
      const ty = t.y - my;
      const td = Math.hypot(tx, ty) || 1;
      const endX = t.x - (tx / td) * (NODE_RADIUS + 5);
      const endY = t.y - (ty / td) * (NODE_RADIUS + 5);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.quadraticCurveTo(mx, my, endX, endY);
      ctx.strokeStyle = isSelected ? "#38bdf8" : isConnectedHover ? "#94a3b8" : "#475569";
      ctx.lineWidth = isSelected ? 3 : 1.7;
      ctx.stroke();

      // Arrowhead
      const angle = Math.atan2(endY - my, endX - mx);
      const aLen = 9;
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(endX - aLen * Math.cos(angle - 0.4), endY - aLen * Math.sin(angle - 0.4));
      ctx.lineTo(endX - aLen * Math.cos(angle + 0.4), endY - aLen * Math.sin(angle + 0.4));
      ctx.closePath();
      ctx.fillStyle = isSelected ? "#38bdf8" : "#64748b";
      ctx.fill();

      // Relationship type label at midpoint
      const lx = 0.25 * s.x + 0.5 * mx + 0.25 * t.x;
      const ly = 0.25 * s.y + 0.5 * my + 0.25 * t.y;
      r._lx = lx;
      r._ly = ly;
      ctx.font = "600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      const tw = ctx.measureText(r.type).width + 10;
      ctx.fillStyle = isSelected ? "#0369a1" : "rgba(15, 23, 42, 0.9)";
      ctx.strokeStyle = isSelected ? "#38bdf8" : "#334155";
      ctx.lineWidth = 1;
      roundRect(ctx, lx - tw / 2, ly - 8, tw, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isSelected ? "#fff" : "#cbd5e1";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(r.type, lx, ly);
      ctx.restore();
    }

    // Draw nodes
    for (const n of state.nodes.values()) {
      const isSelected = state.selected && state.selected.kind === "node" && state.selected.id === n.id;
      const isDimmed = hovered !== null && !neighborSet.has(n.id);
      const fill = nodeColor(n);

      ctx.save();
      ctx.globalAlpha = isDimmed ? 0.25 : 1.0;

      if (isSelected || hovered === n.id) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, NODE_RADIUS + 6, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? "rgba(56, 189, 248, 0.28)" : "rgba(255, 255, 255, 0.14)";
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(n.x, n.y, NODE_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.strokeStyle = isSelected ? "#ffffff" : "#0b1120";
      ctx.stroke();

      // Caption inside node (clipped cleanly)
      const caption = truncate(nodeCaption(n), 11);
      ctx.fillStyle = "#0b1120";
      ctx.font = "700 10.5px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(caption, n.x, n.y);

      // Subtle label tag beneath node
      if (n.labels && n.labels.length > 0) {
        ctx.fillStyle = "rgba(226, 232, 240, 0.82)";
        ctx.font = "600 9.5px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
        ctx.fillText(n.labels[0], n.x, n.y + NODE_RADIUS + 11);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function truncate(s, maxLen) {
    return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function hitTestNode(wx, wy) {
    for (const n of state.nodes.values()) {
      if (Math.hypot(n.x - wx, n.y - wy) <= NODE_RADIUS + 3) return n;
    }
    return null;
  }

  function hitTestRel(wx, wy) {
    for (const r of state.rels.values()) {
      if (r._lx !== undefined && Math.hypot(r._lx - wx, r._ly - wy) <= 18) return r;
    }
    return null;
  }

  function tick() {
    stepPhysics();
    drawGraph();
    requestAnimationFrame(tick);
  }

  // Mouse & Canvas Events
  canvas.addEventListener("mousedown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = screenToWorld(sx, sy);
    state.lastMouse = { x: sx, y: sy };
    const hitN = hitTestNode(w.x, w.y);
    if (hitN) {
      state.draggingNode = hitN;
      hitN.pinned = true;
      state.selected = { kind: "node", id: hitN.id };
      renderInspector();
      return;
    }
    const hitR = hitTestRel(w.x, w.y);
    if (hitR) {
      state.selected = { kind: "rel", id: hitR.id };
      renderInspector();
      return;
    }
    state.panning = true;
    state.selected = null;
    renderInspector();
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    if (state.draggingNode) {
      const w = screenToWorld(sx, sy);
      state.draggingNode.x = w.x;
      state.draggingNode.y = w.y;
      return;
    }
    if (state.panning) {
      state.cam.x += sx - state.lastMouse.x;
      state.cam.y += sy - state.lastMouse.y;
      state.lastMouse = { x: sx, y: sy };
      return;
    }
    const w = screenToWorld(sx, sy);
    const hn = hitTestNode(w.x, w.y);
    state.hoveredNodeId = hn ? hn.id : null;
    canvas.style.cursor = hn ? "pointer" : "grab";
  });

  window.addEventListener("mouseup", () => {
    state.draggingNode = null;
    state.panning = false;
  });

  canvas.addEventListener("dblclick", (e) => {
    const rect = canvas.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const hitN = hitTestNode(w.x, w.y);
    if (hitN) expandNode(hitN.id);
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    state.cam.scale = Math.min(3.5, Math.max(0.2, state.cam.scale * factor));
  }, { passive: false });

  // Export SVG & JSON helpers
  function exportSvg() {
    if (state.nodes.size === 0) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of state.nodes.values()) {
      minX = Math.min(minX, n.x - 50); maxX = Math.max(maxX, n.x + 50);
      minY = Math.min(minY, n.y - 50); maxY = Math.max(maxY, n.y + 50);
    }
    const vw = Math.max(maxX - minX, 200);
    const vh = Math.max(maxY - minY, 200);
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${vw} ${vh}" style="background:#0b1120">`;
    for (const r of state.rels.values()) {
      const s = state.nodes.get(r.startNodeId), t = state.nodes.get(r.endNodeId);
      if (!s || !t) continue;
      svg += `<line x1="${s.x}" y1="${s.y}" x2="${t.x}" y2="${t.y}" stroke="#64748b" stroke-width="1.8"/>`;
    }
    for (const n of state.nodes.values()) {
      svg += `<circle cx="${n.x}" cy="${n.y}" r="${NODE_RADIUS}" fill="${nodeColor(n)}" stroke="#0b1120" stroke-width="2"/>`;
      svg += `<text x="${n.x}" y="${n.y + 3}" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#0b1120">${escapeHtml(truncate(nodeCaption(n), 11))}</text>`;
    }
    svg += "</svg>";
    downloadBlob(svg, "neo4blood-graph.svg", "image/svg+xml");
  }

  function downloadBlob(content, filename, type) {
    const blob = new Blob([content], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // UI Wiring
  btnRun.addEventListener("click", () => runQuery());
  btnSample.addEventListener("click", () => loadSampleMovies());
  btnEmptySample.addEventListener("click", () => loadSampleMovies());
  btnRefresh.addEventListener("click", () => refreshSchema());
  btnCloseErr.addEventListener("click", hideError);

  cypherInput.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runQuery();
    }
  });

  presetSelect.addEventListener("change", () => {
    if (presetSelect.value) {
      cypherInput.value = presetSelect.value;
      runQuery(presetSelect.value);
      presetSelect.value = "";
    }
  });

  document.querySelectorAll(".tab").forEach((t) => {
    t.addEventListener("click", () => switchView(t.dataset.view));
  });

  document.getElementById("btn-zoom-in").addEventListener("click", () => {
    state.cam.scale = Math.min(3.5, state.cam.scale * 1.2);
  });
  document.getElementById("btn-zoom-out").addEventListener("click", () => {
    state.cam.scale = Math.max(0.2, state.cam.scale * 0.82);
  });
  document.getElementById("btn-fit").addEventListener("click", fitToView);
  document.getElementById("btn-physics").addEventListener("click", (e) => {
    state.physicsOn = !state.physicsOn;
    e.currentTarget.textContent = state.physicsOn ? "⏸" : "▶";
  });
  document.getElementById("btn-export-svg").addEventListener("click", exportSvg);
  document.getElementById("btn-export-json").addEventListener("click", () => {
    const payload = {
      nodes: Array.from(state.nodes.values()).map(({ x, y, vx, vy, pinned, ...rest }) => rest),
      relationships: Array.from(state.rels.values()).map(({ _lx, _ly, ...rest }) => rest),
    };
    downloadBlob(JSON.stringify(payload, null, 2), "neo4blood-graph.json", "application/json");
  });
  document.getElementById("btn-copy-json").addEventListener("click", () => {
    if (navigator.clipboard) navigator.clipboard.writeText(jsonContainer.textContent);
  });

  window.addEventListener("resize", resizeCanvas);

  // Boot
  resizeCanvas();
  tick();
  refreshSchema().then(() => {
    if (state.schema && state.schema.nodeCount > 0) {
      runQuery("MATCH (n) OPTIONAL MATCH (n)-[r]->(m) RETURN n, r, m LIMIT 100");
    }
  });
})();
