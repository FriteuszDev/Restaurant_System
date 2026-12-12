<?php
require_once __DIR__ . '/../../php/layout.php';

$employee = require_panel_access('config_access');

$sections = [
    ['id' => 'menu', 'icon' => 'utensils', 'label' => 'Menu', 'show' => true],
    ['id' => 'categories', 'icon' => 'layer-group', 'label' => 'Kategorie', 'show' => true],
    ['id' => 'floor', 'icon' => 'map', 'label' => 'Sala i stoliki', 'show' => !empty($employee['edit_tables'])],
    ['id' => 'employees', 'icon' => 'user-group', 'label' => 'Pracownicy', 'show' => true],
    ['id' => 'grades', 'icon' => 'user-shield', 'label' => 'Stanowiska', 'show' => true],
    ['id' => 'appearance', 'icon' => 'palette', 'label' => 'Wygląd', 'show' => !empty($employee['manage_settings'])],
    ['id' => 'settings', 'icon' => 'gear', 'label' => 'Ustawienia', 'show' => !empty($employee['manage_settings'])],
];
$sections = array_values(array_filter($sections, fn ($s) => $s['show']));

render_head(restaurant_name() . ' · Konfiguracja', 'config', ['planner.css', 'config.css']);
?>
<body>
<div class="app">
    <?php render_topbar($employee, 'config', 'Konfiguracja'); ?>

    <div class="config">
        <nav class="cfg-nav" aria-label="Sekcje">
            <?php foreach ($sections as $s): ?>
            <a class="cfg-link" href="#<?= e($s['id']) ?>" data-section="<?= e($s['id']) ?>">
                <i class="fa-solid fa-<?= e($s['icon']) ?>"></i><span><?= e($s['label']) ?></span>
            </a>
            <?php endforeach; ?>
        </nav>
        <main class="cfg-main" id="cfg-main">
            <div class="loading-row"><i class="fa-solid fa-circle-notch spin"></i> Wczytuję…</div>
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
<script src="<?= e(asset_url('js/config.js')) ?>"></script>
</body>
</html>
