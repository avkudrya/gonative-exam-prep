<?php

/**
 * XE-19 rehearsal (XE-13's script, docs/phase-4/P4.28-xe19-explanations-de.md): exam:apply-explanations --bundle=xe19 (ApplyExplanationsEs
 * with a de bundle) on an isolated SQLite copy of what the command reads in production (tmp/xe19/rehearsal.json from export-rehearsal.php:
 * the bundle's items, their topics with the latest servable specification, all their explanation rows). No live database, HTTP or AI.
 *
 * 1. SELECT-only preview; a stale token is refused without writes; apply; preview after (existing); replay with zero changes;
 * 2. items, topics, specifications and the en / ru / uk / es / pl / pt rows unchanged; ItemExplanations::current() shows every German text (inside the
 *    command) and Grammar Practice's batch rule (currentReviewedForSharedItems) approves every de row (the copy carries no earlier reviews,
 *    so other languages are compared as rows, not as approvals);
 * 3. timings. Writes docs/phase-4/xe19/apply-rehearsal-php<major.minor>.json.
 *
 * usage: php -d memory_limit=6G scripts/xe19/rehearse-apply.php <MultiAdmin worktree with the xe19 bundle>
 */
declare(strict_types=1);

$backend = realpath($argv[1] ?? '') ?: throw new RuntimeException('usage: rehearse-apply.php <MultiAdmin>');
$root = dirname(__DIR__, 2);
$scratch = sys_get_temp_dir().'/xe19-rehearsal-'.bin2hex(random_bytes(6)).'.sqlite';
touch($scratch);
foreach (['DB_CONNECTION' => 'sqlite', 'DB_DATABASE' => $scratch, 'CACHE_DRIVER' => 'array', 'CACHE_STORE' => 'array', 'QUEUE_CONNECTION' => 'sync', 'SESSION_DRIVER' => 'array'] as $k => $v) {
    putenv("{$k}={$v}");
    $_ENV[$k] = $_SERVER[$k] = $v;
}
chdir($backend);
require $backend.'/vendor/autoload.php';
$app = require $backend.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\Multi\Edu\Item;
use App\Services\Edu\Semantics\ItemExplanations;
use App\Services\Exam\Explanations\ApplyExplanationsEs;
use App\Services\Exam\Explanations\ExplanationsBundleXe19;
use Illuminate\Support\Facades\DB;

$db = DB::connection();
if ($db->getDriverName() !== 'sqlite' || realpath($db->getConfig('database')) !== realpath($scratch) || config('database.default') !== 'sqlite') {
    throw new RuntimeException('Not the scratch SQLite: refusing to run.');
}
foreach (['2026_11_15_100000_create_edu_engine_tables.php', '2026_11_16_150000_complete_edu_foundation_tables.php',
    '2026_11_16_190000_add_edu_semantic_reviews_and_private_cache_scope.php'] as $m) {
    (require $backend.'/database/migrations/'.$m)->up();
}

$data = json_decode(file_get_contents($root.'/tmp/xe19/rehearsal.json'), true, 512, JSON_THROW_ON_ERROR);
$bundle = ExplanationsBundleXe19::load();
$data['bundle_sha256'] === $bundle['sha256'] || throw new RuntimeException('rehearsal export is for another bundle');
$now = date('Y-m-d H:i:s');
foreach ($data['topics'] as $t) {
    DB::table('edu_topics')->insert(['id' => $t['id'], 'learning_language' => 'en', 'slug' => $t['slug'], 'category' => $t['category'], 'parent_id' => null,
        'cefr_min' => $t['cefr'][0], 'cefr_max' => $t['cefr'][1], 'status' => $t['status'], 'provenance' => 'ai_generated', 'meta' => $t['meta'],
        'created_at' => $now, 'updated_at' => $now]);
    DB::table('edu_topic_specs')->insert(['topic_id' => $t['id'], 'version' => $t['spec']['version'], 'spec' => $t['spec']['spec'],
        'status' => $t['spec']['status'], 'provenance' => $t['spec']['provenance'], 'created_at' => $now, 'updated_at' => $now]);
}
foreach (array_chunk($data['items'], 500) as $chunk) {
    DB::table('edu_items')->insert(array_map(fn ($i) => ['id' => $i['id'], 'uuid' => $i['uuid'], 'learning_language' => 'en', 'type' => $i['type'], 'topic_id' => $i['topic_id'],
        'cefr' => $i['cefr'], 'payload' => $i['payload'], 'content_hash' => $i['content_hash'], 'provenance' => $i['provenance'], 'source_ref' => $i['source_ref'],
        'status' => $i['status'], 'visibility' => 'shared', 'publication_allowed' => 1, 'generator_model' => $i['generator_model'],
        'prompt_version' => $i['prompt_version'], 'schema_version' => $i['schema_version'], 'created_at' => $now, 'updated_at' => $now], $chunk));
}
foreach (array_chunk($data['rows'], 1000) as $chunk) {
    DB::table('edu_item_explanations')->insert(array_map(fn ($r) => $r + ['created_at' => $now, 'updated_at' => $now], $chunk));
}
$fingerprint = fn () => [
    'items' => hash('sha256', json_encode(DB::table('edu_items')->orderBy('id')->get(['id', 'content_hash', 'payload', 'status', 'topic_id'])->all())),
    'topics' => hash('sha256', json_encode(DB::table('edu_topics')->orderBy('id')->get()->all())),
    'specs' => hash('sha256', json_encode(DB::table('edu_topic_specs')->orderBy('id')->get()->all())),
    'other_rows' => hash('sha256', json_encode(DB::table('edu_item_explanations')->where('language', '!=', 'de')->orderBy('id')->get()->all())),
];
$before = $fingerprint();
$service = app(ApplyExplanationsEs::class);
$report = ['php' => PHP_VERSION, 'bundle_sha256' => $bundle['sha256'], 'export' => $data['exported_at'],
    'scope' => ['items' => count($data['items']), 'topics' => count($data['topics']), 'rows_before' => count($data['rows'])]];

$t = microtime(true);
$preview = $service->run(false, null, $bundle);
$report['preview'] = $preview + ['seconds' => round(microtime(true) - $t, 1)];
try {
    $service->run(true, str_repeat('0', 64), $bundle);
    $report['stale_token'] = 'NOT REFUSED';
} catch (RuntimeException $e) {
    $report['stale_token'] = $e->getMessage();
}
$report['writes_after_refusal'] = DB::table('edu_content_reviews')->count() + DB::table('edu_item_explanations')->where('language', 'de')->count();
$t = microtime(true);
$applied = $service->run(true, $preview['state_token'], $bundle);
$report['apply'] = $applied + ['seconds' => round(microtime(true) - $t, 1)];
$t = microtime(true);
$after = $service->run(false, null, $bundle);
$report['preview_after'] = ['created' => $after['created'], 'existing' => $after['existing'], 'shown' => $after['shown'], 'seconds' => round(microtime(true) - $t, 1)];
$replay = $service->run(true, $after['state_token'], $bundle);
$report['replay'] = ['created' => $replay['created'], 'existing' => $replay['existing']];
$report['rows_after'] = DB::table('edu_item_explanations')->selectRaw('language, provenance, status, count(*) as n')->groupBy('language', 'provenance', 'status')
    ->orderBy('language')->orderBy('provenance')->get()->map(fn ($r) => (array) $r)->all();
$report['reviews_after'] = DB::table('edu_content_reviews')->selectRaw('reason, status, count(*) as n')->groupBy('reason', 'status')->get()->map(fn ($r) => (array) $r)->all();
$report['unchanged'] = $before === $fingerprint() ? 'items, topics, specifications and en / ru / uk / es / pl / pt rows unchanged' : 'CHANGED';
// Worksheets (BankSelection::snapshot) takes ItemExplanations::current($item, <instructions language>); Grammar Practice takes the batch rule.
$current = 0;
$approved = 0;
foreach (array_chunk(array_column($data['items'], 'id'), 500) as $chunk) {
    $models = Item::with('topic')->whereIn('id', $chunk)->get();
    $current += $models->filter(fn ($m) => app(ItemExplanations::class)->current($m, 'de') !== null)->count();
    $approved += count(app(ItemExplanations::class)->currentReviewedForSharedItems($models, 'de'));
}
$report['worksheets_de_current'] = $current;
$report['de_current_and_approved'] = $approved;

$v = PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION;
file_put_contents($root."/docs/phase-4/xe19/apply-rehearsal-php{$v}.json", json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)."\n");
@unlink($scratch);
echo json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), "\n";
