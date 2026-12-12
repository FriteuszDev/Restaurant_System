/* ==========================================================================
   Rezerwacje: oś czasu, wyszukiwarka wolnych stolików, formularze
   ========================================================================== */
(function () {
    'use strict';

    const { h, icon, $, plural, normalize, api, act, toast, modal, confirm, serverNow, parseDate, validate, invalid, bindPhone, bindName, bindLabel } = window.UI;

    const HOUR_W = 92;          // px na godzinę na osi czasu
    const DURATIONS = [60, 90, 120, 150, 180, 240];

    const R = {
        ctx: null,
        date: null,
        list: [],
        query: '',
        finder: { guests: 2, time: null, dur: 120, results: null },
        focusTable: null,
        visible: false,
        loading: null,
    };

    /* ---------------------------------------------------------------- */
    /*  Daty                                                              */
    /* ---------------------------------------------------------------- */

    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const timeStr = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
    const today = () => dateStr(new Date(serverNow()));
    const toDate = (date, time) => new Date(date + 'T' + time + ':00');
    const sqlDT = (d) => dateStr(d) + ' ' + timeStr(d) + ':00';
    const hm = (s) => String(s).slice(11, 16);
    const addMin = (d, m) => new Date(d.getTime() + m * 60000);

    function nextSlot(stepMin = 30) {
        const d = new Date(serverNow());
        d.setSeconds(0, 0);
        const m = d.getMinutes();
        d.setMinutes(m + (stepMin - (m % stepMin)) % stepMin || stepMin);
        return d;
    }

    function durLabel(min) {
        const hrs = Math.floor(min / 60), m = min % 60;
        return (hrs ? hrs + ' h' : '') + (m ? _t(' {0} min', [m]) : '');
    }

    function prettyDate(date) {
        const d = toDate(date, '12:00');
        const t = today();
        const rel = date === t ? _t('Dziś') : date === dateStr(addMin(toDate(t, '12:00'), 1440)) ? _t('Jutro') : '';
        const txt = d.toLocaleDateString(I18N.locale, { weekday: 'long', day: 'numeric', month: 'long' });
        return rel ? rel + ', ' + txt : txt.charAt(0).toUpperCase() + txt.slice(1);
    }

    /* ---------------------------------------------------------------- */
    /*  Dane                                                              */
    /* ---------------------------------------------------------------- */

    async function load(date) {
        const res = await api.get('get_reservations.php', { date: date || R.date });
        if (!date || date === R.date) R.list = res.reservations || [];
        return res.reservations || [];
    }

    function active(list) {
        return list.filter((r) => r.status === 'booked' || r.status === 'seated');
    }

    /** Czy stolik jest wolny w przedziale [start, end). */
    function isFree(tableId, start, end, list, ignoreId) {
        const s = start.getTime(), e = end.getTime();
        const clash = active(list).find((r) => r.table_id === tableId && r.reservation_id !== ignoreId
            && parseDate(r.starts_at).getTime() < e && parseDate(r.ends_at).getTime() > s);
        if (clash) return { free: false, reason: _t('rez. {0}–{1}', [hm(clash.starts_at), hm(clash.ends_at)]), clash };
        // Stolik zajęty teraz, a rezerwacja ma się zacząć za chwilę
        if (s <= serverNow() + 15 * 60000 && e > serverNow() && R.ctx.isBusyNow(tableId)) {
            return { free: false, reason: _t('teraz zajęty') };
        }
        return { free: true };
    }

    /** Wolne stoliki posortowane: najpierw idealne, potem najmniejsza nadwyżka miejsc. */
    function findTables(start, end, guests, list) {
        return R.ctx.tables()
            .filter((t) => t.chairs >= guests)
            .map((t) => Object.assign({ fit: t.chairs - guests }, t, isFree(t.table_id, start, end, list)))
            .filter((t) => t.free)
            .sort((a, b) => a.fit - b.fit || String(a.table_number).localeCompare(String(b.table_number), 'pl', { numeric: true }));
    }

    /* ---------------------------------------------------------------- */
    /*  Ekran                                                             */
    /* ---------------------------------------------------------------- */

    function init(ctx) {
        R.ctx = ctx;
        R.date = today();
        R.finder.time = timeStr(nextSlot());
        const dateIn = $('#res-date');
        dateIn.value = R.date;
        dateIn.addEventListener('change', () => { if (dateIn.value) setDate(dateIn.value); });
        $('#res-prev').addEventListener('click', () => setDate(dateStr(addMin(toDate(R.date, '12:00'), -1440))));
        $('#res-next').addEventListener('click', () => setDate(dateStr(addMin(toDate(R.date, '12:00'), 1440))));
        $('#res-today').addEventListener('click', () => setDate(today()));
        $('#res-new').addEventListener('click', () => openForm({}));
        $('#res-search').addEventListener('input', (e) => { R.query = e.target.value; renderList(); });
        renderFinder();
    }

    async function setDate(date) {
        R.date = date;
        $('#res-date').value = date;
        R.finder.results = null;
        await refresh();
    }

    async function show(opts = {}) {
        R.visible = true;
        R.focusTable = opts.tableId || null;
        if (opts.date) R.date = opts.date;
        $('#res-date').value = R.date;
        renderFinder();
        await refresh();
        if (R.focusTable) {
            const row = document.querySelector(`.tl-row[data-table="${R.focusTable}"]`);
            if (row) { scrollTimelineTo(row, true); row.classList.add('is-focus'); setTimeout(() => row.classList.remove('is-focus'), 2400); }
        }
    }

    function hide() { R.visible = false; }

    async function refresh() {
        if (!R.visible) return;
        try {
            await load();
        } catch (e) { toast(e.message, 'error'); return; }
        if (R.finder.results) runFinder(false);
        renderTimeline();
        renderList();
        renderFinderResults();
    }

    /* ---------- Wyszukiwarka ---------- */

    function renderFinder() {
        const box = $('#res-finder');
        if (!box) return;
        box.textContent = '';
        const f = R.finder;
        const guestsVal = h('span.num', String(f.guests));
        const time = h('input.input', { type: 'time', value: f.time, step: 900 });
        time.addEventListener('change', () => { f.time = time.value; });
        const dur = h('select.select', DURATIONS.map((m) => h('option', { value: String(m), selected: m === f.dur }, durLabel(m))));
        dur.addEventListener('change', () => { f.dur = Number(dur.value); });

        box.append(
            h('div.side-sec',
                h('h4', icon('magnifying-glass'), _t('Znajdź wolny stolik')),
                h('p', _t('Na dzień: '), h('b#finder-day', prettyDate(R.date))),
                h('div.field', h('label', _t('Liczba osób')),
                    h('div.qty.qty-lg.qty-full',
                        h('button', { type: 'button', onclick: () => { f.guests = Math.max(1, f.guests - 1); guestsVal.textContent = f.guests; } }, icon('minus')),
                        guestsVal,
                        h('button', { type: 'button', onclick: () => { f.guests = Math.min(40, f.guests + 1); guestsVal.textContent = f.guests; } }, icon('plus')))),
                h('div.finder-row',
                    h('div.field', h('label', _t('Godzina')), time),
                    h('div.field', h('label', _t('Na ile')), dur)),
                h('button.btn.btn-primary.btn-block', { type: 'button', onclick: () => { f.time = time.value || f.time; runFinder(true); } }, icon('magnifying-glass'), _t('Szukaj'))
            ),
            h('div.side-sec.finder-results#finder-results')
        );
        renderFinderResults();
    }

    function runFinder(scroll) {
        const f = R.finder;
        if (!f.time) return;
        const start = toDate(R.date, f.time), end = addMin(start, f.dur);
        if (end.getTime() <= serverNow()) {
            f.results = { error: _t('Ta godzina już minęła.') };
            renderFinderResults();
            return;
        }
        const tables = findTables(start, end, f.guests, R.list);
        let alternatives = [];
        if (!tables.length) {
            for (const delta of [-30, 30, -60, 60, -90, 90, 120]) {
                const s2 = addMin(start, delta);
                if (s2.getTime() < serverNow() || dateStr(s2) !== R.date) continue;
                if (findTables(s2, addMin(s2, f.dur), f.guests, R.list).length) alternatives.push(timeStr(s2));
                if (alternatives.length >= 4) break;
            }
            alternatives.sort();
        }
        f.results = { start, end, guests: f.guests, tables, alternatives };
        renderFinderResults();
        renderTimeline();
        if (scroll) scrollTimelineTo(document.querySelector('.tl-ghost'));
    }

    function renderFinderResults() {
        const box = document.getElementById('finder-results');
        if (!box) return;
        const day = document.getElementById('finder-day');
        if (day) day.textContent = prettyDate(R.date);
        box.textContent = '';
        const res = R.finder.results;
        if (!res) {
            box.appendChild(h('p.faint', _t('Podaj liczbę osób i godzinę — pokażę wolne stoliki. Jeśli nie ma idealnego, zaproponuję większy.')));
            return;
        }
        if (res.error) { box.appendChild(h('p.tk-warn', res.error)); return; }

        box.appendChild(h('h4', icon('list-check'), res.tables.length
            ? res.tables.length + ' ' + plural(res.tables.length, 'wolny stolik', 'wolne stoliki', 'wolnych stolików')
            : _t('Brak wolnych stolików')));
        box.appendChild(h('p', timeStr(res.start) + '–' + timeStr(res.end) + ' · ' + res.guests + ' ' + plural(res.guests, 'osoba', 'osoby', 'osób')));

        if (!res.tables.length) {
            if (res.alternatives.length) {
                box.appendChild(h('p', _t('Wolne będą o:')));
                box.appendChild(h('div.chip-row', res.alternatives.map((t) => h('button.chip', { type: 'button', onclick: () => { R.finder.time = t; renderFinder(); runFinder(true); } }, t))));
            } else {
                box.appendChild(h('p.faint', _t('W tym dniu nie ma stolika dla tylu osób o zbliżonej porze. Spróbuj innego dnia albo połącz stoliki ręcznie.')));
            }
            return;
        }

        const list = h('div.finder-list');
        res.tables.forEach((t, i) => {
            const tag = t.fit === 0 ? h('span.badge.badge-ok', _t('Idealny')) : h('span.badge.badge-warn', _t('Większy · {0} miejsc', [t.chairs]));
            list.appendChild(h('button.finder-item', {
                type: 'button', class: i === 0 ? 'is-best' : '',
                onclick: () => openForm({ table_id: t.table_id, date: R.date, time: timeStr(res.start), dur: R.finder.dur, guests: res.guests }),
            },
                h('span.pt-num', t.table_number),
                h('span.fi-text', h('b', t.floor_name), h('span.faint', t.chairs + ' ' + plural(t.chairs, 'miejsce', 'miejsca', 'miejsc'))),
                tag,
                icon('chevron-right')
            ));
        });
        box.appendChild(list);
    }

    /* ---------- Oś czasu ---------- */

    function renderTimeline() {
        const box = $('#timeline');
        if (!box) return;
        box.textContent = '';
        const tables = R.ctx.tables();
        if (!tables.length) {
            box.appendChild(h('div.empty', h('div.empty-icon', icon('chair')), h('h3', _t('Brak stolików')), h('p', _t('Dodaj stoliki w Konfiguracji → Sala i stoliki.'))));
            return;
        }

        const dayStart = toDate(R.date, '00:00');
        let fromH = 10, toH = 24;
        R.list.forEach((r) => {
            const s = (parseDate(r.starts_at) - dayStart) / 3600000;
            const e = (parseDate(r.ends_at) - dayStart) / 3600000;
            fromH = Math.min(fromH, Math.max(0, Math.floor(s)));
            toH = Math.max(toH, Math.min(24, Math.ceil(e)));
        });
        if (R.finder.results && R.finder.results.start) {
            fromH = Math.min(fromH, Math.max(0, R.finder.results.start.getHours()));
        }
        const hours = toH - fromH;
        const width = hours * HOUR_W;
        const xOf = (d) => ((d - dayStart) / 3600000 - fromH) * HOUR_W;

        const grid = h('div.tl-grid', { style: { '--hour-w': HOUR_W + 'px', '--tl-w': width + 'px' } });

        const head = h('div.tl-row.tl-head', h('div.tl-label', prettyDate(R.date)));
        const scale = h('div.tl-track.tl-scale');
        for (let i = 0; i < hours; i++) scale.appendChild(h('span.tl-hour', { style: { left: i * HOUR_W + 'px' } }, pad(fromH + i) + ':00'));
        head.appendChild(scale);
        grid.appendChild(head);

        const ghost = R.finder.results && R.finder.results.tables ? R.finder.results : null;
        const ghostIds = ghost ? new Set(ghost.tables.map((t) => t.table_id)) : null;

        let lastFloor = null;
        tables.forEach((t) => {
            if (t.floor_id !== lastFloor) {
                lastFloor = t.floor_id;
                grid.appendChild(h('div.tl-floor', h('span', t.floor_name)));
            }
            const track = h('div.tl-track', {
                onclick: (e) => {
                    if (e.target !== track) return;
                    const rect = track.getBoundingClientRect();
                    const min = Math.round((((e.clientX - rect.left) / HOUR_W) + fromH) * 4) * 15;
                    const d = addMin(dayStart, min);
                    openForm({ table_id: t.table_id, date: R.date, time: timeStr(d), guests: Math.min(t.chairs, 2) });
                },
            });
            R.list.filter((r) => r.table_id === t.table_id).forEach((r) => {
                const s = parseDate(r.starts_at), e = parseDate(r.ends_at);
                const left = Math.max(0, xOf(s)), right = Math.min(width, xOf(e));
                if (right <= 0 || left >= width) return;
                track.appendChild(h('button.tl-block', {
                    type: 'button',
                    class: 'is-' + r.status,
                    style: { left: left + 'px', width: Math.max(26, right - left - 2) + 'px' },
                    title: _t('{0}–{1} · {2} {3} · {4} os. · {5}', [hm(r.starts_at), hm(r.ends_at), r.guest_first, r.guest_last, r.guests, r.phone]),
                    onclick: () => openDetails(r),
                },
                    h('b', hm(r.starts_at)),
                    h('span', _t(' {0} · {1} os.', [r.guest_last, r.guests]))
                ));
            });
            if (ghost && ghostIds.has(t.table_id)) {
                const left = xOf(ghost.start), right = xOf(ghost.end);
                track.appendChild(h('button.tl-ghost', {
                    type: 'button',
                    style: { left: left + 'px', width: (right - left - 2) + 'px' },
                    onclick: () => openForm({ table_id: t.table_id, date: R.date, time: timeStr(ghost.start), dur: R.finder.dur, guests: ghost.guests }),
                }, icon('plus'), _t(' Zarezerwuj')));
            }
            grid.appendChild(h('div.tl-row', { dataset: { table: String(t.table_id) } },
                h('div.tl-label', h('span.pt-num', t.table_number), h('span.faint', _t('{0} os.', [t.chairs]))),
                track
            ));
        });

        if (R.date === today()) {
            const x = xOf(new Date(serverNow()));
            if (x > 0 && x < width) grid.appendChild(h('div.tl-now', { style: { left: 'calc(var(--tl-label) + ' + x + 'px)' } }));
        }

        const scroll = h('div.tl-scroll', grid);
        box.appendChild(scroll);
        // przewiń do bieżącej godziny
        requestAnimationFrame(() => {
            if (R.date === today()) scroll.scrollLeft = Math.max(0, xOf(new Date(serverNow())) - 2 * HOUR_W);
        });
    }

    /** Przewija tylko oś czasu (nie całą stronę) do elementu. */
    function scrollTimelineTo(el, verticalOnly) {
        const sc = document.querySelector('.tl-scroll');
        if (!el || !sc) return;
        const er = el.getBoundingClientRect(), sr = sc.getBoundingClientRect();
        const top = sc.scrollTop + (er.top - sr.top) - sr.height / 2 + er.height / 2;
        const left = verticalOnly ? sc.scrollLeft : sc.scrollLeft + (er.left - sr.left) - sr.width / 2 + er.width / 2;
        sc.scrollTo({ top: Math.max(0, top), left: Math.max(0, left), behavior: 'smooth' });
    }

    /* ---------- Lista ---------- */

    const STATUS = {
        booked: [_t('Zarezerwowany'), 'badge-accent'],
        seated: [_t('Goście przy stoliku'), 'badge-info'],
        done: [_t('Zakończona'), ''],
        noshow: [_t('Nie przyszli'), 'badge-danger'],
    };

    function renderList() {
        const box = $('#res-list');
        if (!box) return;
        box.textContent = '';
        const q = normalize(R.query);
        const rows = R.list.filter((r) => !q || normalize(r.guest_first + ' ' + r.guest_last + ' ' + r.phone + ' ' + r.phone.replace(/\D/g, '')).includes(q));
        const count = $('#res-count');
        if (!rows.length) {
            box.appendChild(h('div.empty', h('div.empty-icon', icon('calendar-xmark')), h('h3', R.list.length ? _t('Nic nie znaleziono') : _t('Brak rezerwacji')), h('p', R.list.length ? _t('Zmień wyszukiwanie.') : _t('Kliknij pusty fragment osi czasu albo „Nowa rezerwacja”.'))));
            return;
        }
        rows.forEach((r) => {
            const st = STATUS[r.status] || [r.status, ''];
            box.appendChild(h('button.res-card', { type: 'button', class: 'is-' + r.status, onclick: () => openDetails(r) },
                h('div.rc-time', h('b', hm(r.starts_at)), h('span.faint', hm(r.ends_at))),
                h('div.rc-main',
                    h('b', r.guest_first + ' ' + r.guest_last),
                    h('span.muted', icon('phone'), ' ' + r.phone + ' · ', icon('user-group'), ' ' + r.guests),
                    r.note ? h('span.rc-note', icon('comment'), ' ' + r.note) : null),
                h('div.rc-side', h('span.pt-num', r.table_number), h('span.badge.' + (st[1] || 'x'), st[0]))
            ));
        });
    }

    /* ---------------------------------------------------------------- */
    /*  Formularz rezerwacji                                              */
    /* ---------------------------------------------------------------- */

    async function openForm(pre) {
        const r = pre.reservation || null;
        const date0 = r ? r.starts_at.slice(0, 10) : (pre.date || R.date || today());
        const time0 = r ? hm(r.starts_at) : (pre.time || R.finder.time || timeStr(nextSlot()));
        const dur0 = r ? Math.round((parseDate(r.ends_at) - parseDate(r.starts_at)) / 60000) : (pre.dur || 120);
        let guests = r ? r.guests : (pre.guests || 2);
        let dayList = date0 === R.date ? R.list : await load(date0).catch(() => []);

        const first = bindName(h('input.input', { value: r ? r.guest_first : '', autofocus: true }));
        const last = bindName(h('input.input', { value: r ? r.guest_last : '' }));
        const phone = bindPhone(h('input.input', { value: r ? r.phone : '' }));
        const date = h('input.input', { type: 'date', value: date0 });
        const time = h('input.input', { type: 'time', value: time0, step: 900 });
        const durSel = h('select.select', [...new Set([...DURATIONS, dur0])].sort((a, b) => a - b).map((m) => h('option', { value: String(m), selected: m === dur0 }, durLabel(m))));
        const endInfo = h('span.hint');
        const guestsVal = h('span.num', String(guests));
        const table = h('select.select');
        const note = bindLabel(h('textarea.textarea', { maxLength: 255, placeholder: _t('Np. urodziny, krzesełko dla dziecka, alergia') }, r ? (r.note || '') : ''), 255);
        const tableHint = h('span.hint');

        function times() {
            const s = toDate(date.value, time.value || '00:00');
            return { s, e: addMin(s, Number(durSel.value)) };
        }

        function fillTables() {
            const keep = table.value || (r ? String(r.table_id) : (pre.table_id ? String(pre.table_id) : ''));
            const { s, e } = times();
            endInfo.textContent = time.value ? _t('Do {0}{1}', [timeStr(e), dateStr(e) !== date.value ? _t(' (następnego dnia)') : '']) : '';
            table.textContent = '';
            const all = R.ctx.tables().map((t) => Object.assign({}, t, isFree(t.table_id, s, e, dayList, r ? r.reservation_id : 0)));
            all.sort((a, b) => (b.free - a.free) || ((a.chairs >= guests ? 0 : 1) - (b.chairs >= guests ? 0 : 1)) || (a.chairs - b.chairs) || String(a.table_number).localeCompare(String(b.table_number), 'pl', { numeric: true }));
            table.appendChild(h('option', { value: '' }, _t('Wybierz stolik…')));
            all.forEach((t) => {
                let label = _t('Stolik {0} · {1} miejsc · {2}', [t.table_number, t.chairs, t.floor_name]);
                if (!t.free) label += ' — ' + t.reason;
                else if (t.chairs < guests) label += _t(' — za mały');
                else if (t.chairs - guests >= 2) label += _t(' — większy');
                table.appendChild(h('option', { value: String(t.table_id), disabled: !t.free }, label));
            });
            const opt = [...table.options].find((o) => o.value === keep && !o.disabled);
            if (opt) table.value = keep;
            else {
                // automatycznie najlepszy pasujący
                const best = all.find((t) => t.free && t.chairs >= guests);
                table.value = best ? String(best.table_id) : '';
                if (keep && !opt) tableHint.textContent = _t('Wybrany wcześniej stolik jest zajęty w tym czasie — zaproponowałem inny.');
            }
            updateHint();
        }

        function updateHint() {
            const t = R.ctx.tables().find((x) => String(x.table_id) === table.value);
            if (!t) { if (!tableHint.textContent) tableHint.textContent = ''; return; }
            tableHint.textContent = t.chairs < guests ? _t('Uwaga: ten stolik ma tylko {0} miejsc.', [t.chairs]) : (t.chairs > guests ? _t('Kompromis: stolik {0}-osobowy dla {1} {2}.', [t.chairs, guests, plural(guests, 'osoby', 'osób', 'osób')]) : '');
        }

        [time, durSel].forEach((el) => el.addEventListener('change', fillTables));
        date.addEventListener('change', async () => {
            dayList = date.value === R.date ? R.list : await load(date.value).catch(() => []);
            fillTables();
        });
        table.addEventListener('change', () => { tableHint.textContent = ''; updateHint(); });
        fillTables();

        const changeGuests = (d) => { guests = Math.max(1, Math.min(40, guests + d)); guestsVal.textContent = guests; fillTables(); };

        return modal({
            title: r ? _t('Edytuj rezerwację') : _t('Nowa rezerwacja'),
            size: 'wide',
            body: h('div.form-grid.res-form',
                h('div.field', h('label', _t('Imię')), first),
                h('div.field', h('label', _t('Nazwisko')), last),
                h('div.field', h('label', _t('Telefon')), phone),
                h('div.field', h('label', _t('Liczba osób')), h('div.qty.qty-lg.qty-full',
                    h('button', { type: 'button', onclick: () => changeGuests(-1) }, icon('minus')), guestsVal,
                    h('button', { type: 'button', onclick: () => changeGuests(1) }, icon('plus')))),
                h('div.field', h('label', _t('Dzień')), date),
                h('div.finder-row',
                    h('div.field', h('label', _t('Od godziny')), time),
                    h('div.field', h('label', _t('Na ile')), durSel, endInfo)),
                h('div.field.span-2', h('label', _t('Stolik')), table, tableHint),
                h('div.field.span-2', h('label', _t('Uwagi (opcjonalnie)')), note)
            ),
            actions: [
                { label: _t('Anuluj'), kind: 'ghost', value: null },
                { label: r ? _t('Zapisz zmiany') : _t('Zarezerwuj'), kind: 'primary', icon: 'calendar-check', handler: async () => {
                    if (!validate([[first, 'name', _t('Imię')], [last, 'name', _t('Nazwisko')], [phone, 'phone']])) return false;
                    if (!date.value) return invalid(date, _t('Wybierz dzień.'));
                    if (!time.value) return invalid(time, _t('Wybierz godzinę.'));
                    if (!table.value) return invalid(table, _t('Wybierz stolik.'));
                    const { s, e } = times();
                    if (!r && e.getTime() <= serverNow()) return invalid(time, _t('Ta godzina już minęła.'));
                    try {
                        const res = await act('save_reservation.php', {
                            reservation_id: r ? r.reservation_id : 0,
                            table_id: table.value,
                            guest_first: first.value.trim(),
                            guest_last: last.value.trim(),
                            phone: phone.value.trim(),
                            guests,
                            starts_at: sqlDT(s),
                            ends_at: sqlDT(e),
                            note: note.value.trim(),
                        });
                        R.finder.results = null;
                        if (R.visible && date.value !== R.date) await setDate(date.value);
                        return res.reservation_id;
                    } catch (er) { return false; }
                } },
            ],
        });
    }

    /* ---------------------------------------------------------------- */
    /*  Szczegóły                                                         */
    /* ---------------------------------------------------------------- */

    async function openDetails(r) {
        const st = STATUS[r.status] || [r.status, ''];
        const isToday = r.starts_at.slice(0, 10) === today() || (parseDate(r.starts_at) <= serverNow() && parseDate(r.ends_at) > serverNow());
        const minsTo = Math.round((parseDate(r.starts_at) - serverNow()) / 60000);
        const t = R.ctx.tables().find((x) => x.table_id === r.table_id);

        const actions = [];
        if (r.status === 'booked') {
            actions.push({ label: _t('Usuń'), kind: 'soft-danger', icon: 'trash-can', value: 'delete' });
            if (minsTo < 0) actions.push({ label: _t('Nie przyszli'), kind: 'ghost', value: 'noshow' });
            actions.push({ label: _t('Edytuj'), kind: '', icon: 'pen', value: 'edit' });
            if (isToday && parseDate(r.ends_at) > serverNow()) actions.push({ label: minsTo > 15 ? _t('Usadź teraz') : _t('Goście przyszli'), kind: 'primary', icon: 'chair', value: 'seat' });
        } else if (r.status === 'noshow' || r.status === 'done') {
            actions.push({ label: _t('Usuń z listy'), kind: 'soft-danger', icon: 'trash-can', value: 'delete' });
        } else {
            actions.push({ label: _t('Edytuj'), kind: '', icon: 'pen', value: 'edit' });
        }

        const choice = await modal({
            title: r.guest_first + ' ' + r.guest_last,
            body: h('div.res-detail',
                h('span.badge.' + (st[1] || 'x'), st[0]),
                h('div.rd-grid',
                    h('div', h('span', _t('Kiedy')), h('b', prettyDate(r.starts_at.slice(0, 10)) + ', ' + hm(r.starts_at) + '–' + hm(r.ends_at))),
                    h('div', h('span', _t('Stolik')), h('b', _t('Nr {0} · {1}{2}', [r.table_number, r.floor_name, t ? _t(' · {0} miejsc', [t.chairs]) : '']))),
                    h('div', h('span', _t('Liczba osób')), h('b', String(r.guests))),
                    h('div', h('span', _t('Telefon')), h('a.rd-phone', { href: 'tel:' + r.phone.replace(/[^\d+]/g, '') }, icon('phone'), ' ' + r.phone))
                ),
                r.note ? h('p.rd-note', icon('comment'), ' ' + r.note) : null,
                r.status === 'booked' && minsTo > 15 && isToday ? h('p.hint', _t('Do rezerwacji zostało {0}{1} min. Jeśli goście przyszli wcześniej, kliknij „Usadź teraz” — stolik od razu będzie zajęty i przyjmie zamówienia.', [minsTo >= 60 ? Math.floor(minsTo / 60) + ' h ' : '', minsTo % 60])) : null,
                r.created_by_name ? h('p.faint', _t('Przyjął: {0}', [r.created_by_name])) : null
            ),
            actions,
        });

        if (choice === 'edit') return openForm({ reservation: r });
        if (choice === 'seat') {
            try { await act('seat_table.php', { table_id: r.table_id, reservation_id: r.reservation_id }); if (R.ctx.onSeated) R.ctx.onSeated(r.table_id); } catch (e) { /* */ }
        }
        if (choice === 'noshow') {
            if (!(await confirm(_t('Goście nie przyszli?'), _t('{0} {1}, {2}. Rezerwacja zostanie oznaczona jako niezrealizowana, a stolik zwolniony.', [r.guest_first, r.guest_last, hm(r.starts_at)]), { ok: _t('Nie przyszli') }))) return choice;
            try { await act('reservation_status.php', { reservation_id: r.reservation_id, action: 'noshow' }); } catch (e) { /* */ }
        }
        if (choice === 'delete') {
            const ok = await confirm(_t('Usunąć rezerwację?'), _t('{0} {1}, {2}, stolik {3}. Tego nie da się cofnąć.', [r.guest_first, r.guest_last, hm(r.starts_at), r.table_number]), { ok: _t('Usuń'), kind: 'danger', icon: 'trash-can' });
            if (ok) { try { await act('reservation_status.php', { reservation_id: r.reservation_id, action: 'delete' }); } catch (e) { /* */ } }
        }
        return choice;
    }

    window.Reservations = { init, show, hide, refresh, openForm, openDetails, prettyDate, hm };
})();
