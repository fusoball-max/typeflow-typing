/**
 * TypeFlow 互動腦圖（心智圖）畫布引擎模組
 * - 支援左右放射 / 向右邏輯樹兩種自動排版
 * - 支援雙擊即時中文 IME 編輯、新增子節點／同層節點、上下排序、8 色換色、復原／重做、縮放拖曳
 * - 內建 Canvas 2D 高畫質 PNG 圖片匯出（無跨域汙染問題）
 * - 同一引擎可同時用於「學生互動編輯器」與「教師批改預覽視窗」
 */
(function () {
  const PALETTE = [
    { name: '活力橘', hex: '#ff7a29', soft: '#fff3e8', border: '#fdba74', text: '#9a3412' },
    { name: '天空藍', hex: '#0ea5e9', soft: '#e0f2fe', border: '#7dd3fc', text: '#075985' },
    { name: '青草綠', hex: '#22c55e', soft: '#dcfce7', border: '#86efac', text: '#166534' },
    { name: '薰衣紫', hex: '#a855f7', soft: '#f3e8ff', border: '#d8b4fe', text: '#6b21a8' },
    { name: '櫻花粉', hex: '#ec4899', soft: '#fce7f3', border: '#f9a8d4', text: '#9d174d' },
    { name: '陽光黃', hex: '#eab308', soft: '#fef9c3', border: '#fde047', text: '#854d0e' },
    { name: '湖水青', hex: '#14b8a6', soft: '#ccfbf1', border: '#5eead4', text: '#115e59' },
    { name: '珊瑚紅', hex: '#f43f5e', soft: '#ffe4e6', border: '#fda4af', text: '#9f1239' },
  ];

  function getPaletteEntry(hex) {
    const found = PALETTE.find((p) => p.hex.toLowerCase() === String(hex || '').toLowerCase());
    return found || PALETTE[0];
  }

  function uid() {
    return 'n_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function cloneTree(node) {
    return JSON.parse(JSON.stringify(node));
  }

  function countNodes(node) {
    if (!node) return 0;
    let total = 1;
    if (Array.isArray(node.children)) {
      node.children.forEach((c) => {
        total += countNodes(c);
      });
    }
    return total;
  }

  function sanitizeTree(raw) {
    if (!raw || typeof raw !== 'object') return createDefaultTree();
    function walk(n, depth) {
      const text = String(n && n.text != null ? n.text : '節點').trim().slice(0, 80) || '節點';
      const color = (n && n.color) || PALETTE[depth % PALETTE.length].hex;
      const children = Array.isArray(n && n.children) && depth < 8
        ? n.children.slice(0, 40).map((c) => walk(c, depth + 1))
        : [];
      return {
        id: (n && n.id) ? String(n.id) : (depth === 0 ? 'root' : uid()),
        text,
        color,
        children,
      };
    }
    const clean = walk(raw, 0);
    clean.id = 'root';
    return clean;
  }

  function createDefaultTree() {
    return {
      id: 'root',
      text: '我的學習主題',
      color: PALETTE[0].hex,
      children: [
        {
          id: 'branch_1',
          text: '重點一',
          color: PALETTE[1].hex,
          children: [
            { id: 'leaf_1', text: '雙擊文字可修改', color: PALETTE[1].hex, children: [] },
          ],
        },
        {
          id: 'branch_2',
          text: '重點二',
          color: PALETTE[2].hex,
          children: [
            { id: 'leaf_2', text: '按 Tab 新增子節點', color: PALETTE[2].hex, children: [] },
          ],
        },
        {
          id: 'branch_3',
          text: '重點三',
          color: PALETTE[3].hex,
          children: [],
        },
      ],
    };
  }

  function buildTreeFromSkeleton(rootTitle, branchesRaw) {
    const title = String(rootTitle || '').trim().slice(0, 50) || '中心主題';
    const items = String(branchesRaw || '')
      .split(/[\n,，、;；]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    return {
      id: 'root',
      text: title,
      color: PALETTE[0].hex,
      children: items.map((text, idx) => ({
        id: 'sk_' + (idx + 1),
        text: text.slice(0, 50),
        color: PALETTE[(idx + 1) % PALETTE.length].hex,
        children: [],
      })),
    };
  }

  function findNodeAndParent(root, targetId, parent) {
    if (!root) return null;
    if (root.id === targetId) return { node: root, parent: parent || null };
    if (Array.isArray(root.children)) {
      for (let i = 0; i < root.children.length; i++) {
        const res = findNodeAndParent(root.children[i], targetId, root);
        if (res) return res;
      }
    }
    return null;
  }

  // ======================== 自動換行與節點尺寸估算 ========================
  function charVisualUnits(ch) {
    return /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch) ? 1.0 : 0.58;
  }

  function wrapLabel(text, maxUnits) {
    const clean = String(text || '').trim() || '未命名';
    const lines = [];
    let current = '';
    let units = 0;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === '\n') {
        lines.push(current);
        current = '';
        units = 0;
        continue;
      }
      const u = charVisualUnits(ch);
      if (units + u > maxUnits && current.length > 0) {
        lines.push(current);
        current = ch;
        units = u;
        if (lines.length >= 3) break;
      } else {
        current += ch;
        units += u;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 4);
  }

  function measureNode(node, depth) {
    const isRoot = depth === 0;
    const fontSize = isRoot ? 18 : (depth === 1 ? 15 : 14);
    const maxUnits = isRoot ? 11 : 12;
    const lines = wrapLabel(node.text, maxUnits);

    let maxLineUnits = 0;
    lines.forEach((line) => {
      let u = 0;
      for (let i = 0; i < line.length; i++) u += charVisualUnits(line[i]);
      if (u > maxLineUnits) maxLineUnits = u;
    });

    const padX = isRoot ? 24 : 18;
    const padY = isRoot ? 14 : 10;
    const lineHeight = fontSize * 1.38;
    const width = Math.max(isRoot ? 128 : 88, Math.ceil(maxLineUnits * fontSize + padX * 2));
    const height = Math.ceil(lines.length * lineHeight + padY * 2);

    return { width, height, fontSize, lineHeight, lines };
  }

  // ======================== 樹狀自動排版（支援左右放射與向右展開） ========================
  function layoutTree(root, layoutMode) {
    const H_GAP = 56;
    const V_GAP = 16;
    const nodes = [];
    const edges = [];

    function buildSubtree(node, depth, dir, branchColor) {
      const color = depth === 0 ? (node.color || PALETTE[0].hex) : (node.color || branchColor);
      const metrics = measureNode(node, depth);
      const item = {
        node,
        depth,
        dir,
        color,
        width: metrics.width,
        height: metrics.height,
        fontSize: metrics.fontSize,
        lineHeight: metrics.lineHeight,
        lines: metrics.lines,
        x: 0,
        y: 0,
        subHeight: metrics.height,
        children: [],
      };

      if (Array.isArray(node.children) && node.children.length > 0) {
        item.children = node.children.map((c) => buildSubtree(c, depth + 1, dir, color));
        const childrenSum = item.children.reduce((acc, c) => acc + c.subHeight, 0) + V_GAP * (item.children.length - 1);
        item.subHeight = Math.max(item.height, childrenSum);
      }
      return item;
    }

    function placeSubtree(item, anchorX, centerY) {
      if (item.dir >= 0) {
        item.x = anchorX;
      } else {
        item.x = anchorX - item.width;
      }
      item.y = centerY - item.height / 2;
      nodes.push(item);

      if (item.children.length > 0) {
        const totalH = item.children.reduce((acc, c) => acc + c.subHeight, 0) + V_GAP * (item.children.length - 1);
        let curY = centerY - totalH / 2;
        const nextAnchorX = item.dir >= 0 ? (item.x + item.width + H_GAP) : (item.x - H_GAP);

        item.children.forEach((child) => {
          const childCenterY = curY + child.subHeight / 2;
          placeSubtree(child, nextAnchorX, childCenterY);
          edges.push({
            from: item,
            to: child,
            color: child.color,
            dir: item.dir,
          });
          curY += child.subHeight + V_GAP;
        });
      }
    }

    const rootMetrics = measureNode(root, 0);
    const rootItem = {
      node: root,
      depth: 0,
      dir: 0,
      color: root.color || PALETTE[0].hex,
      width: rootMetrics.width,
      height: rootMetrics.height,
      fontSize: rootMetrics.fontSize,
      lineHeight: rootMetrics.lineHeight,
      lines: rootMetrics.lines,
      x: -rootMetrics.width / 2,
      y: -rootMetrics.height / 2,
      subHeight: rootMetrics.height,
      children: [],
    };
    nodes.push(rootItem);

    const rawChildren = Array.isArray(root.children) ? root.children : [];
    const rightRaw = [];
    const leftRaw = [];

    if (layoutMode === 'right' || rawChildren.length <= 1) {
      rawChildren.forEach((c) => rightRaw.push(c));
    } else {
      const split = Math.ceil(rawChildren.length / 2);
      rawChildren.forEach((c, idx) => {
        if (idx < split) rightRaw.push(c);
        else leftRaw.push(c);
      });
    }

    function placeSide(list, dir) {
      if (list.length === 0) return;
      const built = list.map((c, idx) =>
        buildSubtree(c, 1, dir, c.color || PALETTE[(idx + 1) % PALETTE.length].hex)
      );
      const totalH = built.reduce((acc, item) => acc + item.subHeight, 0) + (V_GAP + 6) * (built.length - 1);
      let curY = -totalH / 2;
      const startX = dir >= 0 ? (rootItem.x + rootItem.width + H_GAP + 10) : (rootItem.x - H_GAP - 10);

      built.forEach((item) => {
        const cy = curY + item.subHeight / 2;
        placeSubtree(item, startX, cy);
        edges.push({
          from: rootItem,
          to: item,
          color: item.color,
          dir,
        });
        curY += item.subHeight + V_GAP + 6;
      });
    }

    placeSide(rightRaw, 1);
    placeSide(leftRaw, -1);

    // 計算整體邊界框（供置中適配與匯出圖片用）
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    nodes.forEach((n) => {
      if (n.x < minX) minX = n.x;
      if (n.x + n.width > maxX) maxX = n.x + n.width;
      if (n.y < minY) minY = n.y;
      if (n.y + n.height > maxY) maxY = n.y + n.height;
    });

    return {
      nodes,
      edges,
      bounds: {
        minX: Number.isFinite(minX) ? minX : -100,
        maxX: Number.isFinite(maxX) ? maxX : 100,
        minY: Number.isFinite(minY) ? minY : -50,
        maxY: Number.isFinite(maxY) ? maxY : 50,
      },
    };
  }

  // ======================== Canvas 2D 高畫質 PNG 圖片匯出 ========================
  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function exportTreeToPng(tree, layoutMode, filename, metaFooter) {
    const layout = layoutTree(tree, layoutMode || 'balanced');
    const pad = 56;
    const footerH = metaFooter ? 36 : 0;
    const rawW = Math.max(480, layout.bounds.maxX - layout.bounds.minX + pad * 2);
    const rawH = Math.max(320, layout.bounds.maxY - layout.bounds.minY + pad * 2 + footerH);

    const dpr = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(rawW * dpr);
    canvas.height = Math.ceil(rawH * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // 乾淨白底與淡圓角框
    ctx.fillStyle = '#fffdf9';
    ctx.fillRect(0, 0, rawW, rawH);

    const offsetX = pad - layout.bounds.minX;
    const offsetY = pad - layout.bounds.minY;

    // 繪製連線
    layout.edges.forEach((e) => {
      const x1 = (e.dir >= 0 ? e.from.x + e.from.width : e.from.x) + offsetX;
      const y1 = e.from.y + e.from.height / 2 + offsetY;
      const x2 = (e.dir >= 0 ? e.to.x : e.to.x + e.to.width) + offsetX;
      const y2 = e.to.y + e.to.height / 2 + offsetY;
      const dx = Math.abs(x2 - x1) * 0.52;
      const cx1 = e.dir >= 0 ? x1 + dx : x1 - dx;
      const cx2 = e.dir >= 0 ? x2 - dx : x2 + dx;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo(cx1, y1, cx2, y2, x2, y2);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = e.from.depth === 0 ? 3.2 : 2.3;
      ctx.lineCap = 'round';
      ctx.stroke();
    });

    // 繪製節點
    layout.nodes.forEach((item) => {
      const pal = getPaletteEntry(item.color);
      const x = item.x + offsetX;
      const y = item.y + offsetY;
      const isRoot = item.depth === 0;
      const isL1 = item.depth === 1;

      drawRoundedRect(ctx, x, y, item.width, item.height, isRoot ? 18 : 13);
      if (isRoot) {
        ctx.fillStyle = pal.hex;
        ctx.fill();
      } else if (isL1) {
        ctx.fillStyle = pal.soft;
        ctx.fill();
        ctx.strokeStyle = pal.hex;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      ctx.font = `${isRoot || isL1 ? '700' : '600'} ${item.fontSize}px "Microsoft JhengHei", "PingFang TC", system-ui, sans-serif`;
      ctx.fillStyle = isRoot ? '#ffffff' : (isL1 ? pal.text : '#1e293b');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const totalTextH = item.lines.length * item.lineHeight;
      const startTextY = y + item.height / 2 - totalTextH / 2 + item.lineHeight / 2;
      item.lines.forEach((line, idx) => {
        ctx.fillText(line, x + item.width / 2, startTextY + idx * item.lineHeight);
      });
    });

    if (metaFooter) {
      ctx.font = '600 12px "Microsoft JhengHei", "PingFang TC", system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(metaFooter, rawW - 22, rawH - 12);
    }

    const link = document.createElement('a');
    link.download = (filename || 'TypeFlow_腦圖作品') + '.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  // ======================== 互動畫布實例工廠 ========================
  function createInstance(containerEl, options) {
    const opts = Object.assign(
      {
        readOnly: false,
        layout: 'balanced',
        onChange: null,
        onSelect: null,
        onZoomChange: null,
      },
      options || {}
    );

    let tree = createDefaultTree();
    let selectedId = 'root';
    let layoutMode = opts.layout || 'balanced';
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let undoStack = [];
    let redoStack = [];
    let currentLayout = null;
    let isPanning = false;
    let panStart = { x: 0, y: 0, ox: 0, oy: 0 };
    let editingNodeId = null;
    let isComposingInline = false;

    const SVG_NS = 'http://www.w3.org/2000/svg';

    containerEl.innerHTML = '';
    containerEl.classList.add('mm-stage');
    if (opts.readOnly) containerEl.classList.add('mm-readonly');
    if (!opts.readOnly) containerEl.setAttribute('tabindex', '0');

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'mm-svg');
    const viewportG = document.createElementNS(SVG_NS, 'g');
    viewportG.setAttribute('class', 'mm-viewport-g');
    svg.appendChild(viewportG);
    containerEl.appendChild(svg);

    // 浮動行內輸入框（支援中文 IME 完整組字）
    const inlineInput = document.createElement('input');
    inlineInput.type = 'text';
    inlineInput.className = 'mm-inline-input hidden';
    inlineInput.maxLength = 60;
    containerEl.appendChild(inlineInput);

    function applyTransform() {
      viewportG.setAttribute('transform', `translate(${panX.toFixed(1)}, ${panY.toFixed(1)}) scale(${zoom.toFixed(3)})`);
      if (opts.onZoomChange) opts.onZoomChange(Math.round(zoom * 100));
    }

    function pushUndo() {
      undoStack.push(cloneTree(tree));
      if (undoStack.length > 40) undoStack.shift();
      redoStack = [];
    }

    function notifyChange() {
      if (opts.onChange) {
        opts.onChange({
          tree: cloneTree(tree),
          nodeCount: countNodes(tree),
          canUndo: undoStack.length > 0,
          canRedo: redoStack.length > 0,
        });
      }
    }

    function notifySelect() {
      if (opts.onSelect) {
        const found = findNodeAndParent(tree, selectedId);
        opts.onSelect(found ? found.node : tree, selectedId === 'root');
      }
    }

    function render() {
      currentLayout = layoutTree(tree, layoutMode);
      while (viewportG.firstChild) viewportG.removeChild(viewportG.firstChild);

      // 1. 畫貝茲曲線連線
      const edgesG = document.createElementNS(SVG_NS, 'g');
      currentLayout.edges.forEach((e) => {
        const x1 = e.dir >= 0 ? e.from.x + e.from.width : e.from.x;
        const y1 = e.from.y + e.from.height / 2;
        const x2 = e.dir >= 0 ? e.to.x : e.to.x + e.to.width;
        const y2 = e.to.y + e.to.height / 2;
        const dx = Math.abs(x2 - x1) * 0.52;
        const cx1 = e.dir >= 0 ? x1 + dx : x1 - dx;
        const cx2 = e.dir >= 0 ? x2 - dx : x2 + dx;

        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', e.color);
        path.setAttribute('stroke-width', e.from.depth === 0 ? '3.2' : '2.2');
        path.setAttribute('stroke-linecap', 'round');
        edgesG.appendChild(path);
      });
      viewportG.appendChild(edgesG);

      // 2. 畫節點卡片
      const nodesG = document.createElementNS(SVG_NS, 'g');
      currentLayout.nodes.forEach((item) => {
        const pal = getPaletteEntry(item.color);
        const isRoot = item.depth === 0;
        const isL1 = item.depth === 1;
        const isSelected = !opts.readOnly && item.node.id === selectedId;

        const g = document.createElementNS(SVG_NS, 'g');
        g.setAttribute('class', 'mm-node' + (isSelected ? ' is-selected' : ''));
        g.setAttribute('transform', `translate(${item.x}, ${item.y})`);
        g.dataset.nodeId = item.node.id;

        // 選取外光暈圈
        if (isSelected) {
          const halo = document.createElementNS(SVG_NS, 'rect');
          halo.setAttribute('x', '-4');
          halo.setAttribute('y', '-4');
          halo.setAttribute('width', String(item.width + 8));
          halo.setAttribute('height', String(item.height + 8));
          halo.setAttribute('rx', String(isRoot ? 21 : 16));
          halo.setAttribute('fill', 'none');
          halo.setAttribute('stroke', '#ff7a29');
          halo.setAttribute('stroke-width', '2.8');
          halo.setAttribute('stroke-dasharray', '6 3');
          g.appendChild(halo);
        }

        const rect = document.createElementNS(SVG_NS, 'rect');
        rect.setAttribute('width', String(item.width));
        rect.setAttribute('height', String(item.height));
        rect.setAttribute('rx', String(isRoot ? 18 : 13));
        if (isRoot) {
          rect.setAttribute('fill', pal.hex);
          rect.setAttribute('stroke', pal.hex);
          rect.setAttribute('stroke-width', '2');
        } else if (isL1) {
          rect.setAttribute('fill', pal.soft);
          rect.setAttribute('stroke', pal.hex);
          rect.setAttribute('stroke-width', '2.2');
        } else {
          rect.setAttribute('fill', '#ffffff');
          rect.setAttribute('stroke', pal.border);
          rect.setAttribute('stroke-width', '1.8');
        }
        g.appendChild(rect);

        const textEl = document.createElementNS(SVG_NS, 'text');
        textEl.setAttribute('x', String(item.width / 2));
        textEl.setAttribute('text-anchor', 'middle');
        textEl.setAttribute('dominant-baseline', 'central');
        textEl.setAttribute('font-size', String(item.fontSize));
        textEl.setAttribute('font-weight', isRoot || isL1 ? '700' : '600');
        textEl.setAttribute('fill', isRoot ? '#ffffff' : (isL1 ? pal.text : '#1e293b'));
        textEl.setAttribute('class', 'mm-node-text');

        const totalTextH = item.lines.length * item.lineHeight;
        const firstY = item.height / 2 - totalTextH / 2 + item.lineHeight / 2;
        item.lines.forEach((line, idx) => {
          const tspan = document.createElementNS(SVG_NS, 'tspan');
          tspan.setAttribute('x', String(item.width / 2));
          tspan.setAttribute('y', String(firstY + idx * item.lineHeight));
          tspan.textContent = line;
          textEl.appendChild(tspan);
        });
        g.appendChild(textEl);

        // 選取時在節點外側顯示快速「＋」新增子節點小圓鈕
        if (isSelected) {
          const plusX = item.dir < 0 ? -12 : item.width + 12;
          const plusY = item.height / 2;
          const plusBtn = document.createElementNS(SVG_NS, 'g');
          plusBtn.setAttribute('class', 'mm-quick-add');
          plusBtn.setAttribute('transform', `translate(${plusX}, ${plusY})`);
          plusBtn.dataset.quickAdd = item.node.id;

          const c = document.createElementNS(SVG_NS, 'circle');
          c.setAttribute('r', '10');
          c.setAttribute('fill', '#ff7a29');
          c.setAttribute('stroke', '#ffffff');
          c.setAttribute('stroke-width', '2');
          plusBtn.appendChild(c);

          const plusTxt = document.createElementNS(SVG_NS, 'text');
          plusTxt.setAttribute('text-anchor', 'middle');
          plusTxt.setAttribute('dominant-baseline', 'central');
          plusTxt.setAttribute('fill', '#ffffff');
          plusTxt.setAttribute('font-size', '14');
          plusTxt.setAttribute('font-weight', '800');
          plusTxt.textContent = '+';
          plusBtn.appendChild(plusTxt);

          g.appendChild(plusBtn);
        }

        nodesG.appendChild(g);
      });

      viewportG.appendChild(nodesG);
      applyTransform();
      notifySelect();
    }

    function fitToView() {
      if (!currentLayout) render();
      const cw = containerEl.clientWidth || 720;
      const ch = containerEl.clientHeight || 480;
      const b = currentLayout.bounds;
      const contentW = Math.max(120, b.maxX - b.minX + 120);
      const contentH = Math.max(100, b.maxY - b.minY + 100);
      const fitZoom = Math.min(1.15, Math.max(0.45, Math.min(cw / contentW, ch / contentH)));
      zoom = fitZoom;
      const centerX = (b.minX + b.maxX) / 2;
      const centerY = (b.minY + b.maxY) / 2;
      panX = cw / 2 - centerX * zoom;
      panY = ch / 2 - centerY * zoom;
      applyTransform();
    }

    function openInlineEditor(nodeId) {
      if (opts.readOnly) return;
      const found = findNodeAndParent(tree, nodeId);
      if (!found || !currentLayout) return;
      const item = currentLayout.nodes.find((n) => n.node.id === nodeId);
      if (!item) return;

      editingNodeId = nodeId;
      selectedId = nodeId;
      render();

      const left = panX + item.x * zoom;
      const top = panY + item.y * zoom;
      const w = Math.max(140, item.width * zoom);
      const h = Math.max(36, item.height * zoom);

      inlineInput.value = found.node.text;
      inlineInput.style.left = Math.max(8, Math.min(left, (containerEl.clientWidth || 700) - w - 8)) + 'px';
      inlineInput.style.top = Math.max(8, Math.min(top, (containerEl.clientHeight || 450) - h - 8)) + 'px';
      inlineInput.style.width = w + 'px';
      inlineInput.style.minHeight = h + 'px';
      inlineInput.classList.remove('hidden');
      inlineInput.focus();
      inlineInput.select();
    }

    function commitInlineEditor(save) {
      if (!editingNodeId) return;
      const targetId = editingNodeId;
      editingNodeId = null;
      inlineInput.classList.add('hidden');

      if (save) {
        const nextText = inlineInput.value.trim().slice(0, 60);
        const found = findNodeAndParent(tree, targetId);
        if (found && nextText && nextText !== found.node.text) {
          pushUndo();
          found.node.text = nextText;
          render();
          notifyChange();
        }
      }
      containerEl.focus({ preventScroll: true });
    }

    // ======================== 節點操作 API ========================
    function addChild(parentId) {
      if (opts.readOnly) return;
      commitInlineEditor(true);
      const targetId = parentId || selectedId || 'root';
      const found = findNodeAndParent(tree, targetId);
      if (!found) return;
      if (countNodes(tree) >= 250) {
        alert('單張腦圖節點上限為 250 個。');
        return;
      }

      pushUndo();
      if (!Array.isArray(found.node.children)) found.node.children = [];
      const nextColor = found.node.id === 'root'
        ? PALETTE[(found.node.children.length + 1) % PALETTE.length].hex
        : found.node.color;
      const newNode = {
        id: uid(),
        text: '新節點',
        color: nextColor,
        children: [],
      };
      found.node.children.push(newNode);
      selectedId = newNode.id;
      render();
      notifyChange();
      openInlineEditor(newNode.id);
    }

    function addSibling() {
      if (opts.readOnly) return;
      commitInlineEditor(true);
      if (selectedId === 'root') {
        addChild('root');
        return;
      }
      const found = findNodeAndParent(tree, selectedId);
      if (!found || !found.parent) return;
      if (countNodes(tree) >= 250) {
        alert('單張腦圖節點上限為 250 個。');
        return;
      }

      pushUndo();
      const siblings = found.parent.children;
      const idx = siblings.findIndex((c) => c.id === selectedId);
      const nextColor = found.parent.id === 'root'
        ? PALETTE[(siblings.length + 1) % PALETTE.length].hex
        : found.parent.color;
      const newNode = {
        id: uid(),
        text: '同層節點',
        color: nextColor,
        children: [],
      };
      siblings.splice(idx + 1, 0, newNode);
      selectedId = newNode.id;
      render();
      notifyChange();
      openInlineEditor(newNode.id);
    }

    function deleteSelected() {
      if (opts.readOnly) return;
      commitInlineEditor(false);
      if (selectedId === 'root') return;
      const found = findNodeAndParent(tree, selectedId);
      if (!found || !found.parent) return;

      pushUndo();
      const siblings = found.parent.children;
      const idx = siblings.findIndex((c) => c.id === selectedId);
      if (idx >= 0) siblings.splice(idx, 1);
      selectedId = siblings[Math.max(0, idx - 1)] ? siblings[Math.max(0, idx - 1)].id : found.parent.id;
      render();
      notifyChange();
    }

    function moveSelected(delta) {
      if (opts.readOnly || selectedId === 'root') return;
      commitInlineEditor(true);
      const found = findNodeAndParent(tree, selectedId);
      if (!found || !found.parent) return;
      const siblings = found.parent.children;
      const idx = siblings.findIndex((c) => c.id === selectedId);
      const targetIdx = idx + delta;
      if (idx < 0 || targetIdx < 0 || targetIdx >= siblings.length) return;

      pushUndo();
      const [item] = siblings.splice(idx, 1);
      siblings.splice(targetIdx, 0, item);
      render();
      notifyChange();
    }

    function setSelectedColor(hex) {
      if (opts.readOnly) return;
      commitInlineEditor(true);
      const found = findNodeAndParent(tree, selectedId);
      if (!found) return;
      pushUndo();
      function applyBranchColor(n, color) {
        n.color = color;
        if (n.id !== 'root' && Array.isArray(n.children)) {
          n.children.forEach((c) => applyBranchColor(c, color));
        }
      }
      applyBranchColor(found.node, hex);
      render();
      notifyChange();
    }

    function undo() {
      if (opts.readOnly || undoStack.length === 0) return;
      commitInlineEditor(false);
      redoStack.push(cloneTree(tree));
      tree = undoStack.pop();
      if (!findNodeAndParent(tree, selectedId)) selectedId = 'root';
      render();
      notifyChange();
    }

    function redo() {
      if (opts.readOnly || redoStack.length === 0) return;
      commitInlineEditor(false);
      undoStack.push(cloneTree(tree));
      tree = redoStack.pop();
      if (!findNodeAndParent(tree, selectedId)) selectedId = 'root';
      render();
      notifyChange();
    }

    function setData(newTree, resetHistory) {
      commitInlineEditor(false);
      tree = sanitizeTree(newTree);
      selectedId = 'root';
      if (resetHistory !== false) {
        undoStack = [];
        redoStack = [];
      }
      render();
      fitToView();
      notifyChange();
    }

    function getData() {
      commitInlineEditor(true);
      return cloneTree(tree);
    }

    function setLayout(nextLayout) {
      layoutMode = nextLayout === 'right' ? 'right' : 'balanced';
      render();
      fitToView();
    }

    function zoomBy(delta) {
      const cw = containerEl.clientWidth || 720;
      const ch = containerEl.clientHeight || 480;
      const prevZoom = zoom;
      zoom = Math.max(0.4, Math.min(2.0, Number((zoom + delta).toFixed(2))));
      const ratio = zoom / prevZoom;
      panX = cw / 2 - (cw / 2 - panX) * ratio;
      panY = ch / 2 - (ch / 2 - panY) * ratio;
      applyTransform();
    }

    // ======================== 畫布滑鼠／觸控與鍵盤事件 ========================
    inlineInput.addEventListener('compositionstart', () => { isComposingInline = true; });
    inlineInput.addEventListener('compositionend', () => { isComposingInline = false; });
    inlineInput.addEventListener('keydown', (e) => {
      if (isComposingInline || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        commitInlineEditor(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        commitInlineEditor(false);
      }
    });
    inlineInput.addEventListener('blur', () => commitInlineEditor(true));

    svg.addEventListener('mousedown', (e) => {
      const quickAdd = e.target.closest('[data-quick-add]');
      if (quickAdd && !opts.readOnly) {
        e.stopPropagation();
        addChild(quickAdd.dataset.quickAdd);
        return;
      }

      const nodeG = e.target.closest('.mm-node');
      if (nodeG) {
        if (!opts.readOnly) {
          commitInlineEditor(true);
          selectedId = nodeG.dataset.nodeId;
          render();
          containerEl.focus({ preventScroll: true });
        }
        return;
      }

      commitInlineEditor(true);
      isPanning = true;
      containerEl.classList.add('is-panning');
      panStart = { x: e.clientX, y: e.clientY, ox: panX, oy: panY };
    });

    svg.addEventListener('dblclick', (e) => {
      if (opts.readOnly) return;
      const nodeG = e.target.closest('.mm-node');
      if (!nodeG) return;
      e.stopPropagation();
      openInlineEditor(nodeG.dataset.nodeId);
    });

    window.addEventListener('mousemove', (e) => {
      if (!isPanning) return;
      panX = panStart.ox + (e.clientX - panStart.x);
      panY = panStart.oy + (e.clientY - panStart.y);
      applyTransform();
    });

    window.addEventListener('mouseup', () => {
      if (!isPanning) return;
      isPanning = false;
      containerEl.classList.remove('is-panning');
    });

    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 0.1 : -0.1);
    }, { passive: false });

    if (!opts.readOnly) {
      containerEl.addEventListener('keydown', (e) => {
        if (editingNodeId || document.activeElement === inlineInput) return;
        if (e.key === 'Tab') {
          e.preventDefault();
          addChild();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          addSibling();
        } else if (e.key === 'F2') {
          e.preventDefault();
          openInlineEditor(selectedId);
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          deleteSelected();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          redo();
        }
      });
    }

    render();
    window.setTimeout(fitToView, 40);

    return {
      setData,
      getData,
      getNodeCount: () => countNodes(tree),
      getSelectedId: () => selectedId,
      getLayout: () => layoutMode,
      setLayout,
      addChild,
      addSibling,
      editSelected: () => openInlineEditor(selectedId),
      deleteSelected,
      moveSelected,
      setSelectedColor,
      undo,
      redo,
      zoomBy,
      fitToView,
      exportPng: (filename, footer) => exportTreeToPng(getData(), layoutMode, filename, footer),
    };
  }

  window.TypeFlowMindmap = {
    PALETTE,
    createDefaultTree,
    buildTreeFromSkeleton,
    sanitizeTree,
    countNodes,
    exportTreeToPng,
    createInstance,
  };
})();
