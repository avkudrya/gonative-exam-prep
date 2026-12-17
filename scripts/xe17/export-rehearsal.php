<?php
/*
 * XE-17 (docs/phase-4/P4.26-xe17-explanations-pt.md): what the pt write (exam:apply-explanations --bundle=xe17, ApplyExplanationsEs)
 * reads in production, for the SQLite rehearsal (rehearse-apply.php) and as a fresh check of the bundle against production. XE-13's
 * export-rehearsal.php, run in the lean checkout of the serving commit (ops.sh php) on the default connection. Read only: SELECT inside a
 * REPEATABLE READ, READ ONLY transaction that is rolled back; bank content only, no learner data.
 *
 * The bundle's entries (no texts: item_id, content_hash, topic, spec_version, en_sha256) are inlined by make-rehearsal-export.py, which
 * writes tmp/xe17/export-rehearsal.gen.php from this template. For every entry: the item row, its topic with the latest servable
 * specification, all its explanation rows. Problems (listed, never fixed): an item changed or no longer servable, a new spec version, an
 * English text other than the pinned one, any Portuguese row.
 *
 * ssh gonative 'bash /tmp/ops-xe17.sh php rehearsal.json' < tmp/xe17/export-rehearsal.gen.php > tmp/xe17/rehearsal.json
 */
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$bundleSha = '__BUNDLE_SHA__';
$entries = collect(json_decode(<<<'XE17ENTRIES'
__ENTRIES__
XE17ENTRIES, true, 512, JSON_THROW_ON_ERROR))->keyBy('item_id');
$db = Illuminate\Support\Facades\DB::connection();
$db->statement('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
$db->beginTransaction();
$servable = array_map(fn ($s) => $s->value, App\Enums\Edu\ContentStatus::servable());
$topics = collect($db->table('edu_topics')->where('learning_language', 'en')->get(['id', 'slug', 'category', 'parent_id', 'cefr_min', 'cefr_max', 'status', 'meta']))->keyBy('id');

$items = [];
$rows = [];
$problems = [];
$topicIds = [];
foreach ($entries->keys()->chunk(1000) as $chunk) {
    foreach ($db->table('edu_items')->whereIn('id', $chunk->all())->orderBy('id')->get(['id', 'uuid', 'type', 'topic_id', 'cefr', 'payload', 'content_hash', 'provenance',
        'source_ref', 'status', 'generator_model', 'prompt_version', 'retired_at', 'visibility', 'publication_allowed', 'learning_language', 'schema_version']) as $r) {
        $e = $entries[$r->id];
        if (! in_array($r->status, $servable, true) || $r->retired_at !== null || $r->visibility !== 'shared' || ! $r->publication_allowed) {
            $problems[] = "not servable: {$r->id}";
        }
        if ($r->content_hash !== $e['content_hash']) {
            $problems[] = "content_hash changed: {$r->id}";
        }
        if (($topics[$r->topic_id]->slug ?? null) !== $e['topic']) {
            $problems[] = "topic changed: {$r->id}";
        }
        $topicIds[(int) $r->topic_id] = true;
        $items[] = ['id' => (int) $r->id, 'uuid' => $r->uuid, 'type' => $r->type, 'topic_id' => (int) $r->topic_id, 'cefr' => $r->cefr, 'payload' => $r->payload,
            'content_hash' => $r->content_hash, 'provenance' => $r->provenance, 'source_ref' => $r->source_ref, 'status' => $r->status,
            'generator_model' => $r->generator_model, 'prompt_version' => $r->prompt_version, 'schema_version' => (int) $r->schema_version];
    }
    $have = [];
    foreach ($db->table('edu_item_explanations')->whereIn('item_id', $chunk->all())->orderBy('id')->get(['id', 'item_id', 'language', 'text', 'provenance', 'status']) as $x) {
        $have[$x->item_id][$x->language] = true;
        if ($x->language === 'pt') {
            $problems[] = "pt row exists: {$x->item_id}";
        }
        if ($x->language === 'en' && (hash('sha256', $x->text) !== $entries[$x->item_id]['en_sha256'] || ! in_array($x->status, $servable, true))) {
            $problems[] = "en changed: {$x->item_id}";
        }
        $rows[] = ['id' => (int) $x->id, 'item_id' => (int) $x->item_id, 'language' => $x->language, 'text' => $x->text, 'provenance' => $x->provenance, 'status' => $x->status];
    }
    foreach ($chunk as $id) {
        isset($have[$id]['en']) || $problems[] = "no en row: $id";
    }
}
count($items) === $entries->count() || $problems[] = 'items missing: '.($entries->count() - count($items));
$used = [];
foreach (array_keys($topicIds) as $tid) {
    $t = $topics[$tid];
    $spec = $db->table('edu_topic_specs')->where('topic_id', $tid)->whereIn('status', $servable)->orderByDesc('version')->first(['version', 'spec', 'status', 'provenance']);
    $used[] = ['id' => (int) $t->id, 'slug' => $t->slug, 'category' => $t->category, 'cefr' => [$t->cefr_min, $t->cefr_max], 'status' => $t->status, 'meta' => $t->meta,
        'spec' => $spec ? ['version' => (int) $spec->version, 'spec' => $spec->spec, 'status' => $spec->status, 'provenance' => $spec->provenance] : null];
}
$bySlug = collect($used)->keyBy('slug');
foreach ($entries as $id => $e) {
    if (($bySlug[$e['topic']]['spec']['version'] ?? null) !== $e['spec_version']) {
        $problems[] = "spec version changed: $id {$e['topic']}";
    }
}
$reviews = $db->table('edu_content_reviews')->where('reason', 'explanations_xe17_pt')->count();
$reviews === 0 || $problems[] = "xe17 reviews exist: $reviews";
$db->rollBack();
echo json_encode(['format' => 'xe17-rehearsal/1', 'source' => 'production', 'exported_at' => now()->toIso8601String(), 'bundle_sha256' => $bundleSha,
    'summary' => ['items' => count($items), 'topics' => count($used), 'rows' => collect($rows)->countBy('language')->all(), 'problem_count' => count($problems),
        'problems' => array_slice($problems, 0, 50)],
    'topics' => $used, 'items' => $items, 'rows' => $rows], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n";
