<?php

/**
 * XE-16 rehearsal (docs/phase-4/P4.25-xe16-ordering-explanations.md): XE-14's rehearsal for the three parts, in production order, on an
 * isolated SQLite copy of what the commands read — the 400 ordering items (they had no explanation rows) and their topics with the current
 * specifications, from tmp/xe16/export.json (the SELECT-only export). No live database, HTTP or AI.
 *
 * 0. parts 2 and 3 (xe16es, xe16pl) before part 1 are refused: explanations_en_changed;
 * 1. part 1 (xe16, ApplyExplanationsRevision): preview; stale token refused without writes; apply; preview after; replay with zero changes;
 * 2. part 2 (xe16es) and 3. part 3 (xe16pl, ApplyExplanationsEs): the same;
 * 4. items, topics and specifications unchanged; the 25 rejected items still have no rows; the Grammar Practice rule
 *    (ItemExplanations::current with review) serves every new text in en / ru / uk / es / pl.
 * Writes docs/phase-4/xe16/apply-rehearsal-php<major.minor>.json.
 *
 * usage: php -d memory_limit=2G scripts/xe16/rehearse-apply.php <MultiAdmin worktree>
 */
declare(strict_types=1);

$backend = realpath($argv[1] ?? '') ?: throw new RuntimeException('usage: rehearse-apply.php <MultiAdmin>');
$root = dirname(__DIR__, 2);
$scratch = sys_get_temp_dir().'/xe16-rehearsal-'.bin2hex(random_bytes(6)).'.sqlite';
touch($scratch);
// Isolation before the app boots: environment variables win over MultiAdmin's .env.
foreach (['DB_CONNECTION' => 'sqlite', 'DB_DATABASE' => $scratch, 'CACHE_DRIVER' => 'array', 'QUEUE_CONNECTION' => 'sync', 'SESSION_DRIVER' => 'array'] as $k => $v) {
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
use App\Services\Exam\Explanations\ApplyExplanationsRevision;
use App\Services\Exam\Explanations\ExplanationsBundleXe16;
use App\Services\Exam\Explanations\ExplanationsBundleXe16Es;
use App\Services\Exam\Explanations\ExplanationsBundleXe16Pl;
use Illuminate\Support\Facades\DB;

$db = DB::connection();
if ($db->getDriverName() !== 'sqlite' || realpath($db->getConfig('database')) !== realpath($scratch) || config('database.default') !== 'sqlite') {
    throw new RuntimeException('Not the scratch SQLite: refusing to run.');
}
foreach (['2026_11_15_100000_create_edu_engine_tables.php', '2026_11_16_150000_complete_edu_foundation_tables.php',
    '2026_11_16_190000_add_edu_semantic_reviews_and_private_cache_scope.php'] as $m) {
    (require $backend.'/database/migrations/'.$m)->up();
}

$export = json_decode(file_get_contents($root.'/tmp/xe16/export.json'), true);
$items = $export['items'];
$topics = $export['topics'];
$now = date('Y-m-d H:i:s');
foreach ($topics as $t) {
    DB::table('edu_topics')->insert(['id' => $t['id'], 'learning_language' => 'en', 'slug' => $t['slug'], 'category' => 'grammar', 'parent_id' => null,
        'cefr_min' => $t['cefr'][0], 'cefr_max' => $t['cefr'][1], 'status' => $t['status'], 'provenance' => 'ai_generated', 'meta' => '{}',
        'created_at' => $now, 'updated_at' => $now]);
    DB::table('edu_topic_specs')->insert(['topic_id' => $t['id'], 'version' => $t['spec']['version'], 'spec' => json_encode($t['spec']['spec'], JSON_UNESCAPED_UNICODE),
        'status' => 'ai_cross_reviewed', 'provenance' => 'ai_generated', 'created_at' => $now, 'updated_at' => $now]);
}
foreach (array_chunk($items, 200) as $chunk) {
    DB::table('edu_items')->insert(array_map(fn ($i) => ['id' => $i['id'], 'uuid' => $i['uuid'], 'learning_language' => 'en', 'type' => $i['type'], 'topic_id' => $i['topic_id'],
        'cefr' => $i['cefr'], 'payload' => json_encode($i['payload'], JSON_UNESCAPED_UNICODE), 'content_hash' => $i['content_hash'], 'provenance' => $i['provenance'],
        'source_ref' => $i['source_ref'], 'status' => $i['status'], 'visibility' => 'shared', 'publication_allowed' => 1, 'generator_model' => $i['generator_model'],
        'prompt_version' => $i['prompt_version'], 'created_at' => $now, 'updated_at' => $now], $chunk));
}
$earlier = [];
$ours = [ExplanationsBundleXe16::REASON, ExplanationsBundleXe16Es::REASON, ExplanationsBundleXe16Pl::REASON];
$earlierReviews = fn () => hash('sha256', json_encode(DB::table('edu_content_reviews')->whereNotIn('reason', $ours)->orderBy('id')->get()->all()));
$earlierBefore = $earlierReviews();
$fingerprint = fn () => [
    'items' => hash('sha256', json_encode(DB::table('edu_items')->orderBy('id')->get(['id', 'content_hash', 'payload', 'status', 'topic_id'])->all())),
    'topics' => hash('sha256', json_encode(DB::table('edu_topics')->orderBy('id')->get()->all())),
    'specs' => hash('sha256', json_encode(DB::table('edu_topic_specs')->orderBy('id')->get()->all())),
];
$before = $fingerprint();
$revision = ExplanationsBundleXe16::load();
$spanish = ExplanationsBundleXe16Es::load();
$polish = ExplanationsBundleXe16Pl::load();
$report = ['php' => PHP_VERSION, 'bundles' => ['xe16' => $revision['sha256'], 'xe16es' => $spanish['sha256'], 'xe16pl' => $polish['sha256']],
    'scope' => ['items' => count($items), 'topics' => count($topics), 'explanation_rows_before' => DB::table('edu_item_explanations')->count(),
        'bundle_items' => count($revision['items'])]];

foreach (['xe16es' => $spanish, 'xe16pl' => $polish] as $name => $bundle) {
    try {
        app(ApplyExplanationsEs::class)->run(false, null, $bundle);
        $report["{$name}_before_revision"] = 'NOT REFUSED';
    } catch (RuntimeException $e) {
        $report["{$name}_before_revision"] = $e->getMessage();
    }
}

$step = function (object $service, array $bundle) use ($earlier): array {
    $out = [];
    $t = microtime(true);
    $preview = $service->run(false, null, $bundle);
    $out['preview'] = $preview + ['seconds' => round(microtime(true) - $t, 2)];
    $reviews = DB::table('edu_content_reviews')->count();
    try {
        $service->run(true, str_repeat('0', 64), $bundle);
        $out['stale_token'] = 'NOT REFUSED';
    } catch (RuntimeException $e) {
        $out['stale_token'] = $e->getMessage();
    }
    $out['writes_after_refusal'] = DB::table('edu_content_reviews')->count() - $reviews;
    $out['apply'] = $service->run(true, $preview['state_token'], $bundle);
    $after = $service->run(false, null, $bundle);
    $out['preview_after'] = ['created' => $after['created'], 'existing' => $after['existing'], 'shown' => $after['shown']];
    $replay = $service->run(true, $after['state_token'], $bundle);
    $out['replay'] = ['created' => $replay['created'], 'existing' => $replay['existing']];

    return $out;
};
$report['xe16'] = $step(app(ApplyExplanationsRevision::class), $revision);
$report['xe16es'] = $step(app(ApplyExplanationsEs::class), $spanish);
$report['xe16pl'] = $step(app(ApplyExplanationsEs::class), $polish);

$report['rows_after'] = DB::table('edu_item_explanations')->selectRaw('language, provenance, status, count(*) as n')->groupBy('language', 'provenance', 'status')
    ->orderBy('language')->orderBy('provenance')->get()->map(fn ($r) => (array) $r)->all();
$report['reviews_after'] = DB::table('edu_content_reviews')->whereIn('reason', $ours)->selectRaw('reason, status, count(*) as n')->groupBy('reason', 'status')
    ->get()->map(fn ($r) => (array) $r)->all();
$report['unchanged'] = $before === $fingerprint() ? 'items, topics and specifications unchanged' : 'CHANGED';
$withRows = DB::table('edu_item_explanations')->distinct()->pluck('item_id')->all();
$report['items_without_rows_after'] = array_values(array_diff(array_column($items, 'id'), $withRows));
$report['earlier_reviews_untouched'] = $earlierBefore === $earlierReviews() ? 'yes' : 'NO';
// The Grammar Practice rule: a current reviewed explanation in each language, exactly the bundle's text.
$texts = collect($revision['items'])->keyBy('item_id');
$other = ['es' => collect($spanish['items'])->keyBy('item_id'), 'pl' => collect($polish['items'])->keyBy('item_id')];
$served = 0;
foreach (Item::with('topic')->whereIn('id', $texts->keys())->get() as $item) {
    foreach (['en', 'ru', 'uk', 'es', 'pl'] as $lang) {
        $want = isset($other[$lang]) ? $other[$lang][$item->id][$lang] : $texts[$item->id][$lang];
        $served += (int) (app(ItemExplanations::class)->current($item, $lang, requireReview: true)?->text === $want);
    }
}
$report['current_with_review_serves'] = "{$served} of ".(5 * $texts->count());

$v = PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION;
file_put_contents($root."/docs/phase-4/xe16/apply-rehearsal-php{$v}.json", json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)."\n");
@unlink($scratch);
echo json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), "\n";
