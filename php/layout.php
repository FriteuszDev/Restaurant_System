<?php
/**
 * Wspólny szkielet stron: <head>, motyw, górny pasek, dane startowe dla JS.
 */

require_once __DIR__ . '/auth.php';

function asset_url(string $path): string
{
    $file = dirname(__DIR__) . '/client/assets/' . $path;
    $v = is_file($file) ? filemtime($file) : 1;

    return project_url('client/assets/' . $path) . '?v=' . $v;
}

function e(?string $s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
}

function initials(string $text): string
{
    $parts = preg_split('/\s+/u', trim($text)) ?: [];
    $out = '';
    foreach (array_slice($parts, 0, 2) as $p) {
        $out .= mb_strtoupper(mb_substr($p, 0, 1));
    }

    return $out !== '' ? $out : 'R';
}

/**
 * @param string $title  tytuł karty
 * @param string $panel  login|waiter|chef|config
 * @param array  $css    dodatkowe pliki z client/assets/css
 */
function render_head(string $title, string $panel, array $css = []): void
{
    $theme = current_theme();
    $logo = logo_url();
    if (!headers_sent()) {
        // Skrypty tylko z własnego serwera (+ skrypt startowy z jednorazowym kluczem).
        header("Content-Security-Policy: default-src 'self'; "
            . "script-src 'self' 'nonce-" . csp_nonce() . "'; "
            . "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; "
            . "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com; "
            . "img-src 'self' data: blob:; connect-src 'self'; "
            . "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'");
    }
    ?>
<!DOCTYPE html>
<?php $i18n = i18n_boot(); ?>
<html lang="<?= e($i18n['lang']) ?>" dir="<?= e($i18n['dir']) ?>" data-theme="<?= e($theme) ?>" data-panel="<?= e($panel) ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="color-scheme" content="light dark">
    <title><?= e($title) ?></title>
    <?php if ($logo): ?>
    <link rel="icon" href="<?= e($logo) ?>">
    <?php endif; ?>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link id="theme-font" rel="stylesheet" href="<?= e(theme_font_url($theme)) ?>">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    <link rel="stylesheet" href="<?= e(asset_url('css/themes.css')) ?>">
    <link rel="stylesheet" href="<?= e(asset_url('css/base.css')) ?>">
    <script nonce="<?= e(csp_nonce()) ?>">window.I18N = <?= json_encode($i18n, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?>;</script>
    <script src="<?= e(asset_url('js/i18n.js')) ?>"></script>
    <?php foreach ($css as $file): ?>
    <link rel="stylesheet" href="<?= e(asset_url('css/' . $file)) ?>">
    <?php endforeach; ?>
</head>
    <?php
}

/** Znak restauracji: logo albo monogram z nazwy. */
function render_brand_mark(string $class = 'brand-mark'): void
{
    $logo = logo_url();
    $name = restaurant_name();
    if ($logo) {
        echo '<img class="' . e($class) . '" src="' . e($logo) . '" alt="">';
    } else {
        echo '<span class="' . e($class) . ' is-mono" aria-hidden="true">' . e(initials($name)) . '</span>';
    }
}

function render_topbar(array $employee, string $active, string $subtitle = ''): void
{
    $links = [
        'waiter' => ['flag' => 'waiter_access', 'href' => 'client/waiter_panel/waiter_panel.php', 'icon' => 'fa-bell-concierge', 'label' => t('Sala')],
        'chef' => ['flag' => 'chef_access', 'href' => 'client/chef_panel/chef_panel.php', 'icon' => 'fa-fire-burner', 'label' => t('Kuchnia')],
        'config' => ['flag' => 'config_access', 'href' => 'client/config_panel/config_panel.php', 'icon' => 'fa-sliders', 'label' => t('Konfiguracja')],
    ];
    $name = employee_full_name($employee);
    ?>
    <header class="topbar">
        <div class="topbar-brand">
            <?php render_brand_mark(); ?>
            <div class="brand-text">
                <span class="brand-name" data-live="restaurant-name"><?= e(restaurant_name()) ?></span>
                <?php if ($subtitle !== ''): ?>
                <span class="brand-sub"><?= e($subtitle) ?></span>
                <?php endif; ?>
            </div>
        </div>

        <nav class="topbar-nav" aria-label="<?= e(t('Panele')) ?>">
            <?php foreach ($links as $key => $l): ?>
                <?php if (!empty($employee[$l['flag']])): ?>
                <a class="nav-link<?= $key === $active ? ' is-active' : '' ?>" href="<?= e(project_url($l['href'])) ?>">
                    <i class="fa-solid <?= e($l['icon']) ?>"></i><span><?= e($l['label']) ?></span>
                </a>
                <?php endif; ?>
            <?php endforeach; ?>
        </nav>

        <div class="topbar-end">
            <span class="live-dot" id="live-dot" title="<?= e(t('Połączono - zmiany pojawiają się na żywo')) ?>"><i></i><span><?= e(t('Na żywo')) ?></span></span>
            <span id="clock" class="topbar-clock" aria-hidden="true"></span>
            <button type="button" class="user-chip" id="user-chip" title="<?= e(t('Język interfejsu')) ?>" aria-haspopup="dialog">
                <span class="avatar"><?= e(initials($name)) ?></span>
                <span class="user-meta">
                    <span class="user-name"><?= e($name) ?></span>
                    <span class="user-role"><?= e($employee['grade_name'] ?? '') ?></span>
                </span>
                <span class="user-lang" aria-hidden="true"><i class="fa-solid fa-language"></i><?= e(strtoupper(current_language())) ?></span>
            </button>
            <a class="icon-btn" href="<?= e(project_url('php/logout.php')) ?>" title="<?= e(t('Wyloguj')) ?>" aria-label="<?= e(t('Wyloguj')) ?>">
                <i class="fa-solid fa-arrow-right-from-bracket"></i>
            </a>
        </div>
    </header>
    <?php
}

/** Dane startowe dla JS - wszystko przez json_encode z flagami HEX (bez XSS). */
function render_boot(array $employee, array $extra = []): void
{
    $can = [];
    foreach (grade_permission_flags() as $flag) {
        $can[$flag] = !empty($employee[$flag]);
    }
    $data = array_merge([
        'base' => project_url(''),
        'api' => project_url('php/'),
        'theme' => current_theme(),
        'perm' => permission_fingerprint($employee),
        'me' => [
            'id' => (int) $employee['employee_id'],
            'name' => employee_full_name($employee),
            'grade' => $employee['grade_name'] ?? '',
        ],
        'can' => $can,
        'restaurant' => restaurant_name(),
        'lang' => current_language(),
        'langOwn' => (string) ($employee['language'] ?? ''),
        'mustChangePassword' => must_change_password($employee),
        'fonts' => array_column(theme_list_for_js(), 'font_url', 'id'),
    ], $extra);

    echo '<script nonce="' . e(csp_nonce()) . '">window.APP = ' . json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) . ';</script>' . "\n";
}
