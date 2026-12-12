/* ==========================================================================
   floorplan.js - plan sali
   - FloorPlan.View   : wyświetlanie (kelner, podgląd), przesuwanie i zoom
   - FloorPlan.Editor : projektowanie budynku, pomieszczeń i stolików
   1 kratka = 50 cm.
   ========================================================================== */
(function () {
    'use strict';

    const { h, icon } = window.UI;

    const CELL = 28;          // px na kratkę przy zoomie 1
    const METERS_PER_CELL = 0.5;
    const SNAP = 0.5;         // przyciąganie co pół kratki
    const MIN_Z = 0.2;
    const MAX_Z = 3;

    /* ---------------------------------------------------------------- */
    /*  Katalog elementów                                                 */
    /* ---------------------------------------------------------------- */

    const ITEM_TYPES = {
        kitchen:  { label: _t('Kuchnia'),   icon: 'fire-burner',     w: 8, h: 6,   style: 'zone',    tone: 'accent', hint: _t('Strefa kuchni') },
        pass:     { label: _t('Wydawka'),   icon: 'bell-concierge',  w: 4, h: 1.5, style: 'counter', tone: 'ok',     hint: _t('Okienko, przez które kuchnia wydaje dania') },
        bar:      { label: _t('Bar'),       icon: 'martini-glass',   w: 6, h: 2,   style: 'counter', tone: 'info',   hint: _t('Lada barowa') },
        entrance: { label: _t('Wejście'),   icon: 'door-open',       w: 3, h: 1,   style: 'door',    tone: 'ok',     hint: _t('Postaw na ścianie budynku') },
        wc:       { label: _t('Toaleta'),   icon: 'restroom',        w: 4, h: 4,   style: 'zone',    tone: 'info',   hint: _t('Toalety dla gości') },
        stairs:   { label: _t('Schody'),    icon: 'stairs',          w: 3, h: 5,   style: 'stairs',  tone: 'muted',  hint: _t('Przejście na inne piętro') },
        cashier:  { label: _t('Kasa'),      icon: 'cash-register',   w: 2, h: 1.5, style: 'counter', tone: 'warn',   hint: _t('Stanowisko kasowe') },
        storage:  { label: _t('Zaplecze'),  icon: 'boxes-stacked',   w: 4, h: 4,   style: 'zone',    tone: 'muted',  hint: _t('Magazyn, zaplecze') },
        window:   { label: _t('Okno'),      icon: null,              w: 4, h: 0.5, style: 'window',  tone: 'info',   hint: _t('Postaw na ścianie budynku') },
        wall:     { label: _t('Ścianka'),   icon: null,              w: 4, h: 0.5, style: 'wall',    tone: 'wall',   hint: _t('Ścianka działowa wewnątrz sali') },
        pillar:   { label: _t('Filar'),     icon: null,              w: 1, h: 1,   style: 'wall',    tone: 'wall',   hint: _t('Słup konstrukcyjny') },
        plant:    { label: _t('Roślina'),   icon: 'seedling',        w: 1, h: 1,   style: 'round',   tone: 'ok',     hint: _t('Dekoracja') },
        label:    { label: _t('Napis'),     icon: null,              w: 4, h: 1,   style: 'label',   tone: 'text',   hint: _t('Dowolny podpis, np. „Ogródek”') },
    };

    const TABLE_PRESETS = [
        { key: 't2',  label: _t('2 osoby'),  sub: _t('kwadratowy'), shape: 'square', chairs: 2, w: 1.5, h: 1.5 },
        { key: 't4',  label: _t('4 osoby'),  sub: _t('kwadratowy'), shape: 'square', chairs: 4, w: 2,   h: 2 },
        { key: 'r4',  label: _t('4 osoby'),  sub: _t('okrągły'),    shape: 'round',  chairs: 4, w: 2,   h: 2 },
        { key: 'r6',  label: _t('6 osób'),   sub: _t('okrągły'),    shape: 'round',  chairs: 6, w: 3,   h: 3 },
        { key: 't6',  label: _t('6 osób'),   sub: _t('prostokątny'),shape: 'rect',   chairs: 6, w: 3,   h: 2 },
        { key: 't8',  label: _t('8 osób'),   sub: _t('prostokątny'),shape: 'rect',   chairs: 8, w: 4,   h: 2 },
    ];

    const snap = (v, step = SNAP) => Math.round(v / step) * step;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const meters = (cells) => {
        const m = cells * METERS_PER_CELL;
        return (Number.isInteger(m) ? m : m.toFixed(1).replace('.', ',')) + ' m';
    };
    let uid = 0;
    const newId = (p) => p + Date.now().toString(36) + (uid++).toString(36);

    function emptyLayout(cols = 40, rows = 28) {
        return { v: 1, cols, rows, cells: Array.from({ length: rows }, () => '0'.repeat(cols)), items: [] };
    }

    function normalizeLayout(layout) {
        const l = layout && typeof layout === 'object' ? layout : emptyLayout();
        const cols = clamp(parseInt(l.cols, 10) || 40, 10, 120);
        const rows = clamp(parseInt(l.rows, 10) || 28, 10, 120);
        const cells = [];
        for (let r = 0; r < rows; r++) {
            const line = String((l.cells || [])[r] || '').replace(/[^01]/g, '0');
            cells.push((line + '0'.repeat(cols)).slice(0, cols));
        }
        const items = (Array.isArray(l.items) ? l.items : [])
            .filter((it) => ITEM_TYPES[it.type])
            .map((it) => ({
                id: it.id || newId('i'), type: it.type,
                x: +it.x || 0, y: +it.y || 0, w: +it.w || 1, h: +it.h || 1,
                rot: +it.rot || 0, label: it.label || '',
            }));
        return { v: 1, cols, rows, cells, items };
    }

    function hasFloor(layout) {
        return layout.cells.some((r) => r.indexOf('1') !== -1);
    }

    /* ---------------------------------------------------------------- */
    /*  Geometria podłogi i ścian                                         */
    /* ---------------------------------------------------------------- */

    function floorRects(layout) {
        const rects = [];
        layout.cells.forEach((row, r) => {
            let start = -1;
            for (let c = 0; c <= row.length; c++) {
                const on = row[c] === '1';
                if (on && start < 0) start = c;
                if (!on && start >= 0) {
                    rects.push({ x: start, y: r, w: c - start, h: 1 });
                    start = -1;
                }
            }
        });
        return rects;
    }

    function wallPath(layout) {
        const { cols, rows, cells } = layout;
        const at = (r, c) => r >= 0 && r < rows && c >= 0 && c < cols && cells[r][c] === '1';
        let d = '';
        // poziome krawędzie
        for (let r = 0; r <= rows; r++) {
            let start = -1;
            for (let c = 0; c <= cols; c++) {
                const edge = c < cols && at(r - 1, c) !== at(r, c);
                if (edge && start < 0) start = c;
                if (!edge && start >= 0) {
                    d += `M${start * CELL} ${r * CELL}H${c * CELL}`;
                    start = -1;
                }
            }
        }
        // pionowe krawędzie
        for (let c = 0; c <= cols; c++) {
            let start = -1;
            for (let r = 0; r <= rows; r++) {
                const edge = r < rows && at(r, c - 1) !== at(r, c);
                if (edge && start < 0) start = r;
                if (!edge && start >= 0) {
                    d += `M${c * CELL} ${start * CELL}V${r * CELL}`;
                    start = -1;
                }
            }
        }
        return d;
    }

    const SVGNS = 'http://www.w3.org/2000/svg';
    function svg(tag, attrs) {
        const el = document.createElementNS(SVGNS, tag);
        for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
        return el;
    }

    /* ---------------------------------------------------------------- */
    /*  Krzesła dookoła stolika                                           */
    /* ---------------------------------------------------------------- */

    const normRot = (r) => (((Math.round(+r || 0)) % 360) + 360) % 360;

    /**
     * Krzesła liczone dla stolika w pozycji wyjściowej (rot = 0),
     * potem obracane razem ze stolikiem.
     */
    function chairPositions(t) {
        const rot = normRot(t.rot);
        const W = t.w * CELL, H = t.h * CELL;
        // stolik prostokątny po obrocie o 90° ma zamienione wymiary
        const swapped = t.shape === 'rect' && rot % 180 === 90;
        const base = baseChairs({ shape: t.shape, chairs: t.chairs, w: swapped ? t.h : t.w, h: swapped ? t.w : t.h });
        const W0 = (swapped ? t.h : t.w) * CELL, H0 = (swapped ? t.w : t.h) * CELL;
        const a = rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
        return base.map((p) => {
            const dx = p.x - W0 / 2, dy = p.y - H0 / 2;
            return { x: W / 2 + dx * cos - dy * sin, y: H / 2 + dx * sin + dy * cos, rot: p.rot + rot };
        });
    }

    function baseChairs(t) {
        const n = clamp(t.chairs | 0, 0, 24);
        const W = t.w * CELL, H = t.h * CELL;
        const out = [];
        const gap = 5;
        const ch = 9;

        if (t.shape === 'round') {
            const rx = W / 2 + gap + ch / 2, ry = H / 2 + gap + ch / 2;
            for (let i = 0; i < n; i++) {
                const a = (i / n) * Math.PI * 2 - Math.PI / 2;
                out.push({ x: W / 2 + Math.cos(a) * rx, y: H / 2 + Math.sin(a) * ry, rot: (a * 180) / Math.PI + 90 });
            }
            return out;
        }

        const sides = [
            { place: (f) => ({ x: W * f, y: -gap - ch / 2, rot: 0 }) },          // góra
            { place: (f) => ({ x: W * f, y: H + gap + ch / 2, rot: 180 }) },      // dół
            { place: (f) => ({ x: -gap - ch / 2, y: H * f, rot: 270 }) },         // lewo
            { place: (f) => ({ x: W + gap + ch / 2, y: H * f, rot: 90 }) },       // prawo
        ];
        const counts = [0, 0, 0, 0];
        if (n <= 2 && W >= H) { counts[0] = n >= 1 ? 1 : 0; counts[1] = n >= 2 ? 1 : 0; }
        else if (n <= 2) { counts[2] = n >= 1 ? 1 : 0; counts[3] = n >= 2 ? 1 : 0; }
        else {
            const order = W >= H ? [0, 1, 2, 3] : [2, 3, 0, 1];
            let left = n;
            if (Math.abs(W - H) < 0.01 || (n % 2 === 0 && n <= 4)) {
                order.forEach((s) => { if (left > 0) { counts[s]++; left--; } });
            } else {
                counts[order[2]] = 1; counts[order[3]] = 1; left -= 2;
            }
            let i = 0;
            while (left > 0) { counts[order[i % 2]]++; left--; i++; }
        }
        sides.forEach((side, s) => {
            const k = counts[s];
            for (let j = 0; j < k; j++) out.push(side.place((j + 1) / (k + 1)));
        });
        return out;
    }

    /* ---------------------------------------------------------------- */
    /*  Budowanie elementów                                               */
    /* ---------------------------------------------------------------- */

    function buildItemEl(it) {
        const def = ITEM_TYPES[it.type];
        const el = h('div.pl-item', { dataset: { id: it.id, type: it.type, style: def.style, tone: def.tone } });
        placeEl(el, it);
        const vertical = it.h > it.w;
        el.classList.toggle('is-vertical', vertical);
        if (def.style === 'door') el.classList.add('rot-' + (it.rot || 0));

        const text = it.label || (def.style === 'wall' || def.style === 'window' ? '' : def.label);
        if (def.icon || text) {
            el.appendChild(h('span.pl-item-in',
                def.icon ? icon(def.icon) : null,
                text ? h('span.pl-item-label', text) : null
            ));
        }
        return el;
    }

    function buildTableEl(t, extra) {
        const el = h('div.pl-table', { dataset: { id: String(t.key || t.table_id), shape: t.shape } });
        placeEl(el, t);
        const top = h('div.pl-top',
            h('span.pl-num', String(t.table_number)),
            h('span.pl-sub', extra && extra.sub ? extra.sub : _t('{0} os.', [t.chairs]))
        );
        chairPositions(t).forEach((p) => {
            el.appendChild(h('span.pl-chair', { style: { left: p.x + 'px', top: p.y + 'px', transform: `translate(-50%,-50%) rotate(${p.rot}deg)` } }));
        });
        const tilt = normRot(t.rot) % 90;
        if (tilt && t.shape === 'square') {
            top.style.transform = `rotate(${tilt}deg) scale(.86)`;
            [...top.children].forEach((c) => { c.style.transform = `rotate(${-tilt}deg)`; });
        }
        el.appendChild(top);
        if (extra && extra.badge) el.appendChild(h('span.pl-badge', extra.badge));
        return el;
    }

    function placeEl(el, o) {
        el.style.left = o.x * CELL + 'px';
        el.style.top = o.y * CELL + 'px';
        el.style.width = o.w * CELL + 'px';
        el.style.height = o.h * CELL + 'px';
    }

    /* ---------------------------------------------------------------- */
    /*  Viewport: przesuwanie i zoom (wspólne)                            */
    /* ---------------------------------------------------------------- */

    class Viewport {
        constructor(host, { editor = false } = {}) {
            this.host = host;
            this.contain = editor;  // edytor: widok zawsze wypełniony kratkami
            this.z = 1; this.x = 0; this.y = 0;
            this.el = h('div.pl-viewport' + (editor ? '.is-editor' : ''));
            this.world = h('div.pl-world');
            this.svg = svg('svg', { class: 'pl-svg' });
            this.itemsLayer = h('div.pl-layer.pl-items');
            this.tablesLayer = h('div.pl-layer.pl-tables');
            this.overlay = h('div.pl-layer.pl-overlay');
            this.world.append(this.svg, this.itemsLayer, this.tablesLayer, this.overlay);
            this.el.appendChild(this.world);

            this.zoomUi = h('div.pl-zoom',
                h('button.icon-btn.icon-btn-sm', { type: 'button', title: _t('Pomniejsz'), onclick: () => this.zoomBy(1 / 1.2) }, icon('minus')),
                this.zoomLabel = h('button.pl-zoom-val', { type: 'button', title: _t('Dopasuj do ekranu'), onclick: () => this.fit(true) }, '100%'),
                h('button.icon-btn.icon-btn-sm', { type: 'button', title: _t('Powiększ'), onclick: () => this.zoomBy(1.2) }, icon('plus')),
                h('span.pl-zoom-sep'),
                h('button.icon-btn.icon-btn-sm', { type: 'button', title: _t('Dopasuj do ekranu'), onclick: () => this.fit(true) }, icon('expand'))
            );
            this.el.appendChild(this.zoomUi);
            host.appendChild(this.el);

            this.pointers = new Map();
            this.panning = null;
            this.pinch = null;
            this.userMoved = false;

            this.el.addEventListener('wheel', (e) => {
                e.preventDefault();
                const rect = this.el.getBoundingClientRect();
                const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018));
                this.zoomAt(e.clientX - rect.left, e.clientY - rect.top, factor);
            }, { passive: false });

            this.ro = new ResizeObserver(() => { if (!this.userMoved) this.fit(false); else this.apply(); });
            this.ro.observe(this.el);
        }

        setBounds(b) { this.bounds = b; }

        setWorld(w, hgt) { this.worldW = w; this.worldH = hgt; }

        /** Najmniejszy zoom, przy którym kratki wypełniają cały widok. */
        minZoom() {
            if (!this.contain || !this.worldW) return MIN_Z;
            const r = this.el.getBoundingClientRect();
            if (r.width < 10) return MIN_Z;
            return Math.max(r.width / this.worldW, r.height / this.worldH);
        }

        maxZoom() { return Math.max(MAX_Z, this.minZoom() * 1.5); }

        /** Nie pozwól wyjechać poza pole z kratkami. */
        constrain() {
            if (!this.contain || !this.worldW) return;
            const r = this.el.getBoundingClientRect();
            if (r.width < 10) return;
            this.z = clamp(this.z, this.minZoom(), this.maxZoom());
            this.x = clamp(this.x, r.width - this.worldW * this.z, 0);
            this.y = clamp(this.y, r.height - this.worldH * this.z, 0);
        }

        apply(animate = false) {
            this.constrain();
            this.world.style.transition = animate ? 'transform 380ms cubic-bezier(.16,1,.3,1)' : 'none';
            this.world.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.z})`;
            this.zoomLabel.textContent = Math.round(this.z * 100) + '%';
            this.el.style.setProperty('--z', this.z);
        }

        fit(animate = false) {
            const b = this.bounds;
            const rect = this.el.getBoundingClientRect();
            if (!b || rect.width < 10 || rect.height < 10) return;
            const pad = 36;
            const zw = (rect.width - pad * 2) / (b.w * CELL);
            const zh = (rect.height - pad * 2) / (b.h * CELL);
            this.z = clamp(Math.min(zw, zh), this.minZoom(), Math.max(1.6, this.minZoom()));
            this.x = (rect.width - b.w * CELL * this.z) / 2 - b.x * CELL * this.z;
            this.y = (rect.height - b.h * CELL * this.z) / 2 - b.y * CELL * this.z;
            this.userMoved = false;
            this.apply(animate);
        }

        zoomAt(px, py, factor) {
            const nz = clamp(this.z * factor, this.minZoom(), this.maxZoom());
            const k = nz / this.z;
            this.x = px - (px - this.x) * k;
            this.y = py - (py - this.y) * k;
            this.z = nz;
            this.userMoved = true;
            this.apply();
        }

        zoomBy(f) {
            const r = this.el.getBoundingClientRect();
            this.zoomAt(r.width / 2, r.height / 2, f);
            this.world.style.transition = 'transform 200ms cubic-bezier(.2,.8,.2,1)';
        }

        /** Współrzędne ekranu -> kratki planu */
        toCell(clientX, clientY) {
            const r = this.el.getBoundingClientRect();
            return {
                x: (clientX - r.left - this.x) / (this.z * CELL),
                y: (clientY - r.top - this.y) / (this.z * CELL),
            };
        }

        centerCell() {
            const r = this.el.getBoundingClientRect();
            return this.toCell(r.left + r.width / 2, r.top + r.height / 2);
        }

        startPan(e) {
            this.panning = { sx: e.clientX, sy: e.clientY, x: this.x, y: this.y, moved: false };
            this.el.classList.add('is-panning');
        }

        movePan(e) {
            if (!this.panning) return false;
            const dx = e.clientX - this.panning.sx, dy = e.clientY - this.panning.sy;
            if (Math.abs(dx) + Math.abs(dy) > 3) this.panning.moved = true;
            this.x = this.panning.x + dx;
            this.y = this.panning.y + dy;
            this.userMoved = true;
            this.apply();
            return true;
        }

        endPan() {
            const moved = this.panning && this.panning.moved;
            this.panning = null;
            this.el.classList.remove('is-panning');
            return moved;
        }

        /** Obsługa gestu dwoma palcami. Zwraca true, gdy gest jest aktywny. */
        trackPointer(e, type) {
            if (e.pointerType !== 'touch') return false;
            if (type === 'down') this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            else if (type === 'move' && this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            else if (type === 'up') this.pointers.delete(e.pointerId);

            if (this.pointers.size === 2) {
                const [a, b] = [...this.pointers.values()];
                const dist = Math.hypot(a.x - b.x, a.y - b.y);
                const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                const r = this.el.getBoundingClientRect();
                if (!this.pinch) {
                    this.pinch = { dist, mid };
                } else {
                    this.zoomAt(mid.x - r.left, mid.y - r.top, dist / this.pinch.dist);
                    this.x += mid.x - this.pinch.mid.x;
                    this.y += mid.y - this.pinch.mid.y;
                    this.apply();
                    this.pinch = { dist, mid };
                }
                return true;
            }
            if (this.pointers.size < 2) this.pinch = null;
            return false;
        }

        destroy() { this.ro.disconnect(); this.el.remove(); }
    }

    /**
     * ghosts: inne piętra [{name, layout}] - rysowane blado pod spodem,
     * żeby łatwo dopasować ściany i schody między piętrami.
     */
    function drawFloor(vp, layout, { grid = false, ghosts = [] } = {}) {
        const W = layout.cols * CELL, H = layout.rows * CELL;
        vp.setWorld(W, H);
        vp.world.style.width = W + 'px';
        vp.world.style.height = H + 'px';
        const s = vp.svg;
        s.setAttribute('width', W);
        s.setAttribute('height', H);
        s.setAttribute('viewBox', `0 0 ${W} ${H}`);
        s.textContent = '';

        if (grid) {
            const defs = svg('defs');
            const pat = svg('pattern', { id: 'pl-grid', width: CELL * 2, height: CELL * 2, patternUnits: 'userSpaceOnUse' });
            pat.appendChild(svg('path', { d: `M ${CELL} 0 V ${CELL * 2} M 0 ${CELL} H ${CELL * 2}`, class: 'pl-grid-minor' }));
            pat.appendChild(svg('path', { d: `M 0 0 V ${CELL * 2} M 0 0 H ${CELL * 2}`, class: 'pl-grid-major' }));
            defs.appendChild(pat);
            s.appendChild(defs);
            s.appendChild(svg('rect', { x: 0, y: 0, width: W, height: H, class: 'pl-canvas' }));
        }

        const ghostLayouts = ghosts.map((g) => normalizeLayout(g.layout)).filter(hasFloor);
        if (ghostLayouts.length) {
            const gf = svg('g', { class: 'pl-ghost-floor' });
            ghostLayouts.forEach((gl) => floorRects(gl).forEach((r) => {
                gf.appendChild(svg('rect', { x: r.x * CELL, y: r.y * CELL, width: r.w * CELL, height: r.h * CELL }));
            }));
            s.appendChild(gf);
        }

        const floorG = svg('g', { class: 'pl-floor' });
        floorRects(layout).forEach((r) => {
            floorG.appendChild(svg('rect', { x: r.x * CELL - 0.5, y: r.y * CELL - 0.5, width: r.w * CELL + 1, height: r.h * CELL + 1 }));
        });
        s.appendChild(floorG);

        if (grid) s.appendChild(svg('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#pl-grid)', class: 'pl-grid' }));

        ghostLayouts.forEach((gl) => {
            const gd = wallPath(gl);
            if (gd) s.appendChild(svg('path', { d: gd, class: 'pl-ghost-walls' }));
            gl.items.filter((it) => it.type === 'stairs').forEach((it) => {
                s.appendChild(svg('rect', { x: it.x * CELL, y: it.y * CELL, width: it.w * CELL, height: it.h * CELL, class: 'pl-ghost-stairs' }));
            });
        });

        const d = wallPath(layout);
        if (d) s.appendChild(svg('path', { d, class: 'pl-walls' }));
    }

    /** Prostokąt obejmujący wszystko, co narysowano (w kratkach). */
    function contentBounds(layout, tables) {
        let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        layout.cells.forEach((row, r) => {
            const a = row.indexOf('1');
            if (a < 0) return;
            const b = row.lastIndexOf('1');
            x1 = Math.min(x1, a); x2 = Math.max(x2, b + 1);
            y1 = Math.min(y1, r); y2 = Math.max(y2, r + 1);
        });
        [...layout.items, ...tables].forEach((o) => {
            if (o.x === null || o.x === undefined) return;
            x1 = Math.min(x1, o.x - 0.6); y1 = Math.min(y1, o.y - 0.6);
            x2 = Math.max(x2, o.x + o.w + 0.6); y2 = Math.max(y2, o.y + o.h + 0.6);
        });
        if (!isFinite(x1)) return { x: 0, y: 0, w: layout.cols, h: layout.rows };
        return { x: x1 - 1, y: y1 - 1, w: x2 - x1 + 2, h: y2 - y1 + 2 };
    }

    /** Stoliki bez pozycji (np. dodane w widoku siatki) - ustaw rzędem pod planem. */
    function withVirtualPositions(layout, tables) {
        const placed = tables.filter((t) => t.x !== null && t.x !== undefined);
        const loose = tables.filter((t) => t.x === null || t.x === undefined);
        if (!loose.length) return tables;
        const b = contentBounds(layout, placed);
        const startY = placed.length || hasFloor(layout) ? b.y + b.h + 1 : 1;
        let x = placed.length || hasFloor(layout) ? b.x + 1 : 1, y = startY, rowH = 0;
        const maxW = Math.max(16, placed.length ? b.w : 20);
        return tables.map((t) => {
            if (t.x !== null && t.x !== undefined) return t;
            const v = Object.assign({}, t, { x, y, virtual: true });
            x += t.w + 2;
            rowH = Math.max(rowH, t.h);
            if (x > maxW) { x = 1; y += rowH + 2; rowH = 0; }
            return v;
        });
    }

    /* ================================================================ */
    /*  WIDOK (kelner)                                                    */
    /* ================================================================ */

    class View {
        /**
         * @param host        element
         * @param opts.onTable(table) klik w stolik
         * @param opts.decorate(table) -> {cls, sub, badge}
         */
        constructor(host, opts = {}) {
            this.opts = opts;
            this.vp = new Viewport(host);
            this.floor = null;
            this.vp.el.addEventListener('pointerdown', (e) => this.onDown(e));
            window.addEventListener('pointermove', this._move = (e) => this.onMove(e));
            window.addEventListener('pointerup', this._up = (e) => this.onUp(e));
            window.addEventListener('pointercancel', this._up);
        }

        setFloor(floor, keepView = false) {
            const sameFloor = this.floor && floor && this.floor.floor_id === floor.floor_id;
            this.floor = floor;
            this.layout = normalizeLayout(floor && floor.layout);
            this.tables = withVirtualPositions(this.layout, (floor && floor.tables) || []);
            drawFloor(this.vp, this.layout, { ghosts: floor && this.opts.ghosts ? this.opts.ghosts(floor.floor_id) : [] });
            this.vp.itemsLayer.textContent = '';
            this.layout.items.forEach((it) => this.vp.itemsLayer.appendChild(buildItemEl(it)));
            this.vp.setBounds(contentBounds(this.layout, this.tables));
            this.renderTables();
            if (!(keepView && sameFloor && this.vp.userMoved)) requestAnimationFrame(() => this.vp.fit(false));
        }

        renderTables() {
            const layer = this.vp.tablesLayer;
            const prev = new Map([...layer.children].map((el) => [el.dataset.id, el.className]));
            layer.textContent = '';
            this.tables.forEach((t) => {
                const deco = this.opts.decorate ? this.opts.decorate(t) : {};
                const el = buildTableEl(t, deco);
                el.classList.add('is-interactive');
                if (deco.cls) el.classList.add(...deco.cls.split(' ').filter(Boolean));
                if (t.virtual) el.classList.add('is-virtual');
                const before = prev.get(String(t.table_id));
                if (before !== undefined && before !== el.className) el.classList.add('is-changed');
                el.dataset.id = String(t.table_id);
                el.setAttribute('role', 'button');
                el.setAttribute('tabindex', '0');
                el.setAttribute('aria-label', _t('Stolik {0}', [t.table_number]));
                el.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.opts.onTable && this.opts.onTable(t, el); }
                });
                layer.appendChild(el);
            });
        }

        refresh() { this.renderTables(); }

        onDown(e) {
            if (e.target.closest('.pl-zoom')) return;
            if (this.vp.trackPointer(e, 'down')) return;
            this.downTarget = e.target.closest('.pl-table');
            this.vp.startPan(e);
        }

        onMove(e) {
            if (this.vp.trackPointer(e, 'move')) return;
            this.vp.movePan(e);
        }

        onUp(e) {
            this.vp.trackPointer(e, 'up');
            if (!this.vp.panning) return;
            const moved = this.vp.endPan();
            if (!moved && this.downTarget && this.opts.onTable) {
                const t = this.tables.find((x) => String(x.table_id) === this.downTarget.dataset.id);
                if (t) this.opts.onTable(t, this.downTarget);
            }
            this.downTarget = null;
        }

        destroy() {
            window.removeEventListener('pointermove', this._move);
            window.removeEventListener('pointerup', this._up);
            window.removeEventListener('pointercancel', this._up);
            this.vp.destroy();
        }
    }

    /* ================================================================ */
    /*  EDYTOR                                                            */
    /* ================================================================ */

    class Editor {
        /**
         * @param host
         * @param opts.onChange(editor) - po każdej zmianie (dla przycisków zapisu)
         * @param opts.onSelect(sel)    - zaznaczenie zmienione
         */
        constructor(host, opts = {}) {
            this.opts = opts;
            this.vp = new Viewport(host, { editor: true });
            this.step = 1;          // 1 obrys, 2 pomieszczenia, 3 stoliki
            this.showGhosts = true; // blady podgląd innych pięter
            this.tool = 'paint';    // paint | erase | hand
            this.sel = null;        // {kind:'item'|'table', id}
            this.history = [];
            this.future = [];
            this.drag = null;
            this.spaceDown = false;

            this.preview = h('div.pl-paint-preview');
            this.vp.overlay.appendChild(this.preview);

            this.vp.el.addEventListener('pointerdown', (e) => this.onDown(e));
            window.addEventListener('pointermove', this._move = (e) => this.onMove(e));
            window.addEventListener('pointerup', this._up = (e) => this.onUp(e));
            window.addEventListener('pointercancel', this._up);
            window.addEventListener('keydown', this._key = (e) => this.onKey(e));
            window.addEventListener('keyup', this._keyup = (e) => { if (e.code === 'Space') { this.spaceDown = false; this.vp.el.classList.remove('is-hand'); } });
        }

        /* ---------- dane ---------- */

        load(floor) {
            this.floor = floor;
            this.layout = normalizeLayout(floor.layout);
            this.tables = (floor.tables || []).map((t) => Object.assign({ key: 'id' + t.table_id }, t));
            // stoliki bez pozycji - nadaj miejsce, żeby dało się je przesuwać
            const placedTables = withVirtualPositions(this.layout, this.tables);
            this.tables = placedTables.map((t) => { const c = Object.assign({}, t); delete c.virtual; return c; });
            this.sel = null;
            this.history = [];
            this.future = [];
            this.render();
            this.savedSnap = this.snapshot();
            requestAnimationFrame(() => this.fitContent(false));
            this.changed();
        }

        snapshot() {
            return JSON.stringify({ l: this.layout, t: this.tables, n: this.floor.floor_name });
        }

        restore(snap) {
            const s = JSON.parse(snap);
            this.layout = s.l;
            this.tables = s.t;
            this.floor.floor_name = s.n;
            if (this.sel && !this.getSel()) this.sel = null;
            this.render();
        }

        isDirty() { return this.snapshot() !== this.savedSnap; }

        markSaved(idMap, rev) {
            if (idMap) {
                this.tables.forEach((t) => {
                    if (idMap[t.key]) { t.table_id = idMap[t.key]; }
                });
            }
            if (rev !== undefined) this.floor.layout_rev = rev;
            this.savedSnap = this.snapshot();
            this.changed();
        }

        payload() {
            return {
                floor_id: this.floor.floor_id,
                floor_name: this.floor.floor_name,
                base_rev: this.floor.layout_rev,
                layout: this.layout,
                tables: this.tables.map((t) => ({
                    table_id: t.table_id || 0, key: t.key, table_number: t.table_number, chairs: t.chairs,
                    shape: t.shape, x: t.x, y: t.y, w: t.w, h: t.h, rot: t.rot || 0,
                })),
            };
        }

        /** Zapisz stan przed zmianą (do cofania). */
        commit(before) {
            this.history.push(before);
            if (this.history.length > 100) this.history.shift();
            this.future = [];
            this.changed();
        }

        undo() {
            if (!this.history.length) return;
            this.future.push(this.snapshot());
            this.restore(this.history.pop());
            this.changed();
        }

        redo() {
            if (!this.future.length) return;
            this.history.push(this.snapshot());
            this.restore(this.future.pop());
            this.changed();
        }

        changed() {
            this.vp.el.classList.toggle('is-empty-floor', !hasFloor(this.layout));
            if (this.opts.onChange) this.opts.onChange(this);
        }

        /* ---------- tryby ---------- */

        setStep(step) {
            this.step = step;
            this.vp.el.dataset.step = step;
            if (step === 1 && this.tool === 'hand') this.tool = 'paint';
            this.setTool(step === 1 ? this.tool : 'select');
            if (step === 1) this.select(null);
        }

        setTool(tool) {
            this.tool = tool;
            this.vp.el.dataset.tool = tool;
        }

        /* ---------- rysowanie ---------- */

        setGhosts(on) {
            this.showGhosts = !!on;
            this.render();
        }

        render() {
            const ghosts = this.showGhosts && this.opts.ghosts && this.floor ? this.opts.ghosts(this.floor.floor_id) : [];
            drawFloor(this.vp, this.layout, { grid: true, ghosts });
            this.vp.overlay.textContent = '';
            this.vp.overlay.appendChild(this.preview);
            this.renderObjects();
            this.vp.setBounds(contentBounds(this.layout, this.tables));
        }

        renderObjects() {
            const il = this.vp.itemsLayer, tl = this.vp.tablesLayer;
            il.textContent = '';
            tl.textContent = '';

            const overlaps = this.findOverlaps();

            this.layout.items.forEach((it) => {
                const el = buildItemEl(it);
                if (this.sel && this.sel.kind === 'item' && this.sel.id === it.id) {
                    el.classList.add('is-selected');
                    el.appendChild(h('span.pl-handle', { dataset: { handle: 'se' } }));
                }
                il.appendChild(el);
            });

            this.tables.forEach((t) => {
                const el = buildTableEl(t);
                el.dataset.id = t.key;
                if (overlaps.has(t.key)) el.classList.add('is-overlap');
                if (this.sel && this.sel.kind === 'table' && this.sel.id === t.key) {
                    el.classList.add('is-selected');
                    el.appendChild(h('span.pl-handle', { dataset: { handle: 'se' } }));
                }
                tl.appendChild(el);
            });
        }

        findOverlaps() {
            const out = new Set();
            const ts = this.tables;
            for (let i = 0; i < ts.length; i++) {
                for (let j = i + 1; j < ts.length; j++) {
                    const a = ts[i], b = ts[j];
                    if (a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01) {
                        out.add(a.key); out.add(b.key);
                    }
                }
            }
            return out;
        }

        fitContent(animate = true) {
            this.vp.setBounds(hasFloor(this.layout) || this.tables.length || this.layout.items.length
                ? contentBounds(this.layout, this.tables)
                : { x: 0, y: 0, w: this.layout.cols, h: this.layout.rows });
            this.vp.fit(animate);
        }

        /* ---------- zaznaczenie ---------- */

        getSel() {
            if (!this.sel) return null;
            if (this.sel.kind === 'item') return this.layout.items.find((i) => i.id === this.sel.id) || null;
            return this.tables.find((t) => t.key === this.sel.id) || null;
        }

        select(sel) {
            this.sel = sel;
            this.renderObjects();
            if (this.opts.onSelect) this.opts.onSelect(this.sel ? { kind: this.sel.kind, obj: this.getSel() } : null);
        }

        /** Zmiana właściwości zaznaczonego obiektu (z panelu po prawej). */
        updateSel(patch, { silent = false } = {}) {
            const o = this.getSel();
            if (!o) return;
            const before = this.snapshot();
            Object.assign(o, patch);
            this.clampObj(o);
            this.renderObjects();
            this.commit(before);
            if (!silent && this.opts.onSelect) this.opts.onSelect({ kind: this.sel.kind, obj: o });
        }

        clampObj(o) {
            o.w = clamp(snap(o.w), 0.5, this.layout.cols);
            o.h = clamp(snap(o.h), 0.5, this.layout.rows);
            o.x = clamp(snap(o.x), 0, this.layout.cols - o.w);
            o.y = clamp(snap(o.y), 0, this.layout.rows - o.h);
        }

        rotateSel() {
            const o = this.getSel();
            if (!o) return;
            const isTable = this.sel.kind === 'table';
            if (isTable && o.shape !== 'rect') {
                // kwadratowy / okrągły - obrót co 45°, rozmiar bez zmian
                this.updateSel({ rot: normRot((o.rot || 0) + 45) });
                return;
            }
            const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
            const base = isTable ? normRot(o.rot) - (normRot(o.rot) % 90) : (o.rot || 0);
            this.updateSel({ w: o.h, h: o.w, x: cx - o.h / 2, y: cy - o.w / 2, rot: normRot(base + 90) });
        }

        /** Przesunięcie zaznaczenia o dx/dy kratek (przyciski strzałek na tablecie). */
        nudgeSel(dx, dy) {
            const o = this.getSel();
            if (o) this.updateSel({ x: o.x + dx, y: o.y + dy });
        }

        deleteSel() {
            if (!this.sel) return;
            const before = this.snapshot();
            if (this.sel.kind === 'item') this.layout.items = this.layout.items.filter((i) => i.id !== this.sel.id);
            else this.tables = this.tables.filter((t) => t.key !== this.sel.id);
            this.commit(before);
            this.select(null);
        }

        duplicateSel() {
            const o = this.getSel();
            if (!o) return;
            const before = this.snapshot();
            const copy = JSON.parse(JSON.stringify(o));
            const pos = this.findFreeSpot(copy.w, copy.h, o.x + o.w + 1, o.y);
            copy.x = pos.x; copy.y = pos.y;
            if (this.sel.kind === 'item') {
                copy.id = newId('i');
                this.layout.items.push(copy);
            } else {
                copy.key = newId('n');
                copy.table_id = 0;
                copy.table_number = this.nextTableNumber();
                this.tables.push(copy);
            }
            this.commit(before);
            this.select({ kind: this.sel.kind, id: copy.id || copy.key });
        }

        nextTableNumber() {
            let max = 0;
            this.allTableNumbers().forEach((n) => { const v = parseInt(n, 10); if (!isNaN(v)) max = Math.max(max, v); });
            return String(max + 1);
        }

        allTableNumbers() {
            const others = (this.opts.otherNumbers && this.opts.otherNumbers(this.floor.floor_id)) || [];
            return [...others, ...this.tables.map((t) => t.table_number)];
        }

        /* ---------- dodawanie ---------- */

        isFloor(x, y) {
            const r = Math.floor(y), c = Math.floor(x);
            return this.layout.cells[r] && this.layout.cells[r][c] === '1';
        }

        collides(x, y, w, hgt, ignoreKey) {
            const objs = [...this.tables, ...this.layout.items.filter((i) => ITEM_TYPES[i.type].style !== 'label')];
            return objs.some((o) => {
                if ((o.key || o.id) === ignoreKey) return false;
                const m = o.key ? 0.5 : 0; // stoliki - minimalny odstęp na krzesła
                return x < o.x + o.w + m && x + w + m > o.x && y < o.y + o.h + m && y + hgt + m > o.y;
            });
        }

        /** Szuka najbliższego wolnego miejsca (spirala), najlepiej na podłodze. */
        findFreeSpot(w, hgt, cx, cy) {
            const cols = this.layout.cols, rows = this.layout.rows;
            const floorExists = hasFloor(this.layout);
            const ok = (x, y) => {
                if (x < 0 || y < 0 || x + w > cols || y + hgt > rows) return false;
                if (this.collides(x, y, w, hgt)) return false;
                if (floorExists) {
                    for (let yy = y; yy < y + hgt; yy += 0.5) {
                        for (let xx = x; xx < x + w; xx += 0.5) {
                            if (!this.isFloor(xx + 0.25, yy + 0.25)) return false;
                        }
                    }
                }
                return true;
            };
            const sx = snap(cx - w / 2), sy = snap(cy - hgt / 2);
            for (let rad = 0; rad < Math.max(cols, rows) * 2; rad += 0.5) {
                for (let dx = -rad; dx <= rad; dx += 0.5) {
                    for (const dy of [-rad, rad]) if (ok(sx + dx, sy + dy)) return { x: sx + dx, y: sy + dy };
                }
                for (let dy = -rad + 0.5; dy < rad; dy += 0.5) {
                    for (const dx of [-rad, rad]) if (ok(sx + dx, sy + dy)) return { x: sx + dx, y: sy + dy };
                }
            }
            return { x: clamp(sx, 0, cols - w), y: clamp(sy, 0, rows - hgt) };
        }

        addItem(type, at) {
            const def = ITEM_TYPES[type];
            const c = at || this.vp.centerCell();
            const pos = at ? { x: snap(at.x - def.w / 2), y: snap(at.y - def.h / 2) } : this.findFreeSpot(def.w, def.h, c.x, c.y);
            const it = { id: newId('i'), type, x: pos.x, y: pos.y, w: def.w, h: def.h, rot: 0, label: '' };
            this.clampObj(it);
            const before = this.snapshot();
            this.layout.items.push(it);
            this.commit(before);
            this.select({ kind: 'item', id: it.id });
            this.pulse(it.id);
        }

        addTable(preset, at) {
            const c = at || this.vp.centerCell();
            const pos = at ? { x: snap(at.x - preset.w / 2), y: snap(at.y - preset.h / 2) } : this.findFreeSpot(preset.w, preset.h, c.x, c.y);
            const t = {
                key: newId('n'), table_id: 0, table_number: this.nextTableNumber(),
                chairs: preset.chairs, shape: preset.shape, x: pos.x, y: pos.y, w: preset.w, h: preset.h, rot: 0,
            };
            this.clampObj(t);
            const before = this.snapshot();
            this.tables.push(t);
            this.commit(before);
            this.select({ kind: 'table', id: t.key });
            this.pulse(t.key);
        }

        pulse(id) {
            requestAnimationFrame(() => {
                const el = this.vp.world.querySelector(`[data-id="${CSS.escape(id)}"]`);
                if (el) el.classList.add('is-new');
            });
        }

        /* ---------- obrys budynku ---------- */

        paintRect(x1, y1, x2, y2, value) {
            const a = Math.max(0, Math.min(x1, x2)), b = Math.min(this.layout.cols - 1, Math.max(x1, x2));
            const c = Math.max(0, Math.min(y1, y2)), d = Math.min(this.layout.rows - 1, Math.max(y1, y2));
            for (let r = c; r <= d; r++) {
                const row = this.layout.cells[r].split('');
                for (let col = a; col <= b; col++) row[col] = value;
                this.layout.cells[r] = row.join('');
            }
        }

        resizeGrid(cols, rows) {
            cols = clamp(cols, 10, 120);
            rows = clamp(rows, 10, 120);
            const before = this.snapshot();
            const cells = [];
            for (let r = 0; r < rows; r++) {
                const line = this.layout.cells[r] || '';
                cells.push((line + '0'.repeat(cols)).slice(0, cols));
            }
            this.layout.cols = cols;
            this.layout.rows = rows;
            this.layout.cells = cells;
            [...this.layout.items, ...this.tables].forEach((o) => this.clampObj(o));
            this.render();
            this.commit(before);
            this.fitContent(true);
        }

        /** Gotowe kształty: prostokąt, L, U, T (wymiary w metrach). */
        applyShape(kind, wm, lm) {
            const w = clamp(Math.round(wm / METERS_PER_CELL), 4, 116);
            const l = clamp(Math.round(lm / METERS_PER_CELL), 4, 116);
            const before = this.snapshot();
            const cols = Math.max(this.layout.cols, w + 4);
            const rows = Math.max(this.layout.rows, l + 4);
            this.layout.cols = cols;
            this.layout.rows = rows;
            this.layout.cells = Array.from({ length: rows }, () => '0'.repeat(cols));
            const ox = 2, oy = 2;
            const fill = (x, y, ww, hh) => this.paintRect(ox + x, oy + y, ox + x + ww - 1, oy + y + hh - 1, '1');
            const tw = Math.max(2, Math.round(w * 0.4)), th = Math.max(2, Math.round(l * 0.4));
            if (kind === 'rect') fill(0, 0, w, l);
            if (kind === 'L') { fill(0, 0, w, th); fill(0, 0, tw, l); }
            if (kind === 'U') { fill(0, 0, tw, l); fill(w - tw, 0, tw, l); fill(0, l - th, w, th); }
            if (kind === 'T') { fill(0, 0, w, th); fill(Math.round((w - tw) / 2), 0, tw, l); }
            [...this.layout.items, ...this.tables].forEach((o) => this.clampObj(o));
            this.render();
            this.commit(before);
            this.fitContent(true);
        }

        clearFloor() {
            const before = this.snapshot();
            this.layout.cells = this.layout.cells.map((r) => '0'.repeat(r.length));
            this.render();
            this.commit(before);
        }

        /* ---------- wskaźnik ---------- */

        onDown(e) {
            if (e.target.closest('.pl-zoom')) return;
            if (this.vp.trackPointer(e, 'down')) { this.cancelDrag(); return; }
            if (e.button === 2) return;

            const panWanted = e.button === 1 || this.spaceDown || this.tool === 'hand';
            if (panWanted) { e.preventDefault(); this.vp.startPan(e); return; }

            const p = this.vp.toCell(e.clientX, e.clientY);

            if (this.step === 1) {
                if (this.tool === 'paint' || this.tool === 'erase') {
                    e.preventDefault();
                    const cx = clamp(Math.floor(p.x), 0, this.layout.cols - 1);
                    const cy = clamp(Math.floor(p.y), 0, this.layout.rows - 1);
                    this.drag = { mode: 'paint', sx: cx, sy: cy, ex: cx, ey: cy, before: this.snapshot() };
                    this.showPreview();
                    this.vp.el.setPointerCapture && this.vp.el.setPointerCapture(e.pointerId);
                }
                return;
            }

            const handle = e.target.closest('.pl-handle');
            const objEl = e.target.closest('.pl-table, .pl-item');

            if (handle && this.sel) {
                e.preventDefault();
                const o = this.getSel();
                this.drag = { mode: 'resize', p0: p, w0: o.w, h0: o.h, before: this.snapshot(), moved: false };
                return;
            }

            if (objEl) {
                e.preventDefault();
                const kind = objEl.classList.contains('pl-table') ? 'table' : 'item';
                const id = objEl.dataset.id;
                if (!this.sel || this.sel.id !== id) this.select({ kind, id });
                const o = this.getSel();
                this.drag = { mode: 'move', p0: p, x0: o.x, y0: o.y, before: this.snapshot(), moved: false };
                return;
            }

            // puste tło: przesuwanie widoku, klik bez ruchu = odznacz
            this.vp.startPan(e);
            this.bgClick = true;
        }

        onMove(e) {
            if (this.vp.trackPointer(e, 'move')) return;
            if (this.vp.movePan(e)) return;
            if (!this.drag) return;

            const p = this.vp.toCell(e.clientX, e.clientY);
            const d = this.drag;

            if (d.mode === 'paint') {
                d.ex = clamp(Math.floor(p.x), 0, this.layout.cols - 1);
                d.ey = clamp(Math.floor(p.y), 0, this.layout.rows - 1);
                this.showPreview();
                return;
            }

            const o = this.getSel();
            if (!o) return;
            const el = this.vp.world.querySelector(`[data-id="${CSS.escape(this.sel.id)}"]`);

            if (d.mode === 'move') {
                const nx = clamp(snap(d.x0 + (p.x - d.p0.x)), 0, this.layout.cols - o.w);
                const ny = clamp(snap(d.y0 + (p.y - d.p0.y)), 0, this.layout.rows - o.h);
                if (nx !== o.x || ny !== o.y) {
                    o.x = nx; o.y = ny; d.moved = true;
                    if (el) { el.style.left = nx * CELL + 'px'; el.style.top = ny * CELL + 'px'; el.classList.add('is-dragging'); }
                }
            } else if (d.mode === 'resize') {
                const min = this.sel.kind === 'table' ? 1 : 0.5;
                const nw = clamp(snap(d.w0 + (p.x - d.p0.x)), min, this.layout.cols - o.x);
                const nh = clamp(snap(d.h0 + (p.y - d.p0.y)), min, this.layout.rows - o.y);
                if (nw !== o.w || nh !== o.h) {
                    o.w = nw; o.h = nh; d.moved = true;
                    if (this.sel.kind === 'table' && o.shape === 'square') { o.h = o.w = Math.max(nw, nh); }
                    this.renderObjects();
                }
            }
        }

        onUp(e) {
            this.vp.trackPointer(e, 'up');
            if (this.vp.panning) {
                const moved = this.vp.endPan();
                if (!moved && this.bgClick && this.step !== 1) this.select(null);
                this.bgClick = false;
                return;
            }
            const d = this.drag;
            if (!d) return;
            this.drag = null;

            if (d.mode === 'paint') {
                this.preview.style.display = 'none';
                this.paintRect(d.sx, d.sy, d.ex, d.ey, this.tool === 'erase' ? '0' : '1');
                this.render();
                if (d.before !== this.snapshot()) this.commit(d.before);
                return;
            }
            if (d.moved) {
                this.renderObjects();
                this.commit(d.before);
                if (this.opts.onSelect) this.opts.onSelect({ kind: this.sel.kind, obj: this.getSel() });
            }
        }

        cancelDrag() {
            if (!this.drag) return;
            if (this.drag.before) this.restore(this.drag.before);
            this.drag = null;
            this.preview.style.display = 'none';
        }

        showPreview() {
            const d = this.drag;
            const x = Math.min(d.sx, d.ex), y = Math.min(d.sy, d.ey);
            const w = Math.abs(d.ex - d.sx) + 1, hh = Math.abs(d.ey - d.sy) + 1;
            Object.assign(this.preview.style, {
                display: 'block', left: x * CELL + 'px', top: y * CELL + 'px', width: w * CELL + 'px', height: hh * CELL + 'px',
            });
            this.preview.classList.toggle('is-erase', this.tool === 'erase');
            this.preview.dataset.size = meters(w) + ' × ' + meters(hh);
        }

        onKey(e) {
            if (!this.vp.el.isConnected || this.vp.el.offsetParent === null) return;
            const tag = (e.target.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || document.querySelector('.modal-root')) return;

            const mod = e.ctrlKey || e.metaKey;
            if (e.code === 'Space') { this.spaceDown = true; this.vp.el.classList.add('is-hand'); e.preventDefault(); return; }
            if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
            if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
            if (!this.sel) return;
            if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.deleteSel(); return; }
            if (e.key === 'Escape') { this.select(null); return; }
            if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); this.duplicateSel(); return; }
            if (e.key.toLowerCase() === 'r' && !mod) { this.rotateSel(); return; }
            const step = e.shiftKey ? 2 : 0.5;
            const o = this.getSel();
            const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
            if (moves[e.key]) {
                e.preventDefault();
                this.updateSel({ x: o.x + moves[e.key][0], y: o.y + moves[e.key][1] });
            }
        }

        destroy() {
            window.removeEventListener('pointermove', this._move);
            window.removeEventListener('pointerup', this._up);
            window.removeEventListener('pointercancel', this._up);
            window.removeEventListener('keydown', this._key);
            window.removeEventListener('keyup', this._keyup);
            this.vp.destroy();
        }
    }

    window.FloorPlan = {
        CELL, METERS_PER_CELL, ITEM_TYPES, TABLE_PRESETS,
        View, Editor, normalizeLayout, hasFloor, meters, buildTableEl, buildItemEl,
    };
})();
