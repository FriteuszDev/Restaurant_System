/* ==========================================================================
   planner-ui.js - ekran projektowania sali w panelu konfiguracji
   ========================================================================== */
(function () {
    'use strict';

    const { h, icon, $, api, act, toast, modal, confirm, prompt, Live, plural, check, validate, invalid, bindLabel } = window.UI;
    // Tablet / telefon: brak myszy i klawiatury - pokazujemy przyciski zamiast skrótów.
    const TOUCH = window.matchMedia('(pointer: coarse)').matches;
    const { Editor, ITEM_TYPES, TABLE_PRESETS, meters, METERS_PER_CELL, hasFloor } = window.FloorPlan;

    const STEPS = [
        { n: 1, title: _t('Kształt sali'), sub: _t('Narysuj podłogę budynku') },
        { n: 2, title: _t('Pomieszczenia'), sub: _t('Kuchnia, wejście, toaleta…') },
        { n: 3, title: _t('Stoliki'), sub: _t('Ustaw stoliki i miejsca') },
    ];

    const HINTS = {
        1: { paint: ['pen-ruler', _t('Przeciągnij po kratkach, aby narysować podłogę. <b>Ściany pojawią się same.</b> 1 kratka = 50 cm.')],
             erase: ['eraser', _t('Przeciągnij po podłodze, aby ją wymazać.')],
             hand: ['hand', _t('Przeciągnij, aby przesunąć widok. Kółko myszy przybliża.')] },
        2: ['hand-pointer', _t('Kliknij element po lewej <b>albo przeciągnij go na plan</b>. Złap element, aby go przesunąć.')],
        3: ['chair', _t('Dodaj stoliki i rozstaw je. Złap róg, aby zmienić rozmiar. <b>Czerwony</b> = stoliki nachodzą na siebie.')],
    };

    const SHAPES = {
        rect: 'M4 4h40v32H4z',
        L: 'M4 4h40v14H20v18H4z',
        U: 'M4 4h12v18h16V4h12v32H4z',
        T: 'M4 4h40v14H31v18H17V18H4z',
    };

    const GHOST_KEY = 'rs.planner.ghosts';
    function readGhostPref() { try { return localStorage.getItem(GHOST_KEY) !== '0'; } catch (e) { return true; } }
    function writeGhostPref(v) { try { localStorage.setItem(GHOST_KEY, v ? '1' : '0'); } catch (e) { /* */ } }

    function mount(host) {
        const S = {
            floors: [],
            floorView: 'grid',
            floorId: null,
            editor: null,
            step: 1,
            shape: 'rect',
            dims: { w: 12, l: 9 },
            remoteChanged: false,
        };

        host.textContent = '';
        const root = h('div.planner');
        host.appendChild(root);

        const top = h('div.planner-top');
        const steps = h('div.steps');
        const body = h('div.planner-body');
        const left = h('aside.planner-side');
        const canvas = h('div.planner-canvas');
        const right = h('aside.planner-side');
        const hint = h('div.canvas-hint');
        const banner = h('div');
        body.append(left, canvas, right);
        root.append(top, steps, body);

        /* ---------- dane ---------- */

        async function loadFloors(selectId) {
            const res = await api.get('get_floors.php');
            S.floors = res.floors || [];
            S.floorView = res.floor_view;
            const keep = selectId || S.floorId;
            S.floorId = S.floors.some((f) => f.floor_id === keep) ? keep : (S.floors[0] ? S.floors[0].floor_id : null);
            return res;
        }

        function current() { return S.floors.find((f) => f.floor_id === S.floorId) || null; }

        function otherNumbers(floorId) {
            return S.floors.filter((f) => f.floor_id !== floorId).flatMap((f) => f.tables.map((t) => t.table_number));
        }

        function openFloor(id) {
            S.floorId = id;
            const f = current();
            if (!f) { renderEmpty(); return; }
            if (!body.contains(canvas)) { body.textContent = ''; body.append(left, canvas, right); }
            ensureEditor();
            S.editor.load(JSON.parse(JSON.stringify(f)));
            S.editor.setStep(S.step);
            renderTop();
            S.remoteChanged = false;
            renderBanner();
            // pusty plan -> zacznij od kroku 1, gotowy -> od stolików
            if (!hasFloor(S.editor.layout) && !S.editor.tables.length) setStep(1);
            renderSides();
        }

        function ensureEditor() {
            if (S.editor) return;
            canvas.textContent = '';
            canvas.append(banner, hint);
            S.editor = new Editor(canvas, {
                onChange: () => { renderTopState(); renderSides(true); },
                onSelect: () => renderRight(),
                otherNumbers,
                ghosts: (floorId) => S.floors.filter((f) => f.floor_id !== floorId && f.layout).map((f) => ({ name: f.floor_name, layout: f.layout })),
            });
            S.editor.showGhosts = readGhostPref();
        }

        /* ---------- górny pasek ---------- */

        function renderTop() {
            top.textContent = '';
            const tabs = h('div.floor-tabs');
            S.floors.forEach((f) => {
                const active = f.floor_id === S.floorId;
                const tab = h('div.floor-tab', { class: active ? 'is-active' : '', role: 'tab', tabindex: '0' },
                    h('span', active && S.editor ? S.editor.floor.floor_name : f.floor_name),
                    active && S.editor && S.editor.isDirty() ? h('span.ft-dirty', { title: _t('Niezapisane zmiany') }) : null,
                    h('span.ft-more', { title: _t('Opcje piętra'), role: 'button', onclick: (e) => { e.stopPropagation(); floorMenu(f); } }, icon('ellipsis'))
                );
                tab.addEventListener('click', () => { if (!active) switchFloor(f.floor_id); });
                tab.addEventListener('keydown', (e) => { if (e.key === 'Enter') switchFloor(f.floor_id); });
                tabs.appendChild(tab);
            });
            tabs.appendChild(h('button.btn.btn-ghost', { type: 'button', onclick: addFloor }, icon('plus'), _t('Dodaj piętro / salę')));
            top.appendChild(tabs);

            const viewSw = h('div.segmented', { title: _t('Jak kelner widzi salę') },
                h('button', { type: 'button', class: S.floorView === 'grid' ? 'is-active' : '', onclick: () => setFloorView('grid') }, icon('table-cells-large'), _t('Siatka')),
                h('button', { type: 'button', class: S.floorView === 'plan' ? 'is-active' : '', onclick: () => setFloorView('plan') }, icon('map'), _t('Plan')));
            top.appendChild(h('div.view-pick', h('span.label', _t('Kelner widzi:')), viewSw));

            if (S.floors.length > 1 && S.editor) {
                const gIn = h('input', { type: 'checkbox', checked: S.editor.showGhosts });
                gIn.addEventListener('change', () => { writeGhostPref(gIn.checked); S.editor.setGhosts(gIn.checked); });
                top.appendChild(h('label.switch.ghost-toggle', { title: _t('Blady obrys pozostałych pięter - pomaga dopasować ściany i schody') }, gIn, h('span.track'), h('span', _t('Inne piętra'))));
            }

            if (S.editor && current()) {
                top.appendChild(h('div.planner-actions',
                    S.undoBtn = h('button.icon-btn', { type: 'button', title: _t('Cofnij (Ctrl+Z)'), onclick: () => S.editor.undo() }, icon('rotate-left')),
                    S.redoBtn = h('button.icon-btn', { type: 'button', title: _t('Ponów (Ctrl+Y)'), onclick: () => S.editor.redo() }, icon('rotate-right')),
                    S.saveState = h('span.save-state'),
                    S.saveBtn = h('button.btn.btn-primary', { type: 'button', onclick: () => save() }, icon('floppy-disk'), _t('Zapisz plan'))
                ));
                renderTopState();
            }
        }

        function renderTopState() {
            if (!S.saveBtn || !S.editor) return;
            const dirty = S.editor.isDirty();
            S.saveBtn.disabled = !dirty;
            S.saveState.classList.toggle('is-dirty', dirty);
            S.saveState.textContent = '';
            S.saveState.append(icon(dirty ? 'circle-exclamation' : 'circle-check'), dirty ? _t(' Niezapisane zmiany') : _t(' Zapisano'));
            S.undoBtn.disabled = !S.editor.history.length;
            S.redoBtn.disabled = !S.editor.future.length;
            const tab = top.querySelector('.floor-tab.is-active');
            if (tab) {
                const dot = tab.querySelector('.ft-dirty');
                if (dirty && !dot) tab.insertBefore(h('span.ft-dirty'), tab.querySelector('.ft-more'));
                if (!dirty && dot) dot.remove();
                tab.firstChild.textContent = S.editor.floor.floor_name;
            }
        }

        async function setFloorView(v) {
            if (v === S.floorView) return;
            const ok = await confirm(v === 'plan' ? _t('Pokazać kelnerom plan sali?') : _t('Pokazać kelnerom siatkę stolików?'),
                _t('Zmieni się domyślny widok sali u wszystkich kelnerów (każdy może go potem przełączyć u siebie).'), { ok: _t('Zmień widok') });
            if (!ok) return;
            try {
                await act('update_setting.php', { key: 'floor_view', value: v }, { quiet: true });
                S.floorView = v;
                renderTop();
                toast(v === 'plan' ? _t('Kelnerzy zobaczą plan sali.') : _t('Kelnerzy zobaczą siatkę stolików.'), 'ok');
            } catch (e) { /* */ }
        }

        async function floorMenu(f) {
            const choice = await modal({
                title: f.floor_name,
                body: _t('{0} {1} na tym piętrze.', [f.tables.length, plural(f.tables.length, 'stolik', 'stoliki', 'stolików')]),
                actions: [
                    { label: _t('Usuń piętro'), kind: 'soft-danger', icon: 'trash-can', value: 'delete' },
                    { label: _t('Zmień nazwę'), kind: 'primary', icon: 'pen', value: 'rename' },
                ],
            });
            if (choice === 'rename') renameFloor(f);
            if (choice === 'delete') deleteFloor(f);
        }

        async function renameFloor(f) {
            if (f.floor_id !== S.floorId) {
                if (!(await switchFloor(f.floor_id))) return;
            }
            const name = await prompt(_t('Nazwa piętra'), { value: S.editor.floor.floor_name, maxLength: 50, label: _t('Nazwa'), hint: _t('Np. Parter, Piętro 1, Ogródek, Sala bankietowa.'), validate: (v) => check.label(v, _t('Nazwa piętra'), 1, 50) });
            if (!name) return;
            const before = S.editor.snapshot();
            S.editor.floor.floor_name = name;
            S.editor.commit(before);
            await save();
        }

        async function deleteFloor(f) {
            const ok = await confirm(_t('Usunąć „{0}”?', [f.floor_name]), _t('Piętro zostanie usunięte razem z {0} {1} i ich historią. Tego nie da się cofnąć.', [f.tables.length, plural(f.tables.length, 'stolikiem', 'stolikami', 'stolikami')]), { ok: _t('Usuń piętro'), kind: 'danger', icon: 'trash-can' });
            if (!ok) return;
            try {
                await act('delete_floor.php', { floor_id: f.floor_id });
                if (f.floor_id === S.floorId && S.editor) S.editor.savedSnap = S.editor.snapshot();
                await loadFloors();
                S.floorId ? openFloor(S.floorId) : renderEmpty();
            } catch (e) { /* */ }
        }

        async function addFloor() {
            if (!(await resolveDirty())) return;
            const name = bindLabel(h('input.input', { type: 'text', maxLength: 50, placeholder: _t('np. Piętro 1, Ogródek'), autofocus: true }), 50);
            const copyBox = h('input', { type: 'checkbox' });
            const cur = current();
            const canCopy = cur && S.editor && hasFloor(S.editor.layout);
            const res = await modal({
                title: _t('Nowe piętro lub sala'),
                body: h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
                    h('div.field', h('label', _t('Nazwa')), name),
                    canCopy ? h('label.switch', copyBox, h('span.track'), h('span', _t('Skopiuj kształt budynku z „{0}”', [cur.floor_name]))) : null,
                    canCopy ? h('p.hint', _t('Kolejne piętra mają zwykle podobny obrys — potem możesz go dowolnie zmienić.')) : null
                ),
                actions: [
                    { label: _t('Anuluj'), kind: 'ghost', value: null },
                    { label: _t('Dodaj'), kind: 'primary', icon: 'plus', handler: async () => {
                        if (!validate([[name, 'label', _t('Nazwa piętra'), 1, 50]])) return false;
                        const r = await act('add_floor.php', { floor_name: name.value.trim(), copy_from: canCopy && copyBox.checked ? cur.floor_id : 0 });
                        return r.floor_id;
                    } },
                ],
            });
            if (!res) return;
            await loadFloors(res);
            S.step = 1;
            openFloor(res);
        }

        /** Gdy są niezapisane zmiany: zapisz / odrzuć / anuluj. */
        async function resolveDirty() {
            if (!S.editor || !S.editor.isDirty()) return true;
            const choice = await modal({
                title: _t('Niezapisane zmiany'),
                body: _t('Plan „{0}” ma niezapisane zmiany.', [S.editor.floor.floor_name]),
                actions: [
                    { label: _t('Odrzuć zmiany'), kind: 'ghost', value: 'discard' },
                    { label: _t('Zapisz'), kind: 'primary', icon: 'floppy-disk', value: 'save' },
                ],
            });
            if (choice === 'save') return save();
            if (choice === 'discard') { S.editor.savedSnap = S.editor.snapshot(); return true; }
            return false;
        }

        async function switchFloor(id) {
            if (!(await resolveDirty())) return false;
            openFloor(id);
            return true;
        }

        /* ---------- kroki ---------- */

        function renderSteps() {
            steps.textContent = '';
            STEPS.forEach((s) => {
                const done = S.editor && (
                    (s.n === 1 && hasFloor(S.editor.layout)) ||
                    (s.n === 2 && S.editor.layout.items.length > 0) ||
                    (s.n === 3 && S.editor.tables.length > 0));
                steps.appendChild(h('button.step', {
                    type: 'button',
                    class: (S.step === s.n ? 'is-active ' : '') + (done && S.step !== s.n ? 'is-done' : ''),
                    onclick: () => setStep(s.n),
                },
                    h('span.step-n', done && S.step !== s.n ? icon('check') : String(s.n)),
                    h('span.step-t', h('b', s.title), h('span', s.sub))
                ));
            });
        }

        function setStep(n) {
            S.step = n;
            if (S.editor) S.editor.setStep(n);
            renderSides();
        }

        function renderHint() {
            let hnt = HINTS[S.step];
            if (S.step === 1) hnt = hnt[S.editor ? S.editor.tool : 'paint'] || hnt.paint;
            hint.innerHTML = '';
            hint.append(icon(hnt[0]));
            const span = h('span');
            span.innerHTML = hnt[1]; // treść statyczna z tego pliku
            hint.appendChild(span);
            hint.style.animation = 'none';
            void hint.offsetWidth;
            hint.style.animation = '';
        }

        function renderSides(light) {
            renderSteps();
            if (!light) { renderLeft(); renderHint(); }
            else if (S.step === 3) renderLeft();
            renderRight();
        }

        /* ---------- lewy panel ---------- */

        function renderLeft() {
            left.textContent = '';
            if (!S.editor) return;
            if (S.step === 1) leftShape();
            if (S.step === 2) leftItems();
            if (S.step === 3) leftTables();
        }

        function leftShape() {
            const ed = S.editor;
            const tools = h('div.tool-grid',
                toolBtn('pen-ruler', _t('Rysuj podłogę'), ed.tool === 'paint', () => { ed.setTool('paint'); renderLeft(); renderHint(); }),
                toolBtn('eraser', _t('Gumka'), ed.tool === 'erase', () => { ed.setTool('erase'); renderLeft(); renderHint(); }),
                toolBtn('hand', _t('Przesuń widok'), ed.tool === 'hand', () => { ed.setTool('hand'); renderLeft(); renderHint(); })
            );
            left.appendChild(h('div.side-sec', h('h4', icon('pen-ruler'), _t('Narzędzia')), tools));

            const shapeGrid = h('div.shape-grid');
            Object.entries(SHAPES).forEach(([k, d]) => {
                const b = h('button.shape-btn', { type: 'button', class: S.shape === k ? 'is-active' : '', title: k === 'rect' ? _t('Prostokąt') : _t('Kształt litery {0}', [k]), onclick: () => { S.shape = k; renderLeft(); } });
                const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                s.setAttribute('viewBox', '0 0 48 40');
                const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                p.setAttribute('d', d);
                s.appendChild(p);
                b.appendChild(s);
                shapeGrid.appendChild(b);
            });
            const wIn = h('input.input', { type: 'number', min: 2, max: 58, step: 0.5, value: S.dims.w, oninput: (e) => { S.dims.w = Number(e.target.value) || 0; } });
            const lIn = h('input.input', { type: 'number', min: 2, max: 58, step: 0.5, value: S.dims.l, oninput: (e) => { S.dims.l = Number(e.target.value) || 0; } });
            left.appendChild(h('div.side-sec',
                h('h4', icon('shapes'), _t('Gotowy kształt')),
                h('p', _t('Wybierz kształt i wpisz wymiary budynku. Potem możesz go poprawić pędzlem.')),
                shapeGrid,
                h('div.dims',
                    h('div.field', h('label', _t('Szerokość (m)')), wIn),
                    h('span.x', '×'),
                    h('div.field', h('label', _t('Długość (m)')), lIn)
                ),
                h('button.btn.btn-block', { type: 'button', onclick: applyShape }, icon('wand-magic-sparkles'), _t('Wstaw kształt'))
            ));

            const L = ed.layout;
            left.appendChild(h('div.side-sec',
                h('h4', icon('expand'), _t('Obszar rysowania')),
                h('p', _t('{0} × {1}. Powiększ, jeśli budynek się nie mieści.', [meters(L.cols), meters(L.rows)])),
                h('div.area-btns',
                    h('button.btn.btn-sm', { type: 'button', onclick: () => ed.resizeGrid(L.cols + 8, L.rows) }, icon('arrows-left-right'), _t('+4 m szerzej')),
                    h('button.btn.btn-sm', { type: 'button', onclick: () => ed.resizeGrid(L.cols, L.rows + 8) }, icon('arrows-up-down'), _t('+4 m dłużej')),
                    h('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: async () => {
                        const nc = Math.max(10, L.cols - 8), nr = Math.max(10, L.rows - 8);
                        const lost = L.cells.some((row, r) => (r >= nr && row.includes('1')) || row.slice(nc).includes('1'));
                        if (lost && !(await confirm(_t('Zmniejszyć obszar?'), _t('Część narysowanej podłogi wypadnie poza obszar i zostanie obcięta. Możesz to cofnąć (Ctrl+Z).'), { ok: _t('Zmniejsz') }))) return;
                        ed.resizeGrid(nc, nr);
                        renderLeft();
                    } }, icon('compress'), _t('Zmniejsz'))
                )
            ));

            if (hasFloor(L)) {
                left.appendChild(h('div.side-sec',
                    h('button.btn.btn-soft-danger.btn-block', { type: 'button', onclick: async () => {
                        if (await confirm(_t('Wyczyścić podłogę?'), _t('Obrys budynku zostanie usunięty. Elementy i stoliki zostaną na swoich miejscach. Możesz to cofnąć (Ctrl+Z).'), { ok: _t('Wyczyść'), kind: 'danger' })) { ed.clearFloor(); renderLeft(); }
                    } }, icon('broom'), _t('Wyczyść podłogę'))
                ));
            }
        }

        async function applyShape() {
            const { w, l } = S.dims;
            if (w < 2 || l < 2 || w > 58 || l > 58) { toast(_t('Podaj wymiary od 2 do 58 m.'), 'error'); return; }
            if (hasFloor(S.editor.layout)) {
                const ok = await confirm(_t('Zastąpić obecny kształt?'), _t('Narysowana podłoga zostanie zastąpiona nowym kształtem. Możesz to cofnąć (Ctrl+Z).'), { ok: _t('Zastąp') });
                if (!ok) return;
            }
            S.editor.applyShape(S.shape, w, l);
            renderLeft();
        }

        function toolBtn(ic, label, active, onclick, sub) {
            return h('button.tool-btn', { type: 'button', class: active ? 'is-active' : '', onclick }, icon(ic), h('span', label), sub ? h('small', sub) : null);
        }

        function leftItems() {
            const grid = h('div.tool-grid');
            Object.entries(ITEM_TYPES).forEach(([type, def]) => {
                const btn = h('button.tool-btn', { type: 'button', title: def.hint },
                    def.icon ? icon(def.icon) : h('span.mini', h('span.mt', { style: { width: type === 'pillar' ? '12px' : '30px', height: type === 'pillar' ? '12px' : '6px', background: type === 'window' ? 'var(--info-soft)' : 'var(--text-2)', borderColor: type === 'window' ? 'var(--info)' : 'var(--text-2)' } })),
                    h('span', def.label));
                makeDraggable(btn, (at) => S.editor.addItem(type, at));
                grid.appendChild(btn);
            });
            left.appendChild(h('div.side-sec',
                h('h4', icon('shapes'), _t('Elementy')),
                h('p', _t('Kliknij, aby dodać na środek widoku, albo przeciągnij w konkretne miejsce.')),
                grid
            ));
        }

        function leftTables() {
            const grid = h('div.tool-grid');
            TABLE_PRESETS.forEach((p) => {
                const ratio = p.w / p.h;
                const btn = h('button.tool-btn', { type: 'button' },
                    h('span.mini', h('span.mt', { class: p.shape === 'round' ? 'round' : '', style: { width: (ratio >= 1 ? 26 : 18) + 'px', height: (ratio >= 1 ? 26 / ratio : 18 / ratio) + 'px' } })),
                    h('span', p.label), h('small', p.sub));
                makeDraggable(btn, (at) => S.editor.addTable(p, at));
                grid.appendChild(btn);
            });
            left.appendChild(h('div.side-sec', h('h4', icon('chair'), _t('Dodaj stolik')), grid));

            const ed = S.editor;
            const seats = ed.tables.reduce((a, t) => a + (t.chairs | 0), 0);
            const list = h('div.table-list');
            [...ed.tables].sort((a, b) => String(a.table_number).localeCompare(String(b.table_number), 'pl', { numeric: true })).forEach((t) => {
                const active = ed.sel && ed.sel.kind === 'table' && ed.sel.id === t.key;
                list.appendChild(h('button.table-row', {
                    type: 'button', class: active ? 'is-active' : '',
                    onclick: () => ed.select({ kind: 'table', id: t.key }),
                }, h('span.tr-num', String(t.table_number)), h('span', { 'data-shape': t.shape }, t.shape === 'round' ? _t('okrągły') : t.shape === 'rect' ? _t('prostokątny') : _t('kwadratowy')), h('span.tr-seats', _t('{0} os.', [t.chairs]))));
            });
            left.appendChild(h('div.side-sec',
                h('h4', icon('list'), _t('Stoliki na tym piętrze')),
                h('p', ed.tables.length + ' ' + plural(ed.tables.length, 'stolik', 'stoliki', 'stolików') + ' · ' + seats + ' ' + plural(seats, 'miejsce', 'miejsca', 'miejsc')),
                ed.tables.length ? list : null
            ));
        }

        /** Klik = dodaj na środek; przeciągnięcie = upuść w miejscu kursora. */
        function makeDraggable(btn, add) {
            btn.addEventListener('pointerdown', (e) => {
                if (e.button !== 0) return;
                const sx = e.clientX, sy = e.clientY;
                let ghost = null;
                const move = (ev) => {
                    if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) {
                        ghost = btn.cloneNode(true);
                        ghost.classList.add('drag-ghost');
                        ghost.style.width = btn.offsetWidth + 'px';
                        document.body.appendChild(ghost);
                    }
                    if (ghost) {
                        ghost.style.left = ev.clientX + 'px';
                        ghost.style.top = ev.clientY + 'px';
                        const over = S.editor.vp.el.getBoundingClientRect();
                        const inside = ev.clientX >= over.left && ev.clientX <= over.right && ev.clientY >= over.top && ev.clientY <= over.bottom;
                        ghost.classList.toggle('is-over', inside);
                    }
                };
                const up = (ev) => {
                    window.removeEventListener('pointermove', move);
                    window.removeEventListener('pointerup', up);
                    if (ghost) {
                        ghost.remove();
                        const over = S.editor.vp.el.getBoundingClientRect();
                        if (ev.clientX >= over.left && ev.clientX <= over.right && ev.clientY >= over.top && ev.clientY <= over.bottom) {
                            add(S.editor.vp.toCell(ev.clientX, ev.clientY));
                        }
                    } else {
                        add(null);
                    }
                };
                window.addEventListener('pointermove', move);
                window.addEventListener('pointerup', up);
            });
        }

        /* ---------- prawy panel ---------- */

        function renderRight() {
            right.textContent = '';
            const ed = S.editor;
            if (!ed) return;
            const o = ed.getSel();
            if (!o) { rightIdle(); return; }
            if (ed.sel.kind === 'table') rightTable(o);
            else rightItem(o);
        }

        function stepper(value, { onChange, step = 1, min = 1, max = 99, format = (v) => String(v) }) {
            const val = h('span.val', format(value));
            return h('div.stepper',
                h('button', { type: 'button', 'aria-label': _t('Mniej'), onclick: () => { const v = Math.max(min, +(value - step).toFixed(2)); if (v !== value) onChange(v); } }, icon('minus')),
                val,
                h('button', { type: 'button', 'aria-label': _t('Więcej'), onclick: () => { const v = Math.min(max, +(value + step).toFixed(2)); if (v !== value) onChange(v); } }, icon('plus'))
            );
        }

        function rightTable(t) {
            const ed = S.editor;
            const numIn = h('input.input', { type: 'text', value: t.table_number, maxLength: 10 });
            numIn.addEventListener('input', () => { const v = numIn.value.replace(/[^\p{L}\d\-\/]/gu, ''); if (v !== numIn.value) numIn.value = v; });
            const commitNum = () => {
                const v = numIn.value.trim();
                if (v === t.table_number) return;
                const err = check.table(v);
                if (err) { invalid(numIn, err); numIn.value = t.table_number; return; }
                if (ed.tables.some((x) => x !== t && String(x.table_number).toLowerCase() === v.toLowerCase())) {
                    toast(_t('Stolik {0} już jest na tym piętrze.', [v]), 'error');
                    numIn.value = t.table_number;
                    return;
                }
                ed.updateSel({ table_number: v });
            };
            numIn.addEventListener('change', commitNum);
            numIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') numIn.blur(); });

            const shapeSw = h('div.segmented.seg-full',
                ['square', 'round', 'rect'].map((sh) => h('button', {
                    type: 'button', class: t.shape === sh ? 'is-active' : '',
                    onclick: () => {
                        const patch = { shape: sh };
                        if (sh === 'square' || sh === 'round') { const s = Math.max(t.w, t.h); patch.w = s; patch.h = s; }
                        if (sh === 'rect' && t.w === t.h) { patch.w = t.w + 1; }
                        if (sh === 'rect' && (t.rot || 0) % 90) { patch.rot = (t.rot || 0) - ((t.rot || 0) % 90); }
                        ed.updateSel(patch);
                    },
                }, sh === 'square' ? _t('Kwadrat') : sh === 'round' ? _t('Okrągły') : _t('Prostokąt')))
            );

            right.append(
                h('div.side-sec',
                    h('div.insp-head', h('span.insp-icon', icon('chair')), h('div', h('h3', _t('Stolik {0}', [t.table_number])), h('p', t.table_id ? _t('Zapisany w systemie') : _t('Nowy — zapisz plan'))))
                ),
                h('div.side-sec',
                    h('div.field', h('label', _t('Numer stolika')), numIn, h('span.hint', _t('Ten numer zobaczy kelner i kuchnia.'))),
                    h('div.field', h('label', _t('Liczba miejsc')), stepper(t.chairs, { min: 1, max: 24, onChange: (v) => ed.updateSel({ chairs: v }) })),
                    h('div.field', h('label', _t('Kształt')), shapeSw)
                ),
                h('div.side-sec',
                    h('div.field', h('label', _t('Szerokość')), stepper(t.w, { step: 0.5, min: 1, max: 20, format: meters, onChange: (v) => ed.updateSel(t.shape === 'rect' ? { w: v } : { w: v, h: v }) })),
                    t.shape === 'rect' ? h('div.field', h('label', _t('Długość')), stepper(t.h, { step: 0.5, min: 1, max: 20, format: meters, onChange: (v) => ed.updateSel({ h: v }) })) : null
                ),
                inspActions()
            );
        }

        function rightItem(it) {
            const ed = S.editor;
            const def = ITEM_TYPES[it.type];
            const labelIn = bindLabel(h('input.input', { type: 'text', value: it.label, maxLength: 40, placeholder: def.label }), 40);
            labelIn.addEventListener('change', () => ed.updateSel({ label: labelIn.value.trim() }));
            labelIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') labelIn.blur(); });
            const showLabel = def.style !== 'wall' && def.style !== 'window';

            right.append(
                h('div.side-sec', h('div.insp-head', h('span.insp-icon', icon(def.icon || 'square')), h('div', h('h3', it.label || def.label), h('p', def.hint)))),
                h('div.side-sec',
                    showLabel ? h('div.field', h('label', _t('Podpis na planie')), labelIn) : null,
                    h('div.field', h('label', _t('Szerokość')), stepper(it.w, { step: 0.5, min: 0.5, max: ed.layout.cols, format: meters, onChange: (v) => ed.updateSel({ w: v }) })),
                    h('div.field', h('label', _t('Długość')), stepper(it.h, { step: 0.5, min: 0.5, max: ed.layout.rows, format: meters, onChange: (v) => ed.updateSel({ h: v }) }))
                ),
                inspActions()
            );
        }

        function inspActions() {
            const ed = S.editor;
            return h('div.side-sec',
                h('div.insp-actions',
                    h('button.btn', { type: 'button', onclick: () => ed.rotateSel(), title: _t('Skrót: R') }, icon('rotate'), (() => {
                        const o = ed.getSel();
                        return ed.sel && ed.sel.kind === 'table' && o && o.shape !== 'rect' ? _t('Obróć 45°') : _t('Obróć 90°');
                    })()),
                    h('button.btn', { type: 'button', onclick: () => ed.duplicateSel(), title: _t('Skrót: Ctrl+D') }, icon('clone'), _t('Duplikuj'))
                ),
                h('div.nudge-wrap',
                    h('span.nudge-label', _t('Przesuń dokładnie')),
                    nudgePad(ed)
                ),
                h('div.insp-actions',
                    h('button.btn', { type: 'button', onclick: () => ed.select(null) }, icon('check'), _t('Gotowe')),
                    h('button.btn.btn-soft-danger', { type: 'button', onclick: () => ed.deleteSel(), title: _t('Skrót: Delete') }, icon('trash-can'), _t('Usuń'))
                ),
                TOUCH ? null : h('p.hint.center', _t('Strzałki na klawiaturze przesuwają o 25 cm, z Shift o 1 m.'))
            );
        }

        /** Strzałki na ekranie - precyzyjne przesuwanie bez klawiatury (tablet). */
        function nudgePad(ed) {
            const b = (ic, dx, dy, label) => h('button.nudge-btn', {
                type: 'button', 'aria-label': label, title: _t('{0} o 25 cm', [label]),
                onclick: () => ed.nudgeSel(dx, dy),
            }, icon(ic));
            return h('div.nudge',
                h('span'), b('arrow-up', 0, -0.5, _t('W górę')), h('span'),
                b('arrow-left', -0.5, 0, _t('W lewo')), h('span.nudge-mid', _t('25 cm')), b('arrow-right', 0.5, 0, _t('W prawo')),
                h('span'), b('arrow-down', 0, 0.5, _t('W dół')), h('span')
            );
        }

        function rightIdle() {
            const ed = S.editor;
            const L = ed.layout;
            let area = 0;
            L.cells.forEach((r) => { for (const c of r) if (c === '1') area++; });
            const m2 = area * METERS_PER_CELL * METERS_PER_CELL;
            const seats = ed.tables.reduce((a, t) => a + (t.chairs | 0), 0);

            const tips = {
                1: [
                    ['pen-ruler', _t('Przeciągnij myszką (lub palcem) po kratkach — powstanie prostokąt podłogi.')],
                    ['clone', _t('Budynek w kształcie L lub nieregularny? Narysuj kilka prostokątów obok siebie — połączą się.')],
                    ['eraser', _t('Gumką wytniesz np. podwórko albo klatkę schodową.')],
                    TOUCH
                        ? ['hand', _t('Widok przesuniesz <b>dwoma palcami</b> albo narzędziem <b>Przesuń widok</b>. Rozsuń palce, aby przybliżyć.')]
                        : ['keyboard', _t('Przytrzymaj <span class="kbd">Spacja</span> i przeciągnij, aby przesunąć widok.')],
                ],
                2: [
                    ['door-open', _t('Wejście i okna postaw na linii ściany.')],
                    ['bell-concierge', _t('<b>Wydawka</b> to miejsce, gdzie kuchnia oddaje gotowe dania kelnerom.')],
                    ['up-right-and-down-left-from-center', _t('Złap kółko w rogu zaznaczonego elementu, aby zmienić rozmiar.')],
                ],
                3: [
                    ['hand-pointer', TOUCH ? _t('Przeciągnij stolik palcem w wybrane miejsce. Dotknij go, aby zmienić numer i liczbę miejsc.') : _t('Przeciągnij stolik w wybrane miejsce. Kliknij, aby zmienić numer i liczbę miejsc.')],
                    TOUCH
                        ? ['clone', _t('Ten sam typ stolika wiele razy? Zaznacz go i dotknij <b>Duplikuj</b>.')]
                        : ['clone', _t('Ten sam typ stolika wiele razy? Zaznacz i naciśnij <span class="kbd">Ctrl</span>+<span class="kbd">D</span>.')],
                    ['floppy-disk', _t('Na koniec kliknij <b>Zapisz plan</b> — kelnerzy od razu zobaczą zmiany.')],
                ],
            }[S.step];

            const tipBox = h('div.tips');
            tips.forEach(([ic, html]) => {
                const t = h('div.tip', icon(ic));
                const span = h('span');
                span.innerHTML = html; // statyczny tekst z tego pliku
                t.appendChild(span);
                tipBox.appendChild(t);
            });

            right.append(
                h('div.side-sec', h('h4', icon('lightbulb'), _t('Wskazówki')), tipBox),
                h('div.side-sec.summary',
                    h('h4', icon('ruler-combined'), _t('Podsumowanie')),
                    h('div.sum-grid',
                        h('div', h('span', _t('Powierzchnia')), h('b', m2 ? String(m2).replace('.', ',') + ' m²' : '—')),
                        h('div', h('span', _t('Elementy')), h('b', String(L.items.length))),
                        h('div', h('span', _t('Stoliki')), h('b', String(ed.tables.length))),
                        h('div', h('span', _t('Miejsca')), h('b', String(seats)))
                    )
                )
            );
        }

        /* ---------- zapis ---------- */

        async function save(force = false) {
            const ed = S.editor;
            if (!ed) return false;
            const p = ed.payload();
            // Usuwane zapisane stoliki - wyraźne potwierdzenie.
            const f0 = current();
            if (!force && f0) {
                const keep = new Set(p.tables.map((t) => t.table_id).filter(Boolean));
                const removed = f0.tables.filter((t) => !keep.has(t.table_id));
                if (removed.length) {
                    const ok = await confirm(_t('Usunąć {0} {1}?', [removed.length, plural(removed.length, 'stolik', 'stoliki', 'stolików')]),
                        _t('Zapis usunie z systemu: {0} (razem z ich historią rachunków). Tego nie da się cofnąć.', [removed.map((t) => _t('stolik {0}', [t.table_number])).join(', ')]),
                        { ok: _t('Zapisz i usuń'), kind: 'danger', icon: 'trash-can' });
                    if (!ok) return false;
                }
            }
            if (S.saveBtn) S.saveBtn.disabled = true;
            try {
                const res = await api.post('save_floor_plan.php', {
                    floor_id: p.floor_id, floor_name: p.floor_name, base_rev: p.base_rev,
                    layout: JSON.stringify(p.layout), tables: JSON.stringify(p.tables), force: force ? '1' : '0',
                });
                ed.markSaved(res.id_map, res.layout_rev);
                // zaktualizuj lokalne dane piętra
                const f = current();
                if (f) {
                    f.floor_name = ed.floor.floor_name;
                    f.layout = JSON.parse(JSON.stringify(ed.layout));
                    f.layout_rev = res.layout_rev;
                    f.tables = ed.tables.map((t) => ({ table_id: t.table_id, table_number: t.table_number, chairs: t.chairs, shape: t.shape, x: t.x, y: t.y, w: t.w, h: t.h, rot: t.rot || 0 }));
                }
                S.remoteChanged = false;
                renderBanner();
                renderTop();
                toast(_t('Plan zapisany. Kelnerzy widzą zmiany.'), 'ok');
                Live.poke(true);
                return true;
            } catch (e) {
                if (e.status === 409 && e.payload && e.payload.conflict) {
                    const choice = await modal({
                        title: _t('Ktoś inny zmienił ten plan'),
                        body: _t('W międzyczasie plan „{0}” został zapisany z innego komputera.', [ed.floor.floor_name]),
                        actions: [
                            { label: _t('Wczytaj ich wersję'), kind: 'ghost', value: 'reload' },
                            { label: _t('Nadpisz moją wersją'), kind: 'danger', value: 'force' },
                        ],
                    });
                    if (choice === 'force') return save(true);
                    if (choice === 'reload') { ed.savedSnap = ed.snapshot(); await loadFloors(); openFloor(S.floorId); }
                    return false;
                }
                toast(e.message, 'error');
                renderTopState();
                return false;
            }
        }

        function renderBanner() {
            banner.textContent = '';
            banner.className = '';
            if (!S.remoteChanged) return;
            banner.className = 'planner-banner planner-banner-float';
            banner.append(icon('triangle-exclamation'), h('span', _t('Ktoś zmienił ten plan na innym urządzeniu. Twoje zmiany nie są jeszcze zapisane.')), h('span.spacer'),
                h('button.btn.btn-sm', { type: 'button', onclick: async () => { S.editor.savedSnap = S.editor.snapshot(); await loadFloors(); openFloor(S.floorId); } }, _t('Wczytaj ich wersję')));
        }

        function renderEmpty() {
            destroyEditor();
            renderTop();
            steps.textContent = '';
            body.textContent = '';
            body.appendChild(h('div.empty.planner-empty',
                h('div.empty-icon', icon('map')),
                h('h3', _t('Zacznij od dodania sali')),
                h('p', _t('Utwórz pierwsze piętro (np. „Parter”), narysuj jego kształt i ustaw stoliki. Zajmie to kilka minut.')),
                h('button.btn.btn-primary.btn-lg', { type: 'button', onclick: addFloor }, icon('plus'), _t('Dodaj pierwszą salę'))
            ));
        }

        function destroyEditor() {
            if (S.editor) { S.editor.destroy(); S.editor = null; }
        }

        /* ---------- live ---------- */

        async function onRemoteLayout() {
            const prev = current();
            const prevRev = prev ? prev.layout_rev : null;
            await loadFloors();
            const f = current();
            if (!f) { renderEmpty(); return; }
            if (!S.editor) { openFloor(f.floor_id); return; }
            if (f.floor_id !== S.editor.floor.floor_id) { openFloor(f.floor_id); return; }
            if (f.layout_rev !== S.editor.floor.layout_rev && f.layout_rev !== prevRev) {
                if (S.editor.isDirty()) { S.remoteChanged = true; renderBanner(); }
                else { openFloor(f.floor_id); toast(_t('Plan został zaktualizowany na innym urządzeniu.'), 'info'); }
            } else {
                renderTop();
            }
        }

        const beforeUnload = (e) => {
            if (S.editor && S.editor.isDirty()) { e.preventDefault(); e.returnValue = ''; }
        };
        window.addEventListener('beforeunload', beforeUnload);

        /* ---------- start ---------- */

        (async () => {
            try {
                await loadFloors();
                if (!S.floorId) renderEmpty();
                else openFloor(S.floorId);
            } catch (e) {
                root.textContent = e.message;
            }
        })();

        return {
            isDirty: () => !!(S.editor && S.editor.isDirty()),
            resolveDirty,
            onRemoteLayout: () => onRemoteLayout().catch(() => null),
            destroy() { window.removeEventListener('beforeunload', beforeUnload); destroyEditor(); host.textContent = ''; },
            refit() { if (S.editor) requestAnimationFrame(() => S.editor.fitContent(false)); },
        };
    }

    window.PlannerUI = { mount };
})();
