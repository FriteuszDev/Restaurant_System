/* ==========================================================================
   i18n.js - tłumaczenia interfejsu
   Słownik bieżącego języka wstawia serwer (window.I18N, patrz php/i18n.php).
   Kluczem jest polski tekst; brak tłumaczenia = tekst polski.
   ========================================================================== */
(function () {
    'use strict';

    const I = window.I18N || { lang: 'pl', locale: 'pl-PL', dir: 'ltr', dict: {} };
    I.dict = I.dict || {};
    window.I18N = I;

    /**
     * _t('Stolik {0} — gotowe', [nr])
     * Białe znaki z początku i końca klucza zostają zachowane (słownik trzyma wersję przyciętą).
     */
    function _t(key, args) {
        const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(String(key));
        let s = I.dict[m[2]];
        if (typeof s !== 'string' || s === '') s = m[2];
        s = m[1] + s + m[3];
        if (args) s = s.replace(/\{(\d+)\}/g, (_, i) => (args[i] === undefined || args[i] === null ? '' : String(args[i])));
        return s;
    }

    let rules = null;
    try { rules = new Intl.PluralRules(I.locale); } catch (e) { rules = null; }

    /** Forma liczby mnogiej. Polski: 1 / 2-4 / 5+. Inne języki: reguły Intl. */
    function _plural(n, one, few, many) {
        const key = one + '|' + few + '|' + many;
        const tr = I.dict[key];
        if (I.lang === 'pl' || typeof tr !== 'string' || !tr) {
            const n10 = n % 10, n100 = n % 100;
            if (n === 1) return one;
            if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
            return many;
        }
        const f = tr.split('|');
        const cat = rules ? rules.select(n) : (n === 1 ? 'one' : 'other');
        if (f.length === 1) return f[0];
        if (f.length === 2) return cat === 'one' ? f[0] : f[1];
        if (cat === 'one') return f[0];
        if (cat === 'few' || cat === 'two') return f[1];
        return f[2];
    }

    window._t = _t;
    window._plural = _plural;
})();
