<?php
// Home Improvement Rebate Finder — saves a sign-up. Requires PHP 7.4+ with PDO MySQL.
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

function respond(int $code, array $body): void {
    http_response_code($code);
    echo json_encode($body);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(405, ['ok' => false, 'error' => 'Method not allowed.']);
}

// ---- Config: config.local.php, or environment variables ----
$config = is_file(__DIR__ . '/config.local.php') ? require __DIR__ . '/config.local.php' : [];
$dsn    = getenv('BHR_DB_DSN')      ?: ($config['db_dsn'] ?? '');
$dbUser = getenv('BHR_DB_USER')     ?: ($config['db_user'] ?? '');
$dbPass = getenv('BHR_DB_PASSWORD') ?: ($config['db_password'] ?? '');
$salt   = getenv('BHR_IP_SALT')     ?: ($config['ip_salt'] ?? 'unset-salt');
$notify = getenv('BHR_NOTIFY_EMAIL') ?: ($config['notify_email'] ?? '');

// ---- Read input ----
$raw = file_get_contents('php://input', false, null, 0, 20000);
$in  = json_decode($raw ?: '', true);
if (!is_array($in)) {
    respond(400, ['ok' => false, 'error' => 'Something went wrong sending the form. Please try again.']);
}

// Honeypot: bots fill hidden fields. Pretend success so they move on.
if (!empty($in['website'])) {
    respond(200, ['ok' => true]);
}

$str = fn(string $k, int $max = 160): string => mb_substr(trim((string)($in[$k] ?? '')), 0, $max);

$allowed = [
    'ownership'      => ['own_live', 'landlord', 'buying'],
    'home_type'      => ['single_family', 'townhouse', 'condo', 'manufactured', 'multi_2_4'],
    'year_built'     => ['', 'before_1950', '1950_1979', '1980_1999', '2000_later'],
    'household_size' => ['1', '2', '3', '4', '5', '6', '7', '8+'],
    'income_range'   => ['under_40k', '40k_75k', '75k_110k', '110k_150k', '150k_200k', 'over_200k', 'prefer_not'],
    'contact_pref'   => ['email', 'phone', 'text'],
    'timing'         => ['0_3_months', '3_12_months', 'just_looking', 'already_started'],
    'has_quote'      => ['no', 'yes', 'product'],
    'upgrades'       => ['heat_pump', 'roof_windows', 'insulation', 'solar', 'panel_wiring', 'ev_charger', 'water_heater',
                         'appliances', 'water_landscaping', 'safety', 'accessibility', 'repairs', 'not_sure'],
];
$states = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];

$d = [
    'first_name'     => $str('first_name', 60),
    'last_name'      => $str('last_name', 60),
    'email'          => strtolower($str('email', 160)),
    'phone'          => preg_replace('/\D/', '', $str('phone', 20)),
    'contact_pref'   => $str('contact_pref', 10) ?: 'email',
    'street'         => $str('street', 120),
    'city'           => $str('city', 60),
    'zip'            => $str('zip', 5),
    'state'          => strtoupper($str('state', 2)),
    'ownership'      => $str('ownership', 12),
    'home_type'      => $str('home_type', 20),
    'year_built'     => $str('year_built', 20),
    'electric_company' => $str('electric_company', 80),
    'gas_company'    => $str('gas_company', 80),
    'timing'         => $str('timing', 20),
    'has_quote'      => $str('has_quote', 10),
    'household_size' => $str('household_size', 3),
    'income_range'   => $str('income_range', 20),
];
$upgrades = array_values(array_unique(array_filter((array)($in['upgrades'] ?? []), 'is_string')));
$consent  = ($in['consent'] ?? false) === true;
$wantsHelp = ($in['wants_help'] ?? false) === true;

// ---- Validate ----
$errors = [];
if ($d['first_name'] === '' || $d['last_name'] === '') $errors[] = 'Please enter your first and last name.';
if (!filter_var($d['email'], FILTER_VALIDATE_EMAIL))   $errors[] = 'Please enter a valid email address.';
if ($d['phone'] !== '') {
    if (strlen($d['phone']) === 11 && $d['phone'][0] === '1') $d['phone'] = substr($d['phone'], 1);
    if (strlen($d['phone']) !== 10) $errors[] = 'Please enter a 10-digit phone number or leave it blank.';
}
if (strlen($d['street']) < 4 || $d['city'] === '')    $errors[] = 'Please enter your street address and city.';
if (!preg_match('/^\d{5}$/', $d['zip']))               $errors[] = 'Please enter a 5-digit ZIP code.';
if (!in_array($d['state'], $states, true))             $errors[] = 'Please choose your state.';
foreach (['ownership', 'home_type', 'year_built', 'household_size', 'income_range', 'contact_pref', 'timing', 'has_quote'] as $k) {
    if (!in_array($d[$k], $allowed[$k], true)) $errors[] = 'Please check your answers and try again.';
}
if (!$upgrades || array_diff($upgrades, $allowed['upgrades'])) $errors[] = 'Please pick at least one project.';
if (!$consent)                                         $errors[] = 'Please agree to be contacted so we can send your report.';
if (in_array($d['contact_pref'], ['phone', 'text'], true) && $d['phone'] === '') $errors[] = 'Please add a phone number, or choose email as your contact method.';

if ($errors) {
    respond(422, ['ok' => false, 'error' => array_values(array_unique($errors))[0]]);
}

// ---- Save ----
if ($dsn === '') {
    respond(500, ['ok' => false, 'error' => 'Registration is not set up yet. Please try again later.']);
}

try {
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);

    $ipHash = hash('sha256', $salt . ($_SERVER['REMOTE_ADDR'] ?? ''));

    // Simple spam limit: 5 registrations per hour from one connection
    $since = date('Y-m-d H:i:s', time() - 3600);
    $count = $pdo->prepare('SELECT COUNT(*) FROM home_rebate_registrations WHERE ip_hash = ? AND created_at > ?');
    $count->execute([$ipHash, $since]);
    if ((int)$count->fetchColumn() >= 5) {
        respond(429, ['ok' => false, 'error' => 'Too many registrations from this connection. Please try again later.']);
    }

    $consentText = 'Agreed to be contacted by email, and by phone/text if a number was given, about their savings report.';
    $stmt = $pdo->prepare('INSERT INTO home_rebate_registrations
        (created_at, first_name, last_name, email, phone, contact_pref, street, city, zip, state, ownership, home_type,
         year_built, electric_company, gas_company, upgrades, timing, has_quote, household_size, income_range,
         wants_help, consent, consent_text, ip_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)');
    $stmt->execute([
        date('Y-m-d H:i:s'),
        $d['first_name'], $d['last_name'], $d['email'], $d['phone'] ?: null, $d['contact_pref'],
        $d['street'], $d['city'], $d['zip'], $d['state'], $d['ownership'], $d['home_type'],
        $d['year_built'] ?: null, $d['electric_company'] ?: null, $d['gas_company'] ?: null,
        implode(',', $upgrades), $d['timing'], $d['has_quote'], $d['household_size'], $d['income_range'],
        $wantsHelp ? 1 : 0, $consentText, $ipHash,
    ]);
} catch (Throwable $e) {
    error_log('register.php: ' . $e->getMessage());
    respond(500, ['ok' => false, 'error' => 'We couldn’t save your registration. Please try again in a few minutes.']);
}

// ---- Optional notification email (no personal details beyond name/state) ----
if ($notify !== '' && filter_var($notify, FILTER_VALIDATE_EMAIL)) {
    @mail($notify, 'New home savings sign-up',
        "New sign-up: {$d['first_name']} {$d['last_name']} ({$d['city']}, {$d['state']} {$d['zip']}).\nProjects: " . implode(', ', $upgrades)
        . ($wantsHelp ? "\nWants Do It for Me help." : ''));
}

respond(200, ['ok' => true]);
