<?php
require_once __DIR__ . '/../../php/layout.php';

$employee = require_panel_access('chef_access');

render_head(restaurant_name() . ' · Kuchnia', 'chef', ['chef.css']);
?>
<body>
<div class="app">
    <?php render_topbar($employee, 'chef', 'Panel kuchni'); ?>

    <main class="kitchen">
        <div class="k-head">
            <div class="segmented" id="k-filter" aria-label="Filtr">
                <button type="button" data-f="all" class="is-active">Wszystko</button>
                <button type="button" data-f="new">Nowe</button>
                <button type="button" data-f="mine">Moje</button>
            </div>
            <div class="k-stats" id="k-stats"></div>
            <div class="k-head-end">
                <button type="button" class="icon-btn is-on" id="btn-sound" title="Dźwięk nowych zamówień"><i class="fa-solid fa-volume-high"></i></button>
                <button type="button" class="btn btn-subtle" id="btn-khistory"><i class="fa-solid fa-clock-rotate-left"></i><span>Historia</span></button>
            </div>
        </div>

        <div class="k-board">
            <section class="k-col">
                <div class="k-col-head">
                    <span class="k-col-icon"><i class="fa-solid fa-fire-burner"></i></span>
                    <h2>Do przygotowania</h2>
                    <span class="k-count" id="cook-count">0</span>
                </div>
                <div class="k-tickets" id="cook-list">
                    <div class="loading-row"><i class="fa-solid fa-circle-notch spin"></i> Wczytuję zamówienia…</div>
                </div>
            </section>
            <section class="k-col k-col-ready">
                <div class="k-col-head">
                    <span class="k-col-icon"><i class="fa-solid fa-bell-concierge"></i></span>
                    <h2>Czeka na kelnera</h2>
                    <span class="k-count" id="ready-count">0</span>
                </div>
                <div class="k-ready" id="ready-list"></div>
            </section>
        </div>
    </main>
</div>

<?php render_boot($employee); ?>
<script src="<?= e(asset_url('js/core.js')) ?>"></script>
<script src="<?= e(asset_url('js/chef.js')) ?>"></script>
</body>
</html>
