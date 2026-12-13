<?php
/*
 * XE-12.0 (docs/phase-4/P4.21-xe12-explanations-repair.md): XE-10's export (scripts/xe10/export-items.php), read only (SELECT in a
 * READ ONLY transaction through mysql_production). Scope: the five items XE-11's Opus check found with a wrong English explanation
 * (docs/phase-4/xe11/merge-summary.json en_wrong): 25337, 25632, 25961, 46116, 46732. Exports the items, every explanation row they
 * have (any language, with provenance, status and review reasons) and their topics with the current specification.
 *
 * Run from the MultiAdmin root: php <repo>/scripts/xe12/export-items.php <repo>
 * Bank content only: no learner data is read.
 */
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$repo = rtrim($argv[1] ?? '', '/') ?: exit("usage: export-items.php <repo>\n");
$out = "$repo/tmp/xe12";
$db = Illuminate\Support\Facades\DB::connection('mysql_production');
$db->statement('SET SESSION TRANSACTION READ ONLY');
$db->beginTransaction();

$ids = [25337, 25632, 25961, 46116, 46732];
$gpTypes = ['multiple_choice', 'gap_choice', 'gap_fill', 'ordering'];
$servable = array_map(fn ($s) => $s->value, App\Enums\Edu\ContentStatus::servable());
$topics = collect($db->table('edu_topics')->where('learning_language', 'en')->get(['id', 'slug', 'category', 'parent_id', 'cefr_min', 'cefr_max', 'status', 'meta']))->keyBy('id');

$items = [];
$topicIds = [];
$problems = [];
foreach (array_chunk($ids, 1000) as $chunk) {
    $rows = $db->table('edu_items')->whereIn('id', $chunk)->orderBy('id')
        ->get(['id', 'uuid', 'type', 'topic_id', 'cefr', 'payload', 'content_hash', 'provenance', 'source_ref', 'status', 'generator_model',
            'prompt_version', 'updated_at', 'retired_at', 'visibility', 'publication_allowed', 'learning_language']);
    foreach ($rows as $r) {
        if (! in_array($r->status, $servable, true) || $r->retired_at !== null || $r->visibility !== 'shared' || ! $r->publication_allowed) {
            $problems[] = "not servable: {$r->id}";
        }
        $topicIds[] = (int) $r->topic_id;
        $items[$r->id] = ['id' => (int) $r->id, 'uuid' => $r->uuid, 'type' => $r->type, 'cefr' => $r->cefr, 'topic_id' => (int) $r->topic_id,
            'topic' => $topics[$r->topic_id]->slug ?? null, 'payload' => json_decode($r->payload, true), 'content_hash' => $r->content_hash,
            'provenance' => $r->provenance, 'source_ref' => $r->source_ref, 'status' => $r->status, 'generator_model' => $r->generator_model,
            'prompt_version' => $r->prompt_version, 'updated_at' => (string) $r->updated_at, 'skills' => [],
            'gp' => in_array($r->type, $gpTypes, true), 'explanations' => []];
    }
    foreach ($db->table('edu_item_topics')->whereIn('item_id', $chunk)->get(['item_id', 'topic_id', 'is_primary']) as $t) {
        $items[$t->item_id]['item_topics'][] = ['topic' => $topics[$t->topic_id]->slug ?? null, 'primary' => (bool) $t->is_primary];
        $topicIds[] = (int) $t->topic_id;
    }
    $rows = $db->table('edu_item_explanations')->whereIn('item_id', $chunk)->orderBy('id')->get(['id', 'item_id', 'language', 'text', 'provenance', 'status']);
    $reasons = $db->table('edu_content_reviews')->where('entity_type', 'explanation')->whereIn('entity_id', $rows->pluck('id')->all())->orderBy('id')
        ->get(['entity_id', 'reason'])->groupBy('entity_id');
    foreach ($rows as $x) {
        $items[$x->item_id]['explanations'][$x->language] = ['row_id' => (int) $x->id, 'text' => $x->text, 'provenance' => $x->provenance,
            'status' => $x->status, 'reviews' => $reasons->get($x->id, collect())->pluck('reason')->all()];
    }
}
foreach (array_diff($ids, array_keys($items)) as $missing) {
    $problems[] = "missing: $missing";
}
// ReferenceBuilder::spec() view: the latest servable version without review-only sections and grounding fields.
$spec = function (int $topicId) use ($db, $servable): ?array {
    $row = $db->table('edu_topic_specs')->where('topic_id', $topicId)->whereIn('status', $servable)->orderByDesc('version')->first(['version', 'spec']);
    if (! $row) {
        return null;
    }
    $data = array_diff_key(json_decode($row->spec, true), array_flip(['format', 'coverage_notes', 'terminology']));
    foreach ($data as $section => $entries) {
        if (is_array($entries) && array_is_list($entries)) {
            $data[$section] = array_map(fn ($e) => is_array($e) ? array_diff_key($e, array_flip(['source_quote', 'added'])) : $e, $entries);
        }
    }

    return ['version' => (int) $row->version, 'spec' => $data];
};
$usedTopics = $topics->only(array_values(array_unique($topicIds)))->map(fn ($t) => ['id' => (int) $t->id, 'slug' => $t->slug, 'category' => $t->category,
    'parent' => $t->parent_id ? ($topics[$t->parent_id]->slug ?? null) : null, 'cefr' => [$t->cefr_min, $t->cefr_max], 'status' => $t->status,
    'meta' => json_decode((string) $t->meta, true), 'spec' => $spec((int) $t->id)])->values();
$db->rollBack();

file_put_contents("$out/items.json", json_encode(['format' => 'xe12-items/1', 'source' => 'production', 'exported_at' => now()->toIso8601String(),
    'items' => array_values($items)], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
file_put_contents("$out/topics.json", json_encode(['format' => 'xe12-topics/1', 'source' => 'production', 'topics' => $usedTopics], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
echo json_encode(['items' => count($items), 'languages' => collect($items)->map(fn ($i) => implode(',', array_keys($i['explanations'])))->all(),
    'topics' => count($usedTopics), 'problems' => array_slice($problems, 0, 20), 'problem_count' => count($problems)])."\n";
