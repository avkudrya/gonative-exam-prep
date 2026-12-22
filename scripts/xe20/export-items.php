<?php
/*
 * XE-20 (docs/phase-4/P4.29-xe20-explanations-repair-de.md): the 15 items XE-19 left without a German explanation
 * (docs/phase-4/xe19/merge-summary.json): en_wrong 7201, 30183 and the 13 items Opus did not check. Read only: SELECT on the
 * default connection inside a REPEATABLE READ, READ ONLY transaction that is rolled back; bank content only, no learner data.
 *
 * Output on stdout, one JSON document: per item the payload, the hashes a new row will be pinned to (content_hash, spec_version,
 * Mnemonic ru original sha256), every explanation row (any language: text, sha256, provenance, status, review reasons), which
 * row is current per locale by the serving code (ItemExplanations::currentReviewedForSharedItems, the rule GP and Worksheets
 * use), the item's topics, the topic rows and the topic specification as ReferenceBuilder::spec() shows it (XE-14's view), and the item
 * fields the SQLite rehearsal inserts (uuid, topic_id, provenance, source_ref, generator_model, prompt_version).
 * Run from a lean checkout of the serving commit: ssh gonative 'bash /home/gonativealex/deploy-ops/xe20-ops.sh php export.json' < scripts/xe20/export-items.php
 */
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Enums\Edu\ContentStatus;
use App\Models\Multi\Edu\Item;
use App\Services\Edu\Semantics\ItemExplanations;
use Illuminate\Support\Facades\DB;

const IDS = [6964, 7201, 7545, 21939, 27001, 27005, 28802, 30183, 41010, 43594, 45602, 48107, 48399, 48408, 49803];
const LOCALES = ['en', 'ru', 'uk', 'es', 'pl', 'pt', 'de'];

$db = DB::connection();
$db->statement('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
$db->beginTransaction();
$servable = array_map(fn ($s) => $s->value, ContentStatus::servable());
$topics = collect($db->table('edu_topics')->where('learning_language', 'en')->get(['id', 'slug', 'category', 'parent_id', 'cefr_min', 'cefr_max', 'status', 'meta']))->keyBy('id');
$specVersions = $db->table('edu_topic_specs')->whereIn('status', $servable)->groupBy('topic_id')
    ->selectRaw('topic_id, MAX(version) as version')->pluck('version', 'topic_id')->map(fn ($v) => (int) $v)->all();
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

$chunk = Item::query()->whereIn('id', IDS)->orderBy('id')->get();
$current = [];
foreach (LOCALES as $l) {
    $current[$l] = app(ItemExplanations::class)->currentReviewedForSharedItems($chunk, $l);
}
$rows = $db->table('edu_item_explanations')->whereIn('item_id', IDS)->orderBy('id')
    ->get(['id', 'item_id', 'language', 'text', 'provenance', 'status', 'created_by_run_id']);
$reasons = $db->table('edu_content_reviews')->where('entity_type', 'explanation')->whereIn('entity_id', $rows->pluck('id')->all())
    ->orderBy('id')->get(['entity_id', 'reason'])->groupBy('entity_id');
$itemTopics = $db->table('edu_item_topics')->whereIn('item_id', IDS)->get(['item_id', 'topic_id', 'is_primary'])->groupBy('item_id');

$items = [];
$problems = [];
$usedTopics = [];
foreach ($chunk as $i) {
    $t = $topics[$i->topic_id] ?? null;
    $state = ['status' => $i->status?->value, 'visibility' => $i->visibility?->value, 'publication_allowed' => $i->publication_allowed,
        'retired_at' => $i->retired_at?->toIso8601String(), 'owner_user_id' => $i->owner_user_id, 'learning_language' => $i->learning_language];
    if (! in_array($state['status'], $servable, true) || $state['retired_at'] !== null || $state['visibility'] !== 'shared'
        || ! $state['publication_allowed'] || $state['owner_user_id'] !== null || $state['learning_language'] !== 'en') {
        $problems[] = "not a shared servable item: {$i->id}";
    }
    $mine = $rows->where('item_id', $i->id);
    $original = $mine->first(fn ($x) => $x->language === 'ru' && $x->provenance === 'imported:mnemonic');
    $usedTopics[] = (int) $i->topic_id;
    $items[] = [
        'id' => (int) $i->id, 'type' => $i->type, 'cefr' => $i->cefr, 'schema_version' => (int) $i->schema_version, 'state' => $state,
        'topic' => $t->slug ?? null, 'topic_id' => (int) $i->topic_id, 'topic_status' => $t->status ?? null,
        'uuid' => $i->uuid, 'provenance' => $i->provenance?->value, 'source_ref' => $i->source_ref, 'generator_model' => $i->generator_model,
        'prompt_version' => $i->prompt_version,
        'content_hash' => $i->content_hash, 'spec_version' => $specVersions[$i->topic_id] ?? null, 'payload' => $i->payload,
        'russian_original_sha256' => $original ? hash('sha256', $original->text) : null,
        'item_topics' => $itemTopics->get($i->id, collect())->map(fn ($x) => ['topic' => $topics[$x->topic_id]->slug ?? null,
            'primary' => (bool) $x->is_primary])->values()->all(),
        'current' => collect(LOCALES)->mapWithKeys(fn ($l) => [$l => isset($current[$l][$i->id]) ? (int) $current[$l][$i->id]->id : null])->all(),
        'explanations' => $mine->map(fn ($x) => ['row_id' => (int) $x->id, 'language' => $x->language, 'text' => $x->text,
            'sha256' => hash('sha256', $x->text), 'provenance' => $x->provenance, 'status' => $x->status,
            'created_by_run_id' => $x->created_by_run_id, 'reviews' => $reasons->get($x->id, collect())->pluck('reason')->all()])->values()->all(),
    ];
}
foreach (array_diff(IDS, $chunk->modelKeys()) as $missing) {
    $problems[] = "missing: $missing";
}
foreach ($itemTopics->flatten() as $x) {
    $usedTopics[] = (int) $x->topic_id;
}
$topicSpecs = collect(array_unique($usedTopics))->mapWithKeys(fn ($id) => [$topics[$id]->slug => $spec($id)])->all();
// The topic rows themselves, for the SQLite rehearsal (scripts/xe20/rehearse-apply.php).
$topicRows = collect(array_unique($usedTopics))->map(fn ($id) => ['id' => (int) $id, 'slug' => $topics[$id]->slug, 'category' => $topics[$id]->category,
    'parent' => $topics[$id]->parent_id ? ($topics[$topics[$id]->parent_id]->slug ?? null) : null, 'cefr' => [$topics[$id]->cefr_min, $topics[$id]->cefr_max],
    'status' => $topics[$id]->status, 'meta' => json_decode((string) $topics[$id]->meta, true)])->values()->all();
$db->rollBack();

echo json_encode(['format' => 'xe20-export/1', 'source' => 'production', 'exported_at' => now()->toIso8601String(),
    'summary' => ['items' => count($items), 'rows' => $rows->count(),
        'rows_by_language' => $rows->countBy('language')->sortKeys()->all(), 'problems' => $problems],
    'items' => $items, 'topic_specs' => $topicSpecs, 'topics' => $topicRows], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n";
