<?php
// Leaderboard for the game on /play.
//   GET  -> { "scores": [ { name, comment, score, date }, ... ] }   (best 20)
//   POST -> body { name, comment, score, time, kills }, answers like GET plus "rank"
//
// Scores are kept in data/scores.json next to this file. No database needed.
// The data folder is closed to the web by its own .htaccess.
// Written so that it also runs on old PHP versions (7.0 and up).

const KEEP = 200;        // entries kept on disk
const SHOWN = 20;        // entries sent to the page
const WAIT = 20;         // seconds between two entries from the same address
const NAME_MAX = 20;
const COMMENT_MAX = 100;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$dir = __DIR__ . '/data';
$file = $dir . '/scores.json';
$limitFile = $dir . '/limits.json';

function out($data, $status = 200)
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function clean($text, $max)
{
    $text = (string) preg_replace('/[\x00-\x1F\x7F<>]/u', '', $text);
    $text = trim((string) preg_replace('/\s+/u', ' ', $text));
    return function_exists('mb_substr') ? mb_substr($text, 0, $max) : substr($text, 0, $max);
}

function top($scores)
{
    return array_slice($scores, 0, SHOWN);
}

if (!is_dir($dir)) {
    @mkdir($dir, 0755, true);
    @file_put_contents($dir . '/.htaccess', "Require all denied\n");
}

$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';

if ($method === 'GET') {
    $scores = is_file($file) ? json_decode((string) file_get_contents($file), true) : [];
    out(['scores' => top(is_array($scores) ? $scores : [])]);
}

if ($method !== 'POST') {
    out(['error' => 'Method not allowed'], 405);
}

// only the site itself may post
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]) {
    out(['error' => 'Not allowed'], 403);
}

$raw = (string) file_get_contents('php://input', false, null, 0, 2000);
$in = json_decode($raw, true);
if (!is_array($in)) {
    out(['error' => 'Bad request'], 400);
}

$name = clean((string) ($in['name'] ?? ''), NAME_MAX);
$comment = clean((string) ($in['comment'] ?? ''), COMMENT_MAX);
$score = (int) ($in['score'] ?? 0);
$time = (float) ($in['time'] ?? 0);
$kills = (int) ($in['kills'] ?? 0);

if ($name === '') {
    out(['error' => 'Please enter a name'], 400);
}
// rough plausibility: nobody scores faster than the game allows
if ($score < 1 || $time < 2 || $time > 3600 || $score > $time * 2500 + 5000 || $kills < 0 || $kills > $time * 8) {
    out(['error' => 'That score does not look right'], 400);
}

$lock = fopen($dir . '/lock', 'c');
if (!$lock || !flock($lock, LOCK_EX)) {
    out(['error' => 'Busy, try again'], 503);
}

// one entry per address every WAIT seconds; only a hash of the address is kept, for an hour
$now = time();
$who = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . __DIR__);
$limits = is_file($limitFile) ? json_decode((string) file_get_contents($limitFile), true) : [];
$limits = array_filter(is_array($limits) ? $limits : [], function ($t) use ($now) {
    return $now - (int) $t < 3600;
});
if (isset($limits[$who]) && $now - (int) $limits[$who] < WAIT) {
    flock($lock, LOCK_UN);
    out(['error' => 'One moment, then try again'], 429);
}
$limits[$who] = $now;
file_put_contents($limitFile, json_encode($limits));

$scores = is_file($file) ? json_decode((string) file_get_contents($file), true) : [];
$scores = is_array($scores) ? $scores : [];
$entry = ['name' => $name, 'comment' => $comment, 'score' => $score, 'date' => date('Y-m-d')];
$scores[] = $entry;
usort($scores, function ($a, $b) {
    return $b['score'] - $a['score'];
});
$scores = array_slice($scores, 0, KEEP);
file_put_contents($file, json_encode($scores, JSON_UNESCAPED_UNICODE), LOCK_EX);
flock($lock, LOCK_UN);

$rank = array_search($entry, $scores, true);
out(['scores' => top($scores), 'rank' => $rank === false ? null : $rank + 1]);
