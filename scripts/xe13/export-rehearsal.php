<?php
/*
 * XE-13 (XE-11 script, docs/phase-4/P4.22-xe13-explanations-es-worksheets.md): what the es write reads in production, for the SQLite rehearsal
 * (rehearse-apply.php) and as a fresh check of the bundle against production. Read only: SELECT through mysql_production in a READ ONLY
 * transaction; bank content only, no learner data.
 *
 * For every bundle item: the item row, its topic with the latest servable specification, its explanation rows. Problems (listed, never
 * fixed): an item changed or no longer servable since the export, a new spec version, an English text other than the pinned one,
 * any Spanish row.
 *
 * Run from the MultiAdmin root: php -d memory_limit=4G <repo>/scripts/xe13/export-rehearsal.php <repo> <bundle.json>
 * Out (tmp, not committed): <repo>/tmp/xe13/rehearsal.json
 */
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$repo = rtrim($argv[1] ?? '', '/') ?: exit("usage: export-rehearsal.php <repo> <bundle.json>\n");
$bundle = json_decode(file_get_contents($argv[2] ?? exit("bundle path required\n")), true, 512, JSON_THROW_ON_ERROR);
$entries = collect($bundle['items'])->keyBy('item_id');
$db = Illuminate\Support\Facades\DB::connection('mysql_production');
$db->statement('SET SESSION TRANSACTION READ ONLY');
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
        if ($x->language === 'es') {
            $problems[] = "es row exists: {$x->item_id}";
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
foreach ($entries as $id => $e) {
    $t = collect($used)->firstWhere('slug', $e['topic']);
    if (($t['spec']['version'] ?? null) !== $e['spec_version']) {
        $problems[] = "spec version changed: $id {$e['topic']}";
    }
}
$db->rollBack();
file_put_contents("$repo/tmp/xe13/rehearsal.json", json_encode(['format' => 'xe13-rehearsal/1', 'source' => 'production', 'exported_at' => now()->toIso8601String(),
    'bundle_sha256' => hash_file('sha256', $argv[2]), 'topics' => $used, 'items' => $items, 'rows' => $rows], JSON_UNESCAPED_UNICODE));
echo json_encode(['items' => count($items), 'topics' => count($used), 'rows' => collect($rows)->countBy('language')->all(),
    'problem_count' => count($problems), 'problems' => array_slice($problems, 0, 20)])."\n";
