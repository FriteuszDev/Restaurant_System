/* ==========================================================================
   core.js - wspólne narzędzia wszystkich paneli
   API, toasty, okna dialogowe, odświeżanie na żywo, motyw, zegar.
   ========================================================================== */
(function () {
    'use strict';

    const APP = window.APP || {};

    /* ---------------------------------------------------------------- */
    /*  DOM                                                               */
    /* ---------------------------------------------------------------- */

    /**
     * h('div.card#id', {onclick, dataset, style, ...attrs}, ...children)
     * Tekst zawsze trafia jako textContent - brak ryzyka XSS.
     */
    function h(tag, props, ...children) {
        const m = /^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i.exec(tag) || [];
        const el = document.createElement(m[1] || 'div');
        (m[2] || '').replace(/([.#])([\w-]+)/g, (_, t, v) => {
            if (t === '.') el.classList.add(v); else el.id = v;
        });

        if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
            children.unshift(props);
            props = null;
        }

        if (props) {
            for (const [k, v] of Object.entries(props)) {
                if (v === null || v === undefined || v === false) continue;
                if (k === 'class') el.className += (el.className ? ' ' : '') + v;
                else if (k === 'dataset') Object.assign(el.dataset, v);
                else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
                else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
                else if (k === 'text') el.textContent = v;
                else if (k in el && typeof v !== 'string') el[k] = v;
                else el.setAttribute(k, v === true ? '' : v);
            }
        }

        append(el, children);
        return el;
    }

    function append(el, children) {
        for (const c of children.flat(Infinity)) {
            if (c === null || c === undefined || c === false) continue;
            el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
        }
    }

    function icon(name, extra) {
        return h('i', { class: 'fa-solid fa-' + name + (extra ? ' ' + extra : ''), 'aria-hidden': 'true' });
    }

    const $ = (sel, root) => (root || document).querySelector(sel);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

    /* ---------------------------------------------------------------- */
    /*  Formatowanie                                                      */
    /* ---------------------------------------------------------------- */

    const moneyFmt = new Intl.NumberFormat(I18N.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const money = (v) => _t('{0} zł', [moneyFmt.format(Number(v) || 0)]);

    function parseDate(s) {
        if (!s) return null;
        const d = new Date(String(s).replace(' ', 'T'));
        return isNaN(d) ? null : d;
    }

    let serverOffset = 0; // ms: czas serwera - czas przeglądarki
    function serverNow() { return Date.now() + serverOffset; }

    function minutesSince(s) {
        const d = parseDate(s);
        if (!d) return 0;
        return Math.max(0, Math.floor((serverNow() - d.getTime()) / 60000));
    }

    function ago(s) {
        const m = minutesSince(s);
        if (m < 1) return _t('teraz');
        if (m < 60) return _t('{0} min', [m]);
        const hrs = Math.floor(m / 60);
        return _t('{0} h {1} min', [hrs, String(m % 60).padStart(2, '0')]);
    }

    function timeOf(s) {
        const d = parseDate(s);
        return d ? d.toLocaleTimeString(I18N.locale, { hour: '2-digit', minute: '2-digit' }) : '';
    }

    function dateTimeOf(s) {
        const d = parseDate(s);
        return d ? d.toLocaleString(I18N.locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    }

    /** Formy liczby mnogiej - tłumaczenia w lang/*.json jako "forma1|forma2|forma3". */
    const plural = (n, one, few, many) => window._plural(n, one, few, many);

    function normalize(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');
    }

    function asset(path) {
        if (!path) return '';
        if (/^(https?:)?\/\//i.test(path)) return path;
        return (APP.base || '') + String(path).replace(/^\/+/, '');
    }

    /* ---------------------------------------------------------------- */
    /*  API                                                               */
    /* ---------------------------------------------------------------- */

    async function request(endpoint, { method = 'GET', data = null, form = null, query = null } = {}) {
        let url = (APP.api || '../../php/') + endpoint;
        if (query) url += '?' + new URLSearchParams(query).toString();

        const opts = {
            method,
            cache: 'no-store',
            credentials: 'same-origin',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
        };

        if (form) {
            opts.body = form;
        } else if (data) {
            const fd = new FormData();
            for (const [k, v] of Object.entries(data)) {
                if (v === undefined || v === null) continue;
                fd.append(k, typeof v === 'object' && !(v instanceof Blob) ? JSON.stringify(v) : v);
            }
            opts.body = fd;
        }

        let response;
        try {
            response = await fetch(url, opts);
        } catch (e) {
            Live.setOnline(false);
            throw new Error(_t('Brak połączenia z serwerem.'));
        }

        const payload = await response.json().catch(() => null);

        if (response.status === 401) {
            window.location.href = (APP.base || '../../') + 'client/index.php';
            throw new Error(_t('Sesja wygasła.'));
        }
        if (!response.ok || !payload || payload.success !== true) {
            const err = new Error((payload && payload.message) || _t('Coś poszło nie tak. Spróbuj ponownie.'));
            err.status = response.status;
            err.payload = payload;
            throw err;
        }

        return payload;
    }

    const api = {
        get: (endpoint, query) => request(endpoint, { query }),
        post: (endpoint, data) => request(endpoint, { method: 'POST', data }),
        upload: (endpoint, form) => request(endpoint, { method: 'POST', form }),
    };

    /** Wykonuje mutację, pokazuje toast i od razu budzi odświeżanie. */
    async function act(endpoint, data, { success = true, quiet = false } = {}) {
        try {
            const res = await api.post(endpoint, data);
            if (success && !quiet && res.message) toast(res.message, 'ok');
            Live.poke(true);
            return res;
        } catch (e) {
            toast(e.message, 'error');
            throw e;
        }
    }

    /* ---------------------------------------------------------------- */
    /*  Toasty                                                            */
    /* ---------------------------------------------------------------- */

    let toastHost = null;
    function toast(message, kind = 'info', { duration = 3800, html = null } = {}) {
        if (!toastHost) {
            toastHost = h('div.toasts', { role: 'status', 'aria-live': 'polite' });
            document.body.appendChild(toastHost);
        }
        const icons = { ok: 'check', error: 'exclamation', ready: 'bell', info: 'info' };
        const el = h('div.toast.is-' + kind,
            h('span.t-icon', icon(icons[kind] || 'info')),
            h('span.t-text', html || message)
        );
        toastHost.appendChild(el);
        while (toastHost.children.length > 5) toastHost.firstChild.remove();

        const close = () => {
            el.classList.add('is-leaving');
            setTimeout(() => el.remove(), 260);
        };
        el.addEventListener('click', close);
        setTimeout(close, kind === 'error' ? duration + 1500 : duration);
    }

    window.addEventListener('unhandledrejection', (e) => {
        // błędy API są już pokazywane przez act(); tu tylko ciche logowanie
        if (e.reason && !e.reason.status) console.warn(e.reason);
    });

    /* ---------------------------------------------------------------- */
    /*  Okna dialogowe                                                    */
    /* ---------------------------------------------------------------- */

    const openModals = [];

    /**
     * modal({ title, body, wide, actions: [{label, kind, value, icon}], onOpen })
     * Zwraca Promise z wartością klikniętej akcji (null = zamknięto).
     */
    function modal({ title, body, size = '', actions = [], onOpen, dismissable = true, footLeft = null, guard = true }) {
        return new Promise((resolve) => {
            const prevFocus = document.activeElement;
            const content = h('div.modal' + (size ? '.is-' + size : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '' });
            const root = h('div.modal-root', content);

            let done = false;
            let dirty = false;
            let asking = false;
            content.addEventListener('input', (e) => { if (e.target.matches('input, textarea, select')) dirty = true; });
            content.addEventListener('change', (e) => { if (e.target.matches('input[type="file"], select')) dirty = true; });

            /** Zamknięcie bez zapisu: jeśli coś wpisano, zapytaj. */
            const dismiss = async () => {
                if (done || asking) return;
                if (guard && dirty) {
                    asking = true;
                    const ok = await confirmDialog(_t('Odrzucić wpisane dane?'), _t('Zmiany w tym oknie nie zostały zapisane.'), { ok: _t('Odrzuć'), kind: 'danger' });
                    asking = false;
                    if (!ok) return;
                }
                close(null);
            };

            const close = (value) => {
                if (done) return;
                done = true;
                root.classList.add('is-closing');
                openModals.splice(openModals.indexOf(api), 1);
                setTimeout(() => {
                    root.remove();
                    if (prevFocus && prevFocus.focus) prevFocus.focus();
                }, 150);
                resolve(value);
            };
            const api = { close, dismiss, root, content };

            const head = h('div.modal-head',
                h('h2', title || ''),
                dismissable ? h('button.icon-btn', { type: 'button', 'aria-label': _t('Zamknij'), onclick: () => dismiss() }, icon('xmark')) : null
            );
            const bodyEl = h('div.modal-body');
            if (typeof body === 'string') bodyEl.appendChild(h('p.modal-text', body));
            else if (body) append(bodyEl, [body]);

            content.append(head, bodyEl);

            if (actions.length || footLeft) {
                const foot = h('div.modal-foot');
                if (footLeft) { foot.appendChild(footLeft); foot.appendChild(h('span.spacer')); }
                actions.forEach((a) => {
                    const btn = h('button.btn' + (a.kind ? '.btn-' + a.kind : ''), { type: a.submit ? 'submit' : 'button' },
                        a.icon ? icon(a.icon) : null, a.label);
                    btn.addEventListener('click', async () => {
                        if (!a.handler && (a.value === null || a.value === undefined) && a.kind === 'ghost' && /^Anuluj$/.test(a.label)) {
                            dismiss();
                            return;
                        }
                        if (a.handler) {
                            btn.disabled = true;
                            try {
                                const r = await a.handler(api);
                                if (r !== false) close(a.value !== undefined ? a.value : r);
                            } catch (e) {
                                /* handler sam pokazał błąd */
                            } finally {
                                btn.disabled = false;
                            }
                        } else {
                            close(a.value !== undefined ? a.value : true);
                        }
                    });
                    foot.appendChild(btn);
                });
                content.appendChild(foot);
            }

            root.addEventListener('mousedown', (e) => {
                if (e.target === root && dismissable) dismiss();
            });

            document.body.appendChild(root);
            openModals.push(api);

            requestAnimationFrame(() => {
                const focusable = content.querySelector('[autofocus], .modal-body input, .modal-body select, .modal-body textarea, .modal-foot .btn-primary, .modal-foot .btn-danger');
                if (focusable) focusable.focus();
            });

            if (onOpen) onOpen(api);
        });
    }

    document.addEventListener('keydown', (e) => {
        if (!openModals.length) return;
        const top = openModals[openModals.length - 1];
        if (e.key === 'Escape') {
            e.preventDefault();
            top.dismiss();
        }
        if (e.key === 'Enter' && !e.shiftKey && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') {
            const primary = top.content.querySelector('.modal-foot .btn-primary, .modal-foot .btn-danger, .modal-foot .btn-ok');
            if (primary && top.content.contains(e.target)) {
                e.preventDefault();
                primary.click();
            }
        }
    });

    function confirmDialog(title, text, { ok = _t('Potwierdź'), kind = 'primary', icon: ic = null } = {}) {
        return modal({
            title,
            guard: false,
            body: text,
            actions: [
                { label: _t('Anuluj'), kind: 'ghost', value: false },
                { label: ok, kind, value: true, icon: ic },
            ],
        }).then((v) => v === true);
    }

    function promptDialog(title, { label = '', value = '', placeholder = '', ok = _t('Zapisz'), maxLength = 100, hint = '', validate: rule = null } = {}) {
        const input = bindLabel(h('input.input', { type: 'text', value, placeholder, maxLength, autofocus: true }), maxLength);
        return modal({
            title,
            body: h('div.field', label ? h('label', label) : null, input, hint ? h('span.hint', hint) : null),
            actions: [
                { label: _t('Anuluj'), kind: 'ghost', value: null },
                { label: ok, kind: 'primary', handler: () => {
                    const v = input.value.trim().replace(/\s{2,}/g, ' ');
                    if (rule) {
                        const msg = rule(v);
                        if (msg) return invalid(input, msg);
                    }
                    return v;
                } },
            ],
            onOpen: () => { input.select(); },
        });
    }

    /* ---------------------------------------------------------------- */
    /*  Walidacja formularzy (te same zasady sprawdza serwer)             */
    /* ---------------------------------------------------------------- */

    const NAME_RE = /^\p{L}[\p{L} '\-.]{1,49}$/u;

    function phoneDigits(v) {
        let d = String(v || '').replace(/\D/g, '');
        const t = String(v || '').trim();
        if (t.startsWith('+48')) d = d.slice(2);
        else if (t.startsWith('0048')) d = d.slice(4);
        return d;
    }

    const check = {
        required: (v, label) => (String(v || '').trim() ? null : _t('Uzupełnij pole „{0}”.', [label])),
        name: (v, label) => (NAME_RE.test(String(v || '').trim()) ? null : _t('{0}: 2-50 liter (dozwolone spacja, myślnik i apostrof).', [label])),
        phone: (v) => (/^[0-9 +\-()]*$/.test(v || '') && phoneDigits(v).length === 9 ? null : _t('Numer telefonu musi mieć dokładnie 9 cyfr (np. 600 100 200).')),
        price: (v) => (/^\d{1,5}([.,]\d{1,2})?$/.test(String(v || '').replace(/\s/g, '')) ? null : _t('Cena: od 0 do 99 999,99 zł, najwyżej 2 miejsca po przecinku (np. 24,50).')),
        label: (v, label, min = 2, max = 50) => {
            const t = String(v || '').trim();
            if (t.length < min || t.length > max) return _t('{0}: od {1} do {2} znaków.', [label, min, max]);
            if (/[<>]/.test(t)) return _t('{0}: bez znaków < >.', [label]);
            return null;
        },
        table: (v) => (/^[\p{L}\d][\p{L}\d\-\/]{0,9}$/u.test(String(v || '').trim()) ? null : _t('Numer stolika: 1-10 znaków, tylko litery, cyfry, myślnik lub ukośnik.')),
        password: (v, optional) => {
            if (optional && !v) return null;
            const n = new TextEncoder().encode(v || '').length;
            return n >= 4 && n <= 72 ? null : _t('Hasło musi mieć od 4 do 72 znaków.');
        },
        int: (v, label, min, max) => {
            const n = Number(v);
            return Number.isInteger(n) && n >= min && n <= max ? null : _t('{0}: od {1} do {2}.', [label, min, max]);
        },
    };

    /** Zaznacza pole jako błędne i pokazuje komunikat pod nim. */
    function invalid(input, msg) {
        const field = input.closest('.field') || input.parentElement;
        input.classList.add('is-invalid');
        input.setAttribute('aria-invalid', 'true');
        let err = field.querySelector('.field-error');
        if (!err) { err = h('span.field-error', { role: 'alert' }); field.appendChild(err); }
        err.textContent = msg;
        err.classList.remove('shake'); void err.offsetWidth; err.classList.add('shake');
        if (input.focus) input.focus();
        const clear = () => {
            input.classList.remove('is-invalid');
            input.removeAttribute('aria-invalid');
            err.remove();
            input.removeEventListener('input', clear);
            input.removeEventListener('change', clear);
        };
        input.addEventListener('input', clear);
        input.addEventListener('change', clear);
        return false;
    }

    /** validate([[input, 'name', 'Imię'], [input, 'phone'], ...]) - pierwszy błąd pokazuje przy polu. */
    function validate(rules) {
        for (const [input, rule, ...args] of rules) {
            const msg = typeof rule === 'function' ? rule(input.value) : check[rule](input.value, ...args);
            if (msg) return invalid(input, msg);
        }
        return true;
    }

    /** Pole telefonu: tylko cyfry, maks. 9 (plus opcjonalne +48), formatowanie „600 100 200”. */
    function bindPhone(input) {
        input.type = 'tel';
        input.inputMode = 'tel';
        input.maxLength = 16;
        input.autocomplete = 'off';
        input.placeholder = input.placeholder || '600 100 200';
        input.addEventListener('input', () => {
            const t = input.value.trimStart();
            if (t === '+' || t === '+4') return; // użytkownik wpisuje prefiks
            let prefix = '';
            let rest = t;
            if (t.startsWith('+48')) { prefix = '+48 '; rest = t.slice(3); }
            const d = rest.replace(/\D/g, '').slice(0, 9);
            const next = prefix + d.replace(/(\d{3})(?=\d)/g, '$1 ');
            if (next !== input.value) input.value = next;
        });
        if (input.value) input.dispatchEvent(new Event('input'));
        return input;
    }

    /** Pole ceny: cyfry i jeden przecinek, maks. 5 cyfr przed i 2 po przecinku. */
    function bindPrice(input) {
        input.inputMode = 'decimal';
        input.maxLength = 8;
        input.addEventListener('input', () => {
            let v = input.value.replace(/\./g, ',').replace(/[^\d,]/g, '');
            const i = v.indexOf(',');
            if (i !== -1) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, '').slice(0, 2);
            const [a, b] = v.split(',');
            input.value = a.slice(0, 5) + (b !== undefined ? ',' + b : '');
        });
        return input;
    }

    /** Pole imienia / nazwiska: usuwa cyfry i symbole już przy pisaniu. */
    function bindName(input) {
        input.maxLength = 50;
        input.autocomplete = 'off';
        input.addEventListener('input', () => {
            const v = input.value.replace(/[^\p{L} '\-.]/gu, '').replace(/^\s+/, '').replace(/\s{2,}/g, ' ');
            if (v !== input.value) input.value = v;
        });
        return input;
    }

    /** Pole tekstowe bez znaków < > (nazwy, etykiety). */
    function bindLabel(input, max) {
        if (max) input.maxLength = max;
        input.addEventListener('input', () => {
            const v = input.value.replace(/[<>]/g, '');
            if (v !== input.value) input.value = v;
        });
        return input;
    }

    /* ---------------------------------------------------------------- */
    /*  Odświeżanie na żywo                                               */
    /* ---------------------------------------------------------------- */

    const Live = (() => {
        const handlers = {};           // scope -> [fn]
        let versions = null;
        let timer = null;
        let busy = false;
        let failures = 0;
        let channel = null;

        try { channel = new BroadcastChannel('restaurant-live'); } catch (e) { channel = null; }
        if (channel) channel.onmessage = () => poke();

        function on(scope, fn) {
            (handlers[scope] = handlers[scope] || []).push(fn);
        }

        function setOnline(ok) {
            const dot = document.getElementById('live-dot');
            if (!dot) return;
            dot.classList.toggle('is-off', !ok);
            dot.title = ok ? _t('Połączono - zmiany pojawiają się na żywo') : _t('Brak połączenia - ponawiam...');
            const label = dot.querySelector('span');
            if (label) label.textContent = ok ? _t('Na żywo') : _t('Offline');
        }

        async function tick() {
            if (busy) return;
            busy = true;
            try {
                const res = await api.get('sync.php');
                failures = 0;
                setOnline(true);

                const st = Date.parse(String(res.server_time).replace(' ', 'T'));
                if (!isNaN(st)) serverOffset = st - Date.now();

                if (res.perm && APP.perm && res.perm !== APP.perm) {
                    toast(_t('Twoje uprawnienia się zmieniły - odświeżam stronę.'), 'info');
                    setTimeout(() => window.location.reload(), 1200);
                    return;
                }
                // Zmiana języka (domyślnego albo własnego z innego urządzenia) - przeładuj,
                // chyba że strona ma niewysłane dane (np. koszyk kelnera) - wtedy przy następnej okazji.
                if (res.lang && res.lang !== I18N.lang && !(window.RS_busy && window.RS_busy())) {
                    toast(_t('Zmieniono język - odświeżam stronę.'), 'info');
                    setTimeout(() => window.location.reload(), 1200);
                    return;
                }
                if (res.theme && res.theme !== document.documentElement.dataset.theme) {
                    Theme.apply(res.theme);
                }
                applyBrand(res.restaurant, res.logo);

                const changed = [];
                for (const [scope, v] of Object.entries(res.versions || {})) {
                    if (!versions || versions[scope] !== v) changed.push(scope);
                }
                const first = versions === null;
                versions = res.versions || {};

                for (const scope of changed) {
                    (handlers[scope] || []).forEach((fn) => {
                        try { fn({ first }); } catch (e) { console.error(e); }
                    });
                }
            } catch (e) {
                failures++;
                if (failures >= 2) setOnline(false);
            } finally {
                busy = false;
                schedule();
            }
        }

        function schedule() {
            clearTimeout(timer);
            const base = document.hidden ? 6000 : 1500;
            timer = setTimeout(tick, failures ? Math.min(10000, base * (failures + 1)) : base);
        }

        function poke(broadcast = false) {
            clearTimeout(timer);
            if (broadcast && channel) channel.postMessage('poke');
            setTimeout(tick, 30);
        }

        function start() {
            document.addEventListener('visibilitychange', () => { if (!document.hidden) poke(); });
            window.addEventListener('online', () => poke());
            tick();
        }

        return { on, start, poke, setOnline };
    })();

    /* ---------------------------------------------------------------- */
    /*  Motyw                                                             */
    /* ---------------------------------------------------------------- */

    const Theme = {
        apply(id) {
            const root = document.documentElement;
            if (root.dataset.theme === id) return;
            const url = (APP.fonts || {})[id];
            const link = document.getElementById('theme-font');
            if (url && link) {
                const next = document.createElement('link');
                next.rel = 'stylesheet';
                next.href = url;
                next.id = 'theme-font';
                next.onload = () => link.remove();
                link.removeAttribute('id');
                document.head.appendChild(next);
            }
            root.classList.add('theme-switching');
            root.dataset.theme = id;
            APP.theme = id;
            setTimeout(() => root.classList.remove('theme-switching'), 600);
            document.dispatchEvent(new CustomEvent('themechange', { detail: id }));
        },
    };

    /* ---------------------------------------------------------------- */
    /*  Dźwięk powiadomienia (bez plików - WebAudio)                      */
    /* ---------------------------------------------------------------- */

    let audioCtx = null;
    function chime() {
        try {
            audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
            const now = audioCtx.currentTime;
            [880, 1318.5].forEach((freq, i) => {
                const o = audioCtx.createOscillator();
                const g = audioCtx.createGain();
                o.type = 'sine';
                o.frequency.value = freq;
                g.gain.setValueAtTime(0.0001, now + i * 0.12);
                g.gain.exponentialRampToValueAtTime(0.18, now + i * 0.12 + 0.02);
                g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.5);
                o.connect(g).connect(audioCtx.destination);
                o.start(now + i * 0.12);
                o.stop(now + i * 0.12 + 0.55);
            });
        } catch (e) { /* brak dźwięku to nie problem */ }
    }
    // Przeglądarki odblokowują dźwięk dopiero po interakcji.
    document.addEventListener('pointerdown', () => {
        if (!audioCtx) {
            try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* */ }
        } else if (audioCtx.state === 'suspended') audioCtx.resume();
    }, { once: false, passive: true });

    /* ---------------------------------------------------------------- */
    /*  Zegar + nazwa restauracji na żywo                                 */
    /* ---------------------------------------------------------------- */

    function startClock() {
        const el = document.getElementById('clock');
        if (!el) return;
        const draw = () => {
            el.textContent = new Date().toLocaleTimeString(I18N.locale, { hour: '2-digit', minute: '2-digit' });
        };
        draw();
        setInterval(draw, 10000);
    }

    /** Nazwa i logo restauracji zmienione w konfiguracji - aktualizacja bez przeładowania. */
    let brandState = null;
    function applyBrand(name, logo) {
        const key = (name || '') + '|' + (logo || '');
        if (brandState === null) { brandState = key; return; }
        if (brandState === key) return;
        brandState = key;
        APP.restaurant = name;
        $$('[data-live="restaurant-name"]').forEach((el) => { el.textContent = name; });
        $$('.brand-mark').forEach((el) => {
            let next;
            if (logo) {
                next = h('img', { class: el.className.replace('is-mono', '').trim(), src: asset(logo), alt: '' });
            } else {
                const init = String(name || 'R').trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase();
                next = h('span', { class: el.className.replace('is-mono', '').trim() + ' is-mono', 'aria-hidden': 'true' }, init || 'R');
            }
            el.replaceWith(next);
        });
        const fav = document.querySelector('link[rel="icon"]');
        if (fav && logo) fav.href = asset(logo);
        document.dispatchEvent(new CustomEvent('brandchange', { detail: { name, logo } }));
    }

    /** Zmiana kolejności z animacją FLIP (płynne przesuwanie kart). */
    function flip(container, mutate) {
        const before = new Map();
        container.querySelectorAll('[data-key]').forEach((el) => before.set(el.dataset.key, el.getBoundingClientRect()));
        mutate();
        container.querySelectorAll('[data-key]').forEach((el) => {
            const prev = before.get(el.dataset.key);
            if (!prev) return;
            const now = el.getBoundingClientRect();
            const dx = prev.left - now.left;
            const dy = prev.top - now.top;
            if (!dx && !dy) return;
            el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
        });
    }

    window.UI = {
        h, icon, $, $$, append,
        money, parseDate, minutesSince, ago, timeOf, dateTimeOf, plural, normalize, asset, serverNow,
        api, act, toast, modal, confirm: confirmDialog, prompt: promptDialog,
        check, validate, invalid, bindPhone, bindPrice, bindName, bindLabel,
        Live, Theme, chime, flip,
    };

    /* ---------------------------------------------------------------- */
    /*  Język interfejsu (klik w swoje imię w górnym pasku)               */
    /* ---------------------------------------------------------------- */
    function languageName(code) {
        const l = (I18N.languages || []).find((x) => x.code === code);
        return l ? l.native : code;
    }

    async function openLanguagePicker() {
        const own = APP.langOwn || '';
        const pick = (code) => modalApi.close(code);
        const opt = (code, title, sub) => h('button.lang-opt', {
            type: 'button',
            class: (own === code ? 'is-current' : ''),
            onclick: () => pick(code),
        }, h('span.lang-text', h('b', title), sub ? h('span.muted', sub) : null), own === code ? icon('check') : null);

        const list = h('div.lang-list',
            opt('', _t('Domyślny restauracji'), languageName(I18N.default)),
            ...(I18N.languages || []).map((l) => opt(l.code, l.native, l.native !== l.name ? l.name : ''))
        );
        const modalApi = {};
        const p = modal({
            title: _t('Język interfejsu'),
            guard: false,
            body: h('div', h('p.muted.lang-hint', _t('Zmienia język tylko dla Ciebie, na każdym urządzeniu, na którym się logujesz.')), list),
            actions: [{ label: _t('Anuluj'), kind: 'ghost', value: null }],
            onOpen: (api) => { modalApi.close = api.close; },
        });
        const code = await p;
        if (code === null || code === undefined || code === false || code === own) return;
        try {
            await act('set_language.php', { language: code }, { success: false });
            window.location.reload();
        } catch (e) { /* komunikat pokazał act() */ }
    }

    document.addEventListener('DOMContentLoaded', () => {
        startClock();
        const chip = document.getElementById('user-chip');
        if (chip) chip.addEventListener('click', openLanguagePicker);
    });
})();
