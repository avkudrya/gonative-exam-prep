<?php
/*
 * XE-11 (docs/phase-4/P4.20-xe11-explanations-es.md): Spanish explanations for the bank items Grammar Practice serves. Read only:
 * SELECT through mysql_production in a READ ONLY transaction; bank content only, no learner data.
 *
 * "Current" is XE-9's rule (scripts/xe9/scan-missing.php, ItemExplanations::currentReviewedForSharedItems): a servable row in the
 * locale whose latest ownerless review is approved and carries reviewHash(item, row, input), input = the topic's latest servable spec
 * (ReferenceBuilder::spec view) and the imported Mnemonic ru original.
 *
 * Out (tmp, not committed): <out>/scan.json — every servable shared grammar item with its en/ru/uk/es states, no texts;
 * <out>/items.json — the items with a current English explanation: payload, en text and its row, the hashes an es row will be
 * pinned to. Run from the MultiAdmin root: php <repo>/scripts/xe11/export-es.php <repo> [<out dir>]
 */
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Services\Edu\Ai\StepRunner;

$repo = rtrim($argv[1] ?? '', '/') ?: exit("usage: export-es.php <repo> [<out dir>]\n");
$out = rtrim($argv[2] ?? "$repo/tmp/xe11", '/');
is_dir($out) || mkdir($out, 0777, true);
$db = Illuminate\Support\Facades\DB::connection('mysql_production');
$db->statement('SET SESSION TRANSACTION READ ONLY');
$db->beginTransaction();

const LOCALES = ['en', 'ru', 'uk', 'es'];
const GP_TYPES = ['multiple_choice', 'gap_choice', 'gap_fill', 'ordering'];
const GP_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const APPROVED = ['ai_validated', 'ai_cross_reviewed', 'human_reviewed'];
$servable = array_map(fn ($s) => $s->value, App\Enums\Edu\ContentStatus::servable());

$topics = collect($db->table('edu_topics')->where('learning_language', 'en')->get(['id', 'slug', 'category', 'parent_id', 'status']))->keyBy('id');
$specs = [];
foreach ($topics as $t) {
    $row = $db->table('edu_topic_specs')->where('topic_id', $t->id)->whereIn('status', $servable)->orderByDesc('version')->first(['version', 'spec']);
    if ($row) {
        $data = array_diff_key(json_decode($row->spec, true), array_flip(['format', 'coverage_notes', 'terminology']));
        foreach ($data as $section => $entries) {
            if (is_array($entries) && array_is_list($entries)) {
                $data[$section] = array_map(fn ($e) => is_array($e) ? array_diff_key($e, array_flip(['source_quote', 'added'])) : $e, $entries);
            }
        }
        $specs[$t->id] = ['version' => (int) $row->version, 'spec' => $data];
    }
}
$grammar = $topics->where('category', 'grammar')->keys()->map(fn ($v) => (int) $v)->all();

$scan = [];
$items = [];
$db->table('edu_items')->where('learning_language', 'en')->whereIn('status', $servable)->whereNull('retired_at')
    ->where('visibility', 'shared')->where('publication_allowed', 1)->whereNull('owner_user_id')->whereIn('topic_id', $grammar)
    ->orderBy('id')->select(['id', 'type', 'topic_id', 'cefr', 'payload', 'content_hash', 'schema_version'])
    ->chunk(1000, function ($chunk) use ($db, &$scan, &$items, $topics, $specs, $servable) {
        $ids = $chunk->pluck('id')->all();
        $rows = $db->table('edu_item_explanations')->whereIn('item_id', $ids)->get(['id', 'item_id', 'language', 'text', 'provenance', 'status']);
        $reviews = [];
        foreach (array_chunk($rows->pluck('id')->all(), 2000) as $rc) {
            foreach ($db->table('edu_content_reviews')->where('entity_type', 'explanation')->whereNull('owner_user_id')->whereIn('entity_id', $rc)
                ->orderBy('id')->get(['id', 'entity_id', 'content_hash', 'status']) as $r) {
                $reviews[$r->entity_id][] = $r;
            }
        }
        $byItem = $rows->groupBy('item_id');
        foreach ($chunk as $i) {
            $t = $topics[$i->topic_id];
            $payload = json_decode($i->payload, true);
            $mine = $byItem->get($i->id, collect());
            $original = $mine->first(fn ($x) => $x->language === 'ru' && $x->provenance === 'imported:mnemonic');
            $spec = $specs[$i->topic_id] ?? null;
            $loc = [];
            $current = [];
            foreach (LOCALES as $l) {
                $rowsInLocale = $mine->where('language', $l);
                $x = $rowsInLocale->first();
                if (! $x) {
                    $loc[$l] = 'none';
                    continue;
                }
                if ($rowsInLocale->count() > 1) {
                    $loc[$l] = 'several_rows';
                    continue;
                }
                if (! in_array($x->status, $servable, true)) {
                    $loc[$l] = 'row_'.$x->status;
                    continue;
                }
                $rv = $reviews[$x->id] ?? [];
                $input = ['learning_language' => 'en', 'target_language' => $l, 'type' => $i->type, 'payload' => $payload, 'spec' => $spec,
                    'russian_original' => $original?->text];
                $expected = StepRunner::fingerprint([(int) $i->id, $l, $x->text, StepRunner::fingerprint($input)]);
                $latest = end($rv) ?: null;
                $ok = $latest && hash_equals($expected, $latest->content_hash) && in_array($latest->status, APPROVED, true)
                    && trim($x->text) !== '' && mb_strlen($x->text) <= 4000;
                $loc[$l] = $ok ? 'current' : ($rv === [] ? 'unreviewed' : 'stale');
                if ($ok) {
                    $current[$l] = $x;
                }
            }
            $gp = in_array($i->type, GP_TYPES, true) && (int) $i->schema_version === 1 && in_array($t->status, $servable, true)
                && in_array($i->cefr, GP_LEVELS, true);
            $scan[] = ['id' => (int) $i->id, 'type' => $i->type, 'cefr' => $i->cefr, 'topic' => $t->slug, 'gp' => $gp, 'locales' => $loc];
            if (isset($current['en'])) {
                $items[] = ['id' => (int) $i->id, 'type' => $i->type, 'cefr' => $i->cefr, 'topic' => $t->slug, 'gp' => $gp,
                    'content_hash' => $i->content_hash, 'spec_version' => $spec['version'] ?? null, 'payload' => $payload,
                    'en' => ['row_id' => (int) $current['en']->id, 'text' => $current['en']->text, 'sha256' => hash('sha256', $current['en']->text)],
                    'ru' => isset($current['ru']) ? $current['ru']->text : null,
                    'russian_original_sha256' => $original ? hash('sha256', $original->text) : null,
                    'locales' => $loc];
            }
        }
    });
$db->rollBack();

$count = fn (array $list, callable $key) => collect($list)->countBy($key)->sortKeys()->all();
$summary = [
    'scanned_at' => now()->toIso8601String(),
    'grammar_items' => count($scan),
    'locale_states' => collect(LOCALES)->mapWithKeys(fn ($l) => [$l => $count($scan, fn ($i) => $i['locales'][$l])])->all(),
    'gp_shape' => count(array_filter($scan, fn ($i) => $i['gp'])),
    'gp_with_current_en' => count(array_filter($items, fn ($i) => $i['gp'])),
    'with_current_en' => count($items),
    'gp_by_type' => $count(array_filter($items, fn ($i) => $i['gp']), fn ($i) => $i['type']),
    'gp_by_cefr' => $count(array_filter($items, fn ($i) => $i['gp']), fn ($i) => $i['cefr']),
    'gp_topics' => count(array_unique(array_column(array_filter($items, fn ($i) => $i['gp']), 'topic'))),
    'gp_en_characters' => array_sum(array_map(fn ($i) => mb_strlen($i['en']['text']), array_filter($items, fn ($i) => $i['gp']))),
];
file_put_contents("$out/scan.json", json_encode(['format' => 'xe11-scan/1', 'summary' => $summary, 'items' => $scan], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
file_put_contents("$out/items.json", json_encode(['format' => 'xe11-items/1', 'source' => 'production', 'exported_at' => $summary['scanned_at'],
    'items' => $items], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
echo json_encode($summary, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)."\n";
