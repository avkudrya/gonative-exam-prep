<?php
/*
 * XE-6.0 (docs/phase-4/P4.15-xe6-explanations.md) — reused for XE-8.0 (P4.17; part A = our texts hidden because the item moved to a new topic): export the XE-6 items from production, read only (SELECT in a READ ONLY
 * transaction through mysql_production). Scope: every item scan-missing.php found without a current explanation in en / ru / uk,
 * minus the items an earlier wave rejected that WG has not changed since (tmp/xe8/open-rejects.json; they stay with WG).
 *   part A — the item has our texts, hidden by a new spec version (XE-4 protocol: Opus keep / fix / reject);
 *   part B — the item has no explanation row (XE-2 protocol: Haiku, then Opus).
 * Each item is checked against the scan (same content_hash and spec version), so the export describes the state the scan saw.
 * Same item shape as XE-2 / XE-4 (tmp/xe8/items.json, topics.json) plus `part`, `gp` (Grammar Practice shape) and every explanation
 * row with its review reasons.
 *
 * Run from the MultiAdmin root: php <repo>/scripts/xe8/export-items.php <repo>
 * Bank content only: no learner data is read.
 */
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$repo = rtrim($argv[1] ?? '', '/') ?: exit("usage: export-items.php <repo>\n");
$out = "$repo/tmp/xe8";
$db = Illuminate\Support\Facades\DB::connection('mysql_production');
$db->statement('SET SESSION TRANSACTION READ ONLY');
$db->beginTransaction();

$scan = json_decode(file_get_contents("$out/scan.json"), true, 512, JSON_THROW_ON_ERROR);
$rejects = array_flip(json_decode(file_get_contents("$out/open-rejects.json"), true, 512, JSON_THROW_ON_ERROR));
$gpTypes = ['multiple_choice', 'gap_choice', 'gap_fill', 'ordering'];
$scope = [];
foreach ($scan['items'] as $i) {
    if (isset($rejects[$i['id']]) || ! in_array(true, array_map(fn ($s) => $s !== 'current', $i['locales']), true)) {
        continue;
    }
    $states = array_unique(array_values($i['locales']));
    $part = $states === ['none'] ? 'B' : ($states === ['stale'] && $i['cause'] === 'topic_changed' ? 'A' : null);
    $part ?? exit("unexpected state for {$i['id']}: ".json_encode($i['locales'])."\n");
    $gp = in_array($i['type'], $gpTypes, true) && $i['schema_version'] === 1 && $i['leaf'] && $i['topic_servable'];
    $scope[$i['id']] = ['part' => $part, 'gp' => $gp, 'content_hash' => $i['content_hash'], 'spec_version' => $i['spec_version']];
}
$ids = array_keys($scope);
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
        if ($scope[$r->id]['content_hash'] !== $r->content_hash) {
            $problems[] = "content_hash changed since the scan: {$r->id}";
        }
        $topicIds[] = (int) $r->topic_id;
        $items[$r->id] = ['id' => (int) $r->id, 'uuid' => $r->uuid, 'type' => $r->type, 'cefr' => $r->cefr, 'topic_id' => (int) $r->topic_id,
            'topic' => $topics[$r->topic_id]->slug ?? null, 'payload' => json_decode($r->payload, true), 'content_hash' => $r->content_hash,
            'provenance' => $r->provenance, 'source_ref' => $r->source_ref, 'status' => $r->status, 'generator_model' => $r->generator_model,
            'prompt_version' => $r->prompt_version, 'updated_at' => (string) $r->updated_at, 'skills' => [],
            'part' => $scope[$r->id]['part'], 'gp' => $scope[$r->id]['gp'], 'explanations' => []];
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
foreach ($items as $i) {
    $v = $usedTopics->firstWhere('slug', $i['topic'])['spec']['version'] ?? null;
    if ($v !== $scope[$i['id']]['spec_version']) {
        $problems[] = "spec version changed since the scan: {$i['id']} {$i['topic']}";
    }
}
$db->rollBack();

file_put_contents("$out/items.json", json_encode(['format' => 'xe8-items/1', 'exported_at' => now()->toIso8601String(), 'scanned_at' => $scan['summary']['scanned_at'],
    'items' => array_values($items)], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
file_put_contents("$out/topics.json", json_encode(['format' => 'xe8-topics/1', 'topics' => $usedTopics], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
echo json_encode(['items' => count($items), 'by_part' => collect($items)->countBy('part')->all(), 'gp' => collect($items)->where('gp', true)->countBy('part')->all(),
    'topics' => count($usedTopics), 'problems' => array_slice($problems, 0, 20), 'problem_count' => count($problems)])."\n";
