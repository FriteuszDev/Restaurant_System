<?php
require_once __DIR__ . '/../../php/layout.php';

$employee = require_panel_access('config_access');

$sections = [
    ['id' => 'menu', 'icon' => 'utensils', 'label' => t('Menu'), 'show' => true],
    ['id' => 'categories', 'icon' => 'layer-group', 'label' => t('Kategorie'), 'show' => true],
    ['id' => 'floor', 'icon' => 'map', 'label' => t('Sala i stoliki'), 'show' => !empty($employee['edit_tables'])],
    ['id' => 'employees', 'icon' => 'user-group', 'label' => t('Pracownicy'), 'show' => true],
    ['id' => 'grades', 'icon' => 'user-shield', 'label' => t('Stanowiska'), 'show' => true],
    ['id' => 'appearance', 'icon' => 'palette', 'label' => t('Wygląd'), 'show' => !empty($employee['manage_settings'])],
    ['id' => 'settings', 'icon' => 'gear', 'label' => t('Ustawienia'), 'show' => !empty($employee['manage_settings'])],
    ['id' => 'stats', 'icon' => 'chart-pie', 'label' => t('Statystyki'), 'show' => !empty($employee['view_stats'])],
];
$sections = array_values(array_filter($sections, fn ($s) => $s['show']));

render_head(restaurant_name() . ' · ' . t('Konfiguracja'), 'config', ['planner.css', 'config.css', 'stats.css']);
?>
<body>
<div class="app">
    <?php render_topbar($employee, 'config', t('Konfiguracja')); ?>

    <div class="config">
        <nav class="cfg-nav" aria-label="<?= e(t('Sekcje')) ?>">
            <?php foreach ($sections as $s): ?>
            <a class="cfg-link" href="#<?= e($s['id']) ?>" data-section="<?= e($s['id']) ?>">
                <i class="fa-solid fa-<?= e($s['icon']) ?>"></i><span><?= e($s['label']) ?></span>
            </a>
            <?php endforeach; ?>
            <a class="cfg-credit" href="mailto:click4code.pl@gmail.com" title="<?= e(t('Kontakt')) ?>: click4code.pl@gmail.com">
                <span class="cc-by"><?= e(t('Stworzone przez')) ?></span>
                <span class="c4c-logo" role="img" aria-label="Click4Code"></span>
                <span class="cc-mail">click4code.pl@gmail.com</span>
            </a>
        </nav>
        <main class="cfg-main" id="cfg-main">
            <div class="loading-row"><i class="fa-solid fa-circle-notch spin"></i> <?= e(t('Wczytuję…')) ?></div>
        </main>
    </div>
</div>

<?php render_boot($employee, [
    'themes' => theme_list_for_js(),
    'permLabels' => grade_permission_labels(),
    'sections' => array_column($sections, 'id'),
]); ?>
<script src="<?= e(asset_url('js/core.js')) ?>"></script>
<script src="<?= e(asset_url('js/floorplan.js')) ?>"></script>
<script src="<?= e(asset_url('js/planner-ui.js')) ?>"></script>
<script src="<?= e(asset_url('js/stats.js')) ?>"></script>
<script src="<?= e(asset_url('js/config.js')) ?>"></script>
</body>
</html>
