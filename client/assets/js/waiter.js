/* ==========================================================================
   Panel kelnera
   ========================================================================== */
(function () {
    'use strict';

    const { h, icon, $, money, ago, timeOf, dateTimeOf, plural, normalize, asset, api, act, toast, modal, confirm, prompt, Live, chime } = window.UI;

    const VIEW_KEY = 'rs.waiter.view';
    const FLOOR_KEY = 'rs.waiter.floor';

    const S = {
        floors: [],
        floorView: 'grid',          // ustawienie z konfiguracji
        localView: readLocal(VIEW_KEY),
        floorId: Number(readLocal(FLOOR_KEY)) || null,
        menu: { categories: [], dishes: [] },
        sessions: [],
        items: [],
        prevItemStatus: null,        // item_id -> status (do powiadomień)
        tableId: null,               // otwarty stolik
        table: null,                 // dane z get_table_view
        bills: [],
        activeBill: null,            // session_id albo 'new'
        carts: {},                   // klucz: tableId:billKey -> [{dish_id, quantity, note}]
        cat: 'all',
        search: '',
        planView: null,
        loaded: { floors: false, orders: false },
        seenPass: new Set(),
        occupied: {},                // table_id -> {since, reservation_id}
        reservations: [],            // dzisiejsze aktywne rezerwacje
        lead: 15,                    // minut przed rezerwacją, od kiedy można zamawiać
        screen: 'floor',
        pop: null,                   // otwarte menu stolika: {tableId, el}
    };

    function readLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function writeLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* tryb prywatny */ } }

    /* ---------------------------------------------------------------- */
    /*  Pomocnicze                                                        */
    /* ---------------------------------------------------------------- */

    const allTables = () => S.floors.flatMap((f) => f.tables.map((t) => Object.assign({ floor_id: f.floor_id, floor_name: f.floor_name }, t)));
    const findTable = (id) => allTables().find((t) => t.table_id === id) || null;
    const sessionsFor = (tableId) => S.sessions.filter((s) => s.table_id === tableId);
    const readyFor = (tableId) => S.items.filter((i) => i.table_id === tableId && i.item_status === 'ready');
    const kitchenFor = (tableId) => S.items.filter((i) => i.table_id === tableId && (i.item_status === 'new' || i.item_status === 'claimed'));
    const dish = (id) => S.menu.dishes.find((d) => d.dish_id === id) || null;

    const TOUCH = window.matchMedia('(pointer: coarse)').matches;
    const QUICK_NOTES = ['Bez cebuli', 'Bez glutenu', 'Bez laktozy', 'Ostre', 'Łagodne', 'Sos osobno', 'Na wynos', 'Dla dziecka'];
    const minsUntil = (s) => Math.round((UI.parseDate(s) - UI.serverNow()) / 60000);
    const hhmm = (s) => String(s).slice(11, 16);

    /** Rezerwacje stolika na dziś (oczekujące i trwające), od najbliższej. */
    function reservationsFor(tableId) {
        return S.reservations.filter((r) => r.table_id === tableId && UI.parseDate(r.ends_at) > UI.serverNow());
    }

    function nextBooked(tableId) {
        return reservationsFor(tableId).find((r) => r.status === 'booked') || null;
    }

    function seatedReservation(tableId) {
        const occ = S.occupied[tableId];
        if (!occ || !occ.reservation_id) return null;
        return S.reservations.find((r) => r.reservation_id === occ.reservation_id) || null;
    }

    function tableState(tableId) {
        const ss = sessionsFor(tableId);
        if (!ss.length) {
            if (S.occupied[tableId]) return waitingState(tableId);
            const nb = nextBooked(tableId);
            if (nb) {
                const m = minsUntil(nb.starts_at);
                if (m <= S.lead) return { key: 'arriving', label: m > 0 ? 'Rezerwacja za ' + m + ' min' : 'Goście z rezerwacji', cls: 'st-reserved st-arriving', res: nb };
                if (m <= 120) return { key: 'reserved', label: 'Rezerwacja ' + hhmm(nb.starts_at), cls: 'st-reserved', res: nb };
                return { key: 'free', label: 'Wolny', cls: '', later: nb };
            }
            return { key: 'free', label: 'Wolny', cls: '' };
        }
        const ready = readyFor(tableId).reduce((a, i) => a + i.quantity, 0);
        if (ready) return { key: 'ready', label: 'Do wydania', cls: 'st-ready', ready };
        if (ss.some((s) => s.status === 'to_pay')) return { key: 'topay', label: 'Do zapłaty', cls: 'st-topay' };
        // Goście siedzą, ale nikt jeszcze nic nie wysłał do kuchni.
        if (!ss.some((s) => Number(s.lines) > 0)) return waitingState(tableId);
        return kitchenFor(tableId).length
            ? { key: 'occupied', label: 'W kuchni', cls: 'st-occupied' }
            : { key: 'occupied', label: 'Obsłużony', cls: 'st-occupied' };
    }

    /** Stolik zajęty, zamówienie jeszcze nie przyjęte. Po 10 min stolik zaczyna się wyróżniać. */
    const WAIT_ALERT_MIN = 10;
    function waitingState(tableId) {
        const since = oldestOpen(tableId);
        const mins = since ? UI.minutesSince(since) : 0;
        const long = mins >= WAIT_ALERT_MIN;
        return {
            key: 'waiting',
            label: seatedReservation(tableId) ? 'Czeka na zamówienie · rez.' : 'Czeka na zamówienie',
            cls: 'st-waiting' + (long ? ' st-wait-long' : ''),
            long,
        };
    }

    function oldestOpen(tableId) {
        const ss = sessionsFor(tableId);
        const occ = S.occupied[tableId];
        const times = ss.map((s) => s.opened_at);
        if (occ && occ.since) times.push(occ.since);
        return times.length ? times.sort()[0] : null;
    }

    const isBusyNow = (tableId) => sessionsFor(tableId).length > 0 || !!S.occupied[tableId];

    function billName(bill, index) {
        return bill.bill_label || 'Rachunek ' + (index + 1);
    }

    function cartKey() {
        return S.tableId + ':' + (S.activeBill || 'new');
    }

    function cart() {
        const k = cartKey();
        return S.carts[k] || (S.carts[k] = []);
    }

    function effectiveView() {
        return S.localView === 'grid' || S.localView === 'plan' ? S.localView : S.floorView;
    }

    /* ---------------------------------------------------------------- */
    /*  Ładowanie danych                                                  */
    /* ---------------------------------------------------------------- */

    async function loadFloors() {
        const res = await api.get('get_floors.php');
        S.floors = res.floors || [];
        S.floorView = res.floor_view;
        if (!S.floors.some((f) => f.floor_id === S.floorId)) S.floorId = S.floors.length ? S.floors[0].floor_id : null;
        S.loaded.floors = true;
        renderFloorSwitch();
        renderViewSwitch();
        renderFloor(true);
        if (S.tableId && !findTable(S.tableId)) {
            toast('Ten stolik został usunięty z planu sali.', 'info');
            closeTable();
        }
    }

    async function loadMenu() {
        const res = await api.get('get_menu.php');
        S.menu = { categories: res.categories || [], dishes: res.dishes || [] };
        // Usuń z koszyków dania, których już nie ma
        Object.values(S.carts).forEach((lines) => {
            for (let i = lines.length - 1; i >= 0; i--) if (!dish(lines[i].dish_id)) lines.splice(i, 1);
        });
        if (S.cat !== 'all' && !S.menu.categories.some((c) => c.category_id === S.cat)) S.cat = 'all';
        if (S.tableId) { renderMenu(); renderTicket(); }
    }

    async function loadOrders() {
        const res = await api.get('get_waiter_updates.php');
        notifyReady(res.items || []);
        S.sessions = res.sessions || [];
        S.items = res.items || [];
        S.occupied = {};
        (res.occupied || []).forEach((o) => { S.occupied[o.table_id] = o; });
        S.reservations = res.reservations || [];
        S.lead = res.lead_minutes || 15;
        renderResCount();
        renderPop();
        if (S.screen === 'res') Reservations.refresh();
        S.loaded.orders = true;
        renderFloor(false);
        renderPass();
        if (S.tableId) await loadTable(false);
    }

    function notifyReady(items) {
        const prev = S.prevItemStatus;
        const next = {};
        items.forEach((i) => { next[i.item_id] = i.item_status; });
        S.prevItemStatus = next;
        if (!prev) return;

        const fresh = items.filter((i) => i.item_status === 'ready' && prev[i.item_id] && prev[i.item_id] !== 'ready');
        if (!fresh.length) return;
        const byTable = {};
        fresh.forEach((i) => { (byTable[i.table_id] = byTable[i.table_id] || []).push(i); });
        Object.entries(byTable).forEach(([tid, list]) => {
            const t = findTable(Number(tid));
            const names = list.map((i) => i.dish_name + (i.quantity > 1 ? ' ×' + i.quantity : '')).join(', ');
            toast('', 'ready', {
                duration: 6500,
                html: h('span', h('b', 'Stolik ' + (t ? t.table_number : '?') + ' — gotowe: '), names),
            });
        });
        chime();
    }

    async function loadTable(resetActive) {
        if (!S.tableId) return;
        let res;
        try {
            res = await api.get('get_table_view.php', { table_id: S.tableId });
        } catch (e) {
            if (e.status === 404) { toast('Ten stolik już nie istnieje.', 'error'); closeTable(); }
            return;
        }
        if (res.table.table_id !== S.tableId) return; // w międzyczasie otwarto inny stolik
        S.table = res.table;
        const prevActive = S.activeBill;
        S.bills = res.bills || [];

        if (resetActive || (prevActive !== 'new' && !S.bills.some((b) => b.session_id === prevActive))) {
            if (prevActive && prevActive !== 'new' && !resetActive) {
                // rachunek zniknął (opłacony/anulowany przez kogoś innego)
                const k = S.tableId + ':' + prevActive;
                if (S.carts[k] && S.carts[k].length) {
                    S.carts[S.tableId + ':new'] = S.carts[k];
                }
                delete S.carts[k];
            }
            S.activeBill = S.bills.length ? S.bills[S.bills.length - 1].session_id : 'new';
            if (resetActive) {
                // preferuj otwarty rachunek
                const open = S.bills.filter((b) => b.status === 'open');
                if (open.length) S.activeBill = open[open.length - 1].session_id;
            }
        }
        renderTableHead();
        renderTicket();
    }

    /* ---------------------------------------------------------------- */
    /*  Sala                                                              */
    /* ---------------------------------------------------------------- */

    function renderFloorSwitch() {
        const box = $('#floor-switch');
        box.textContent = '';
        box.hidden = S.floors.length < 2;
        S.floors.forEach((f) => {
            const busy = f.tables.filter((t) => sessionsFor(t.table_id).length).length;
            const btn = h('button', {
                type: 'button', role: 'tab',
                class: f.floor_id === S.floorId ? 'is-active' : '',
                onclick: () => { S.floorId = f.floor_id; writeLocal(FLOOR_KEY, f.floor_id); renderFloorSwitch(); renderFloor(true); },
            }, f.floor_name, busy ? h('span.badge.badge-info', String(busy)) : null);
            box.appendChild(btn);
        });
    }

    function renderViewSwitch() {
        const v = effectiveView();
        document.querySelectorAll('#view-switch button').forEach((b) => b.classList.toggle('is-active', b.dataset.view === v));
    }

    function currentFloor() {
        return S.floors.find((f) => f.floor_id === S.floorId) || null;
    }

    function renderFloor(structural) {
        const body = $('#floor-body');
        if (!S.loaded.floors) return;
        const floor = currentFloor();

        if (!floor) {
            destroyPlan();
            body.textContent = '';
            body.appendChild(h('div.empty',
                h('div.empty-icon', icon('chair')),
                h('h3', 'Brak stolików'),
                h('p', 'Kierownik może dodać sale i stoliki w Konfiguracji → Sala i stoliki.')
            ));
            return;
        }

        if (effectiveView() === 'plan') {
            if (!S.planView || structural) {
                if (!S.planView) {
                    body.textContent = '';
                    const host = h('div.plan-host');
                    body.appendChild(host);
                    S.planView = new FloorPlan.View(host, {
                        onTable: (t, el) => openTableMenu(t.table_id, el),
                        ghosts: (floorId) => S.floors.filter((f) => f.floor_id !== floorId && f.layout).map((f) => ({ name: f.floor_name, layout: f.layout })),
                        decorate: decoratePlanTable,
                    });
                }
                S.planView.setFloor(floor, !structural);
            } else {
                S.planView.refresh();
            }
            renderFloorSwitchCounts();
            return;
        }

        destroyPlan();
        renderGrid(body, floor, structural);
        renderFloorSwitchCounts();
    }

    function renderFloorSwitchCounts() {
        if (S.pop) requestAnimationFrame(placePop);
        if (S.floors.length > 1) renderFloorSwitch();
    }

    function destroyPlan() {
        if (S.planView) { S.planView.destroy(); S.planView = null; }
    }

    function decoratePlanTable(t) {
        const st = tableState(t.table_id);
        const ss = sessionsFor(t.table_id);
        let sub = t.chairs + ' os.';
        if (st.key === 'ready') sub = 'gotowe ' + st.ready;
        else if (st.key === 'topay') sub = 'do zapłaty';
        else if (st.key === 'occupied') sub = ago(oldestOpen(t.table_id));
        else if (st.key === 'waiting') sub = (t.w >= 3 && !(t.rot % 90) ? 'czeka ' : '') + ago(oldestOpen(t.table_id)); // na małym/obróconym stoliku sam czas
        else if (st.res) sub = 'rez. ' + hhmm(st.res.starts_at);
        else if (st.later) sub = t.chairs + ' os. · ' + hhmm(st.later.starts_at);
        return {
            cls: st.cls + (S.tableId === t.table_id ? ' is-current' : ''),
            sub,
            badge: ss.length > 1 ? String(ss.length) : null,
        };
    }

    function renderGrid(body, floor, structural) {
        let grid = body.querySelector('.table-grid');
        if (!grid || structural) {
            body.textContent = '';
            grid = h('div.table-grid');
            body.appendChild(grid);
        }
        const existing = new Map([...grid.children].map((el) => [el.dataset.key, el]));
        const seen = new Set();

        if (!floor.tables.length) {
            grid.textContent = '';
            grid.appendChild(h('div.empty',
                h('div.empty-icon', icon('chair')),
                h('h3', 'Na tym piętrze nie ma stolików'),
                h('p', 'Dodaj je w Konfiguracji → Sala i stoliki.')
            ));
            return;
        }

        floor.tables.forEach((t, i) => {
            const key = String(t.table_id);
            seen.add(key);
            const card = buildTableCard(t);
            card.dataset.key = key;
            const old = existing.get(key);
            if (old) {
                if (old.dataset.sig !== card.dataset.sig) {
                    card.classList.add('is-changed');
                    old.replaceWith(card);
                } else {
                    old.classList.toggle('is-current', S.tableId === t.table_id);
                    // odśwież licznik czasu bez przebudowy
                    const time = old.querySelector('.tc-time');
                    const fresh = card.querySelector('.tc-time');
                    if (time && fresh) time.textContent = fresh.textContent;
                }
            } else {
                card.classList.add('anim-pop');
                card.style.setProperty('--i', i);
                grid.appendChild(card);
            }
        });
        existing.forEach((el, key) => { if (!seen.has(key)) el.remove(); });
        // zachowaj kolejność
        floor.tables.forEach((t) => {
            const el = grid.querySelector(`[data-key="${t.table_id}"]`);
            if (el) grid.appendChild(el);
        });
    }

    function buildTableCard(t) {
        const st = tableState(t.table_id);
        const ss = sessionsFor(t.table_id);
        const total = ss.reduce((a, s) => a + Number(s.total), 0);
        const since = oldestOpen(t.table_id);

        const card = h('button.table-card', {
            type: 'button',
            class: (st.cls || 'st-free') + (S.tableId === t.table_id ? ' is-current' : ''),
            onclick: (e) => openTableMenu(t.table_id, e.currentTarget),
        },
            h('div.tc-top',
                h('span.tc-num', String(t.table_number)),
                ss.length > 1 ? h('span.tc-bills', { title: 'Liczba rachunków' }, icon('receipt'), String(ss.length)) : null
            ),
            h('div.tc-status', h('span.dot'), st.label + (st.ready ? ' · ' + st.ready : '')),
            (st.res || st.later) ? h('div.tc-res', icon('calendar-days'), ' ' + hhmm((st.res || st.later).starts_at) + ' · ' + (st.res || st.later).guest_last + ' (' + (st.res || st.later).guests + ')') : null,
            h('div.tc-foot',
                h('span', icon('user-group'), ' ' + t.chairs),
                since ? h('span.tc-time', icon('clock'), ' ' + ago(since)) : null,
                total > 0 ? h('span.tc-total', money(total)) : null
            )
        );
        card.dataset.sig = [st.key, st.cls, st.label, st.ready || 0, ss.length, total.toFixed(2), (st.res || st.later || {}).reservation_id || 0].join('|');
        return card;
    }

    /* ---------------------------------------------------------------- */
    /*  Wydawka (prawy panel sali)                                        */
    /* ---------------------------------------------------------------- */

    function renderPass() {
        const ready = S.items.filter((i) => i.item_status === 'ready');
        const readyList = $('#ready-list');
        readyList.textContent = '';
        $('#ready-total').textContent = String(ready.reduce((a, i) => a + i.quantity, 0));
        $('#pass-count').textContent = String(ready.length);
        $('#btn-pass').classList.toggle('has-items', ready.length > 0);

        if (!ready.length) {
            readyList.appendChild(h('p.pass-empty', 'Nic nie czeka na wydanie.'));
        } else {
            const groups = new Map();
            ready.forEach((i) => {
                if (!groups.has(i.table_id)) groups.set(i.table_id, []);
                groups.get(i.table_id).push(i);
            });
            groups.forEach((list, tid) => {
                const t = findTable(tid);
                const box = h('div.pass-group', { class: S.seenPass.has('r' + tid) ? '' : 'anim-rise' },
                    h('button.pass-table', { type: 'button', onclick: () => openTable(tid) },
                        h('span.pt-num', t ? String(t.table_number) : '?'),
                        h('span', t ? t.floor_name : ''),
                        icon('chevron-right')
                    )
                );
                list.forEach((i) => {
                    box.appendChild(h('div.pass-item',
                        h('span.pi-name', h('b', i.quantity + '×'), ' ' + i.dish_name),
                        h('button.btn.btn-ok.btn-sm', { type: 'button', onclick: (e) => serve(i.item_id, e.currentTarget) }, icon('check'), 'Wydaj')
                    ));
                });
                readyList.appendChild(box);
            });
        }

        const topay = S.sessions.filter((s) => s.status === 'to_pay');
        const topayList = $('#topay-list');
        topayList.textContent = '';
        $('#topay-total').textContent = String(topay.length);
        if (!topay.length) {
            topayList.appendChild(h('p.pass-empty', 'Brak rachunków do zapłaty.'));
        } else {
            topay.forEach((s) => {
                const t = findTable(s.table_id);
                topayList.appendChild(h('button.pay-row', { type: 'button', class: S.seenPass.has('p' + s.session_id) ? '' : 'anim-rise', onclick: () => openTable(s.table_id, s.session_id) },
                    h('span.pt-num', t ? String(t.table_number) : '?'),
                    h('span.pr-label', s.bill_label || (t ? t.floor_name : '')),
                    h('b.num', money(s.total))
                ));
            });
        }

        S.seenPass = new Set([...ready.map((i) => 'r' + i.table_id), ...topay.map((s) => 'p' + s.session_id)]);

        const open = S.sessions.length;
        const busyTables = allTables().filter((t) => isBusyNow(t.table_id)).length;
        const waitingTables = allTables().filter((t) => tableState(t.table_id).key === 'waiting').length;
        const kitchen = S.items.filter((i) => i.item_status !== 'ready').reduce((a, i) => a + i.quantity, 0);
        const stats = $('#pass-stats');
        stats.textContent = '';
        [['Zajęte stoliki', busyTables + ' / ' + allTables().length], ['Czekają na zamówienie', String(waitingTables)], ['Otwarte rachunki', String(open)], ['W kuchni', String(kitchen)]]
            .forEach(([k, v]) => stats.appendChild(h('div.stat', h('span', k), h('b.num', v))));
    }

    async function serve(itemId, btn) {
        if (btn) btn.disabled = true;
        try {
            await act('serve_item.php', { item_id: itemId }, { quiet: true });
            toast('Wydano.', 'ok', { duration: 1800 });
        } catch (e) {
            if (btn) btn.disabled = false;
        }
    }

    /* ---------------------------------------------------------------- */
    /*  Menu przy stoliku                                                 */
    /* ---------------------------------------------------------------- */

    function openTableMenu(tableId, el) {
        if (S.pop && S.pop.tableId === tableId) { closePop(); return; }
        closePop();
        S.pop = { tableId, el, box: h('div.tpop', { role: 'dialog', 'aria-label': 'Stolik' }) };
        document.body.appendChild(S.pop.box);
        renderPop();
        requestAnimationFrame(() => { const b = S.pop && S.pop.box.querySelector('.btn'); if (b) b.focus(); });
    }

    function closePop() {
        if (!S.pop) return;
        const box = S.pop.box;
        box.classList.add('is-closing');
        setTimeout(() => box.remove(), 140);
        S.pop = null;
    }

    function popAnchor() {
        const id = S.pop.tableId;
        const el = document.querySelector(`.table-card[data-key="${id}"]`) || document.querySelector(`.pl-table[data-id="${id}"]`);
        return el && el.isConnected ? el : (S.pop.el && S.pop.el.isConnected ? S.pop.el : null);
    }

    function placePop() {
        if (!S.pop) return;
        const box = S.pop.box;
        const a = popAnchor();
        if (!a) { closePop(); return; }
        const r = a.getBoundingClientRect();
        const bw = box.offsetWidth, bh = box.offsetHeight;
        const vw = window.innerWidth, vh = window.innerHeight;
        let left = r.right + 10, side = 'right';
        if (left + bw > vw - 10) { left = r.left - bw - 10; side = 'left'; }
        if (left < 10) { left = Math.max(10, Math.min(vw - bw - 10, r.left + r.width / 2 - bw / 2)); side = 'below'; }
        let top = side === 'below' ? r.bottom + 10 : r.top + r.height / 2 - 40;
        if (side === 'below' && top + bh > vh - 10) top = r.top - bh - 10;
        top = Math.max(70, Math.min(vh - bh - 10, top));
        box.style.left = left + 'px';
        box.style.top = top + 'px';
        box.dataset.side = side;
    }

    function renderPop() {
        if (!S.pop) return;
        const tid = S.pop.tableId;
        const t = findTable(tid);
        if (!t) { closePop(); return; }
        const box = S.pop.box;
        box.textContent = '';
        const st = tableState(tid);
        const ss = sessionsFor(tid);
        const occupied = isBusyNow(tid);
        const nb = nextBooked(tid);
        const minsToRes = nb ? minsUntil(nb.starts_at) : null;
        const hasItems = ss.some((x) => x.lines > 0);
        const todays = reservationsFor(tid);

        box.appendChild(h('div.tp-head',
            h('span.pt-num', String(t.table_number)),
            h('div.tp-title', h('b', 'Stolik ' + t.table_number), h('span.faint', t.floor_name + ' · ' + t.chairs + ' ' + plural(t.chairs, 'miejsce', 'miejsca', 'miejsc'))),
            h('span.badge.' + ({ free: 'x', waiting: 'badge-wait', occupied: 'badge-info', ready: 'badge-ok', topay: 'badge-warn', reserved: 'badge-accent', arriving: 'badge-accent' }[st.key] || 'x'), st.key === 'waiting' ? 'Czeka' : st.label),
            h('button.icon-btn.icon-btn-sm', { type: 'button', 'aria-label': 'Zamknij', onclick: closePop }, icon('xmark'))
        ));

        // Rezerwacja (trwająca przy stoliku albo najbliższa)
        const seated = seatedReservation(tid);
        const showRes = seated || nb;
        if (showRes) {
            const isSeated = showRes === seated;
            box.appendChild(h('div.tp-res' + (isSeated ? '.is-seated' : ''),
                h('div.tp-res-top', icon('calendar-days'), h('b', hhmm(showRes.starts_at) + '–' + hhmm(showRes.ends_at)), h('span', showRes.guest_first + ' ' + showRes.guest_last)),
                h('div.tp-res-meta.muted', icon('user-group'), ' ' + showRes.guests + ' · ', icon('phone'), ' ' + showRes.phone),
                showRes.note ? h('div.tp-res-note', icon('comment'), ' ' + showRes.note) : null,
                !isSeated && !occupied ? h('div.tp-res-acts',
                    h('button.btn.btn-sm' + (minsToRes <= S.lead ? '.btn-primary' : ''), {
                        type: 'button',
                        onclick: () => seat(tid, showRes.reservation_id),
                        title: minsToRes > S.lead ? 'Goście z rezerwacji przyszli wcześniej' : '',
                    }, icon('chair'), minsToRes > S.lead ? 'Przyszli wcześniej — usadź' : 'Goście przyszli — usadź'),
                    h('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => { closePop(); Reservations.openDetails(Object.assign({ table_number: t.table_number, floor_name: t.floor_name }, showRes)); } }, 'Szczegóły')
                ) : null
            ));
        }

        const acts = h('div.tp-acts');
        if (occupied) {
            acts.appendChild(h('button.btn.btn-primary.btn-block', { type: 'button', onclick: () => { closePop(); openTable(tid); } },
                icon(ss.length ? 'receipt' : 'utensils'), ss.length ? 'Rachunki i zamówienia' + (ss.length > 1 ? ' (' + ss.length + ')' : '') : 'Dodaj zamówienie'));
            acts.appendChild(h('button.btn.btn-block', {
                type: 'button', disabled: hasItems,
                title: hasItems ? 'Najpierw opłać albo anuluj rachunki' : '',
                onclick: () => release(tid),
            }, icon('broom'), 'Zwolnij stolik'));
            if (hasItems) acts.appendChild(h('p.tp-hint', 'Stolik zwolni się sam po opłaceniu ostatniego rachunku.'));
        } else {
            const canOrder = nb && minsToRes <= S.lead;
            if (canOrder) {
                acts.appendChild(h('button.btn.btn-primary.btn-block', { type: 'button', onclick: () => { closePop(); openTable(tid); } }, icon('utensils'), 'Dodaj zamówienie'));
            } else {
                acts.appendChild(h('button.btn.btn-primary.btn-block', { type: 'button', onclick: () => seat(tid, 0) }, icon('chair'), 'Zajmij stolik'));
                if (nb && minsToRes <= 180) {
                    acts.appendChild(h('p.tp-hint.is-warn', icon('triangle-exclamation'), ' O ' + hhmm(nb.starts_at) + ' stolik jest zarezerwowany (' + nb.guests + ' os.).'));
                }
            }
        }
        acts.appendChild(h('button.btn.btn-block' + (occupied ? '.btn-ghost' : ''), { type: 'button', onclick: () => { closePop(); Reservations.openForm({ table_id: tid, guests: Math.min(t.chairs, 2) }); } }, icon('calendar-plus'), 'Zarezerwuj'));
        box.appendChild(acts);

        box.appendChild(h('button.tp-foot', { type: 'button', onclick: () => { closePop(); openReservations({ tableId: tid }); } },
            icon('calendar-days'), todays.length ? 'Dziś ' + todays.length + ' ' + plural(todays.length, 'rezerwacja', 'rezerwacje', 'rezerwacji') + ' na tym stoliku' : 'Rezerwacje tego stolika', icon('chevron-right')));

        placePop();
    }

    async function seat(tableId, reservationId) {
        try {
            await act('seat_table.php', { table_id: tableId, reservation_id: reservationId || 0 });
            await loadOrders();
        } catch (e) { /* toast pokazany */ }
    }

    async function release(tableId) {
        const ss = sessionsFor(tableId);
        const t = findTable(tableId);
        const ok = await confirm('Zwolnić stolik ' + (t ? t.table_number : '') + '?',
            ss.length ? 'Na stoliku są puste rachunki — zostaną usunięte. Stolik będzie oznaczony jako wolny.' : 'Stolik będzie oznaczony jako wolny dla wszystkich kelnerów.',
            { ok: 'Zwolnij stolik' });
        if (!ok) return;
        try {
            await act('release_table.php', { table_id: tableId });
            closePop();
            await loadOrders();
        } catch (e) { /* */ }
    }

    document.addEventListener('pointerdown', (e) => {
        if (!S.pop) return;
        if (S.pop.box.contains(e.target)) return;
        if (e.target.closest('.table-card, .pl-table, .modal-root')) return;
        closePop();
    }, true);
    window.addEventListener('resize', () => placePop());
    document.addEventListener('scroll', () => placePop(), true);

    /* ---------------------------------------------------------------- */
    /*  Rezerwacje (ekran)                                                */
    /* ---------------------------------------------------------------- */

    function openReservations(opts = {}) {
        switchScreen('res');
        if (opts.tableId) Reservations.show({ tableId: opts.tableId });
        history.pushState({ res: true }, '', '#rezerwacje');
    }

    function renderResCount() {
        const el = document.getElementById('res-count');
        if (!el) return;
        const upcoming = S.reservations.filter((r) => r.status === 'booked').length;
        el.hidden = !upcoming;
        el.textContent = String(upcoming);
    }

    /* ---------------------------------------------------------------- */
    /*  Ekran stolika                                                     */
    /* ---------------------------------------------------------------- */

    function openTable(tableId, sessionId) {
        S.tableId = tableId;
        S.activeBill = sessionId || null;
        S.bills = [];
        S.table = null;
        const t = findTable(tableId);
        $('#t-title').textContent = 'Stolik ' + (t ? t.table_number : '');
        $('#t-meta').textContent = t ? t.floor_name + ' · ' + t.chairs + ' ' + plural(t.chairs, 'miejsce', 'miejsca', 'miejsc') : '';
        $('#bill-tabs').textContent = '';
        $('#ticket').textContent = '';
        $('#ticket').appendChild(h('div.loading-row', icon('circle-notch', 'spin'), 'Wczytuję rachunki…'));
        switchScreen('table');
        renderMenu(true);
        loadTable(!sessionId);
        renderFloor(false);
        history.pushState({ table: tableId }, '', '#stolik-' + (t ? t.table_number : tableId));
    }

    function closeTable(fromHistory) {
        S.tableId = null;
        const fab = document.getElementById('cart-fab');
        if (fab) fab.hidden = true;
        S.table = null;
        S.bills = [];
        switchScreen('floor');
        renderFloor(false);
        if (!fromHistory && location.hash) history.pushState({}, '', location.pathname);
    }

    window.addEventListener('popstate', () => {
        if (S.tableId) closeTable(true);
        else if (S.screen === 'res') switchScreen('floor');
    });

    function switchScreen(name) {
        S.screen = name;
        closePop();
        $('#screen-floor').classList.toggle('is-active', name === 'floor');
        $('#screen-table').classList.toggle('is-active', name === 'table');
        $('#screen-res').classList.toggle('is-active', name === 'res');
        if (name === 'res') Reservations.show(); else Reservations.hide();
        if (name === 'floor' && S.planView) requestAnimationFrame(() => S.planView.vp.fit(false));
    }

    function renderTableHead() {
        const t = S.table;
        if (!t) return;
        $('#t-title').textContent = 'Stolik ' + t.table_number;
        $('#t-meta').textContent = t.floor_name + ' · ' + t.chairs + ' ' + plural(t.chairs, 'miejsce', 'miejsca', 'miejsc');

        const tabs = $('#bill-tabs');
        tabs.textContent = '';
        S.bills.forEach((b, i) => {
            const pending = (S.carts[S.tableId + ':' + b.session_id] || []).length;
            tabs.appendChild(h('button.bill-tab', {
                type: 'button', role: 'tab',
                class: (S.activeBill === b.session_id ? 'is-active ' : '') + (b.status === 'to_pay' ? 'is-topay' : ''),
                onclick: () => { S.activeBill = b.session_id; renderTableHead(); renderTicket(); },
            },
                h('span.bt-name', billName(b, i)),
                h('span.bt-sum.num', money(b.total)),
                b.status === 'to_pay' ? h('span.bt-flag', 'do zapłaty') : null,
                pending ? h('span.bt-pending', String(pending)) : null
            ));
        });
        if (!S.bills.length) {
            tabs.appendChild(h('button.bill-tab.is-active.is-virtual', { type: 'button' },
                h('span.bt-name', 'Nowy rachunek'), h('span.bt-sum', 'otworzy się po wysłaniu')));
        }
        if (S.bills.length) {
            tabs.appendChild(h('button.bill-add', {
                type: 'button', title: 'Osobny rachunek na tym stoliku',
                onclick: newBill,
            }, icon('plus'), h('span', 'Nowy rachunek')));
        }
    }

    async function newBill() {
        const label = await prompt('Nowy rachunek', {
            label: 'Nazwa (opcjonalnie)',
            placeholder: 'np. Pan przy oknie, Firma ABC',
            ok: 'Otwórz rachunek',
            maxLength: 40,
            hint: 'Każdy rachunek na stoliku płaci się osobno. Pozycje można później przenosić między rachunkami.',
        });
        if (label === null) return;
        try {
            const res = await act('open_bill.php', { table_id: S.tableId, label }, { quiet: true });
            S.activeBill = res.session_id;
            await loadTable(false);
            toast('Otwarto nowy rachunek.', 'ok');
        } catch (e) { /* toast pokazany */ }
    }

    /* ---------- Menu ---------- */

    function renderMenu(animate = false) {
        const cats = $('#menu-cats');
        cats.textContent = '';
        const counts = {};
        S.menu.dishes.forEach((d) => { const k = d.category_id || 'none'; counts[k] = (counts[k] || 0) + 1; });
        const mk = (id, label, n) => h('button.chip', {
            type: 'button', class: S.cat === id ? 'is-active' : '',
            onclick: () => { S.cat = id; renderMenu(true); },
        }, label, n ? h('span.count', String(n)) : null);
        cats.appendChild(mk('all', 'Wszystko', S.menu.dishes.length));
        S.menu.categories.forEach((c) => { if (counts[c.category_id]) cats.appendChild(mk(c.category_id, c.category_name, counts[c.category_id])); });
        if (counts.none) cats.appendChild(mk('none', 'Bez kategorii', counts.none));

        const grid = $('#menu-grid');
        grid.textContent = '';
        const q = normalize(S.search);
        let list = S.menu.dishes;
        if (S.cat === 'none') list = list.filter((d) => !d.category_id);
        else if (S.cat !== 'all') list = list.filter((d) => d.category_id === S.cat);
        if (q) list = S.menu.dishes.filter((d) => normalize(d.dish_name + ' ' + d.dish_desc).includes(q));

        if (!S.menu.dishes.length) {
            grid.appendChild(h('div.empty', h('div.empty-icon', icon('utensils')), h('h3', 'Menu jest puste'), h('p', 'Dania dodaje się w Konfiguracji → Menu.')));
            return;
        }
        if (!list.length) {
            grid.appendChild(h('div.empty', h('div.empty-icon', icon('magnifying-glass')), h('h3', 'Nic nie znaleziono'), h('p', 'Spróbuj innej nazwy.')));
            return;
        }

        const inCart = {};
        if (S.tableId) cart().forEach((l) => { inCart[l.dish_id] = (inCart[l.dish_id] || 0) + l.quantity; });
        const locked = activeBillObj() && activeBillObj().status === 'to_pay';

        list.forEach((d, i) => {
            const tile = h('button.dish', {
                type: 'button',
                class: (inCart[d.dish_id] ? 'in-cart ' : '') + (d.image ? 'has-img' : ''),
                style: { '--i': Math.min(i, 20) },
                disabled: locked,
                onclick: (e) => addToCart(d.dish_id, e.currentTarget),
            },
                d.image ? h('span.dish-img', { style: { backgroundImage: `url("${asset(d.image)}")` } }) : null,
                h('span.dish-name', d.dish_name),
                d.dish_desc ? h('span.dish-desc', d.dish_desc) : null,
                h('span.dish-foot', h('span.dish-price.num', money(d.dish_price)), h('span.dish-add', icon('plus'))),
                inCart[d.dish_id] ? h('span.dish-qty', String(inCart[d.dish_id])) : null
            );
            if (animate) tile.classList.add('anim-pop');
            grid.appendChild(tile);
        });
    }

    function activeBillObj() {
        return S.bills.find((b) => b.session_id === S.activeBill) || null;
    }

    function addToCart(dishId, tileEl) {
        const lines = cart();
        const line = lines.find((l) => l.dish_id === dishId && !l.note);
        if (line) line.quantity = Math.min(99, line.quantity + 1);
        else lines.push({ dish_id: dishId, quantity: 1, note: '' });
        if (tileEl) {
            tileEl.classList.remove('bump');
            void tileEl.offsetWidth;
            tileEl.classList.add('bump');
        }
        renderMenuQty();
        renderTicket();
        renderTableHead();
    }

    function renderMenuQty() {
        renderMenu();
    }

    /* ---------- Rachunek (prawy panel) ---------- */

    function renderTicket() {
        const box = $('#ticket');
        if (!S.table) return;
        box.textContent = '';

        const bill = activeBillObj();
        const idx = bill ? S.bills.indexOf(bill) : -1;
        const lines = cart();
        const locked = bill && bill.status === 'to_pay';

        // Nagłówek
        const head = h('div.tk-head',
            h('div.tk-title',
                h('h2', bill ? billName(bill, idx) : 'Nowy rachunek'),
                bill ? h('span.badge' + (bill.status === 'to_pay' ? '.badge-warn' : '.badge-info'), h('span.dot'), bill.status === 'to_pay' ? 'Do zapłaty' : 'Otwarty') : null
            ),
            bill ? h('div.tk-meta.muted', 'Otwarty ' + timeOf(bill.opened_at) + (bill.waiter_name ? ' · ' + bill.waiter_name : '')) : h('div.tk-meta.muted', 'Dodaj dania z menu — rachunek otworzy się po wysłaniu do kuchni.'),
            bill ? h('div.tk-tools',
                h('button.icon-btn.icon-btn-sm', { type: 'button', title: 'Zmień nazwę', onclick: () => renameBill(bill) }, icon('pen')),
                h('button.icon-btn.icon-btn-sm', { type: 'button', title: 'Anuluj rachunek', onclick: () => cancelBill(bill) }, icon('trash-can'))
            ) : null
        );
        box.appendChild(head);

        const scroll = h('div.tk-scroll');
        box.appendChild(scroll);

        // Pozycje już zamówione
        if (bill && bill.items.length) {
            const sent = h('div.tk-sec', h('div.tk-sec-title', h('span', 'Zamówione'), h('span.faint', bill.count + ' ' + plural(bill.count, 'pozycja', 'pozycje', 'pozycji'))));
            let lastOrder = null;
            bill.items.forEach((it) => {
                if (it.order_id !== lastOrder) {
                    lastOrder = it.order_id;
                    sent.appendChild(h('div.tk-order-sep', icon('paper-plane'), ' ' + timeOf(it.created_at)));
                }
                sent.appendChild(buildSentItem(it, bill));
            });
            scroll.appendChild(sent);
        } else if (bill && !lines.length) {
            scroll.appendChild(h('div.empty.tk-empty', h('div.empty-icon', icon('receipt')), h('h3', 'Rachunek jest pusty'), h('p', 'Wybierz dania z menu po lewej.')));
        }

        // Koszyk
        if (lines.length) {
            const sec = h('div.tk-sec.tk-cart', h('div.tk-sec-title', h('span', 'Nowe — jeszcze nie wysłane'), h('button.btn.btn-ghost.btn-sm', { type: 'button', onclick: async () => {
                if (!(await confirm('Wyczyścić koszyk?', 'Niewysłane pozycje zostaną usunięte.', { ok: 'Wyczyść', kind: 'danger' }))) return;
                S.carts[cartKey()] = []; renderTicket(); renderMenu(); renderTableHead();
            } }, 'Wyczyść')));
            lines.forEach((l, i) => sec.appendChild(buildCartLine(l, i)));
            scroll.appendChild(sec);
        } else if (!bill) {
            scroll.appendChild(h('div.empty.tk-empty', h('div.empty-icon', icon('hand-pointer')), h('h3', 'Wybierz dania'), h('p', 'Kliknij danie w menu, aby dodać je do zamówienia.')));
        }

        // Stopka
        const cartSum = lines.reduce((a, l) => a + (dish(l.dish_id) ? Number(dish(l.dish_id).dish_price) * l.quantity : 0), 0);
        const billSum = bill ? Number(bill.total) : 0;
        const foot = h('div.tk-foot');

        if (lines.length) {
            const qty = lines.reduce((a, l) => a + l.quantity, 0);
            foot.appendChild(h('button.btn.btn-primary.btn-lg.btn-block.send-btn', {
                type: 'button',
                onclick: (e) => sendOrder(e.currentTarget),
                disabled: locked,
            }, icon('paper-plane'), 'Wyślij do kuchni', h('span.send-meta', qty + ' · ' + money(cartSum))));
        }

        foot.appendChild(h('div.tk-total',
            h('span', 'Suma rachunku'),
            h('b.num', money(billSum + (lines.length ? 0 : 0)))
        ));

        if (bill) {
            const actions = h('div.tk-actions');
            if (bill.status === 'open') {
                actions.appendChild(h('button.btn.btn-lg', { type: 'button', disabled: !bill.items.length, onclick: () => closeBill(bill) }, icon('file-invoice-dollar'), 'Podsumuj'));
                actions.appendChild(h('button.btn.btn-ok.btn-lg', { type: 'button', disabled: !bill.items.length || lines.length > 0, onclick: () => payBill(bill) }, icon('check'), 'Zapłacono'));
            } else {
                actions.appendChild(h('button.btn.btn-lg', { type: 'button', onclick: () => reopenBill(bill) }, icon('rotate-left'), 'Domów'));
                actions.appendChild(h('button.btn.btn-ok.btn-lg', { type: 'button', onclick: () => payBill(bill) }, icon('check'), 'Zapłacono'));
            }
            foot.appendChild(actions);
            if (locked && lines.length) {
                foot.appendChild(h('p.tk-warn', icon('circle-info'), ' Rachunek czeka na płatność. Kliknij „Domów”, żeby wysłać nowe pozycje.'));
            }
        }
        box.appendChild(foot);
        renderCartFab(lines, cartSum);
    }

    /** Telefon: pływający przycisk przewijający do koszyka. */
    function renderCartFab(lines, sum) {
        let fab = document.getElementById('cart-fab');
        if (!fab) {
            fab = h('button.cart-fab#cart-fab', { type: 'button', onclick: () => {
                const target = document.querySelector('.tk-cart') || document.querySelector('.tk-foot');
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } });
            $('#screen-table').appendChild(fab);
        }
        const qty = lines.reduce((a, l) => a + l.quantity, 0);
        fab.hidden = !qty || !S.tableId;
        fab.textContent = '';
        fab.append(icon('basket-shopping'), h('span', 'Koszyk'), h('span.cf-meta', qty + ' · ' + money(sum)), icon('arrow-down'));
    }

    const STATUS = {
        new: { label: 'Nowe', cls: 'badge' },
        claimed: { label: 'W kuchni', cls: 'badge badge-info' },
        ready: { label: 'Gotowe', cls: 'badge badge-ok' },
        served: { label: 'Wydane', cls: 'badge' },
    };

    function buildSentItem(it, bill) {
        const st = STATUS[it.item_status] || STATUS.new;
        const canMove = true;
        return h('div.tk-item', { class: 'is-' + it.item_status },
            h('div.ti-main',
                h('span.ti-qty.num', it.quantity + '×'),
                h('span.ti-name', it.dish_name),
                h('span.ti-price.num', money(Number(it.dish_price) * it.quantity))
            ),
            it.note ? h('div.ti-note', icon('comment'), ' ' + it.note) : null,
            h('div.ti-foot',
                h('span', { class: st.cls }, it.item_status === 'claimed' && it.claimed_by_name ? 'W kuchni · ' + it.claimed_by_name.split(' ')[0] : st.label),
                h('span.ti-acts',
                    canMove ? h('button.btn.btn-ghost.btn-sm', { type: 'button', title: 'Przenieś na inny rachunek', onclick: () => moveItem(it, bill) }, icon('right-left'), h('span', 'Przenieś')) : null,
                    it.item_status === 'ready' ? h('button.btn.btn-ok.btn-sm', { type: 'button', onclick: (e) => serve(it.item_id, e.currentTarget) }, icon('check'), 'Wydaj') : null
                )
            )
        );
    }

    function buildCartLine(l, index) {
        const d = dish(l.dish_id);
        const lines = cart();
        const noteInput = UI.bindLabel(h('input.input.cl-note-input', {
            type: 'text', value: l.note, maxLength: 255, placeholder: 'Uwaga dla kuchni, np. bez cebuli',
            oninput: (e) => { l.note = e.target.value; },
        }), 255);
        // Szybkie uwagi - dotknięcie dopisuje / usuwa tekst, bez klawiatury.
        const parts = () => noteInput.value.split(',').map((x) => x.trim()).filter(Boolean);
        const chipBox = h('div.note-chips');
        const paintChips = () => {
            const have = parts().map((x) => x.toLowerCase());
            [...chipBox.children].forEach((c) => c.classList.toggle('is-on', have.includes(c.dataset.v.toLowerCase())));
        };
        QUICK_NOTES.forEach((txt) => chipBox.appendChild(h('button.note-chip', {
            type: 'button', 'data-v': txt,
            onclick: () => {
                let p = parts();
                const i = p.findIndex((x) => x.toLowerCase() === txt.toLowerCase());
                if (i >= 0) p.splice(i, 1); else p.push(txt);
                noteInput.value = p.join(', ').slice(0, 255);
                l.note = noteInput.value;
                paintChips();
            },
        }, txt)));
        noteInput.addEventListener('input', paintChips);
        const clearNote = h('button.icon-btn.icon-btn-sm', {
            type: 'button', title: 'Usuń uwagę', 'aria-label': 'Usuń uwagę',
            onclick: () => { noteInput.value = ''; l.note = ''; l._noteOpen = false; noteRow.hidden = true; noteBtn.hidden = false; paintChips(); },
        }, icon('xmark'));
        const noteRow = h('div.cl-note', { hidden: !l.note && !l._noteOpen },
            h('div.cl-note-line', noteInput, clearNote),
            chipBox
        );
        paintChips();

        const noteBtn = h('button.cl-note-btn', {
            type: 'button',
            class: l.note ? 'has-note' : '',
            // na tablecie nie wywołujemy od razu klawiatury - najpierw szybkie uwagi
            onclick: () => { l._noteOpen = true; noteRow.hidden = false; noteBtn.hidden = true; if (!TOUCH) noteInput.focus(); },
            hidden: !!l.note || l._noteOpen,
        }, icon('comment'), ' Dodaj uwagę');

        return h('div.cart-line',
            h('div.cl-main',
                h('div.qty',
                    h('button', { type: 'button', 'aria-label': 'Mniej', onclick: () => { l.quantity--; if (l.quantity < 1) lines.splice(index, 1); renderTicket(); renderMenu(); renderTableHead(); } }, icon(l.quantity <= 1 ? 'trash-can' : 'minus')),
                    h('span.num', String(l.quantity)),
                    h('button', { type: 'button', 'aria-label': 'Więcej', onclick: () => { l.quantity = Math.min(99, l.quantity + 1); renderTicket(); renderMenu(); } }, icon('plus'))
                ),
                h('span.cl-name', d ? d.dish_name : 'Danie usunięte'),
                h('span.cl-price.num', d ? money(Number(d.dish_price) * l.quantity) : '')
            ),
            noteBtn,
            noteRow
        );
    }

    /* ---------- Akcje rachunku ---------- */

    async function sendOrder(btn) {
        const lines = cart().filter((l) => dish(l.dish_id));
        if (!lines.length) return;
        btn.disabled = true;
        btn.classList.add('is-sending');
        const bill = activeBillObj();
        try {
            const res = await api.post('add_order_items.php', {
                session_id: bill ? bill.session_id : 0,
                table_id: S.tableId,
                items: lines.map((l) => ({ dish_id: l.dish_id, quantity: l.quantity, note: l.note || '' })),
            });
            delete S.carts[cartKey()];
            S.activeBill = res.session_id;
            toast('Wysłano do kuchni.', 'ok');
            Live.poke(true);
            await loadTable(false);
            renderMenu();
        } catch (e) {
            toast(e.message, 'error');
            btn.disabled = false;
            btn.classList.remove('is-sending');
        }
    }

    async function closeBill(bill) {
        try {
            const res = await act('close_session.php', { session_id: bill.session_id }, { quiet: true });
            if (res.cancelled) toast('Pusty rachunek usunięty.', 'info');
            else toast('Rachunek czeka na płatność: ' + money(res.summary.total), 'ok');
            await loadTable(false);
        } catch (e) { /* */ }
    }

    async function payBill(bill) {
        const idx = S.bills.indexOf(bill);
        const unserved = bill.items.filter((i) => i.item_status !== 'served').length;
        const body = h('div.pay-summary',
            h('div.ps-lines', bill.items.map((i) => h('div.ps-line', h('span', i.quantity + '× ' + i.dish_name), h('span.num', money(Number(i.dish_price) * i.quantity))))),
            h('div.ps-total', h('span', 'Do zapłaty'), h('b.num', money(bill.total))),
            unserved ? h('p.tk-warn', icon('triangle-exclamation'), ' ' + unserved + ' ' + plural(unserved, 'pozycja nie została', 'pozycje nie zostały', 'pozycji nie zostało') + ' jeszcze wydane.') : null
        );
        const ok = await modal({
            title: 'Zapłata — ' + billName(bill, idx),
            body,
            actions: [
                { label: 'Anuluj', kind: 'ghost', value: false },
                { label: 'Zapłacono ' + money(bill.total), kind: 'ok', icon: 'check', value: true },
            ],
        });
        if (!ok) return;
        try {
            await act('pay_session.php', { session_id: bill.session_id }, { quiet: true });
            toast('Opłacono ' + money(bill.total) + '.', 'ok');
            const remaining = S.bills.filter((b) => b.session_id !== bill.session_id);
            if (!remaining.length) {
                closeTable();
            } else {
                S.activeBill = remaining[remaining.length - 1].session_id;
                await loadTable(false);
            }
        } catch (e) { /* */ }
    }

    async function reopenBill(bill) {
        try {
            await act('reopen_session.php', { session_id: bill.session_id }, { quiet: true });
            await loadTable(false);
        } catch (e) { /* */ }
    }

    async function cancelBill(bill) {
        const idx = S.bills.indexOf(bill);
        const ok = await confirm(
            'Anulować ' + billName(bill, idx).toLowerCase() + '?',
            bill.items.length
                ? 'Rachunek i wszystkie jego pozycje (' + bill.count + ') zostaną usunięte bez płatności. Tego nie da się cofnąć.'
                : 'Pusty rachunek zostanie usunięty.',
            { ok: 'Anuluj rachunek', kind: 'danger', icon: 'trash-can' }
        );
        if (!ok) return;
        try {
            await act('cancel_bill.php', { session_id: bill.session_id }, { quiet: true });
            toast('Rachunek anulowany.', 'info');
            delete S.carts[S.tableId + ':' + bill.session_id];
            const remaining = S.bills.filter((b) => b.session_id !== bill.session_id);
            S.activeBill = remaining.length ? remaining[remaining.length - 1].session_id : 'new';
            await loadTable(false);
        } catch (e) { /* */ }
    }

    async function renameBill(bill) {
        const idx = S.bills.indexOf(bill);
        const label = await prompt('Nazwa rachunku', { value: bill.bill_label || '', placeholder: 'Rachunek ' + (idx + 1), maxLength: 40, label: 'Nazwa', hint: 'Zostaw puste, aby wrócić do numeru.' });
        if (label === null) return;
        try {
            await act('rename_bill.php', { session_id: bill.session_id, label }, { quiet: true });
            await loadTable(false);
        } catch (e) { /* */ }
    }

    async function moveItem(it, bill) {
        let target = null;
        let qty = it.quantity;
        const others = S.bills.filter((b) => b.session_id !== bill.session_id);

        const options = h('div.move-opts');
        const pick = (val, el) => {
            target = val;
            options.querySelectorAll('.move-opt').forEach((o) => o.classList.toggle('is-active', o === el));
        };
        others.forEach((b) => {
            const i = S.bills.indexOf(b);
            const el = h('button.move-opt', { type: 'button', onclick: () => pick(b.session_id, el) },
                icon('receipt'), h('span', billName(b, i)), h('span.faint.num', money(b.total)));
            options.appendChild(el);
        });
        const newEl = h('button.move-opt', { type: 'button', onclick: () => pick(0, newEl) }, icon('plus'), h('span', 'Nowy rachunek'), h('span.faint', 'osobno'));
        options.appendChild(newEl);
        pick(others.length ? others[0].session_id : 0, others.length ? options.firstChild : newEl);

        const qtyVal = h('span.num', String(qty));
        const qtyRow = it.quantity > 1 ? h('div.field', h('label', 'Ile sztuk przenieść?'),
            h('div.qty.qty-lg',
                h('button', { type: 'button', onclick: () => { qty = Math.max(1, qty - 1); qtyVal.textContent = qty; } }, icon('minus')),
                qtyVal,
                h('button', { type: 'button', onclick: () => { qty = Math.min(it.quantity, qty + 1); qtyVal.textContent = qty; } }, icon('plus'))
            ), h('span.hint', 'Z ' + it.quantity + ' szt. — reszta zostaje na obecnym rachunku.')) : null;

        const ok = await modal({
            title: 'Przenieś: ' + it.dish_name,
            body: h('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px' } }, h('div.field', h('label', 'Na który rachunek?'), options), qtyRow),
            actions: [
                { label: 'Anuluj', kind: 'ghost', value: false },
                { label: 'Przenieś', kind: 'primary', icon: 'right-left', value: true },
            ],
        });
        if (!ok) return;
        try {
            const res = await act('move_item.php', { item_id: it.item_id, target_session_id: target, quantity: qty }, { quiet: true });
            toast('Przeniesiono.', 'ok');
            S.activeBill = res.target_session_id;
            await loadTable(false);
        } catch (e) { /* */ }
    }

    /* ---------------------------------------------------------------- */
    /*  Historia                                                          */
    /* ---------------------------------------------------------------- */

    async function openHistory() {
        const list = h('div.history-list', h('div.loading-row', icon('circle-notch', 'spin'), 'Wczytuję…'));
        const from = h('input.input', { type: 'date' });
        const to = h('input.input', { type: 'date' });
        const q = h('input.input', { type: 'search', placeholder: 'Danie, stolik, nazwa rachunku…' });
        const who = h('select.select', h('option', { value: '' }, 'Wszyscy'));
        const sumEl = h('div.history-sum');
        let data = [];

        const draw = () => {
            const qq = normalize(q.value);
            const f = from.value ? new Date(from.value + 'T00:00:00') : null;
            const t = to.value ? new Date(to.value + 'T23:59:59') : null;
            const rows = data.filter((s) => {
                const d = new Date(String(s.paid_at).replace(' ', 'T'));
                if (f && d < f) return false;
                if (t && d > t) return false;
                if (who.value && String(s.paid_by) !== who.value) return false;
                if (qq) {
                    const hay = normalize([s.table_number, s.bill_label, s.floor_name, s.waiter_name, s.paid_by_name, ...s.items.map((i) => i.dish_name + ' ' + (i.note || ''))].join(' '));
                    if (!hay.includes(qq)) return false;
                }
                return true;
            });
            list.textContent = '';
            const total = rows.reduce((a, s) => a + Number(s.total), 0);
            sumEl.textContent = rows.length + ' ' + plural(rows.length, 'rachunek', 'rachunki', 'rachunków') + ' · ' + money(total);
            if (!rows.length) {
                list.appendChild(h('div.empty', h('div.empty-icon', icon('receipt')), h('h3', 'Brak rachunków'), h('p', 'Zmień filtry albo poczekaj na pierwsze płatności.')));
                return;
            }
            rows.forEach((s, i) => {
                const det = h('details.hist-row', { style: { '--i': Math.min(i, 15) }, class: 'anim-rise' },
                    h('summary',
                        h('span.hr-table', h('span.pt-num', s.table_number), h('span', s.bill_label || s.floor_name)),
                        h('span.hr-when.muted', dateTimeOf(s.paid_at)),
                        h('span.hr-who.muted', s.paid_by_name || '—'),
                        h('b.hr-total.num', money(s.total)),
                        icon('chevron-down', 'hr-chev')
                    ),
                    h('div.hr-items', s.items.map((it) => h('div.ps-line',
                        h('span', it.quantity + '× ' + it.dish_name + (it.note ? ' (' + it.note + ')' : '')),
                        h('span.num', money(Number(it.dish_price) * it.quantity)))))
                );
                list.appendChild(det);
            });
        };

        [from, to, who].forEach((el) => el.addEventListener('change', draw));
        q.addEventListener('input', draw);

        modal({
            title: 'Historia rachunków',
            size: 'wide',
            body: h('div.history',
                h('div.history-filters',
                    h('div.field', h('label', 'Od'), from),
                    h('div.field', h('label', 'Do'), to),
                    h('div.field', h('label', 'Przyjął płatność'), who),
                    h('div.field.grow', h('label', 'Szukaj'), q)
                ),
                sumEl,
                list
            ),
        });

        try {
            const res = await api.get('get_history.php');
            data = res.history || [];
            const people = new Map();
            data.forEach((s) => { if (s.paid_by) people.set(s.paid_by, s.paid_by_name); });
            people.forEach((name, id) => who.appendChild(h('option', { value: String(id) }, name)));
            draw();
        } catch (e) {
            list.textContent = e.message;
        }
    }

    /* ---------------------------------------------------------------- */
    /*  Start                                                             */
    /* ---------------------------------------------------------------- */

    function bind() {
        $('#btn-back').addEventListener('click', () => closeTable());
        $('#btn-history').addEventListener('click', openHistory);
        $('#btn-res').addEventListener('click', () => openReservations());
        $('#btn-res-back').addEventListener('click', () => { switchScreen('floor'); if (location.hash) history.pushState({}, '', location.pathname); renderFloor(true); });
        Reservations.init({
            tables: () => allTables().sort((a, b) => (S.floors.findIndex((f) => f.floor_id === a.floor_id) - S.floors.findIndex((f) => f.floor_id === b.floor_id))
                || String(a.table_number).localeCompare(String(b.table_number), 'pl', { numeric: true })),
            isBusyNow,
            onSeated: () => loadOrders(),
        });
        $('#btn-pass').addEventListener('click', () => $('#pass').classList.toggle('is-open'));
        $('#menu-search').addEventListener('input', (e) => { S.search = e.target.value; renderMenu(true); });
        document.querySelectorAll('#view-switch button').forEach((b) => b.addEventListener('click', () => {
            S.localView = b.dataset.view;
            writeLocal(VIEW_KEY, S.localView);
            renderViewSwitch();
            destroyPlan();
            renderFloor(true);
        }));
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && S.pop) { closePop(); return; }
            if (e.key === 'Escape' && S.tableId && !document.querySelector('.modal-root')) closeTable();
            if (e.key === '/' && S.tableId && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); $('#menu-search').focus(); }
        });
        // liczniki czasu na kartach stolików
        setInterval(() => { if (!S.tableId) { renderFloor(false); renderPop(); } }, 30000);
    }

    Live.on('layout', ({ first }) => { if (!first) loadFloors().catch((e) => toast(e.message, 'error')); });
    Live.on('menu', ({ first }) => { if (!first) loadMenu().catch((e) => toast(e.message, 'error')); });
    Live.on('orders', () => loadOrders().catch((e) => toast(e.message, 'error')));

    document.addEventListener('DOMContentLoaded', async () => {
        bind();
        if (location.hash) history.replaceState({}, '', location.pathname);
        try {
            await Promise.all([loadFloors(), loadMenu()]);
        } catch (e) {
            toast(e.message, 'error');
        }
        Live.start();
    });
})();
