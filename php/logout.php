<?php
require_once __DIR__ . '/auth.php';

// Wylogowanie tylko z własnej strony - obca strona nie może wylogować pracownika linkiem.
$site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? '';
if ($site === 'cross-site') {
    header('Location: ' . project_url('client/index.php'));
    exit();
}

$_SESSION = [];

if (ini_get('session.use_cookies')) {
    $params = session_get_cookie_params();
    setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
}

session_destroy();
header('Location: ' . project_url('client/index.php'));
exit();
