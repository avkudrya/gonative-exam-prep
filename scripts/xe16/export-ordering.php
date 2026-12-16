<?php
/*
 * XE-16 (docs/phase-4/P4.25-xe16-ordering-explanations.md): the shared grammar items that have no explanation row in any language
 * (XE-15 found 400 ordering items, 60655–61054), with where they came from. Read only: SELECT on the default connection inside a
 * REPEATABLE READ, READ ONLY transaction that is rolled back; bank content only. From generation runs only counts, purpose, strategy,
 * status, cost and times: no requester, no request body.
 *
 * Output on stdout, one JSON document: origin (per item field counts, runs), items (payload, hashes, topic, spec version, parent item
 * and its English explanation if any), topics (latest servable specification in the ReferenceBuilder::spec() view, as XE-5).
 * Run from a lean checkout of the serving commit (scripts/xe16/ops.sh php <name> < export-ordering.php).
 */
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use Illuminate\Support\Facades\DB;

$db = DB::connection();
$db->statement('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
$db->beginTransaction();
$servable = array_map(fn ($s) => $s->value, App\Enums\Edu\ContentStatus::servable());
$topics = collect($db->table('edu_topics')->where('learning_language', 'en')->get(['id', 'slug', 'category', 'parent_id', 'cefr_min', 'cefr_max', 'status', 'meta']))->keyBy('id');
$grammar = $topics->where('category', 'grammar')->keys()->all();

$rows = $db->table('edu_items as i')->leftJoin('edu_item_explanations as e', 'e.item_id', '=', 'i.id')->whereNull('e.id')
    ->where('i.learning_language', 'en')->whereIn('i.status', $servable)->whereNull('i.retired_at')->where('i.visibility', 'shared')
    ->where('i.publication_allowed', 1)->whereNull('i.owner_user_id')->whereIn('i.topic_id', $grammar)->orderBy('i.id')
    ->get(['i.id', 'i.uuid', 'i.type', 'i.topic_id', 'i.cefr', 'i.difficulty', 'i.payload', 'i.schema_version', 'i.content_hash', 'i.provenance',
        'i.source_ref', 'i.status', 'i.parent_item_id', 'i.created_by_run_id', 'i.generator_provider', 'i.generator_model', 'i.prompt_version',
        'i.created_at', 'i.updated_at']);
$ids = $rows->pluck('id')->all();

$count = fn (string $field) => $rows->countBy(fn ($r) => (string) ($r->{$field} ?? 'null'))->sortKeys()->all();
$runIds = $rows->pluck('created_by_run_id')->filter()->unique()->values()->all();
$runs = $runIds === [] ? [] : $db->table('edu_generation_runs')->whereIn('id', $runIds)->orderBy('id')
    ->get(['id', 'purpose', 'subject_type', 'strategy', 'status', 'budget_usd', 'cost_usd', 'started_at', 'finished_at', 'created_at'])
    ->map(fn ($r) => (array) $r + ['items' => $rows->where('created_by_run_id', $r->id)->count()])->all();
$steps = $runIds === [] ? [] : $db->table('edu_generation_steps')->whereIn('run_id', $runIds)->selectRaw('step, status, count(*) as n')
    ->groupBy('step', 'status')->get()->map(fn ($r) => (array) $r)->all();

// The same kind of items generated meanwhile that do have explanations: did the generator write them elsewhere?
$sameSource = $db->table('edu_items')->where('learning_language', 'en')->whereIn('source_ref', $rows->pluck('source_ref')->filter()->unique()->values()->all())
    ->whereNotIn('id', $ids)->count();
$recent = $db->table('edu_items as i')->where('i.learning_language', 'en')->where('i.created_at', '>=', '2026-12-14 00:00:00')->whereNull('i.owner_user_id')
    ->selectRaw("i.type, i.provenance, i.status, i.prompt_version, exists(select 1 from edu_item_explanations e where e.item_id = i.id) as explained, count(*) as n")
    ->groupBy('i.type', 'i.provenance', 'i.status', 'i.prompt_version', 'explained')->get()->map(fn ($r) => (array) $r)->all();

$parents = $rows->pluck('parent_item_id')->filter()->unique()->values()->all();
$parentRows = $parents === [] ? collect() : $db->table('edu_items')->whereIn('id', $parents)->get(['id', 'type', 'payload', 'content_hash', 'status'])->keyBy('id');
$parentEn = $parents === [] ? collect() : $db->table('edu_item_explanations')->whereIn('item_id', $parents)->where('language', 'en')->pluck('text', 'item_id');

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
$used = $rows->pluck('topic_id')->unique()->values()->all();
$topicOut = $topics->only($used)->map(fn ($t) => ['id' => (int) $t->id, 'slug' => $t->slug, 'parent' => $t->parent_id ? ($topics[$t->parent_id]->slug ?? null) : null,
    'cefr' => [$t->cefr_min, $t->cefr_max], 'status' => $t->status, 'spec' => $spec((int) $t->id)])->values()->all();
$specVersion = collect($topicOut)->mapWithKeys(fn ($t) => [$t['id'] => $t['spec']['version'] ?? null]);

$items = $rows->map(fn ($r) => ['id' => (int) $r->id, 'uuid' => $r->uuid, 'type' => $r->type, 'cefr' => $r->cefr, 'difficulty' => $r->difficulty,
    'topic' => $topics[$r->topic_id]->slug, 'topic_id' => (int) $r->topic_id, 'spec_version' => $specVersion[$r->topic_id],
    'payload' => json_decode($r->payload, true), 'schema_version' => (int) $r->schema_version, 'content_hash' => $r->content_hash,
    'provenance' => $r->provenance, 'source_ref' => $r->source_ref, 'status' => $r->status, 'created_by_run_id' => $r->created_by_run_id,
    'generator_model' => $r->generator_model, 'prompt_version' => $r->prompt_version, 'created_at' => (string) $r->created_at,
    'parent' => $r->parent_item_id ? ['id' => (int) $r->parent_item_id, 'type' => $parentRows[$r->parent_item_id]->type ?? null,
        'payload' => isset($parentRows[$r->parent_item_id]) ? json_decode($parentRows[$r->parent_item_id]->payload, true) : null,
        'en' => $parentEn[$r->parent_item_id] ?? null] : null])->values()->all();
$db->rollBack();

echo json_encode(['format' => 'xe16-export/1', 'source' => 'production', 'exported_at' => now()->toIso8601String(), 'servable' => $servable,
    'summary' => ['items' => count($items), 'id_min' => $rows->min('id'), 'id_max' => $rows->max('id'), 'type' => $count('type'), 'cefr' => $count('cefr'),
        'topics' => count($topicOut), 'schema_version' => $count('schema_version')],
    'origin' => ['provenance' => $count('provenance'), 'status' => $count('status'), 'source_ref' => $count('source_ref'), 'generator_provider' => $count('generator_provider'),
        'generator_model' => $count('generator_model'), 'prompt_version' => $count('prompt_version'), 'created_by_run_id' => $count('created_by_run_id'),
        'with_parent' => $rows->whereNotNull('parent_item_id')->count(), 'created_hour' => $rows->countBy(fn ($r) => substr((string) $r->created_at, 0, 13))->sortKeys()->all(),
        'same_source_ref_elsewhere' => $sameSource, 'runs' => $runs, 'run_steps' => $steps, 'recent_shared_en_items' => $recent],
    'items' => $items, 'topics' => $topicOut], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n";
