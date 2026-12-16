// Statystyki: wykresy w czystym SVG/HTML (bez bibliotek - CSP). Dane: get_stats.php, get_stats_history.php.
(function () {
    'use strict';

    const { h, icon, money, plural, api, act, toast, confirm } = window.UI;
    const APP = window.APP;
    const CAN = APP.can;
    const LOC = I18N.locale;
    const SVGNS = 'http://www.w3.org/2000/svg';

    /** Kolory serii - tokeny motywu, więc wykresy pasują do każdego z 20 motywów. */
    const PALETTE = [
        'var(--accent)', 'var(--info)', 'var(--ok)', 'var(--warn)', 'var(--wait)', 'var(--dirty)',
        'color-mix(in oklab, var(--accent) 55%, var(--info))',
        'color-mix(in oklab, var(--ok) 55%, var(--warn))',
        'color-mix(in oklab, var(--info) 50%, var(--text-3))',
        'var(--text-3)',
    ];

    const TABS = [
        { id: 'overview', icon: 'chart-line', label: _t('Przegląd') },
        { id: 'staff', icon: 'user-group', label: _t('Personel') },
        { id: 'menu', icon: 'utensils', label: _t('Menu') },
        { id: 'room', icon: 'clock', label: _t('Sala i godziny') },
        { id: 'history', icon: 'receipt', label: _t('Historia') },
    ];

    const PRESETS = [
        { id: 'today', label: _t('Dziś') },
        { id: '7d', label: _t('7 dni') },
        { id: '30d', label: _t('30 dni') },
        { id: 'month', label: _t('Ten miesiąc') },
        { id: 'prev', label: _t('Poprzedni miesiąc') },
        { id: 'year', label: _t('Ten rok') },
        { id: 'all', label: _t('Wszystko') },
    ];

    const S = {
        root: null,
        preset: readLocal('rs-stats-preset') || '30d',
        from: null,
        to: null,
        tab: readLocal('rs-stats-tab') || 'overview',
        data: null,
        loading: false,
        req: 0,
        hist: { page: 1, q: '', data: null, req: 0, open: new Set() },
        toggles: { timeline: 'revenue', dishes: 'qty', waiters: 'revenue' },
        observers: [],
        remoteTimer: null,
        tip: null,
    };
    if (!TABS.some((t) => t.id === S.tab)) S.tab = 'overview';

    function readLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function writeLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* tryb prywatny */ } }

    // Formatowanie

    const intFmt = new Intl.NumberFormat(LOC, { maximumFractionDigits: 0 });
    const decFmt = new Intl.NumberFormat(LOC, { maximumFractionDigits: 1 });
    let compactFmt;
    try { compactFmt = new Intl.NumberFormat(LOC, { notation: 'compact', maximumFractionDigits: 1 }); } catch (e) { compactFmt = intFmt; }
    const num = (v) => intFmt.format(Number(v) || 0);
    const dec = (v) => decFmt.format(Number(v) || 0);
    const compact = (v) => compactFmt.format(Number(v) || 0);
    const minutes = (v) => (v === null || v === undefined ? '—' : _t('{0} min', [dec(v)]));

    function iso(d) {
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function parseIso(s) {
        const [y, m, d] = String(s).split('-').map(Number);
        return new Date(y, m - 1, d);
    }
    function fmtDate(s, opts) {
        return parseIso(s).toLocaleDateString(LOC, opts || { day: 'numeric', month: 'short', year: 'numeric' });
    }
    function fmtRange(from, to) {
        if (from === to) return fmtDate(from);
        return fmtDate(from) + ' – ' + fmtDate(to);
    }
    const weekdayNames = (style) => Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(LOC, { weekday: style }));
    const WD_SHORT = weekdayNames('short');
    const WD_LONG = weekdayNames('long');
    const hourLabel = (hr) => String(hr).padStart(2, '0') + ':00';
    function dateTime(s) {
        const d = UI.parseDate(s);
        return d ? d.toLocaleString(LOC, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    }

    function today() {
        return new Date(UI.serverNow());
    }

    /** Zakres dla wybranego skrótu. */
    function presetRange(id) {
        const t = today();
        const d = (y, m, day) => new Date(y, m, day);
        switch (id) {
            case 'today': return [iso(t), iso(t)];
            case '7d': return [iso(d(t.getFullYear(), t.getMonth(), t.getDate() - 6)), iso(t)];
            case 'month': return [iso(d(t.getFullYear(), t.getMonth(), 1)), iso(t)];
            case 'prev': return [iso(d(t.getFullYear(), t.getMonth() - 1, 1)), iso(d(t.getFullYear(), t.getMonth(), 0))];
            case 'year': return [iso(d(t.getFullYear(), 0, 1)), iso(t)];
            case 'all': {
                const first = S.data && S.data.range.first_paid;
                return [first || iso(d(t.getFullYear(), 0, 1)), iso(t)];
            }
            default: return [iso(d(t.getFullYear(), t.getMonth(), t.getDate() - 29)), iso(t)];
        }
    }

    function color(i) { return PALETTE[i % PALETTE.length]; }

    // SVG i dymek

    function svg(tag, attrs, ...children) {
        const el = document.createElementNS(SVGNS, tag);
        for (const [k, v] of Object.entries(attrs || {})) {
            if (v === null || v === undefined || v === false) continue;
            if (k === 'style' && typeof v === 'object') {
                for (const [sk, sv] of Object.entries(v)) {
                    if (sk.startsWith('--')) el.style.setProperty(sk, String(sv)); else el.style[sk] = sv;
                }
            }
            else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
            else el.setAttribute(k, v);
        }
        children.flat().forEach((c) => {
            if (c === null || c === undefined || c === false) return;
            el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
        });
        return el;
    }

    function tip() {
        if (!S.tip) {
            S.tip = h('div.st-tip', { role: 'tooltip' });
            document.body.appendChild(S.tip);
        }
        return S.tip;
    }

    /** Dymek z opisem punktu. lines: [[etykieta, wartość, kolor?], ...] */
    function showTip(e, title, lines) {
        const t = tip();
        t.textContent = '';
        t.appendChild(h('b', title));
        lines.forEach(([k, v, c]) => t.appendChild(h('div.st-tip-row',
            c ? h('span.st-sw', { style: { background: c } }) : null,
            h('span', k), h('b.num', v))));
        t.classList.add('is-on');
        const pad = 14;
        const r = t.getBoundingClientRect();
        let x = e.clientX + pad, y = e.clientY + pad;
        if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - pad;
        if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - pad;
        t.style.left = Math.max(8, x) + 'px';
        t.style.top = Math.max(8, y) + 'px';
    }
    function hideTip() { if (S.tip) S.tip.classList.remove('is-on'); }

    /** Rysuje wykres w kontenerze i przerysowuje go przy zmianie szerokości. */
    function responsive(el, draw) {
        let last = 0;
        const run = () => {
            const w = Math.floor(el.clientWidth);
            if (!w || w === last) return;
            last = w;
            el.textContent = '';
            draw(w);
        };
        if (window.ResizeObserver) {
            const ro = new ResizeObserver(() => requestAnimationFrame(run));
            ro.observe(el);
            S.observers.push(ro);
        }
        requestAnimationFrame(run);
        return el;
    }

    function niceMax(v) {
        if (v <= 0) return 1;
        const p = Math.pow(10, Math.floor(Math.log10(v)));
        const n = v / p;
        const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
        return step * p;
    }

    // Wykres liniowy (przychód w czasie)

    function lineChart({ labels, values, fmt, axisFmt, tipTitle, tipLines, c = 'var(--accent)', height = 260, highlight = -1 }) {
        const el = h('div.st-chart', { role: 'img' });
        return responsive(el, (W) => {
            const H = height;
            const m = { t: 16, r: 14, b: 30, l: 52 };
            const iw = W - m.l - m.r, ih = H - m.t - m.b;
            const max = niceMax(Math.max(...values, 0));
            const n = values.length;
            const x = (i) => m.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
            const y = (v) => m.t + ih - (v / max) * ih;
            const root = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'st-svg' });

            const gid = 'g' + Math.random().toString(36).slice(2, 8);
            root.appendChild(svg('defs', {},
                svg('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 },
                    svg('stop', { offset: '0%', style: { stopColor: c, stopOpacity: 0.28 } }),
                    svg('stop', { offset: '100%', style: { stopColor: c, stopOpacity: 0 } }))));

            for (let i = 0; i <= 4; i++) {
                const v = (max / 4) * i;
                root.appendChild(svg('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: 'st-gl' }));
                root.appendChild(svg('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'st-axis' }, axisFmt(v)));
            }
            const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));
            labels.forEach((l, i) => {
                if (i % every && i !== n - 1) return;
                if (i !== n - 1 && n - 1 - i < every * 0.6) return;
                root.appendChild(svg('text', { x: x(i), y: H - 8, 'text-anchor': i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle', class: 'st-axis' }, l));
            });

            if (n) {
                const pts = values.map((v, i) => [x(i), y(v)]);
                const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
                root.appendChild(svg('path', { d: `${line} L${x(n - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`, fill: `url(#${gid})` }));
                const path = svg('path', { d: line, class: 'st-line', style: { stroke: c } });
                root.appendChild(path);
                if (n <= 62) {
                    pts.forEach((p, i) => root.appendChild(svg('circle', { cx: p[0], cy: p[1], r: i === highlight ? 5 : 2.6, class: 'st-dot' + (i === highlight ? ' is-best' : ''), style: { stroke: c } })));
                }
                const cursor = svg('line', { class: 'st-cursor', y1: m.t, y2: m.t + ih, x1: 0, x2: 0, visibility: 'hidden' });
                const hot = svg('circle', { r: 6, class: 'st-hot', cx: 0, cy: 0, visibility: 'hidden', style: { fill: c } });
                root.append(cursor, hot);
                root.appendChild(svg('rect', {
                    x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent',
                    onpointermove: (e) => {
                        const rect = root.getBoundingClientRect();
                        const px = e.clientX - rect.left;
                        const i = n <= 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / iw) * (n - 1))));
                        cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i));
                        hot.setAttribute('cx', x(i)); hot.setAttribute('cy', y(values[i]));
                        cursor.setAttribute('visibility', 'visible'); hot.setAttribute('visibility', 'visible');
                        showTip(e, tipTitle(i), tipLines(i));
                    },
                    onpointerleave: () => { cursor.setAttribute('visibility', 'hidden'); hot.setAttribute('visibility', 'hidden'); hideTip(); },
                }));
                try {
                    const len = path.getTotalLength();
                    path.style.strokeDasharray = len; path.style.strokeDashoffset = len;
                    path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
                } catch (e) { /* stara przeglądarka */ }
            }
            el.setAttribute('aria-label', labels.map((l, i) => l + ': ' + fmt(values[i])).join(', '));
            el.appendChild(root);
        });
    }

    // Wykres słupkowy (godziny, dni tygodnia, wartości rachunków)

    function barChart({ labels, values, fmt, axisFmt, tipTitle, c = 'var(--info)', height = 220, labelEvery = 1, highlightMax = true }) {
        const el = h('div.st-chart', { role: 'img' });
        return responsive(el, (W) => {
            const H = height;
            const m = { t: 18, r: 8, b: 28, l: 44 };
            const iw = W - m.l - m.r, ih = H - m.t - m.b;
            const top = Math.max(...values, 0);
            const max = niceMax(top);
            const n = values.length;
            const slot = iw / n;
            const bw = Math.max(3, Math.min(46, slot * 0.68));
            const y = (v) => m.t + ih - (v / max) * ih;
            const root = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'st-svg' });
            for (let i = 0; i <= 4; i++) {
                const v = (max / 4) * i;
                root.appendChild(svg('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: 'st-gl' }));
                root.appendChild(svg('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'st-axis' }, axisFmt(v)));
            }
            const every = Math.max(labelEvery, Math.ceil(n / Math.max(2, Math.floor(iw / 34))));
            values.forEach((v, i) => {
                const cx = m.l + slot * i + slot / 2;
                const bh = Math.max(v > 0 ? 2 : 0, (v / max) * ih);
                const isTop = highlightMax && v === top && top > 0;
                const bar = svg('rect', {
                    x: cx - bw / 2, y: m.t + ih - bh, width: bw, height: bh, rx: Math.min(5, bw / 3),
                    class: 'st-bar' + (isTop ? ' is-top' : ''),
                    style: { fill: c, transformOrigin: `${cx}px ${m.t + ih}px`, animationDelay: (i * 14) + 'ms' },
                });
                root.appendChild(bar);
                root.appendChild(svg('rect', {
                    x: m.l + slot * i, y: m.t, width: slot, height: ih, fill: 'transparent', class: 'st-hit',
                    onpointermove: (e) => { bar.classList.add('is-hover'); showTip(e, tipTitle(i), [[_t('Wartość'), fmt(v), c]]); },
                    onpointerleave: () => { bar.classList.remove('is-hover'); hideTip(); },
                }));
                if (i % every === 0) root.appendChild(svg('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'st-axis' }, labels[i]));
            });
            el.setAttribute('aria-label', labels.map((l, i) => l + ': ' + fmt(values[i])).join(', '));
            el.appendChild(root);
        });
    }

    // Wykres kołowy (pierścień)

    function donut({ items, fmt, centerLabel, centerValue, max = 7 }) {
        let list = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
        if (list.length > max) {
            const rest = list.slice(max - 1).reduce((a, i) => a + i.value, 0);
            list = list.slice(0, max - 1).concat([{ label: _t('Pozostałe'), value: rest, other: true }]);
        }
        const total = list.reduce((a, i) => a + i.value, 0);
        const wrap = h('div.st-donut');
        if (!total) {
            wrap.appendChild(h('p.st-none', _t('Brak danych w tym okresie.')));
            return wrap;
        }
        const S0 = 180, R = 78, T = 26;
        const root = svg('svg', { viewBox: `0 0 ${S0} ${S0}`, class: 'st-donut-svg', role: 'img', 'aria-label': list.map((i) => i.label + ': ' + fmt(i.value)).join(', ') });
        const C = 2 * Math.PI * R;
        let acc = 0;
        const legend = h('ul.st-legend');
        list.forEach((it, idx) => {
            const c = it.other ? 'var(--text-3)' : color(idx);
            const frac = it.value / total;
            const seg = svg('circle', {
                cx: S0 / 2, cy: S0 / 2, r: R, fill: 'none', 'stroke-width': T,
                'stroke-dasharray': `${Math.max(0, frac * C - (list.length > 1 ? 2 : 0))} ${C}`,
                'stroke-dashoffset': -acc * C,
                transform: `rotate(-90 ${S0 / 2} ${S0 / 2})`,
                class: 'st-arc', style: { stroke: c, animationDelay: (idx * 60) + 'ms' },
                onpointermove: (e) => showTip(e, it.label, [[_t('Wartość'), fmt(it.value), c], [_t('Udział'), dec(frac * 100) + '%']]),
                onpointerleave: hideTip,
            });
            root.appendChild(seg);
            acc += frac;
            const li = h('li',
                h('span.st-sw', { style: { background: c } }),
                h('span.st-lg-name', it.label),
                h('span.st-lg-val.num', fmt(it.value)),
                h('span.st-lg-pct.num', dec(frac * 100) + '%'));
            li.addEventListener('pointerenter', () => seg.classList.add('is-hover'));
            li.addEventListener('pointerleave', () => seg.classList.remove('is-hover'));
            legend.appendChild(li);
        });
        root.appendChild(svg('text', { x: S0 / 2, y: S0 / 2 - 4, 'text-anchor': 'middle', class: 'st-donut-val' }, centerValue));
        root.appendChild(svg('text', { x: S0 / 2, y: S0 / 2 + 16, 'text-anchor': 'middle', class: 'st-donut-lbl' }, centerLabel));
        wrap.append(h('div.st-donut-fig', root), legend);
        return wrap;
    }

    // Słupki poziome (ranking) i mapa ciepła

    function ranking(rows, { value, fmt, sub, limit = 10, colorFor }) {
        const list = rows.slice(0, limit);
        const max = Math.max(...list.map(value), 0) || 1;
        const box = h('ol.st-rank');
        if (!list.length) return h('p.st-none', _t('Brak danych w tym okresie.'));
        list.forEach((r, i) => {
            const v = value(r);
            const c = colorFor ? colorFor(r, i) : color(i);
            box.appendChild(h('li', { style: { '--i': i } },
                h('span.st-rank-pos.num', String(i + 1)),
                h('div.st-rank-body',
                    h('div.st-rank-top', h('span.st-rank-name', r.name || _t('Bez kategorii')), h('b.num', fmt(v))),
                    h('div.st-rank-track', h('span.st-rank-bar', { style: { width: Math.max(1.5, (v / max) * 100) + '%', background: c } })),
                    sub ? h('span.st-rank-sub', sub(r)) : null)));
        });
        return box;
    }

    function heatmap(matrix) {
        const max = Math.max(...matrix.flat(), 0);
        const wrap = h('div.st-heat-wrap');
        const grid = h('div.st-heat', { role: 'img', 'aria-label': _t('Liczba rachunków według dnia tygodnia i godziny') });
        grid.appendChild(h('span'));
        for (let hr = 0; hr < 24; hr++) grid.appendChild(h('span.st-heat-h', hr % 3 === 0 ? String(hr) : ''));
        matrix.forEach((row, d) => {
            grid.appendChild(h('span.st-heat-d', WD_SHORT[d]));
            row.forEach((v, hr) => {
                const a = max ? v / max : 0;
                const cell = h('span.st-heat-c', { style: { '--a': a.toFixed(3) }, class: v ? '' : 'is-zero' });
                cell.addEventListener('pointermove', (e) => showTip(e, WD_LONG[d] + ', ' + hourLabel(hr) + '–' + hourLabel((hr + 1) % 24), [[_t('Rachunki'), num(v), 'var(--accent)']]));
                cell.addEventListener('pointerleave', hideTip);
                grid.appendChild(cell);
            });
        });
        wrap.appendChild(grid);
        wrap.appendChild(h('div.st-heat-scale', h('span', _t('mniej')), h('i'), h('span', _t('więcej'))));
        return wrap;
    }

    // Elementy widoku

    function card(title, sub, body, opts = {}) {
        return h('section.card.st-card' + (opts.cls ? '.' + opts.cls : ''),
            h('header.st-card-head',
                h('div', h('h3', title), sub ? h('p.muted', sub) : null),
                opts.tools || null),
            body);
    }

    function seg(options, current, onPick) {
        return h('div.segmented.st-seg', options.map(([id, label]) =>
            h('button', { type: 'button', class: id === current ? 'is-active' : '', onclick: () => onPick(id) }, label)));
    }

    function delta(cur, prev, { invert = false } = {}) {
        cur = Number(cur); prev = Number(prev);
        if (cur === null || isNaN(cur) || prev === null || isNaN(prev)) return null;
        if (!prev) return cur ? h('span.st-delta.is-new', _t('nowe')) : null;
        const pct = ((cur - prev) / prev) * 100;
        if (Math.abs(pct) < 0.5) return h('span.st-delta', icon('minus'), ' 0%');
        const good = invert ? pct < 0 : pct > 0;
        return h('span.st-delta' + (good ? '.is-up' : '.is-down'),
            icon(pct > 0 ? 'arrow-trend-up' : 'arrow-trend-down'), ' ' + (pct > 0 ? '+' : '') + dec(pct) + '%');
    }

    function kpi(ic, label, value, d, hint, accent) {
        return h('div.st-kpi', { style: { '--c': accent } },
            h('span.st-kpi-ic', icon(ic)),
            h('span.st-kpi-label', label),
            h('b.st-kpi-val.num', value),
            h('span.st-kpi-foot', d, hint ? h('span.faint', hint) : null));
    }

    function table(cols, rows, { sortKey, onSort, desc = true } = {}) {
        const wrap = h('div.st-table-wrap');
        const t = h('table.data-table.st-table');
        t.appendChild(h('thead', h('tr', cols.map((c) => {
            const sortable = c.sort && onSort;
            return h('th', { class: (c.num ? 'is-num ' : '') + (sortable ? 'is-sort' : '') + (sortKey === c.sort ? ' is-sorted' : ''), onclick: sortable ? () => onSort(c.sort) : null },
                c.label, sortable && sortKey === c.sort ? icon(desc ? 'caret-down' : 'caret-up') : null);
        }))));
        const body = h('tbody');
        rows.forEach((r) => body.appendChild(h('tr', cols.map((c) => h('td', { class: c.num ? 'is-num num' : '' }, c.get(r))))));
        t.appendChild(body);
        wrap.appendChild(t);
        return wrap;
    }

    function sortRows(rows, key, desc) {
        return rows.slice().sort((a, b) => {
            const va = a[key], vb = b[key];
            const na = Number(va), nb = Number(vb);
            const r = (!isNaN(na) && !isNaN(nb) && va !== null && vb !== null && va !== '' && vb !== '')
                ? na - nb
                : String(va || '').localeCompare(String(vb || ''), LOC);
            return desc ? -r : r;
        });
    }

    // Ładowanie

    async function load(silent) {
        const id = ++S.req;
        if (!silent) {
            S.loading = true;
            renderBody();
        }
        try {
            const res = await api.get('get_stats.php', { from: S.from, to: S.to });
            if (id !== S.req) return;
            S.data = res;
            if (S.preset === 'all' && res.range.first_paid && res.range.first_paid !== S.from) {
                S.from = res.range.first_paid;
                return load(silent);
            }
        } catch (e) {
            if (id !== S.req) return;
            toast(e.message, 'error');
        } finally {
            if (id === S.req) S.loading = false;
        }
        if (id !== S.req) return;
        renderHeadRange();
        renderBody(silent);
        if (S.tab === 'history') loadHistory(true);
    }

    async function loadHistory(silent) {
        const id = ++S.hist.req;
        try {
            const res = await api.get('get_stats_history.php', { from: S.from, to: S.to, page: S.hist.page, q: S.hist.q });
            if (id !== S.hist.req) return;
            S.hist.data = res;
            if (res.page > res.pages && res.pages >= 1 && S.hist.page !== res.pages) {
                S.hist.page = res.pages;
                return loadHistory(silent);
            }
        } catch (e) {
            if (id !== S.hist.req) return;
            toast(e.message, 'error');
            return;
        }
        if (S.tab === 'history') renderHistory(silent);
    }

    // Układ

    function mount(container) {
        unmount();
        S.root = container;
        [S.from, S.to] = presetRange(S.preset === 'custom' ? '30d' : S.preset);
        if (S.preset === 'custom') S.preset = '30d';
        container.textContent = '';
        container.appendChild(buildShell());
        load(false);
    }

    function unmount() {
        S.observers.forEach((o) => o.disconnect());
        S.observers = [];
        clearTimeout(S.remoteTimer);
        hideTip();
        S.root = null;
    }

    function exportUrl() {
        return (APP.api || '../../php/') + 'export_stats.php?' + new URLSearchParams({ from: S.from, to: S.to }).toString();
    }

    function buildShell() {
        const wrap = h('section.sec.st');
        wrap.appendChild(h('header.sec-head',
            h('div', h('h1', _t('Statystyki')), h('p.muted', _t('Liczone z opłaconych rachunków. Odświeżają się na żywo, gdy kelnerzy przyjmują płatności.'))),
            h('div.sec-actions',
                h('a.btn', { id: 'st-export', href: exportUrl(), download: '', title: _t('Pobierz historię z wybranego okresu jako plik CSV (Excel, Arkusze Google)') }, icon('file-csv'), _t('Eksport CSV')))
        ));

        const fromIn = h('input.input.st-date', { type: 'date', value: S.from, max: iso(today()), 'aria-label': _t('Od') });
        const toIn = h('input.input.st-date', { type: 'date', value: S.to, max: iso(today()), 'aria-label': _t('Do') });
        const applyCustom = () => {
            if (!fromIn.value || !toIn.value) return;
            let a = fromIn.value, b = toIn.value;
            if (a > b) [a, b] = [b, a];
            S.preset = 'custom';
            S.from = a; S.to = b;
            S.hist.page = 1;
            fromIn.value = a; toIn.value = b;
            syncPresetButtons();
            load(false);
        };
        fromIn.addEventListener('change', applyCustom);
        toIn.addEventListener('change', applyCustom);

        const presets = h('div.segmented.st-presets', { id: 'st-presets' }, PRESETS.map((p) =>
            h('button', { type: 'button', dataset: { id: p.id }, onclick: () => {
                S.preset = p.id;
                writeLocal('rs-stats-preset', p.id);
                [S.from, S.to] = presetRange(p.id);
                fromIn.value = S.from; toIn.value = S.to;
                S.hist.page = 1;
                syncPresetButtons();
                load(false);
            } }, p.label)));

        wrap.appendChild(h('div.card.st-toolbar',
            presets,
            h('div.st-dates', icon('calendar-days'), fromIn, h('span.faint', '–'), toIn),
            h('p.st-range', { id: 'st-range' })
        ));

        wrap.appendChild(h('nav.st-tabs', { role: 'tablist' }, TABS.map((t) =>
            h('button', { type: 'button', role: 'tab', dataset: { tab: t.id }, class: t.id === S.tab ? 'is-active' : '', onclick: () => {
                if (S.tab === t.id) return;
                S.tab = t.id;
                writeLocal('rs-stats-tab', t.id);
                S.root.querySelectorAll('.st-tabs button').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === t.id));
                renderBody();
                if (t.id === 'history') loadHistory(false);
            } }, icon(t.icon), h('span', t.label)))));

        wrap.appendChild(h('div.st-body', { id: 'st-body' }));
        setTimeout(syncPresetButtons);
        return wrap;
    }

    function syncPresetButtons() {
        if (!S.root) return;
        S.root.querySelectorAll('#st-presets button').forEach((b) => b.classList.toggle('is-active', b.dataset.id === S.preset));
        const dates = S.root.querySelectorAll('.st-date');
        if (dates.length === 2) { dates[0].value = S.from; dates[1].value = S.to; }
        const ex = S.root.querySelector('#st-export');
        if (ex) ex.href = exportUrl();
    }

    function renderHeadRange() {
        if (!S.root || !S.data) return;
        const r = S.data.range;
        const el = S.root.querySelector('#st-range');
        if (el) {
            el.textContent = '';
            el.append(h('b', fmtRange(r.from, r.to)), ' · ' + r.days + ' ' + plural(r.days, 'dzień', 'dni', 'dni'),
                h('span.faint', ' · ' + _t('porównanie z {0}', [fmtRange(r.prev_from, r.prev_to)])));
        }
        syncPresetButtons();
    }

    function body() { return S.root && S.root.querySelector('#st-body'); }

    function renderBody(silent) {
        const b = body();
        if (!b) return;
        S.observers.forEach((o) => o.disconnect());
        S.observers = [];
        hideTip();
        if (S.tab === 'history') {
            if (!silent || !S.hist.data) renderHistory(false);
            return;
        }
        const scroll = S.root.parentElement ? S.root.parentElement.scrollTop : 0;
        b.textContent = '';
        if (!S.data || (S.loading && !silent)) {
            b.appendChild(h('div.st-skel', Array.from({ length: 6 }, () => h('div.skeleton.st-skel-box'))));
            return;
        }
        const d = S.data;
        let view;
        if (!d.summary.bills) {
            view = h('div.card.empty',
                h('div.empty-icon', icon('chart-simple')),
                h('h3', _t('Brak opłaconych rachunków w tym okresie')),
                h('p', _t('Wybierz inny zakres dat. Statystyki pojawią się po pierwszej płatności.')));
        } else {
            view = ({ overview: viewOverview, staff: viewStaff, menu: viewMenu, room: viewRoom })[S.tab]();
        }
        if (!silent) view.classList.add('anim-fade');
        b.appendChild(view);
        if (silent && S.root.parentElement) S.root.parentElement.scrollTop = scroll;
    }

    // Przegląd

    function timelineLabels() {
        const month = S.data.range.bucket === 'month';
        return S.data.timeline.map((p) => month
            ? parseIso(p.date).toLocaleDateString(LOC, { month: 'short', year: '2-digit' })
            : parseIso(p.date).toLocaleDateString(LOC, { day: 'numeric', month: 'numeric' }));
    }

    function viewOverview() {
        const d = S.data, s = d.summary, p = d.previous;
        const box = h('div.st-grid');

        box.appendChild(h('div.st-kpis',
            kpi('coins', _t('Przychód'), money(s.revenue), delta(s.revenue, p.revenue), null, 'var(--accent)'),
            kpi('receipt', _t('Opłacone rachunki'), num(s.bills), delta(s.bills, p.bills), _t('płatności gości'), 'var(--info)'),
            kpi('scale-balanced', _t('Średni rachunek'), money(s.avg_bill), delta(s.avg_bill, p.avg_bill), _t('najwyższy {0}', [money(s.max_bill)]), 'var(--ok)'),
            kpi('bowl-food', _t('Sprzedane pozycje'), num(s.items), delta(s.items, p.items), _t('{0} na rachunek', [dec(s.items_per_bill)]), 'var(--warn)'),
            kpi('hourglass-half', _t('Średni czas wizyty'), minutes(s.visit_min), s.visit_min !== null && p.visit_min !== null ? delta(s.visit_min, p.visit_min, { invert: true }) : null, _t('od otwarcia do płatności'), 'var(--wait)'),
            kpi('fire-burner', _t('Średni czas kuchni'), minutes(s.kitchen_min), s.kitchen_min !== null && p.kitchen_min !== null ? delta(s.kitchen_min, p.kitchen_min, { invert: true }) : null, _t('od zamówienia do wydania'), 'var(--dirty)')
        ));

        const mode = S.toggles.timeline;
        const labels = timelineLabels();
        const vals = d.timeline.map((t) => mode === 'revenue' ? Number(t.revenue) : t.bills);
        const bestIdx = d.best ? d.timeline.findIndex((t) => t.date === d.best.date) : -1;
        const month = d.range.bucket === 'month';
        box.appendChild(card(
            month ? _t('Przychód w kolejnych miesiącach') : _t('Przychód dzień po dniu'),
            d.best ? (month ? _t('Najlepszy miesiąc: {0} — {1}, {2} {3}', [fmtDate(d.best.date, { month: 'long', year: 'numeric' }), money(d.best.revenue), num(d.best.bills), plural(d.best.bills, 'rachunek', 'rachunki', 'rachunków')])
                : _t('Najlepszy dzień: {0} — {1}, {2} {3}', [fmtDate(d.best.date, { weekday: 'short', day: 'numeric', month: 'short' }), money(d.best.revenue), num(d.best.bills), plural(d.best.bills, 'rachunek', 'rachunki', 'rachunków')])) : null,
            lineChart({
                labels, values: vals, highlight: mode === 'revenue' ? bestIdx : -1,
                c: mode === 'revenue' ? 'var(--accent)' : 'var(--info)',
                fmt: mode === 'revenue' ? money : num,
                axisFmt: compact,
                tipTitle: (i) => fmtDate(d.timeline[i].date, month ? { month: 'long', year: 'numeric' } : { weekday: 'long', day: 'numeric', month: 'long' }),
                tipLines: (i) => [[_t('Przychód'), money(d.timeline[i].revenue), 'var(--accent)'], [_t('Rachunki'), num(d.timeline[i].bills), 'var(--info)'],
                    [_t('Średni rachunek'), money(d.timeline[i].bills ? Number(d.timeline[i].revenue) / d.timeline[i].bills : 0)]],
            }),
            { cls: 'span-2', tools: seg([['revenue', _t('Przychód')], ['bills', _t('Rachunki')]], mode, (v) => { S.toggles.timeline = v; renderBody(true); }) }
        ));

        box.appendChild(card(_t('Sprzedaż według kategorii'), _t('Udział w przychodzie'),
            donut({
                items: d.categories.map((c) => ({ label: c.name || _t('Bez kategorii'), value: Number(c.revenue) })),
                fmt: money, centerValue: compact(s.revenue), centerLabel: _t('{0} przychodu', [UI.currency.symbol]),
            })));

        const edges = d.sizes.edges;
        const sizeLabels = d.sizes.counts.map((_, i) => i === 0 ? '< ' + compact(edges[0]) : i === edges.length ? compact(edges[i - 1]) + '+' : compact(edges[i - 1]) + '–' + compact(edges[i]));
        box.appendChild(card(_t('Wartość rachunków'), _t('Ile rachunków mieściło się w danym przedziale ({0})', [UI.currency.symbol]),
            barChart({
                labels: sizeLabels, values: d.sizes.counts, fmt: (v) => num(v) + ' ' + plural(v, 'rachunek', 'rachunki', 'rachunków'),
                axisFmt: compact, c: 'var(--ok)',
                tipTitle: (i) => sizeLabels[i] + ' ' + UI.currency.symbol,
            })));

        box.appendChild(card(_t('Najczęściej zamawiane'), _t('Top 5 dań'),
            ranking(d.dishes, { value: (r) => r.qty, fmt: (v) => num(v) + ' ' + _t('szt.'), sub: (r) => money(r.revenue) + (r.category ? ' · ' + r.category : ''), limit: 5 }),
            { tools: h('button.btn.btn-ghost.btn-sm', { type: 'button', onclick: () => switchTab('menu') }, _t('Całe menu'), icon('chevron-right')) }));

        box.appendChild(card(_t('Najlepsi kelnerzy'), _t('Według przychodu z obsłużonych rachunków'),
            ranking(d.waiters, { value: (r) => Number(r.revenue), fmt: money, sub: (r) => r.bills + ' ' + plural(r.bills, 'rachunek', 'rachunki', 'rachunków') + ' · ' + _t('śr. {0}', [money(r.avg_bill)]), limit: 5 }),
            { tools: h('button.btn.btn-ghost.btn-sm', { type: 'button', onclick: () => switchTab('staff') }, _t('Cały personel'), icon('chevron-right')) }));

        return box;
    }

    function switchTab(id) {
        const btn = S.root && S.root.querySelector(`.st-tabs button[data-tab="${id}"]`);
        if (btn) btn.click();
        if (S.root && S.root.parentElement) S.root.parentElement.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Personel

    const sortState = { waiters: ['revenue', true], chefs: ['dishes', true], dishes: ['qty', true], tables: ['revenue', true] };
    function sorter(name) {
        return (key) => {
            const [k, desc] = sortState[name];
            sortState[name] = [key, k === key ? !desc : true];
            renderBody(true);
        };
    }

    function viewStaff() {
        const d = S.data;
        const box = h('div.st-grid');
        const w = d.waiters, c = d.chefs;
        const bestW = w[0];
        const fastest = c.filter((x) => x.avg_min !== null && x.dishes >= 5).sort((a, b) => a.avg_min - b.avg_min)[0];
        const topChef = c[0];
        const topCashier = w.slice().sort((a, b) => b.payments - a.payments)[0];

        box.appendChild(h('div.st-highlights.span-2',
            bestW ? highlight('trophy', _t('Najwyższy przychód'), bestW.name, money(bestW.revenue), 'var(--accent)') : null,
            topCashier && topCashier.payments ? highlight('cash-register', _t('Najwięcej przyjętych płatności'), topCashier.name, num(topCashier.payments), 'var(--info)') : null,
            topChef ? highlight('kitchen-set', _t('Najwięcej przygotowanych dań'), topChef.name, num(topChef.dishes) + ' ' + _t('szt.'), 'var(--ok)') : null,
            fastest ? highlight('stopwatch', _t('Najszybsza kuchnia'), fastest.name, minutes(fastest.avg_min), 'var(--dirty)') : null
        ));

        const wm = S.toggles.waiters;
        const wVal = { revenue: (r) => Number(r.revenue), bills: (r) => r.bills, payments: (r) => r.payments, items: (r) => r.items }[wm];
        const wFmt = wm === 'revenue' ? money : num;
        box.appendChild(card(_t('Kelnerzy'), _t('Rachunek liczy się kelnerowi, który go otworzył'),
            ranking(w.slice().sort((a, b) => wVal(b) - wVal(a)), { value: wVal, fmt: wFmt, sub: (r) => _t('{0} rach. · {1} poz. · {2} płatności', [num(r.bills), num(r.items), num(r.payments)]), limit: 12 }),
            { tools: seg([['revenue', _t('Przychód')], ['bills', _t('Rachunki')], ['payments', _t('Płatności')], ['items', _t('Pozycje')]], wm, (v) => { S.toggles.waiters = v; renderBody(true); }) }));

        box.appendChild(card(_t('Udział w przychodzie'), _t('Kelnerzy'),
            donut({ items: w.map((r) => ({ label: r.name, value: Number(r.revenue) })), fmt: money, centerValue: num(w.length), centerLabel: plural(w.length, 'osoba', 'osoby', 'osób') })));

        const [wk, wd] = sortState.waiters;
        box.appendChild(card(_t('Zestawienie kelnerów'), null, table([
            { label: _t('Kelner'), get: (r) => h('b', r.name), sort: 'name' },
            { label: _t('Rachunki'), get: (r) => num(r.bills), sort: 'bills', num: true },
            { label: _t('Przychód'), get: (r) => money(r.revenue), sort: 'revenue', num: true },
            { label: _t('Średni rachunek'), get: (r) => money(r.avg_bill), sort: 'avg_bill', num: true },
            { label: _t('Pozycje'), get: (r) => num(r.items), sort: 'items', num: true },
            { label: _t('Przyjęte płatności'), get: (r) => num(r.payments), sort: 'payments', num: true },
            { label: _t('Śr. czas wizyty'), get: (r) => minutes(r.visit_min), sort: 'visit_min', num: true },
        ], sortRows(w, wk, wd), { sortKey: wk, desc: wd, onSort: sorter('waiters') }), { cls: 'span-2' }));

        box.appendChild(card(_t('Kuchnia'), _t('Dania oznaczone jako gotowe przez kucharza'),
            ranking(c, { value: (r) => r.dishes, fmt: (v) => num(v) + ' ' + _t('szt.'), sub: (r) => _t('średnio {0} od zamówienia do wydania', [minutes(r.avg_min)]), limit: 12, colorFor: (r, i) => color(i + 2) })));

        box.appendChild(card(_t('Udział w pracy kuchni'), _t('Przygotowane dania'),
            donut({ items: c.map((r) => ({ label: r.name, value: r.dishes })), fmt: (v) => num(v) + ' ' + _t('szt.'), centerValue: num(d.summary.items), centerLabel: _t('pozycji') })));

        const [ck, cd] = sortState.chefs;
        box.appendChild(card(_t('Zestawienie kuchni'), null, table([
            { label: _t('Kucharz'), get: (r) => h('b', r.name), sort: 'name' },
            { label: _t('Dania (szt.)'), get: (r) => num(r.dishes), sort: 'dishes', num: true },
            { label: _t('Pozycje zamówień'), get: (r) => num(r.lines), sort: 'lines', num: true },
            { label: _t('Śr. czas przygotowania'), get: (r) => minutes(r.avg_min), sort: 'avg_min', num: true },
        ], sortRows(c, ck, cd), { sortKey: ck, desc: cd, onSort: sorter('chefs') }), { cls: 'span-2' }));

        return box;
    }

    function highlight(ic, label, name, value, c) {
        return h('div.st-hl', { style: { '--c': c } },
            h('span.st-hl-ic', icon(ic)),
            h('div', h('span.st-hl-label', label), h('b.st-hl-name', name), h('span.st-hl-val.num', value)));
    }

    // Menu

    function viewMenu() {
        const d = S.data;
        const box = h('div.st-grid');
        const dm = S.toggles.dishes;
        const dVal = dm === 'qty' ? (r) => r.qty : (r) => Number(r.revenue);
        const dFmt = dm === 'qty' ? (v) => num(v) + ' ' + _t('szt.') : money;
        const catIndex = new Map(d.categories.map((c, i) => [c.name || '', i]));

        box.appendChild(card(_t('Ranking dań'), _t('Top 12 w wybranym okresie'),
            ranking(d.dishes.slice().sort((a, b) => dVal(b) - dVal(a)), {
                value: dVal, fmt: dFmt, limit: 12,
                sub: (r) => (dm === 'qty' ? money(r.revenue) : num(r.qty) + ' ' + _t('szt.')) + ' · ' + _t('na {0} rach.', [num(r.bills)]) + (r.category ? ' · ' + r.category : ''),
                colorFor: (r) => color(catIndex.has(r.category || '') ? catIndex.get(r.category || '') : 9),
            }),
            { cls: 'span-2', tools: seg([['qty', _t('Ilość')], ['revenue', _t('Przychód')]], dm, (v) => { S.toggles.dishes = v; renderBody(true); }) }));

        box.appendChild(card(_t('Kategorie — przychód'), null,
            donut({ items: d.categories.map((c) => ({ label: c.name || _t('Bez kategorii'), value: Number(c.revenue) })), fmt: money, centerValue: compact(d.summary.revenue), centerLabel: _t('{0} przychodu', [UI.currency.symbol]) })));
        box.appendChild(card(_t('Kategorie — sprzedane sztuki'), null,
            donut({ items: d.categories.map((c) => ({ label: c.name || _t('Bez kategorii'), value: c.qty })), fmt: (v) => num(v) + ' ' + _t('szt.'), centerValue: num(d.summary.items), centerLabel: _t('pozycji') })));

        const [k, desc] = sortState.dishes;
        const totalRev = Number(d.summary.revenue) || 1;
        box.appendChild(card(_t('Wszystkie sprzedane dania'), _t('{0} {1}. Kliknij nagłówek kolumny, aby posortować.', [d.dishes.length, plural(d.dishes.length, 'pozycja', 'pozycje', 'pozycji')]), table([
            { label: _t('Danie'), get: (r) => h('b', r.name), sort: 'name' },
            { label: _t('Kategoria'), get: (r) => r.category || h('span.faint', _t('Bez kategorii')), sort: 'category' },
            { label: _t('Ilość'), get: (r) => num(r.qty), sort: 'qty', num: true },
            { label: _t('Przychód'), get: (r) => money(r.revenue), sort: 'revenue', num: true },
            { label: _t('Udział'), get: (r) => dec((Number(r.revenue) / totalRev) * 100) + '%', sort: 'revenue', num: true },
            { label: _t('Na rachunkach'), get: (r) => num(r.bills), sort: 'bills', num: true },
        ], sortRows(d.dishes, k, desc), { sortKey: k, desc, onSort: sorter('dishes') }), { cls: 'span-2' }));
        return box;
    }

    // Sala i godziny

    function viewRoom() {
        const d = S.data;
        const box = h('div.st-grid');
        const hb = d.hours.map((x) => x.bills);
        const busiest = hb.indexOf(Math.max(...hb));
        // Pokaż tylko godziny pracy (od pierwszej do ostatniej z rachunkami, z zapasem).
        const used = hb.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
        const h0 = Math.max(0, (used[0] ?? 8) - 1), h1 = Math.min(23, (used[used.length - 1] ?? 22) + 1);
        const hrs = Array.from({ length: h1 - h0 + 1 }, (_, i) => h0 + i);
        box.appendChild(card(_t('Kiedy przychodzą goście'), _t('Rachunki według godziny otwarcia · najwięcej o {0}', [hourLabel(busiest)]),
            barChart({
                labels: hrs.map((hr) => hourLabel(hr)), values: hrs.map((hr) => hb[hr]),
                fmt: (v) => num(v) + ' ' + plural(v, 'rachunek', 'rachunki', 'rachunków'), axisFmt: compact, c: 'var(--info)',
                tipTitle: (i) => hourLabel(hrs[i]) + '–' + hourLabel((hrs[i] + 1) % 24) + ' · ' + money(d.hours[hrs[i]].revenue),
            }), { cls: 'span-2' }));

        const wb = d.weekdays.map((x) => Number(x.revenue));
        box.appendChild(card(_t('Dni tygodnia'), _t('Przychód'),
            barChart({
                labels: WD_SHORT, values: wb, fmt: money, axisFmt: compact, c: 'var(--accent)',
                tipTitle: (i) => WD_LONG[i] + ' · ' + num(d.weekdays[i].bills) + ' ' + plural(d.weekdays[i].bills, 'rachunek', 'rachunki', 'rachunków'),
            })));

        box.appendChild(card(_t('Mapa ruchu'), _t('Dzień tygodnia × godzina otwarcia rachunku'), heatmap(d.heat)));

        box.appendChild(card(_t('Stoliki'), _t('Według przychodu'),
            ranking(d.tables.map((t) => Object.assign({ name: _t('Stolik {0}', [t.table]) + (t.floor ? ' · ' + t.floor : '') }, t)), {
                value: (r) => Number(r.revenue), fmt: money, limit: 10,
                sub: (r) => r.bills + ' ' + plural(r.bills, 'rachunek', 'rachunki', 'rachunków') + ' · ' + _t('śr. wizyta {0}', [minutes(r.visit_min)]),
                colorFor: () => 'var(--wait)',
            })));

        const [k, desc] = sortState.tables;
        box.appendChild(card(_t('Zestawienie stolików'), null, table([
            { label: _t('Stolik'), get: (r) => h('b', r.table), sort: 'table' },
            { label: _t('Piętro'), get: (r) => r.floor, sort: 'floor' },
            { label: _t('Rachunki'), get: (r) => num(r.bills), sort: 'bills', num: true },
            { label: _t('Przychód'), get: (r) => money(r.revenue), sort: 'revenue', num: true },
            { label: _t('Śr. czas wizyty'), get: (r) => minutes(r.visit_min), sort: 'visit_min', num: true },
        ], sortRows(d.tables, k, desc), { sortKey: k, desc, onSort: sorter('tables') })));
        return box;
    }

    // Historia

    let searchTimer = null;

    function renderHistory(silent) {
        const b = body();
        if (!b || S.tab !== 'history') return;
        const hd = S.hist.data;
        const focusSearch = document.activeElement && document.activeElement.id === 'st-hsearch';
        const caret = focusSearch ? document.activeElement.selectionStart : 0;
        b.textContent = '';

        const search = h('input.input', { id: 'st-hsearch', type: 'search', value: S.hist.q, maxLength: 60, placeholder: _t('Szukaj: numer rachunku, stolik, kelner, kucharz, danie…') });
        search.addEventListener('input', () => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => { S.hist.q = search.value.trim(); S.hist.page = 1; loadHistory(false); }, 300);
        });

        const allCount = S.data ? S.data.summary.bills : 0;
        const tools = h('div.st-hist-tools',
            h('label.input-icon.st-hsearch', icon('magnifying-glass'), search),
            CAN.delete_stats && allCount ? h('button.btn.btn-soft-danger', { type: 'button', onclick: deleteRange }, icon('trash-can'), _t('Usuń cały okres ({0})', [num(allCount)])) : null
        );
        const wrap = h('div.st-hist' + (silent ? '' : '.anim-fade'), tools);

        if (!hd) {
            wrap.appendChild(h('div.loading-row', icon('circle-notch', 'spin'), _t('Wczytuję historię…')));
            b.appendChild(wrap);
            return;
        }

        wrap.appendChild(h('p.st-hist-sum.muted',
            hd.total ? _t('{0} {1} · razem {2}', [num(hd.total), plural(hd.total, 'rachunek', 'rachunki', 'rachunków'), money(hd.sum)]) : (S.hist.q ? _t('Nic nie znaleziono.') : _t('Brak opłaconych rachunków w tym okresie'))));

        const list = h('div.st-hist-list');
        hd.bills.forEach((bill, i) => list.appendChild(historyRow(bill, i)));
        wrap.appendChild(list);

        if (hd.pages > 1) {
            const go = (p) => { S.hist.page = p; loadHistory(false); };
            wrap.appendChild(h('div.st-pager',
                h('button.btn.btn-sm', { type: 'button', disabled: hd.page <= 1, onclick: () => go(hd.page - 1), 'aria-label': _t('Poprzednia strona') }, icon('chevron-left')),
                h('span.num', _t('Strona {0} z {1}', [hd.page, hd.pages])),
                h('button.btn.btn-sm', { type: 'button', disabled: hd.page >= hd.pages, onclick: () => go(hd.page + 1), 'aria-label': _t('Następna strona') }, icon('chevron-right'))));
        }
        b.appendChild(wrap);
        if (focusSearch) { search.focus(); try { search.setSelectionRange(caret, caret); } catch (e) { /* */ } }
    }

    function historyRow(bill, i) {
        const count = bill.items.reduce((a, it) => a + it.quantity, 0);
        const det = h('details.st-bill', { style: { '--i': Math.min(i, 12) } });
        if (S.hist.open.has(bill.session_id)) det.open = true;
        det.addEventListener('toggle', () => { if (det.open) S.hist.open.add(bill.session_id); else S.hist.open.delete(bill.session_id); });
        det.appendChild(h('summary',
            h('span.st-bill-no.num', '#' + bill.session_id),
            h('span.st-bill-main',
                h('b', _t('Stolik {0}', [bill.table_number]) + (bill.bill_label ? ' · ' + bill.bill_label : '')),
                h('span.muted', [bill.floor_name, bill.waiter_name, count + ' ' + plural(count, 'pozycja', 'pozycje', 'pozycji')].filter(Boolean).join(' · '))),
            h('span.st-bill-time', h('span', dateTime(bill.paid_at)), h('span.faint', _t('przy stoliku {0}', [minutes(Math.max(0, Math.round((UI.parseDate(bill.paid_at) - UI.parseDate(bill.opened_at)) / 60000)))]))),
            h('b.st-bill-total.num', money(bill.total)),
            icon('chevron-down', 'st-chev')));

        const lines = h('table.st-bill-lines', h('tbody', bill.items.map((it) => h('tr',
            h('td.num', it.quantity + '×'),
            h('td', h('b', it.dish_name), it.note ? h('span.st-note', icon('comment'), ' ' + it.note) : null, it.category ? h('span.faint', ' · ' + it.category) : null),
            h('td.muted', it.chef_name ? h('span', icon('kitchen-set'), ' ' + it.chef_name) : null),
            h('td.num', money(Number(it.dish_price) * it.quantity))))));
        det.appendChild(h('div.st-bill-body',
            h('div.st-bill-meta',
                h('span', icon('door-open'), ' ' + _t('Otwarty {0}', [dateTime(bill.opened_at)])),
                h('span', icon('cash-register'), ' ' + _t('Płatność przyjął: {0}', [bill.paid_by_name]))),
            lines,
            CAN.delete_stats ? h('div.st-bill-acts', h('button.btn.btn-sm.btn-soft-danger', { type: 'button', onclick: () => deleteBill(bill) }, icon('trash-can'), _t('Usuń z historii'))) : null));
        return det;
    }

    async function deleteBill(bill) {
        const ok = await confirm(_t('Usunąć rachunek #{0}?', [bill.session_id]),
            _t('Rachunek ze stolika {0} na {1} zniknie z historii i ze statystyk. Tego nie da się cofnąć.', [bill.table_number, money(bill.total)]),
            { ok: _t('Usuń z historii'), kind: 'danger', icon: 'trash-can' });
        if (!ok) return;
        try {
            await act('delete_stats_history.php', { mode: 'bill', session_id: bill.session_id });
            S.hist.open.delete(bill.session_id);
            await load(true);
            loadHistory(true);
        } catch (e) { /* toast pokazany */ }
    }

    async function deleteRange() {
        const n = S.data ? S.data.summary.bills : 0;
        if (!n) return;
        const r = S.data.range;
        const ok = await confirm(_t('Usunąć {0} {1}?', [num(n), plural(n, 'rachunek', 'rachunki', 'rachunków')]),
            _t('Wszystkie opłacone rachunki z okresu {0} (razem {1}) znikną z historii i ze statystyk. Wyszukiwanie nie ma tu znaczenia. Tego nie da się cofnąć.', [fmtRange(r.from, r.to), money(S.data.summary.revenue)]),
            { ok: _t('Usuń na zawsze'), kind: 'danger', icon: 'trash-can' });
        if (!ok) return;
        try {
            await act('delete_stats_history.php', { mode: 'range', from: r.from, to: r.to, expected: n });
        } catch (e) {
            await load(true);
            return;
        }
        S.hist.page = 1;
        S.hist.open.clear();
        await load(true);
        loadHistory(true);
    }

    // Zmiany na żywo

    /** Ktoś opłacił albo usunął rachunek - odśwież po chwili (bez migania). */
    function onRemote() {
        if (!S.root) return;
        clearTimeout(S.remoteTimer);
        S.remoteTimer = setTimeout(() => {
            if (!S.root || document.querySelector('.modal-root')) return;
            // „Dziś” i zakresy kończące się dziś przesuwają się z kalendarzem.
            if (S.preset !== 'custom') [S.from, S.to] = presetRange(S.preset);
            load(true);
        }, 2500);
    }

    window.addEventListener('scroll', hideTip, true);

    window.Stats = { mount, unmount, onRemote };
})();
