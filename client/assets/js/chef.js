/* ==========================================================================
   Panel kuchni
   ========================================================================== */
(function () {
    'use strict';

    const { h, icon, $, ago, minutesSince, timeOf, dateTimeOf, plural, normalize, api, act, toast, modal, confirm, Live, chime } = window.UI;
    const APP = window.APP;

    const SOUND_KEY = 'rs.chef.sound';
    const S = {
        toCook: [],
        ready: [],
        filter: 'all',
        sound: (() => { try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch (e) { return true; } })(),
        known: null,          // item_id -> true (do wykrywania nowych)
        busy: new Set(),
        seenOrders: new Set(),
        seenReady: new Set(),
    };

    async function load() {
        const res = await api.get('get_chef_queue.php');
        const fresh = [];
        const known = {};
        (res.to_cook || []).forEach((i) => {
            known[i.item_id] = true;
            if (S.known && !S.known[i.item_id]) fresh.push(i);
        });
        (res.ready_for_pickup || []).forEach((i) => { known[i.item_id] = true; });
        const firstLoad = S.known === null;
        S.known = known;
        S.toCook = res.to_cook || [];
        S.ready = res.ready_for_pickup || [];
        render(fresh.map((i) => i.order_id));

        if (!firstLoad && fresh.length) {
            const orders = new Set(fresh.map((i) => i.order_id)).size;
            toast(_t('Nowe zamówienie{0}: stolik {1}', [orders > 1 ? ' (' + orders + ')' : '', [...new Set(fresh.map((i) => i.table_number))].join(', ')]), 'ready');
            if (S.sound) chime();
        }
    }

    /* ---------------------------------------------------------------- */

    function groupOrders(items) {
        const map = new Map();
        items.forEach((i) => {
            if (!map.has(i.order_id)) {
                map.set(i.order_id, {
                    order_id: i.order_id, table_number: i.table_number, floor_name: i.floor_name,
                    waiter_name: i.waiter_name, created_at: i.created_at, bill_label: i.bill_label, items: [],
                });
            }
            map.get(i.order_id).items.push(i);
        });
        return [...map.values()];
    }

    function ageClass(min) {
        if (min >= 20) return 'is-late';
        if (min >= 10) return 'is-warm';
        return '';
    }

    function render(freshOrders = []) {
        let cook = S.toCook;
        const myName = APP.me.name;
        if (S.filter === 'new') cook = cook.filter((i) => i.item_status === 'new');
        if (S.filter === 'mine') cook = cook.filter((i) => i.item_status === 'claimed' && i.claimed_by_name === myName);

        const orders = groupOrders(cook);
        const list = $('#cook-list');
        const scrollTop = list.scrollTop;
        list.textContent = '';

        $('#cook-count').textContent = String(S.toCook.reduce((a, i) => a + i.quantity, 0));
        $('#ready-count').textContent = String(S.ready.reduce((a, i) => a + i.quantity, 0));

        const late = groupOrders(S.toCook).filter((o) => minutesSince(o.created_at) >= 20).length;
        const stats = $('#k-stats');
        stats.textContent = '';
        stats.append(...[
            h('span.ks', h('b.num', String(groupOrders(S.toCook).length)), ' ' + plural(groupOrders(S.toCook).length, 'zamówienie', 'zamówienia', 'zamówień')),
            late ? h('span.ks.ks-late', icon('triangle-exclamation'), h('b.num', String(late)), _t(' {0} ponad 20 min', [plural(late, 'czeka', 'czekają', 'czeka')])) : null,
        ].filter(Boolean));

        if (!orders.length) {
            list.appendChild(h('div.empty.k-empty',
                h('div.empty-icon', icon(S.filter === 'all' ? 'mug-hot' : 'filter')),
                h('h3', S.filter === 'all' ? _t('Wszystko zrobione') : _t('Brak pozycji w tym filtrze')),
                h('p', S.filter === 'all' ? _t('Nowe zamówienia pojawią się tutaj automatycznie.') : _t('Zmień filtr, aby zobaczyć resztę.'))
            ));
        }

        orders.forEach((o, idx) => {
            const min = minutesSince(o.created_at);
            const ticket = h('article.ticket-k', {
                class: ageClass(min) + (freshOrders.includes(o.order_id) ? ' is-fresh' : ''),
                style: { '--i': Math.min(idx, 12) },
            },
                h('header.tk-k-head',
                    h('span.tk-k-table', h('small', _t('Stolik')), h('b', o.table_number)),
                    h('span.tk-k-meta',
                        h('span', o.floor_name + (o.bill_label ? ' · ' + o.bill_label : '')),
                        h('span.faint', (o.waiter_name || '') + ' · ' + timeOf(o.created_at))
                    ),
                    h('span.tk-k-age', { title: _t('Czas od zamówienia') }, icon('clock'), ' ' + ago(o.created_at))
                ),
                h('div.tk-k-items', o.items.map((i) => buildItem(i))),
                o.items.length > 1 ? h('footer.tk-k-foot',
                    h('button.btn.btn-ok.btn-block', {
                        type: 'button',
                        onclick: (e) => allReady(o, e.currentTarget),
                    }, icon('check-double'), _t('Całe zamówienie gotowe'))
                ) : null
            );
            if (!S.seenOrders.has(o.order_id)) ticket.classList.add('anim-rise');
            list.appendChild(ticket);
        });
        S.seenOrders = new Set(orders.map((o) => o.order_id));
        list.scrollTop = scrollTop;

        renderReady();
    }

    function buildItem(i) {
        const mine = i.item_status === 'claimed' && i.claimed_by_name === APP.me.name;
        const busy = S.busy.has(i.item_id);
        return h('div.k-item', { class: 'is-' + i.item_status + (mine ? ' is-mine' : '') },
            h('span.k-qty.num', i.quantity + '×'),
            h('div.k-body',
                h('span.k-name', i.dish_name),
                i.note ? h('span.k-note', icon('comment'), ' ' + i.note) : null,
                i.item_status === 'claimed' ? h('span.k-who', icon('user'), ' ' + (mine ? _t('Ty') : i.claimed_by_name)) : null
            ),
            h('div.k-acts',
                i.item_status === 'new' ? h('button.btn.btn-sm', { type: 'button', disabled: busy, onclick: () => claim(i) }, icon('hand'), _t('Biorę')) : null,
                h('button.btn.btn-sm.btn-ok', { type: 'button', disabled: busy, onclick: () => ready(i) }, icon('check'), _t('Gotowe'))
            )
        );
    }

    function renderReady() {
        const box = $('#ready-list');
        box.textContent = '';
        if (!S.ready.length) {
            box.appendChild(h('div.empty.k-empty', h('div.empty-icon', icon('bell')), h('p', _t('Gotowe dania pojawią się tutaj, dopóki kelner ich nie odbierze.'))));
            return;
        }
        const byTable = new Map();
        S.ready.forEach((i) => {
            const k = i.table_id;
            if (!byTable.has(k)) byTable.set(k, { table_number: i.table_number, floor_name: i.floor_name, items: [] });
            byTable.get(k).items.push(i);
        });
        const seen = new Set();
        byTable.forEach((g, tid) => {
            const oldest = g.items.map((i) => i.ready_at).sort()[0];
            const min = minutesSince(oldest);
            seen.add(tid);
            box.appendChild(h('div.ready-card', { class: (min >= 5 ? 'is-waiting ' : '') + (S.seenReady.has(tid) ? '' : 'anim-rise') },
                h('div.rc-head', h('span.pt-num', g.table_number), h('span.muted', g.floor_name), h('span.rc-age', icon('hourglass-half'), ' ' + ago(oldest))),
                h('div.rc-items', g.items.map((i) => h('div.rc-item', h('b', i.quantity + '×'), ' ' + i.dish_name)))
            ));
        });
        S.seenReady = seen;
    }

    /* ---------------------------------------------------------------- */

    async function claim(i) {
        S.busy.add(i.item_id);
        render();
        try {
            await act('claim_item.php', { item_id: i.item_id }, { quiet: true });
            await load();
        } catch (e) { await load().catch(() => null); }
        finally { S.busy.delete(i.item_id); render(); }
    }

    async function ready(i) {
        S.busy.add(i.item_id);
        render();
        try {
            await act('ready_item.php', { item_id: i.item_id }, { quiet: true });
            toast(_t('{0} — gotowe. Kelner dostał powiadomienie.', [i.dish_name]), 'ok', { duration: 2400 });
            await load();
        } catch (e) { await load().catch(() => null); }
        finally { S.busy.delete(i.item_id); render(); }
    }

    async function allReady(order, btn) {
        const n = order.items.reduce((a, i) => a + i.quantity, 0);
        const ok = await confirm(_t('Całe zamówienie gotowe?'), _t('Stolik {0}: {1} {2} zostanie oznaczonych jako gotowe, a kelner dostanie powiadomienie.', [order.table_number, n, plural(n, 'pozycja', 'pozycje', 'pozycji')]), { ok: _t('Wszystko gotowe'), kind: 'ok', icon: 'check-double' });
        if (!ok) return;
        btn.disabled = true;
        for (const i of order.items) {
            try { await api.post('ready_item.php', { item_id: i.item_id }); } catch (e) { /* ktoś mógł już oznaczyć */ }
        }
        toast(_t('Stolik {0}: zamówienie gotowe.', [order.table_number]), 'ok');
        Live.poke(true);
        await load().catch(() => null);
    }

    /* ---------------------------------------------------------------- */

    async function openHistory() {
        const list = h('div.kh-list', h('div.loading-row', icon('circle-notch', 'spin'), _t('Wczytuję…')));
        const from = h('input.input', { type: 'date' });
        const to = h('input.input', { type: 'date' });
        const action = h('select.select',
            h('option', { value: '' }, _t('Wszystkie')),
            h('option', { value: 'claim' }, _t('Wzięte')),
            h('option', { value: 'ready' }, _t('Gotowe')),
            h('option', { value: 'serve' }, _t('Wydane')));
        const who = h('select.select', h('option', { value: '' }, _t('Wszyscy')));
        const q = h('input.input', { type: 'search', placeholder: _t('Danie…') });
        let data = [];
        const LABEL = { claim: [_t('Wziął'), 'badge-info'], ready: [_t('Gotowe'), 'badge-ok'], serve: [_t('Wydane'), 'badge-accent'] };

        const draw = () => {
            const f = from.value ? new Date(from.value + 'T00:00:00') : null;
            const t = to.value ? new Date(to.value + 'T23:59:59') : null;
            const qq = normalize(q.value);
            const rows = data.filter((r) => {
                const d = new Date(String(r.created_at).replace(' ', 'T'));
                if (f && d < f) return false;
                if (t && d > t) return false;
                if (action.value && r.action_type !== action.value) return false;
                if (who.value && String(r.employee_id) !== who.value) return false;
                if (qq && !normalize(r.dish_name).includes(qq)) return false;
                return true;
            });
            list.textContent = '';
            if (!rows.length) {
                list.appendChild(h('div.empty', h('div.empty-icon', icon('clock-rotate-left')), h('h3', _t('Brak wpisów'))));
                return;
            }
            rows.slice(0, 400).forEach((r) => {
                const l = LABEL[r.action_type] || [r.action_type, ''];
                list.appendChild(h('div.kh-row',
                    h('span.kh-when.muted.num', dateTimeOf(r.created_at)),
                    h('span.badge.' + (l[1] || 'x'), l[0]),
                    h('span.kh-dish', h('b', r.quantity + '×'), ' ' + r.dish_name),
                    h('span.kh-who.muted', r.employee_name || '—')
                ));
            });
        };
        [from, to, action, who].forEach((el) => el.addEventListener('change', draw));
        q.addEventListener('input', draw);

        modal({
            title: _t('Historia kuchni'),
            size: 'wide',
            body: h('div.kh',
                h('div.kh-filters',
                    h('div.field', h('label', _t('Od')), from),
                    h('div.field', h('label', _t('Do')), to),
                    h('div.field', h('label', _t('Akcja')), action),
                    h('div.field', h('label', _t('Kto')), who),
                    h('div.field', h('label', _t('Szukaj')), q)
                ),
                list
            ),
        });

        try {
            const res = await api.get('get_kitchen_history.php');
            data = res.history || [];
            const people = new Map();
            data.forEach((r) => { if (r.employee_id) people.set(r.employee_id, r.employee_name); });
            people.forEach((n, id) => who.appendChild(h('option', { value: String(id) }, n)));
            draw();
        } catch (e) {
            list.textContent = e.message;
        }
    }

    /* ---------------------------------------------------------------- */

    function bind() {
        document.querySelectorAll('#k-filter button').forEach((b) => b.addEventListener('click', () => {
            S.filter = b.dataset.f;
            document.querySelectorAll('#k-filter button').forEach((x) => x.classList.toggle('is-active', x === b));
            render();
        }));
        const soundBtn = $('#btn-sound');
        const drawSound = () => {
            soundBtn.classList.toggle('is-on', S.sound);
            soundBtn.innerHTML = '';
            soundBtn.appendChild(icon(S.sound ? 'volume-high' : 'volume-xmark'));
        };
        drawSound();
        soundBtn.addEventListener('click', () => {
            S.sound = !S.sound;
            try { localStorage.setItem(SOUND_KEY, S.sound ? '1' : '0'); } catch (e) { /* */ }
            drawSound();
            if (S.sound) chime();
        });
        $('#btn-khistory').addEventListener('click', openHistory);
        // liczniki czasu
        setInterval(() => render(), 20000);
    }

    Live.on('orders', () => load().catch((e) => toast(e.message, 'error')));

    document.addEventListener('DOMContentLoaded', () => {
        bind();
        Live.start();
    });
})();
