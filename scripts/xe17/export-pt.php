<?php
/*
 * XE-17 (docs/phase-4/P4.26-xe17-explanations-pt.md): Brazilian Portuguese explanations for every shared grammar item of the bank
 * (Grammar Practice and Worksheets). Read only: SELECT on the default connection inside a REPEATABLE READ, READ ONLY
 * transaction that is rolled back; bank content only, no learner data.
 *
 * "Current" is decided by the serving code itself: ItemExplanations::currentReviewedForSharedItems (the rule GP and
 * Worksheets use), per locale. Output on stdout, one JSON document:
 *   summary — counts only;
 *   items   — every item with a current English explanation: payload, the en text and its row, the hashes a pt row will be
 *             pinned to (content_hash, spec_version, en sha256, Mnemonic ru original sha256), the current ru text, locale states.
 * Run from a lean checkout of the serving commit (scripts/xe17/ops.sh php <name> < export-pt.php; scripts/xe15/export-pl.php with pt).
 */
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Enums\Edu\ContentStatus;
use App\Models\Multi\Edu\Item;
use App\Services\Edu\Semantics\ItemExplanations;
use Illuminate\Support\Facades\DB;

const LOCALES = ['en', 'ru', 'uk', 'es', 'pl', 'pt'];
const GP_TYPES = ['multiple_choice', 'gap_choice', 'gap_fill', 'ordering'];
const GP_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

$db = DB::connection();
$db->statement('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
$db->beginTransaction();
$servable = array_map(fn ($s) => $s->value, ContentStatus::servable());
$explanations = app(ItemExplanations::class);

$topics = collect($db->table('edu_topics')->where('learning_language', 'en')->get(['id', 'slug', 'category', 'status']))->keyBy('id');
$specVersions = $db->table('edu_topic_specs')->whereIn('status', $servable)->groupBy('topic_id')
    ->selectRaw('topic_id, MAX(version) as version')->pluck('version', 'topic_id')->map(fn ($v) => (int) $v)->all();
$grammar = $topics->where('category', 'grammar')->keys()->map(fn ($v) => (int) $v)->all();

$scan = [];
$items = [];
Item::query()->where('learning_language', 'en')->whereIn('status', $servable)->whereNull('retired_at')
    ->where('visibility', 'shared')->where('publication_allowed', 1)->whereNull('owner_user_id')->whereIn('topic_id', $grammar)
    ->orderBy('id')->chunk(500, function ($chunk) use ($db, &$scan, &$items, $topics, $specVersions, $servable, $explanations) {
        $current = [];
        foreach (LOCALES as $l) {
            $current[$l] = $explanations->currentReviewedForSharedItems($chunk, $l);
        }
        $ids = $chunk->modelKeys();
        $rows = $db->table('edu_item_explanations')->whereIn('item_id', $ids)->get(['item_id', 'language', 'text', 'provenance'])->groupBy('item_id');
        foreach ($chunk as $i) {
            $t = $topics[$i->topic_id];
            $mine = $rows->get($i->id, collect());
            $loc = [];
            foreach (LOCALES as $l) {
                $n = $mine->where('language', $l)->count();
                $loc[$l] = isset($current[$l][$i->id]) ? 'current' : ($n === 0 ? 'none' : ($n > 1 ? 'several_rows' : 'not_current'));
            }
            $original = $mine->first(fn ($x) => $x->language === 'ru' && $x->provenance === 'imported:mnemonic');
            $gp = in_array($i->type, GP_TYPES, true) && (int) $i->schema_version === 1 && in_array($t->status, $servable, true)
                && in_array($i->cefr, GP_LEVELS, true);
            $scan[] = ['id' => (int) $i->id, 'type' => $i->type, 'cefr' => $i->cefr, 'gp' => $gp, 'locales' => $loc];
            if (isset($current['en'][$i->id])) {
                $en = $current['en'][$i->id];
                $items[] = ['id' => (int) $i->id, 'type' => $i->type, 'cefr' => $i->cefr, 'topic' => $t->slug, 'gp' => $gp,
                    'content_hash' => $i->content_hash, 'spec_version' => $specVersions[$i->topic_id] ?? null, 'payload' => $i->payload,
                    'en' => ['row_id' => (int) $en->id, 'text' => $en->text, 'sha256' => hash('sha256', $en->text)],
                    'ru' => isset($current['ru'][$i->id]) ? $current['ru'][$i->id]->text : null,
                    'russian_original_sha256' => $original ? hash('sha256', $original->text) : null,
                    'locales' => $loc];
            }
        }
    });
$db->rollBack();

$count = fn (array $list, callable $key) => collect($list)->countBy($key)->sortKeys()->all();
$need = array_filter($items, fn ($i) => $i['locales']['pt'] !== 'current');
$summary = [
    'scanned_at' => now()->toIso8601String(),
    'grammar_items' => count($scan),
    'locale_states' => collect(LOCALES)->mapWithKeys(fn ($l) => [$l => $count($scan, fn ($i) => $i['locales'][$l])])->all(),
    'with_current_en' => count($items),
    'gp_with_current_en' => count(array_filter($items, fn ($i) => $i['gp'])),
    'pt_needed' => count($need),
    'pt_needed_by_type' => $count($need, fn ($i) => $i['type']),
    'pt_needed_by_cefr' => $count($need, fn ($i) => $i['cefr'] ?? 'none'),
    'pt_needed_topics' => count(array_unique(array_column($need, 'topic'))),
    'pt_needed_en_characters' => array_sum(array_map(fn ($i) => mb_strlen($i['en']['text']), $need)),
];
echo json_encode(['format' => 'xe17-export/1', 'source' => 'production', 'summary' => $summary, 'items' => $items],
    JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n";
