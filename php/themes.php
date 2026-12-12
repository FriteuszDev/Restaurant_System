<?php
/**
 * Rejestr motywów. Kolory i typografia są w client/assets/css/themes.css
 * (selektor [data-theme="id"]). Tutaj: nazwa, opis i fonty do załadowania.
 */

const DEFAULT_THEME = 'atelier';

function theme_registry(): array
{
    return [
        'atelier'   => ['name' => 'Atelier',    'desc' => 'Ciepły papier, atrament i terakota',        'dark' => false, 'fonts' => 'Fraunces:opsz,wght@9..144,500;9..144,600&family=Instrument+Sans:wght@400;500;600;700'],
        'grafit'    => ['name' => 'Grafit',     'desc' => 'Ciemny grafit z bursztynowym akcentem',      'dark' => true,  'fonts' => 'Manrope:wght@400;500;600;700;800'],
        'nordic'    => ['name' => 'Nordic',     'desc' => 'Chłodna biel, granat i dużo powietrza',      'dark' => false, 'fonts' => 'Figtree:wght@400;500;600;700;800'],
        'bistro'    => ['name' => 'Bistro',     'desc' => 'Butelkowa zieleń i mosiądz',                 'dark' => true,  'fonts' => 'Cormorant+Garamond:wght@500;600;700&family=Karla:wght@400;500;600;700'],
        'espresso'  => ['name' => 'Espresso',   'desc' => 'Palona kawa, krem i karmel',                 'dark' => true,  'fonts' => 'DM+Serif+Display&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700'],
        'porcelana' => ['name' => 'Porcelana',  'desc' => 'Czysta biel, czerń i jedna czerwień',        'dark' => false, 'fonts' => 'Archivo:wght@400;500;600;700;800'],
        'laguna'    => ['name' => 'Laguna',     'desc' => 'Głęboki morski z koralowym akcentem',        'dark' => true,  'fonts' => 'Outfit:wght@400;500;600;700'],
        'sakura'    => ['name' => 'Sakura',     'desc' => 'Pudrowy róż i śliwka',                       'dark' => false, 'fonts' => 'Zen+Kaku+Gothic+New:wght@400;500;700'],
        'terminal'  => ['name' => 'Terminal',   'desc' => 'Czerń i fosforowa zieleń, monospace',        'dark' => true,  'fonts' => 'JetBrains+Mono:wght@400;500;600;700'],
        'beton'     => ['name' => 'Beton',      'desc' => 'Brutalizm: grube linie, twarde cienie',      'dark' => false, 'fonts' => 'Space+Grotesk:wght@400;500;600;700'],
        'oliwka'    => ['name' => 'Oliwka',     'desc' => 'Szałwia, oliwka i len',                      'dark' => false, 'fonts' => 'Work+Sans:wght@400;500;600;700'],
        'bordo'     => ['name' => 'Bordo',      'desc' => 'Wino i różowe złoto, elegancko',             'dark' => true,  'fonts' => 'Playfair+Display:wght@500;600;700&family=Lato:wght@400;700'],
        'lupek'     => ['name' => 'Łupek',      'desc' => 'Stalowy błękit z miętą',                     'dark' => true,  'fonts' => 'IBM+Plex+Sans:wght@400;500;600;700'],
        'piaskowiec'=> ['name' => 'Piaskowiec', 'desc' => 'Piasek i palony pomarańcz',                  'dark' => false, 'fonts' => 'Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600;12..96,700'],
        'kontrast'  => ['name' => 'Kontrast',   'desc' => 'Maksymalna czytelność, duże litery',         'dark' => true,  'fonts' => 'Atkinson+Hyperlegible:wght@400;700'],
        'mono'      => ['name' => 'Mono',       'desc' => 'Same szarości, kolor tylko dla statusów',    'dark' => false, 'fonts' => 'Geist:wght@400;500;600;700'],
        'zar'       => ['name' => 'Żar',        'desc' => 'Kuchnia: czerń i rozżarzony pomarańcz',      'dark' => true,  'fonts' => 'Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600;700'],
        'len'       => ['name' => 'Len',        'desc' => 'Ciepła szarość z musztardą',                 'dark' => false, 'fonts' => 'Lexend:wght@400;500;600;700'],
        'miedz'     => ['name' => 'Miedź',      'desc' => 'Antracyt i polerowana miedź',                'dark' => true,  'fonts' => 'Sora:wght@400;500;600;700'],
        'diner'     => ['name' => 'Diner',      'desc' => 'Krem, morska zieleń i ketchup',              'dark' => false, 'fonts' => 'Rubik:wght@400;500;600;700'],
    ];
}

function theme_exists(string $id): bool
{
    return array_key_exists($id, theme_registry());
}

function theme_font_url(string $id): string
{
    $themes = theme_registry();
    $fonts = $themes[$id]['fonts'] ?? $themes[DEFAULT_THEME]['fonts'];

    return 'https://fonts.googleapis.com/css2?family=' . $fonts . '&display=swap';
}

/** Lista dla JS (bez fontów jako URL - JS składa sam). */
function theme_list_for_js(): array
{
    $out = [];
    foreach (theme_registry() as $id => $t) {
        $out[] = [
            'id' => $id,
            'name' => $t['name'],
            'desc' => t($t['desc']),
            'dark' => $t['dark'],
            'font_url' => theme_font_url($id),
        ];
    }

    return $out;
}
