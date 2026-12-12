(function () {
    'use strict';

    // Zegar i data po lewej stronie
    const clock = document.getElementById('lb-clock');
    const date = document.getElementById('lb-date');
    const draw = () => {
        const now = new Date();
        if (clock) clock.textContent = now.toLocaleTimeString(I18N.locale, { hour: '2-digit', minute: '2-digit' });
        if (date) date.textContent = now.toLocaleDateString(I18N.locale, { weekday: 'long', day: 'numeric', month: 'long' });
    };
    draw();
    setInterval(draw, 10000);

    const grid = document.getElementById('emp-grid');
    const form = document.getElementById('login-form');
    if (!grid || !form) return;

    const idInput = document.getElementById('employee_id');
    const pw = document.getElementById('password');
    const who = document.getElementById('who');
    const err = document.getElementById('login-error');
    const btn = document.getElementById('login-btn');

    function pick(el) {
        grid.querySelectorAll('.emp').forEach((b) => {
            b.classList.toggle('is-active', b === el);
            b.setAttribute('aria-selected', b === el ? 'true' : 'false');
        });
        idInput.value = el.dataset.id;
        who.textContent = el.dataset.name;
        form.hidden = false;
        form.classList.remove('anim-rise');
        void form.offsetWidth;
        form.classList.add('anim-rise');
        err.hidden = true;
        pw.value = '';
        pw.focus();
        try { localStorage.setItem('rs.lastEmployee', el.dataset.id); } catch (e) { /* */ }
    }

    grid.addEventListener('click', (e) => {
        const el = e.target.closest('.emp');
        if (el) pick(el);
    });

    const search = document.getElementById('emp-search');
    if (search) {
        search.addEventListener('input', () => {
            const q = search.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
            grid.querySelectorAll('.emp').forEach((b) => {
                const n = b.dataset.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
                b.hidden = q && !n.includes(q);
            });
        });
    }

    document.getElementById('pw-toggle').addEventListener('click', (e) => {
        const show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        e.currentTarget.innerHTML = '<i class="fa-solid fa-eye' + (show ? '-slash' : '') + '"></i>';
        pw.focus();
    });

    // Ostatnio logowany pracownik zaznaczony automatycznie
    try {
        const last = localStorage.getItem('rs.lastEmployee');
        const el = last && grid.querySelector('.emp[data-id="' + CSS.escape(last) + '"]');
        if (el) pick(el);
        else if (grid.children.length === 1) pick(grid.children[0]);
    } catch (e) { /* */ }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        err.hidden = true;
        btn.disabled = true;
        btn.classList.add('is-loading');

        const fd = new FormData();
        fd.append('employee_id', idInput.value);
        fd.append('password', pw.value);

        try {
            const res = await fetch('../php/login.php', { method: 'POST', body: fd, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.success) throw new Error((data && data.message) || _t('Nie udało się zalogować.'));
            document.body.classList.add('is-leaving');
            setTimeout(() => window.location.replace(data.redirect), 220);
        } catch (ex) {
            err.textContent = ex.message;
            err.hidden = false;
            form.classList.remove('shake');
            void form.offsetWidth;
            form.classList.add('shake');
            btn.disabled = false;
            btn.classList.remove('is-loading');
            pw.select();
        }
    });
})();
