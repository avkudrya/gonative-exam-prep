<?php

/**
 * XE-20 rehearsal (docs/phase-4/P4.29-xe20-explanations-repair-de.md): XE-14's rehearsal for both parts, in production order, on an isolated
 * SQLite copy of what the commands read — the 15 items, their topics with the current specifications, their en / ru / uk / es / pl / pt rows (with
 * their production ids) and one earlier review per production review reason, from tmp/xe20/export.json (the SELECT-only export). No live
 * database, HTTP or AI.
 *
 * 0. part 2 (xe20de) before part 1 is refused for the repaired items: explanations_en_changed;
 * 1. part 1 (xe20, ApplyExplanationsRevision with six languages): preview; stale token refused without writes; apply; preview after; replay
 *    with zero changes;
 * 2. part 2 (xe20de, ApplyExplanationsEs, de, 15 items): the same;
 * 3. items, topics and specifications unchanged; replaced rows keep their ids; earlier reviews untouched; the Grammar Practice rule
 *    (ItemExplanations::current with review) serves every new text in en / ru / uk / es / pl / pt / de.
 * Writes docs/phase-4/xe20/apply-rehearsal-php<major.minor>.json.
 *
 * usage: php -d memory_limit=2G scripts/xe20/rehearse-apply.php <MultiAdmin>
 */
declare(strict_types=1);

$backend = realpath($argv[1] ?? '') ?: throw new RuntimeException('usage: rehearse-apply.php <MultiAdmin>');
$root = dirname(__DIR__, 2);
$scratch = sys_get_temp_dir().'/xe20-rehearsal-'.bin2hex(random_bytes(6)).'.sqlite';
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
use App\Services\Exam\Explanations\ExplanationsBundleXe20;
use App\Services\Exam\Explanations\ExplanationsBundleXe20De;
use Illuminate\Support\Facades\DB;

$db = DB::connection();
if ($db->getDriverName() !== 'sqlite' || realpath($db->getConfig('database')) !== realpath($scratch) || config('database.default') !== 'sqlite') {
    throw new RuntimeException('Not the scratch SQLite: refusing to run.');
}
foreach (['2026_11_15_100000_create_edu_engine_tables.php', '2026_11_16_150000_complete_edu_foundation_tables.php',
    '2026_11_16_190000_add_edu_semantic_reviews_and_private_cache_scope.php'] as $m) {
    (require $backend.'/database/migrations/'.$m)->up();
}

$export = json_decode(file_get_contents($root.'/tmp/xe20/export.json'), true);
$items = $export['items'];
$now = date('Y-m-d H:i:s');
foreach ($export['topics'] as $t) {
    DB::table('edu_topics')->insert(['id' => $t['id'], 'learning_language' => 'en', 'slug' => $t['slug'], 'category' => $t['category'], 'parent_id' => null,
        'cefr_min' => $t['cefr'][0], 'cefr_max' => $t['cefr'][1], 'status' => $t['status'], 'provenance' => 'ai_generated', 'meta' => json_encode($t['meta']),
        'created_at' => $now, 'updated_at' => $now]);
    $spec = $export['topic_specs'][$t['slug']] ?? null;
    if ($spec) {
        DB::table('edu_topic_specs')->insert(['topic_id' => $t['id'], 'version' => $spec['version'], 'spec' => json_encode($spec['spec'], JSON_UNESCAPED_UNICODE),
            'status' => 'ai_cross_reviewed', 'provenance' => 'ai_generated', 'created_at' => $now, 'updated_at' => $now]);
    }
}
$earlier = [];
$rows = [];
foreach ($items as $i) {
    DB::table('edu_items')->insert(['id' => $i['id'], 'uuid' => $i['uuid'], 'learning_language' => 'en', 'type' => $i['type'], 'topic_id' => $i['topic_id'],
        'cefr' => $i['cefr'], 'payload' => json_encode($i['payload'], JSON_UNESCAPED_UNICODE), 'content_hash' => $i['content_hash'], 'provenance' => $i['provenance'],
        'source_ref' => $i['source_ref'], 'status' => $i['state']['status'], 'visibility' => 'shared', 'publication_allowed' => 1,
        'generator_model' => $i['generator_model'], 'prompt_version' => $i['prompt_version'], 'created_at' => $now, 'updated_at' => $now]);
    foreach ($i['explanations'] as $x) {
        $rows[] = ['id' => $x['row_id'], 'item_id' => $i['id'], 'language' => $x['language'], 'text' => $x['text'], 'provenance' => $x['provenance'],
            'status' => $x['status'], 'created_at' => $now, 'updated_at' => $now];
        foreach ($x['reviews'] as $reason) {
            $earlier[] = ['entity_type' => 'explanation', 'entity_id' => $x['row_id'], 'content_hash' => hash('sha256', "earlier {$x['row_id']} {$reason}"),
                'owner_user_id' => null, 'run_id' => null, 'status' => 'ai_cross_reviewed', 'reason' => $reason, 'evidence' => '{}', 'created_at' => $now];
        }
    }
}
DB::table('edu_item_explanations')->insert($rows);
DB::table('edu_content_reviews')->insert($earlier);

$rowIds = DB::table('edu_item_explanations')->orderBy('id')->pluck('id')->all();
$ours = [ExplanationsBundleXe20::REASON, ExplanationsBundleXe20De::REASON];
$earlierReviews = fn () => hash('sha256', json_encode(DB::table('edu_content_reviews')->whereNotIn('reason', $ours)->orderBy('id')->get()->all()));
$earlierBefore = $earlierReviews();
$fingerprint = fn () => [
    'items' => hash('sha256', json_encode(DB::table('edu_items')->orderBy('id')->get(['id', 'content_hash', 'payload', 'status', 'topic_id'])->all())),
    'topics' => hash('sha256', json_encode(DB::table('edu_topics')->orderBy('id')->get()->all())),
    'specs' => hash('sha256', json_encode(DB::table('edu_topic_specs')->orderBy('id')->get()->all())),
];
$before = $fingerprint();
$revision = ExplanationsBundleXe20::load();
$german = ExplanationsBundleXe20De::load();
$report = ['php' => PHP_VERSION, 'export_sha256' => hash_file('sha256', $root.'/tmp/xe20/export.json'),
    'bundles' => ['xe20' => $revision['sha256'], 'xe20de' => $german['sha256']], 'scope' => ['items' => count($items),
    'topics' => count($export['topics']), 'explanation_rows_before' => DB::table('edu_item_explanations')->count(), 'earlier_reviews' => count($earlier)]];

try {
    app(ApplyExplanationsEs::class)->run(false, null, $german);
    $report['german_before_revision'] = 'NOT REFUSED';
} catch (RuntimeException $e) {
    $report['german_before_revision'] = $e->getMessage();
}

$step = function (object $service, array $bundle): array {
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
$report['xe20'] = $step(app(ApplyExplanationsRevision::class), $revision);
$report['xe20de'] = $step(app(ApplyExplanationsEs::class), $german);

$report['rows_after'] = DB::table('edu_item_explanations')->selectRaw('language, provenance, status, count(*) as n')->groupBy('language', 'provenance', 'status')
    ->orderBy('language')->orderBy('provenance')->get()->map(fn ($r) => (array) $r)->all();
$report['reviews_after'] = DB::table('edu_content_reviews')->whereIn('reason', $ours)->selectRaw('reason, status, count(*) as n')->groupBy('reason', 'status')
    ->get()->map(fn ($r) => (array) $r)->all();
$report['unchanged'] = $before === $fingerprint() ? 'items, topics and specifications unchanged' : 'CHANGED';
$report['replaced_rows_keep_ids'] = array_values(array_diff($rowIds, DB::table('edu_item_explanations')->pluck('id')->all())) === [] ? 'yes' : 'NO';
$report['earlier_reviews_untouched'] = $earlierBefore === $earlierReviews() ? 'yes' : 'NO';
// The Grammar Practice rule: a current reviewed explanation in each language, exactly the bundle's text.
$texts = collect($revision['items'])->keyBy('item_id');
$de = collect($german['items'])->keyBy('item_id');
$served = 0;
foreach (Item::with('topic')->whereIn('id', $texts->keys())->get() as $item) {
    foreach (ExplanationsBundleXe20::LANGUAGES as $lang) {
        $served += (int) (app(ItemExplanations::class)->current($item, $lang, requireReview: true)?->text === $texts[$item->id][$lang]);
    }
}
$report['current_with_review_serves_repaired'] = "{$served} of ".(6 * $texts->count());
$servedDe = 0;
foreach (Item::with('topic')->whereIn('id', $de->keys())->get() as $item) {
    $servedDe += (int) (app(ItemExplanations::class)->current($item, 'de', requireReview: true)?->text === $de[$item->id]['de']);
}
$report['current_with_review_serves_de'] = "{$servedDe} of ".$de->count();

$v = PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION;
@mkdir($root.'/docs/phase-4/xe20', 0755, true);
file_put_contents($root."/docs/phase-4/xe20/apply-rehearsal-php{$v}.json", json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)."\n");
@unlink($scratch);
echo json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), "\n";
