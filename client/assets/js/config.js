// Panel konfiguracji
(function () {
    'use strict';

    const { h, icon, $, $$, money, plural, normalize, asset, api, act, toast, modal, confirm, prompt, Live, Theme, check, validate, invalid, bindPrice, bindName, bindLabel } = window.UI;
    const APP = window.APP;
    const CAN = APP.can;

    const S = {
        data: null,
        section: null,
        menuQuery: '',
        menuCat: 'all',
        planner: null,
        fontsLoaded: false,
    };

    const main = () => $('#cfg-main');

    // Dane

    let loading = null;
    async function loadData() {
        if (loading) return loading;
        loading = api.get('get_config_data.php').then((res) => { S.data = res; return res; }).finally(() => { loading = null; });
        return loading;
    }

    function refresh(sections) {
        const flagsBefore = S.data ? JSON.stringify(S.data.grades.map((g) => [g.grade_id, g.flags])) : '';
        loadData().then(() => {
            if (S.section === 'grades' && sections.includes('grades')) {
                const flagsNow = JSON.stringify(S.data.grades.map((g) => [g.grade_id, g.flags]));
                if (!gradesDirty()) discardGrades();
                else if (flagsNow !== flagsBefore) G.remote = true;
            }
            if (sections.includes(S.section)) render(false);
        }).catch((e) => toast(e.message, 'error'));
    }

    // Nawigacja

    async function go(section, push = true) {
        if (!APP.sections.includes(section)) section = APP.sections[0];
        if (S.section === section) return;
        if (S.section === 'floor' && S.planner && S.planner.isDirty()) {
            const ok = await S.planner.resolveDirty();
            if (!ok) { history.replaceState(null, '', '#floor'); return; }
        }
        if (S.section === 'grades' && gradesDirty()) {
            const choice = await modal({
                title: _t('Niezapisane uprawnienia'),
                body: _t('Masz {0} {1} w stanowiskach. Co zrobić przed przejściem dalej?', [changeCount(), plural(changeCount(), 'niezapisaną zmianę', 'niezapisane zmiany', 'niezapisanych zmian')]),
                actions: [
                    { label: _t('Odrzuć zmiany'), kind: 'ghost', value: 'discard' },
                    { label: _t('Zapisz'), kind: 'primary', icon: 'floppy-disk', value: 'save' },
                ],
            });
            if (choice === 'save' && !(await saveGrades())) { history.replaceState(null, '', '#grades'); return; }
            if (choice === 'discard') discardGrades();
            if (!choice) { history.replaceState(null, '', '#grades'); return; }
        }
        if (section === 'grades') { animateGrades = true; if (!gradesDirty()) discardGrades(); }
        if (S.planner && section !== 'floor') { S.planner.destroy(); S.planner = null; }
        if (S.section === 'stats' && section !== 'stats' && window.Stats) Stats.unmount();
        S.section = section;
        $$('.cfg-link').forEach((a) => a.classList.toggle('is-active', a.dataset.section === section));
        if (push) history.replaceState(null, '', '#' + section);
        document.querySelector('.config').dataset.section = section;
        render(true);
    }

    function render(animate) {
        const m = main();
        if (S.section === 'floor') {
            if (!S.planner) {
                m.textContent = '';
                const wrap = h('div.cfg-floor');
                m.appendChild(wrap);
                S.planner = PlannerUI.mount(wrap);
            }
            return;
        }
        if (S.section === 'stats') {
            // Statystyki mają własne dane i odświeżanie - montujemy raz.
            if (animate || !m.querySelector('.st')) Stats.mount(m);
            return;
        }
        if (!S.data) return;
        const scroll = m.scrollTop;
        m.textContent = '';
        const view = ({
            menu: viewMenu, categories: viewCategories, employees: viewEmployees,
            grades: viewGrades, appearance: viewAppearance, settings: viewSettings,
        })[S.section];
        const el = view ? view() : h('div');
        if (animate) el.classList.add('anim-fade');
        m.appendChild(el);
        if (!animate) m.scrollTop = scroll;
    }

    function sectionHead(title, desc, ...actions) {
        return h('header.sec-head',
            h('div', h('h1', title), desc ? h('p.muted', desc) : null),
            h('div.sec-actions', actions)
        );
    }

    function noPerm(text) {
        return h('span.perm-note', icon('lock'), ' ' + text);
    }

    // Menu

    function viewMenu() {
        const { dishes, categories } = S.data;
        const wrap = h('section.sec');
        wrap.appendChild(sectionHead(_t('Menu'), _t('{0} {1} w {2} {3}', [dishes.length, plural(dishes.length, 'danie', 'dania', 'dań'), categories.length, plural(categories.length, 'kategorii', 'kategoriach', 'kategoriach')]),
            CAN.add_dishes ? h('button.btn.btn-primary', { type: 'button', onclick: () => dishForm(null) }, icon('plus'), _t('Dodaj danie')) : noPerm(_t('Brak uprawnień do dodawania'))
        ));

        const search = h('input.input', { type: 'search', placeholder: _t('Szukaj w menu…'), value: S.menuQuery });
        search.addEventListener('input', () => { S.menuQuery = search.value; drawList(); });
        const chips = h('div.chip-row');
        const mkChip = (id, label, n) => h('button.chip', { type: 'button', class: S.menuCat === id ? 'is-active' : '', onclick: () => { S.menuCat = id; render(false); } }, label, h('span.count', String(n)));
        chips.appendChild(mkChip('all', _t('Wszystko'), dishes.length));
        categories.forEach((c) => chips.appendChild(mkChip(c.category_id, c.category_name, dishes.filter((d) => d.category_id === c.category_id).length)));
        const uncategorized = dishes.filter((d) => !d.category_id).length;
        if (uncategorized) chips.appendChild(mkChip('none', _t('Bez kategorii'), uncategorized));

        wrap.appendChild(h('div.toolbar', h('label.input-icon.tb-search', icon('magnifying-glass'), search), chips));

        const list = h('div.dish-list');
        wrap.appendChild(list);

        function drawList() {
            list.textContent = '';
            const q = normalize(S.menuQuery);
            let items = dishes;
            if (S.menuCat === 'none') items = items.filter((d) => !d.category_id);
            else if (S.menuCat !== 'all') items = items.filter((d) => d.category_id === S.menuCat);
            if (q) items = items.filter((d) => normalize(d.dish_name + ' ' + d.dish_desc + ' ' + (d.category_name || '')).includes(q));

            if (!dishes.length) {
                list.appendChild(h('div.empty', h('div.empty-icon', icon('utensils')), h('h3', _t('Menu jest puste')), h('p', _t('Dodaj pierwsze danie — od razu pojawi się u kelnerów.')),
                    CAN.add_dishes ? h('button.btn.btn-primary', { type: 'button', onclick: () => dishForm(null) }, icon('plus'), _t('Dodaj danie')) : null));
                return;
            }
            if (!items.length) {
                list.appendChild(h('div.empty', h('div.empty-icon', icon('magnifying-glass')), h('h3', _t('Nic nie znaleziono'))));
                return;
            }

            const groups = new Map();
            items.forEach((d) => {
                const k = d.category_name || _t('Bez kategorii');
                if (!groups.has(k)) groups.set(k, []);
                groups.get(k).push(d);
            });
            let i = 0;
            groups.forEach((arr, name) => {
                const g = h('div.dish-group', h('h3.group-title', name, h('span.faint', ' · ' + arr.length)));
                arr.forEach((d) => {
                    g.appendChild(h('div.dish-row.anim-rise', { style: { '--i': Math.min(i++, 20) } },
                        d.image ? h('span.dr-img', { style: { backgroundImage: `url("${asset(d.image)}")` } }) : h('span.dr-img.is-empty', icon('utensils')),
                        h('div.dr-text', h('b', d.dish_name), d.dish_desc ? h('span.muted', d.dish_desc) : null),
                        h('span.dr-price.num', money(d.dish_price)),
                        h('div.dr-acts',
                            CAN.edit_dishes ? h('button.icon-btn', { type: 'button', title: _t('Edytuj'), onclick: () => dishForm(d) }, icon('pen')) : null,
                            CAN.delete_dishes ? h('button.icon-btn', { type: 'button', title: _t('Usuń'), onclick: () => deleteDish(d) }, icon('trash-can')) : null
                        )
                    ));
                });
                list.appendChild(g);
            });
        }
        drawList();
        return wrap;
    }

    function categorySelect(selected) {
        const sel = h('select.select', { name: 'category_id' }, h('option', { value: '0' }, _t('Bez kategorii')));
        S.data.categories.forEach((c) => sel.appendChild(h('option', { value: String(c.category_id), selected: c.category_id === selected }, c.category_name)));
        return sel;
    }

    function dishForm(d) {
        const name = bindLabel(h('input.input', { name: 'dish_name', maxLength: 100, value: d ? d.dish_name : '', required: true, autofocus: true }), 100);
        const price = bindPrice(h('input.input.num', { name: 'dish_price', value: d ? String(d.dish_price).replace('.', ',') : '', placeholder: '0,00' }));
        const cat = categorySelect(d ? d.category_id : (typeof S.menuCat === 'number' ? S.menuCat : null));
        const desc = h('textarea.textarea', { name: 'dish_desc', maxLength: 500, placeholder: _t('Skład, gramatura, alergeny…') }, d ? d.dish_desc : '');
        bindLabel(desc, 500);
        const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
        let removeImage = false;
        const preview = h('div.img-drop', { class: d && d.image ? 'has-img' : '', style: d && d.image ? { backgroundImage: `url("${asset(d.image)}")` } : {} },
            h('span.img-drop-txt', icon('image'), _t(' Zdjęcie (opcjonalnie)')),
        );
        const removeBtn = h('button.btn.btn-ghost.btn-sm', { type: 'button', hidden: !(d && d.image), onclick: () => {
            removeImage = true; file.value = ''; preview.style.backgroundImage = ''; preview.classList.remove('has-img'); removeBtn.hidden = true;
        } }, icon('xmark'), _t('Usuń zdjęcie'));
        preview.addEventListener('click', () => file.click());
        file.addEventListener('change', () => {
            const f = file.files[0];
            if (!f) return;
            if (f.size > 5 * 1024 * 1024) { toast(_t('Zdjęcie może mieć maksymalnie 5 MB.'), 'error'); file.value = ''; return; }
            const url = URL.createObjectURL(f);
            preview.style.backgroundImage = `url("${url}")`;
            preview.classList.add('has-img');
            removeBtn.hidden = false;
            removeImage = false;
        });

        modal({
            title: d ? _t('Edytuj danie') : _t('Nowe danie'),
            body: h('div.form-grid',
                h('div.field.span-2', h('label', _t('Nazwa')), name),
                h('div.field', h('label', _t('Cena ({0})', [UI.currency.symbol])), price),
                h('div.field', h('label', _t('Kategoria')), cat),
                h('div.field.span-2', h('label', _t('Opis')), desc),
                h('div.field.span-2', preview, file, removeBtn)
            ),
            actions: [
                { label: _t('Anuluj'), kind: 'ghost', value: null },
                { label: d ? _t('Zapisz') : _t('Dodaj danie'), kind: 'primary', icon: 'check', handler: async () => {
                    if (!validate([[name, 'label', _t('Nazwa dania'), 2, 100], [price, 'price']])) return false;
                    const p = price.value.trim().replace(',', '.');
                    const fd = new FormData();
                    if (d) fd.append('dish_id', d.dish_id);
                    fd.append('dish_name', name.value.trim());
                    fd.append('dish_price', p);
                    fd.append('category_id', cat.value);
                    fd.append('dish_desc', desc.value.trim());
                    if (file.files[0]) fd.append('image', file.files[0]);
                    if (removeImage) fd.append('remove_image', '1');
                    try {
                        const r = await api.upload(d ? 'edit_dish.php' : 'add_dish.php', fd);
                        toast(r.message, 'ok');
                        Live.poke(true);
                        refresh(['menu', 'categories']);
                        return true;
                    } catch (e) { toast(e.message, 'error'); return false; }
                } },
            ],
        });
    }

    async function deleteDish(d) {
        if (!(await confirm(_t('Usunąć „{0}”?', [d.dish_name]), _t('Danie zniknie z menu. Rachunki, na których już jest, pozostaną bez zmian.'), { ok: _t('Usuń'), kind: 'danger', icon: 'trash-can' }))) return;
        try { await act('delete_dish.php', { dish_id: d.dish_id }); refresh(['menu']); } catch (e) { /* */ }
    }

    // Kategorie

    function viewCategories() {
        const { categories, dishes } = S.data;
        const wrap = h('section.sec');
        wrap.appendChild(sectionHead(_t('Kategorie'), _t('Grupują dania w menu kelnera, np. Zupy, Dania główne, Napoje.'),
            CAN.add_dishes ? h('button.btn.btn-primary', { type: 'button', onclick: addCategory }, icon('plus'), _t('Dodaj kategorię')) : null));

        if (!categories.length) {
            wrap.appendChild(h('div.empty', h('div.empty-icon', icon('layer-group')), h('h3', _t('Brak kategorii')), h('p', _t('Dodaj pierwszą kategorię, np. „Zupy”.'))));
            return wrap;
        }
        const list = h('div.cat-grid');
        categories.forEach((c, i) => {
            const n = dishes.filter((d) => d.category_id === c.category_id).length;
            list.appendChild(h('div.cat-card.anim-pop', { style: { '--i': i } },
                h('div.cc-text', h('b', c.category_name), h('span.muted', n + ' ' + plural(n, 'danie', 'dania', 'dań'))),
                h('div.dr-acts',
                    CAN.edit_dishes ? h('button.icon-btn', { type: 'button', title: _t('Zmień nazwę'), onclick: () => renameCategory(c) }, icon('pen')) : null,
                    CAN.delete_dishes ? h('button.icon-btn', { type: 'button', title: _t('Usuń'), onclick: () => deleteCategory(c, n) }, icon('trash-can')) : null
                )
            ));
        });
        wrap.appendChild(list);
        return wrap;
    }

    async function addCategory() {
        const name = await prompt(_t('Nowa kategoria'), { label: _t('Nazwa'), placeholder: _t('np. Desery'), maxLength: 50, ok: _t('Dodaj'), validate: (v) => check.label(v, _t('Nazwa kategorii'), 2, 50) });
        if (!name) return;
        try { await act('add_category.php', { category_name: name }); refresh(['categories', 'menu']); } catch (e) { /* */ }
    }

    async function renameCategory(c) {
        const name = await prompt(_t('Zmień nazwę kategorii'), { label: _t('Nazwa'), value: c.category_name, maxLength: 50, validate: (v) => check.label(v, _t('Nazwa kategorii'), 2, 50) });
        if (!name || name === c.category_name) return;
        try { await act('edit_category.php', { category_id: c.category_id, category_name: name }); refresh(['categories', 'menu']); } catch (e) { /* */ }
    }

    async function deleteCategory(c, n) {
        if (!(await confirm(_t('Usunąć kategorię „{0}”?', [c.category_name]), n ? _t('{0} {1} do „Bez kategorii”. Dania nie zostaną usunięte.', [n, plural(n, 'danie trafi', 'dania trafią', 'dań trafi')]) : _t('Kategoria jest pusta.'), { ok: _t('Usuń'), kind: 'danger' }))) return;
        try { await act('delete_category.php', { category_id: c.category_id }); refresh(['categories', 'menu']); } catch (e) { /* */ }
    }

    // Pracownicy

    function viewEmployees() {
        const { employees } = S.data;
        const wrap = h('section.sec');
        wrap.appendChild(sectionHead(_t('Pracownicy'), _t('{0} {1} może się logować do systemu.', [employees.length, plural(employees.length, 'osoba', 'osoby', 'osób')]),
            CAN.add_employees ? h('button.btn.btn-primary', { type: 'button', onclick: () => employeeForm(null) }, icon('user-plus'), _t('Dodaj pracownika')) : null));

        const card = h('div.card.table-card-wrap');
        const tbl = h('table.data-table',
            h('thead', h('tr', h('th', _t('Pracownik')), h('th', _t('Stanowisko')), h('th', _t('ID logowania')), h('th.actions', ''))),
        );
        const tb = h('tbody');
        employees.forEach((e) => {
            const name = e.employee_name + ' ' + e.employee_surname;
            const me = e.employee_id === S.data.me;
            tb.appendChild(h('tr', { 'data-employee': String(e.employee_id) },
                h('td', h('div.person', h('span.avatar', name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()), h('b', name), me ? h('span.badge.badge-accent', _t('Ty')) : null)),
                h('td', e.grade_name ? h('span.badge', e.grade_name) : h('span.faint', '—')),
                h('td.num.muted', '#' + e.employee_id),
                h('td.actions',
                    CAN.edit_employees ? h('button.icon-btn', { type: 'button', title: _t('Edytuj'), onclick: () => employeeForm(e) }, icon('pen')) : null,
                    CAN.delete_employees && !me ? h('button.icon-btn', { type: 'button', title: _t('Usuń'), onclick: () => deleteEmployee(e) }, icon('trash-can')) : null
                )
            ));
        });
        tbl.appendChild(tb);
        card.appendChild(tbl);
        wrap.appendChild(card);
        return wrap;
    }

    function employeeForm(e) {
        const name = bindName(h('input.input', { maxLength: 50, value: e ? e.employee_name : '', autofocus: true }));
        const surname = bindName(h('input.input', { maxLength: 50, value: e ? e.employee_surname : '' }));
        const grade = h('select.select');
        S.data.grades.forEach((g) => grade.appendChild(h('option', { value: String(g.grade_id), selected: e && e.grade_id === g.grade_id }, g.grade_name)));
        const pw = h('input.input', { type: 'password', autocomplete: 'new-password', maxLength: 72, placeholder: e ? _t('Zostaw puste, aby nie zmieniać') : _t('4-72 znaki') });
        const defName = ((I18N.languages || []).find((l) => l.code === S.data.settings.language) || {}).native || S.data.settings.language;
        const lang = h('select.select', h('option', { value: '' }, _t('Domyślny restauracji ({0})', [defName])));
        (I18N.languages || []).forEach((l) => lang.appendChild(h('option', { value: l.code, selected: !!e && e.language === l.code }, l.native)));

        modal({
            title: e ? _t('Edytuj pracownika') : _t('Nowy pracownik'),
            body: h('div.form-grid',
                h('div.field', h('label', _t('Imię')), name),
                h('div.field', h('label', _t('Nazwisko')), surname),
                h('div.field.span-2', h('label', _t('Stanowisko')), grade, h('span.hint', _t('Stanowisko decyduje, do których paneli pracownik ma dostęp.'))),
                h('div.field', h('label', e ? _t('Nowe hasło') : _t('Hasło')), pw),
                h('div.field', h('label', _t('Język')), lang)
            ),
            actions: [
                { label: _t('Anuluj'), kind: 'ghost', value: null },
                { label: e ? _t('Zapisz') : _t('Dodaj'), kind: 'primary', icon: 'check', handler: async () => {
                    const data = { employee_name: name.value.trim(), employee_surname: surname.value.trim(), grade_id: grade.value, password: pw.value, language: lang.value };
                    if (!validate([[name, 'name', _t('Imię')], [surname, 'name', _t('Nazwisko')], [pw, 'password', !!e]])) return false;
                    if (e) data.employee_id = e.employee_id;
                    try { await act(e ? 'edit_employee.php' : 'add_employee.php', data); refresh(['employees']); return true; } catch (er) { return false; }
                } },
            ],
        });
    }

    /**
     * Fabryczne hasło (np. pierwsze logowanie jako „Admin Admin”): sekcja Pracownicy,
     * podświetlony wiersz i okno edycji, którego nie da się zamknąć przed zmianą hasła.
     * Serwer i tak blokuje inne akcje do tego czasu (must_change_password w auth.php).
     */
    function forcePasswordChange() {
        if (APP.sections.includes('employees')) go('employees');
        const meData = (S.data.employees || []).find((x) => x.employee_id === APP.me.id);
        setTimeout(() => {
            const row = document.querySelector('tr[data-employee="' + APP.me.id + '"]');
            if (row) { row.classList.add('is-attention'); row.scrollIntoView({ block: 'center' }); }
        }, 80);

        const [first, ...rest] = String(APP.me.name || '').split(' ');
        const pw = h('input.input.is-attention', { type: 'password', autocomplete: 'new-password', maxLength: 72, placeholder: _t('4-72 znaki') });
        const pw2 = h('input.input', { type: 'password', autocomplete: 'new-password', maxLength: 72 });
        modal({
            title: _t('Ustaw nowe hasło'),
            dismissable: false,
            guard: false,
            body: h('div.form-grid',
                h('p.span-2.force-note', icon('shield-halved'), h('span', _t('To konto ma hasło fabryczne. Zanim zaczniesz pracę, ustaw własne hasło - do tego czasu reszta systemu jest zablokowana.'))),
                h('div.field', h('label', _t('Imię')), h('input.input', { value: meData ? meData.employee_name : first, disabled: true })),
                h('div.field', h('label', _t('Nazwisko')), h('input.input', { value: meData ? meData.employee_surname : rest.join(' '), disabled: true })),
                h('div.field', h('label', _t('Nowe hasło')), pw),
                h('div.field', h('label', _t('Powtórz nowe hasło')), pw2)
            ),
            onOpen: () => setTimeout(() => pw.focus(), 60),
            actions: [
                { label: _t('Zmień hasło'), kind: 'primary', icon: 'key', handler: async () => {
                    if (!validate([[pw, 'password', false]])) return false;
                    if (pw.value !== pw2.value) { invalid(pw2, _t('Hasła nie są takie same.')); return false; }
                    try {
                        await act('change_password.php', { password: pw.value, password_repeat: pw2.value });
                    } catch (er) { return false; }
                    setTimeout(() => window.location.reload(), 900);
                    return true;
                } },
            ],
        });
    }

    async function deleteEmployee(e) {
        if (!(await confirm(_t('Usunąć {0} {1}?', [e.employee_name, e.employee_surname]), _t('Pracownik nie będzie mógł się zalogować. Historia jego zamówień zostanie zachowana.'), { ok: _t('Usuń'), kind: 'danger', icon: 'user-minus' }))) return;
        try { await act('delete_employee.php', { employee_id: e.employee_id }); refresh(['employees']); } catch (er) { /* */ }
    }

    // Stanowiska

    const PERM_GROUPS = [
        { title: _t('Dostęp do paneli'), icon: 'door-open', flags: ['waiter_access', 'chef_access', 'config_access'] },
        { title: _t('Menu'), icon: 'utensils', flags: ['add_dishes', 'edit_dishes', 'delete_dishes'] },
        { title: _t('Pracownicy'), icon: 'user-group', flags: ['add_employees', 'edit_employees', 'delete_employees'] },
        { title: _t('Stanowiska'), icon: 'user-shield', flags: ['add_grades', 'edit_grades', 'delete_grades'] },
        { title: _t('Restauracja'), icon: 'store', flags: ['edit_tables', 'manage_settings'] },
        { title: _t('Statystyki'), icon: 'chart-pie', flags: ['view_stats', 'delete_stats'] },
    ];
    const CONFIG_SUB = ['add_dishes', 'edit_dishes', 'delete_dishes', 'add_employees', 'edit_employees', 'delete_employees', 'add_grades', 'edit_grades', 'delete_grades', 'edit_tables', 'manage_settings', 'view_stats', 'delete_stats'];

    function normalizeFlags(flags, changed) {
        // Usuwanie historii wymaga jej podglądu (i odwrotnie: bez podglądu nie ma usuwania).
        if (changed === 'delete_stats' && flags.delete_stats) flags.view_stats = true;
        if (changed === 'view_stats' && !flags.view_stats) flags.delete_stats = false;
        if (CONFIG_SUB.includes(changed) && flags[changed]) flags.config_access = true;
        if (changed === 'config_access' && !flags.config_access) CONFIG_SUB.forEach((f) => { flags[f] = false; });
        return flags;
    }

    function permSwitches(flags, opts) {
        const { onToggle, disabledFor } = opts;
        const box = h('div.perm-groups');
        PERM_GROUPS.forEach((g) => {
            const grp = h('div.perm-group', h('div.pg-title', icon(g.icon), g.title));
            g.flags.forEach((f) => {
                const input = h('input', { type: 'checkbox', checked: !!flags[f], disabled: disabledFor ? disabledFor(f) : false });
                input.addEventListener('change', () => onToggle(f, input.checked, input));
                grp.appendChild(h('label.switch.perm', { class: opts.changedFor && opts.changedFor(f) ? 'is-changed' : '' }, input, h('span.track'), h('span', APP.permLabels[f] || f)));
            });
            box.appendChild(grp);
        });
        return box;
    }

    /* Szkic uprawnień: nic nie zapisuje się bez kliknięcia „Zapisz” */

    const G = { draft: null, hist: [], future: [], undo: null, remote: false };

    const gradeSnap = () => JSON.stringify(G.draft);
    const savedFlags = (id) => (S.data.grades.find((g) => g.grade_id === id) || { flags: {} }).flags;
    const myGradeId = () => { const me = S.data.employees.find((e) => e.employee_id === S.data.me); return me ? me.grade_id : null; };

    function ensureDraft() {
        if (G.draft) return;
        G.draft = {};
        S.data.grades.forEach((g) => { G.draft[g.grade_id] = Object.assign({}, g.flags); });
    }

    function changedGrades() {
        if (!G.draft) return [];
        return S.data.grades.filter((g) => G.draft[g.grade_id] && JSON.stringify(G.draft[g.grade_id]) !== JSON.stringify(g.flags));
    }

    function changeCount() {
        let n = 0;
        changedGrades().forEach((g) => {
            Object.keys(G.draft[g.grade_id]).forEach((f) => { if (!!G.draft[g.grade_id][f] !== !!g.flags[f]) n++; });
        });
        return n;
    }

    function gradesDirty() { return changeCount() > 0; }

    function discardGrades() {
        G.draft = null; G.hist = []; G.future = []; G.remote = false;
    }

    function viewGrades() {
        const { grades, employees } = S.data;
        ensureDraft();
        // nowe stanowiska dodane w międzyczasie
        grades.forEach((g) => { if (!G.draft[g.grade_id]) G.draft[g.grade_id] = Object.assign({}, g.flags); });

        const wrap = h('section.sec.has-savebar');
        wrap.appendChild(sectionHead(_t('Stanowiska i uprawnienia'), _t('Przełączaj uprawnienia, a potem kliknij „Zapisz zmiany”. Do tego czasu nic się nie zmienia.'),
            G.undo ? h('button.btn.btn-subtle', { type: 'button', onclick: undoLastSave, title: _t('Przywróć uprawnienia sprzed ostatniego zapisu') }, icon('clock-rotate-left'), _t('Cofnij ostatni zapis')) : null,
            CAN.add_grades ? h('button.btn.btn-primary', { type: 'button', onclick: addGrade }, icon('plus'), _t('Dodaj stanowisko')) : null));

        if (G.remote) {
            wrap.appendChild(h('div.planner-banner', icon('triangle-exclamation'),
                h('span', _t('Ktoś inny zmienił stanowiska w międzyczasie. Twoje zmiany nie są jeszcze zapisane.')), h('span.spacer'),
                h('button.btn.btn-sm', { type: 'button', onclick: () => { discardGrades(); render(false); } }, _t('Wczytaj aktualne'))));
        }

        const mine = myGradeId();
        const grid = h('div.grade-grid');
        grades.forEach((g, i) => {
            const count = employees.filter((e) => e.grade_id === g.grade_id).length;
            const flags = G.draft[g.grade_id];
            const isDirty = JSON.stringify(flags) !== JSON.stringify(g.flags);
            const card = h('article.grade-card.card', { style: { '--i': i }, class: (isDirty ? 'is-dirty ' : '') + (animateGrades ? 'anim-rise' : '') },
                h('header.gc-head',
                    h('div',
                        h('h3', g.grade_name, g.grade_id === mine ? h('span.badge.badge-accent', { style: { marginLeft: '8px' } }, _t('Twoje')) : null),
                        h('span.muted', count + ' ' + plural(count, 'pracownik', 'pracowników', 'pracowników') + (isDirty ? _t(' · niezapisane') : ''))),
                    h('div.dr-acts',
                        CAN.edit_grades ? h('button.icon-btn', { type: 'button', title: _t('Zmień nazwę'), onclick: () => renameGrade(g) }, icon('pen')) : null,
                        CAN.delete_grades ? h('button.icon-btn', { type: 'button', title: _t('Usuń'), onclick: () => deleteGrade(g, count) }, icon('trash-can')) : null
                    )
                ),
                permSwitches(flags, {
                    disabledFor: (f) => !CAN.edit_grades || (!g.flags[f] && !CAN[f]),
                    changedFor: (f) => !!flags[f] !== !!g.flags[f],
                    onToggle: (f, on) => {
                        const before = gradeSnap();
                        G.draft[g.grade_id] = normalizeFlags(Object.assign({}, flags, { [f]: on }), f);
                        G.hist.push(before);
                        G.future = [];
                        animateGrades = false;
                        render(false);
                    },
                })
            );
            grid.appendChild(card);
        });
        wrap.appendChild(grid);
        animateGrades = false;

        const n = changeCount();
        wrap.appendChild(h('div.savebar', { class: n ? 'is-visible' : '' },
            h('span.sb-info', icon('circle-exclamation'), n ? n + ' ' + plural(n, 'niezapisana zmiana', 'niezapisane zmiany', 'niezapisanych zmian') : _t('Brak zmian')),
            h('button.icon-btn', { type: 'button', title: _t('Cofnij (Ctrl+Z)'), disabled: !G.hist.length, onclick: gradesUndo }, icon('rotate-left')),
            h('button.icon-btn', { type: 'button', title: _t('Ponów (Ctrl+Y)'), disabled: !G.future.length, onclick: gradesRedo }, icon('rotate-right')),
            h('span.spacer'),
            h('button.btn.btn-ghost', { type: 'button', disabled: !n, onclick: () => { discardGrades(); render(false); toast(_t('Odrzucono zmiany.'), 'info', { duration: 1800 }); } }, _t('Odrzuć')),
            h('button.btn.btn-primary', { type: 'button', disabled: !n, onclick: () => saveGrades() }, icon('floppy-disk'), _t('Zapisz zmiany'))
        ));
        return wrap;
    }
    let animateGrades = true;

    function gradesUndo() {
        if (!G.hist.length) return;
        G.future.push(gradeSnap());
        G.draft = JSON.parse(G.hist.pop());
        render(false);
    }

    function gradesRedo() {
        if (!G.future.length) return;
        G.hist.push(gradeSnap());
        G.draft = JSON.parse(G.future.pop());
        render(false);
    }

    document.addEventListener('keydown', (e) => {
        if (S.section !== 'grades' || document.querySelector('.modal-root')) return;
        const tag = (e.target.tagName || '').toLowerCase();
        if (tag === 'input' && e.target.type !== 'checkbox') return;
        const mod = e.ctrlKey || e.metaKey;
        if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? gradesRedo() : gradesUndo(); }
        if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); gradesRedo(); }
        if (mod && e.key.toLowerCase() === 's' && gradesDirty()) { e.preventDefault(); saveGrades(); }
    });

    /** Zapis szkicu. Zwraca true, gdy wszystko się zapisało. */
    async function saveGrades() {
        const changed = changedGrades();
        if (!changed.length) return true;
        const mine = myGradeId();
        const labels = APP.permLabels;

        // Zmiana własnych uprawnień - wyraźne ostrzeżenie
        const own = changed.find((g) => g.grade_id === mine);
        if (own) {
            const next = G.draft[own.grade_id];
            const lost = Object.keys(next).filter((f) => own.flags[f] && !next[f]);
            const gained = Object.keys(next).filter((f) => !own.flags[f] && next[f]);
            const lockout = lost.some((f) => f === 'edit_grades' || f === 'config_access');
            const ok = await modal({
                title: _t('Zmieniasz własne uprawnienia'),
                body: h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
                    h('p.modal-text', _t('Stanowisko „{0}” to Twoje stanowisko. Zmiany obejmą także Ciebie, a strona odświeży się po zapisaniu.', [own.grade_name])),
                    lost.length ? h('div.perm-diff.is-lost', h('b', _t('Stracisz:')), h('ul', lost.map((f) => h('li', labels[f] || f)))) : null,
                    gained.length ? h('div.perm-diff.is-gained', h('b', _t('Zyskasz:')), h('ul', gained.map((f) => h('li', labels[f] || f)))) : null,
                    lockout ? h('p.tk-warn', icon('triangle-exclamation'), _t(' Bez uprawnienia „Edycja stanowisk” nie cofniesz tego sam — będzie to musiała zrobić inna osoba z tym uprawnieniem.')) : null
                ),
                actions: [
                    { label: _t('Anuluj'), kind: 'ghost', value: false },
                    { label: _t('Tak, zmień moje uprawnienia'), kind: lost.length ? 'danger' : 'primary', value: true },
                ],
            });
            if (!ok) return false;
        }

        // Własne stanowisko na końcu - żeby nie stracić uprawnień w połowie zapisu.
        const order = [...changed.filter((g) => g.grade_id !== mine), ...changed.filter((g) => g.grade_id === mine)];
        const previous = [];
        for (const g of order) {
            try {
                await api.post('edit_grade.php', { grade_id: g.grade_id, grade_name: g.grade_name, flags: G.draft[g.grade_id] });
                previous.push({ grade_id: g.grade_id, grade_name: g.grade_name, flags: Object.assign({}, g.flags) });
                g.flags = Object.assign({}, G.draft[g.grade_id]);
            } catch (e) {
                toast(g.grade_name + ': ' + e.message, 'error');
                render(false);
                Live.poke(true);
                return false;
            }
        }

        G.hist = []; G.future = []; G.remote = false;
        G.undo = previous.some((p) => p.grade_id !== mine) ? previous.filter((p) => p.grade_id !== mine) : null;
        Live.poke(true);
        render(false);
        toast('', 'ok', {
            duration: 9000,
            html: h('span', _t('Zapisano uprawnienia. '), G.undo ? h('button.toast-action', { type: 'button', onclick: (ev) => { ev.stopPropagation(); undoLastSave(); } }, _t('Cofnij')) : null),
        });
        return true;
    }

    async function undoLastSave() {
        if (!G.undo) return;
        const items = G.undo;
        for (const p of items) {
            try {
                await api.post('edit_grade.php', { grade_id: p.grade_id, grade_name: savedName(p), flags: p.flags });
                const g = S.data.grades.find((x) => x.grade_id === p.grade_id);
                if (g) g.flags = Object.assign({}, p.flags);
            } catch (e) {
                toast(e.message, 'error');
                return;
            }
        }
        G.undo = null;
        discardGrades();
        Live.poke(true);
        render(false);
        toast(_t('Przywrócono poprzednie uprawnienia.'), 'ok');
    }

    function savedName(p) {
        const g = S.data.grades.find((x) => x.grade_id === p.grade_id);
        return g ? g.grade_name : p.grade_name;
    }

    async function addGrade() {
        const name = bindLabel(h('input.input', { maxLength: 50, placeholder: _t('np. Kelner, Kucharz, Kierownik'), autofocus: true }), 50);
        const flags = { waiter_access: true };
        const sw = permSwitches(flags, {
            disabledFor: (f) => !CAN[f],
            onToggle: (f, on) => {
                flags[f] = on;
                normalizeFlags(flags, f);
                sw.querySelectorAll('input').forEach((inp, idx) => {
                    const flag = PERM_GROUPS.flatMap((g) => g.flags)[idx];
                    inp.checked = !!flags[flag];
                });
            },
        });
        modal({
            title: _t('Nowe stanowisko'),
            size: 'wide',
            body: h('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px' } }, h('div.field', h('label', _t('Nazwa')), name), sw),
            actions: [
                { label: _t('Anuluj'), kind: 'ghost', value: null },
                { label: _t('Dodaj stanowisko'), kind: 'primary', icon: 'check', handler: async () => {
                    if (!validate([[name, 'label', _t('Nazwa stanowiska'), 2, 50]])) return false;
                    try { await act('add_grade.php', { grade_name: name.value.trim(), flags }); refresh(['grades', 'employees']); return true; } catch (e) { return false; }
                } },
            ],
        });
    }

    async function renameGrade(g) {
        const name = await prompt(_t('Nazwa stanowiska'), { value: g.grade_name, maxLength: 50, label: _t('Nazwa'), validate: (v) => check.label(v, _t('Nazwa stanowiska'), 2, 50) });
        if (!name || name === g.grade_name) return;
        try { await act('edit_grade.php', { grade_id: g.grade_id, grade_name: name, flags: g.flags }); refresh(['grades', 'employees']); } catch (e) { /* */ }
    }

    async function deleteGrade(g, count) {
        if (count) { toast(_t('Najpierw przenieś {0} {1} na inne stanowisko.', [count, plural(count, 'pracownika', 'pracowników', 'pracowników')]), 'error'); return; }
        if (!(await confirm(_t('Usunąć stanowisko „{0}”?', [g.grade_name]), _t('Tego nie da się cofnąć.'), { ok: _t('Usuń'), kind: 'danger' }))) return;
        try { await act('delete_grade.php', { grade_id: g.grade_id }); refresh(['grades']); } catch (e) { /* */ }
    }

    // Wygląd

    function loadAllFonts() {
        if (S.fontsLoaded) return;
        S.fontsLoaded = true;
        const seen = new Set();
        APP.themes.forEach((t) => {
            if (seen.has(t.font_url)) return;
            seen.add(t.font_url);
            document.head.appendChild(h('link', { rel: 'stylesheet', href: t.font_url }));
        });
    }

    function viewAppearance() {
        loadAllFonts();
        const currentTheme = S.data.settings.theme;
        const wrap = h('section.sec');
        wrap.appendChild(sectionHead(_t('Wygląd'), _t('Wybrany motyw zmienia się od razu na wszystkich urządzeniach w restauracji.')));

        const grid = h('div.theme-grid');
        APP.themes.forEach((t, i) => {
            const active = t.id === currentTheme;
            const card = h('button.theme-card.anim-pop', {
                type: 'button',
                class: active ? 'is-active' : '',
                'data-theme': t.id,
                style: { '--i': i },
                'aria-pressed': active ? 'true' : 'false',
                onclick: () => pickTheme(t),
            },
                h('div.tp',
                    h('div.tp-bar', h('span.tp-logo'), h('span.tp-title', _t('Sala')), h('span.tp-pill')),
                    h('div.tp-body',
                        h('div.tp-tables',
                            h('span.tp-t', '1'), h('span.tp-t.is-occ', '2'), h('span.tp-t.is-ready', '3'), h('span.tp-t.is-pay', '4')
                        ),
                        h('div.tp-side',
                            h('span.tp-h', _t('Rachunek')),
                            h('span.tp-line'), h('span.tp-line.short'),
                            h('span.tp-btn', _t('Wyślij'))
                        )
                    )
                ),
                h('div.tc-info',
                    h('div', h('b.tc-name', t.name), h('span.tc-desc', t.desc)),
                    active ? h('span.tc-badge', icon('check'), _t('Aktywny')) : h('span.tc-mode', icon(t.dark ? 'moon' : 'sun'))
                )
            );
            grid.appendChild(card);
        });
        wrap.appendChild(grid);
        return wrap;
    }

    async function pickTheme(t) {
        if (t.id === S.data.settings.theme) return;
        const ok = await confirm(_t('Włączyć motyw „{0}”?', [t.name]), _t('Wygląd zmieni się od razu na wszystkich urządzeniach w restauracji. Możesz wrócić do poprzedniego w każdej chwili.'), { ok: _t('Włącz motyw') });
        if (!ok) return;
        const prev = S.data.settings.theme;
        S.data.settings.theme = t.id;
        Theme.apply(t.id);
        render(false);
        try {
            await api.post('update_setting.php', { key: 'theme', value: t.id });
            toast(_t('Motyw „{0}” włączony dla całej restauracji.', [t.name]), 'ok');
            Live.poke(true);
        } catch (e) {
            S.data.settings.theme = prev;
            Theme.apply(prev);
            render(false);
            toast(e.message, 'error');
        }
    }

    // Ustawienia

    function viewSettings() {
        const st = S.data.settings;
        const wrap = h('section.sec');
        wrap.appendChild(sectionHead(_t('Ustawienia restauracji'), _t('Nazwa i logo pojawiają się w nagłówku każdego panelu i na ekranie logowania.')));

        const nameIn = bindLabel(h('input.input', { value: st.restaurant_name, maxLength: 100 }), 100);
        const nameCard = h('div.card.card-pad.set-card',
            h('div.set-text', h('h3', _t('Nazwa restauracji')), h('p.muted', _t('Np. „Bistro pod Lipą”.'))),
            h('div.set-ctrl', nameIn, h('button.btn.btn-primary', { type: 'button', onclick: async () => {
                const v = nameIn.value.trim();
                if (!validate([[nameIn, 'label', _t('Nazwa restauracji'), 2, 100]])) return;
                if (v === st.restaurant_name) return;
                if (!(await confirm(_t('Zmienić nazwę restauracji?'), _t('Nowa nazwa „{0}” pojawi się od razu na wszystkich urządzeniach i na ekranie logowania.', [v]), { ok: _t('Zmień nazwę') }))) return;
                try { await act('update_setting.php', { key: 'restaurant_name', value: v }); refresh(['settings']); } catch (e) { /* */ }
            } }, _t('Zapisz')))
        );

        const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
        const logoBox = h('div.logo-box', st.logo ? h('img', { src: asset(st.logo), alt: _t('Logo') }) : h('span.logo-empty', icon('image')));
        file.addEventListener('change', async () => {
            const f = file.files[0];
            if (!f) return;
            if (f.size > 2 * 1024 * 1024) { toast(_t('Logo może mieć maksymalnie 2 MB.'), 'error'); return; }
            const fd = new FormData();
            fd.append('logo', f);
            try {
                const r = await api.upload('upload_logo.php', fd);
                toast(r.message, 'ok');
                Live.poke(true);
                refresh(['settings']);
            } catch (e) { toast(e.message, 'error'); }
        });
        const logoCard = h('div.card.card-pad.set-card',
            h('div.set-text', h('h3', _t('Logo')), h('p.muted', _t('Kwadratowy obrazek PNG, JPG lub WEBP, do 2 MB. Bez logo wyświetlany jest monogram z nazwy.'))),
            h('div.set-ctrl.logo-ctrl', logoBox,
                h('div.logo-btns',
                    h('button.btn', { type: 'button', onclick: () => file.click() }, icon('upload'), st.logo ? _t('Zmień logo') : _t('Wgraj logo')),
                    st.logo ? h('button.btn.btn-ghost', { type: 'button', onclick: async () => {
                        if (!(await confirm(_t('Usunąć logo?'), _t('Zamiast logo pojawi się monogram z nazwy restauracji.'), { ok: _t('Usuń'), kind: 'danger' }))) return;
                        try { await act('upload_logo.php', { remove: '1' }); refresh(['settings']); } catch (e) { /* */ }
                    } }, _t('Usuń')) : null
                ), file)
        );

        // Język domyślny całej restauracji
        const langSel = h('select.select');
        (I18N.languages || []).forEach((l) => langSel.appendChild(h('option', { value: l.code, selected: l.code === st.language },
            l.native + (l.native !== l.name ? ' — ' + l.name : ''))));
        const langCard = h('div.card.card-pad.set-card',
            h('div.set-text', h('h3', _t('Język')), h('p.muted', _t('Domyślny język dla wszystkich. Każdy pracownik może wybrać własny - klikając swoje imię w górnym pasku albo w Konfiguracji → Pracownicy.'))),
            h('div.set-ctrl', langSel, h('button.btn.btn-primary', { type: 'button', onclick: async () => {
                const v = langSel.value;
                if (v === st.language) return;
                const name = langSel.options[langSel.selectedIndex].textContent;
                if (!(await confirm(_t('Zmienić język restauracji?'), _t('Wszyscy, którzy nie wybrali własnego języka, zobaczą system w języku: {0}. Otwarte strony odświeżą się same.', [name]), { ok: _t('Zmień język'), icon: 'language' }))) return;
                try { await act('update_setting.php', { key: 'language', value: v }); } catch (e) { /* */ }
            } }, _t('Zapisz')))
        );

        wrap.append(h('div.set-list', nameCard, logoCard, langCard, currencyCard(st)));
        // Na wąskim ekranie menu jest poziome, więc informacja o autorze trafia tutaj.
        wrap.append(h('a.cfg-credit.set-credit', { href: 'mailto:click4code.pl@gmail.com', title: _t('Kontakt') + ': click4code.pl@gmail.com' },
            h('span.cc-by', _t('Stworzone przez')), h('span.c4c-logo', { role: 'img', 'aria-label': 'Click4Code' }), h('span.cc-mail', 'click4code.pl@gmail.com')));
        return wrap;
    }

    /** Waluta: automatycznie (z kraju języka restauracji) albo dowolna z listy ISO 4217. */
    function currencyCard(st) {
        const loc = I18N.locale;
        let names = null;
        try { names = new Intl.DisplayNames([loc, 'en'], { type: 'currency' }); } catch (e) { /* starsza przeglądarka */ }
        const nameOf = (c) => { try { return (names && names.of(c)) || c; } catch (e) { return c; } };
        const symbolOf = (c) => {
            try {
                const f = new Intl.NumberFormat(loc, { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' });
                return (f.formatToParts(1).find((p) => p.type === 'currency') || {}).value || c;
            } catch (e) { return c; }
        };
        const labelOf = (c) => {
            const n = nameOf(c);
            const sym = symbolOf(c);
            return (n === c ? c : n + ' — ' + c) + (sym && sym !== c ? ' (' + sym + ')' : '');
        };

        const sel = h('select.select', { 'aria-label': _t('Waluta') });
        sel.appendChild(h('option', { value: 'auto', selected: st.currency === 'auto' }, _t('Automatycznie: {0}', [labelOf(st.currency_auto)])));
        Object.keys(st.currencies || {})
            .map((c) => ({ c, label: labelOf(c), key: nameOf(c) }))
            .sort((a, b) => a.key.localeCompare(b.key, loc))
            .forEach((x) => sel.appendChild(h('option', { value: x.c, selected: st.currency === x.c }, x.label)));

        return h('div.card.card-pad.set-card',
            h('div.set-text', h('h3', _t('Waluta')), h('p.muted', _t('Ceny i kwoty w całym systemie. „Automatycznie” wybiera walutę kraju, z którego jest język restauracji. Zmiana waluty nie przelicza cen - zmienia tylko oznaczenie.'))),
            h('div.set-ctrl', sel, h('button.btn.btn-primary', { type: 'button', onclick: async () => {
                const v = sel.value;
                if (v === st.currency) return;
                const name = sel.options[sel.selectedIndex].textContent;
                if (!(await confirm(_t('Zmienić walutę?'), _t('Kwoty zostaną pokazane w walucie: {0}. Ceny nie zostaną przeliczone. Otwarte strony odświeżą się same.', [name]), { ok: _t('Zmień walutę'), icon: 'coins' }))) return;
                try { await act('update_setting.php', { key: 'currency', value: v }); refresh(['settings']); } catch (e) { /* */ }
            } }, _t('Zapisz')))
        );
    }

    // Start

    Live.on('menu', ({ first }) => { if (!first) refresh(['menu', 'categories']); });
    Live.on('staff', ({ first }) => { if (!first) refresh(['employees', 'grades']); });
    Live.on('settings', ({ first }) => { if (!first) refresh(['settings', 'appearance']); });
    Live.on('layout', ({ first }) => { if (!first && S.planner) S.planner.onRemoteLayout(); });
    Live.on('orders', ({ first }) => { if (!first && S.section === 'stats' && window.Stats) Stats.onRemote(); });

    window.addEventListener('beforeunload', (e) => {
        if (S.section === 'grades' && gradesDirty()) { e.preventDefault(); e.returnValue = ''; }
    });

    document.addEventListener('DOMContentLoaded', async () => {
        $$('.cfg-link').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.dataset.section); }));
        window.addEventListener('hashchange', () => go(location.hash.slice(1), false));
        try {
            await loadData();
        } catch (e) {
            main().textContent = e.message;
            return;
        }
        go(location.hash.slice(1) || APP.sections[0]);
        Live.start();
        if (APP.mustChangePassword) forcePasswordChange();
    });
})();
