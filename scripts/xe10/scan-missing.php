<?php
/*
 * XE-6.0 (docs/phase-4/P4.15-xe6-explanations.md); reused for XE-8.0 (P4.17), XE-9.0 (P4.18) and XE-10.0 (P4.19), waves xe1..xe9: which servable shared grammar items of production have no current reviewed
 * explanation in en / ru / uk, and why. Read only: SELECT through mysql_production in a READ ONLY transaction.
 *
 * "Current" is the rule Grammar Practice and Exams practice apply (ItemExplanations::currentReviewedForSharedItems): a servable row
 * in the locale, whose LATEST ownerless review is approved and carries reviewHash(item, row, input). input() includes the topic's
 * latest servable spec (ReferenceBuilder::spec view) and the imported Mnemonic ru original. StepRunner::fingerprint is canonical
 * (keys sorted), so the arrays are rebuilt here from the raw rows. The lax ItemExplanations::current() (any approved review with the
 * hash, or no review at all) is reported beside it.
 *
 * Why a row is hidden is read from our bundles (MultiAdmin resources/data/edu/explanations-xe{1..8}.json): the last wave that
 * wrote the item pinned its content_hash and spec_version.
 *
 * Run from the MultiAdmin root: php <repo>/scripts/xe10/scan-missing.php <repo> [<out dir>]
 * Out: <out>/scan.json (no texts) and a summary on stdout. Bank content only: no learner data is read.
 */
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Services\Edu\Ai\StepRunner;

$repo = rtrim($argv[1] ?? '', '/') ?: exit("usage: scan-missing.php <repo> [<out dir>]\n");
$out = rtrim($argv[2] ?? "$repo/tmp/xe10", '/');
is_dir($out) || mkdir($out, 0777, true);
$db = Illuminate\Support\Facades\DB::connection('mysql_production');
$db->statement('SET SESSION TRANSACTION READ ONLY');
$db->beginTransaction();

const LOCALES = ['en', 'ru', 'uk'];
const GP_TYPES = ['multiple_choice', 'gap_choice', 'gap_fill', 'ordering'];
const GP_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const APPROVED = ['ai_validated', 'ai_cross_reviewed', 'human_reviewed'];
$servable = array_map(fn ($s) => $s->value, App\Enums\Edu\ContentStatus::servable());

// Our bundles: the last wave that wrote each item.
$waves = [];
foreach (['xe1', 'xe2', 'xe3', 'xe4', 'xe5', 'xe6', 'xe7', 'xe8', 'xe9'] as $w) {
    foreach (json_decode(file_get_contents(getcwd()."/resources/data/edu/explanations-$w.json"), true, 512, JSON_THROW_ON_ERROR)['items'] as $e) {
        $waves[$e['item_id']] = ['wave' => $w, 'content_hash' => $e['content_hash'], 'spec_version' => $e['spec_version'], 'topic' => $e['topic']];
    }
}

$topics = collect($db->table('edu_topics')->where('learning_language', 'en')->get(['id', 'slug', 'category', 'parent_id', 'status', 'cefr_min', 'cefr_max']))->keyBy('id');
$hasChildren = array_flip($db->table('edu_topics')->whereNotNull('parent_id')->distinct()->pluck('parent_id')->map(fn ($v) => (int) $v)->all());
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

$items = [];
$problems = [];
$db->table('edu_items')->where('learning_language', 'en')->whereIn('status', $servable)->whereNull('retired_at')
    ->where('visibility', 'shared')->where('publication_allowed', 1)->whereNull('owner_user_id')->whereIn('topic_id', $grammar)
    ->orderBy('id')->select(['id', 'type', 'topic_id', 'cefr', 'payload', 'content_hash', 'schema_version', 'provenance', 'created_at'])
    ->chunk(1000, function ($chunk) use ($db, &$items, $topics, $specs, $hasChildren, $waves, $servable) {
        $ids = $chunk->pluck('id')->all();
        $rows = $db->table('edu_item_explanations')->whereIn('item_id', $ids)->get(['id', 'item_id', 'language', 'text', 'provenance', 'status']);
        $rowIds = $rows->pluck('id')->all();
        $reviews = [];
        foreach (array_chunk($rowIds, 2000) as $rc) {
            foreach ($db->table('edu_content_reviews')->where('entity_type', 'explanation')->whereNull('owner_user_id')->whereIn('entity_id', $rc)
                ->orderBy('id')->get(['id', 'entity_id', 'content_hash', 'status', 'reason']) as $r) {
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
            $reasons = [];
            foreach (LOCALES as $l) {
                $x = $mine->firstWhere('language', $l);
                if (! $x) {
                    $loc[$l] = 'none';
                    continue;
                }
                $rv = $reviews[$x->id] ?? [];
                foreach ($rv as $r) {
                    $reasons[$r->reason] = true;
                }
                if (! in_array($x->status, $servable, true)) {
                    $loc[$l] = 'row_'.$x->status;
                    continue;
                }
                $input = ['learning_language' => 'en', 'target_language' => $l, 'type' => $i->type, 'payload' => $payload, 'spec' => $spec,
                    'russian_original' => $original?->text];
                $expected = StepRunner::fingerprint([(int) $i->id, $l, $x->text, StepRunner::fingerprint($input)]);
                $latest = end($rv) ?: null;
                $strict = $latest && hash_equals($expected, $latest->content_hash) && in_array($latest->status, APPROVED, true);
                $lax = $rv === [] || collect($rv)->contains(fn ($r) => $r->content_hash === $expected && in_array($r->status, APPROVED, true));
                $len = mb_strlen($x->text);
                $loc[$l] = $strict ? (trim($x->text) === '' || $len > 4000 ? 'current_unusable' : 'current')
                    : ($rv === [] ? 'unreviewed' : ($lax ? 'stale_latest_only' : 'stale'));
            }
            $w = $waves[$i->id] ?? null;
            $cause = null;
            if (in_array('stale', $loc, true) || in_array('stale_latest_only', $loc, true)) {
                $cause = ! $w ? 'not_our_bundle'
                    : ($w['topic'] !== $t->slug ? 'topic_changed' : ($w['content_hash'] !== $i->content_hash ? 'item_changed'
                        : ($w['spec_version'] !== ($spec['version'] ?? null) ? 'spec_changed' : 'unexplained')));
            }
            $items[] = ['id' => (int) $i->id, 'type' => $i->type, 'cefr' => $i->cefr, 'topic' => $t->slug, 'topic_id' => (int) $i->topic_id,
                'leaf' => ! isset($hasChildren[(int) $i->topic_id]), 'topic_servable' => in_array($t->status, $servable, true),
                'schema_version' => (int) $i->schema_version, 'provenance' => $i->provenance, 'created_at' => (string) $i->created_at,
                'content_hash' => $i->content_hash, 'spec_version' => $spec['version'] ?? null, 'locales' => $loc,
                'reasons' => array_keys($reasons), 'wave' => $w['wave'] ?? null, 'wave_spec_version' => $w['spec_version'] ?? null, 'cause' => $cause];
        }
    });
$db->rollBack();

// Grammar Practice part (SelfPractice\Bank::eligible): the four types, schema v1, a servable primary topic and a practice level (payload
// validation is not rerun). Since 2026-12 a topic with subtopics offers its own items too: no leaf condition (XE-8 still had one).
$gp = fn ($i) => in_array($i['type'], GP_TYPES, true) && $i['schema_version'] === 1 && $i['topic_servable'] && in_array($i['cefr'], GP_LEVELS, true);
$missing = array_values(array_filter($items, fn ($i) => count(array_filter($i['locales'], fn ($s) => $s !== 'current')) > 0));
$part = fn ($i) => $i['cause'] !== null || count(array_intersect($i['reasons'], ['explanations_xe1', 'explanations_xe2', 'explanations_xe3', 'explanations_xe4', 'explanations_xe5', 'explanations_xe6', 'explanations_xe7', 'explanations_xe8', 'explanations_xe9'])) > 0 ? 'A' : 'B';
$count = fn (array $list, callable $key) => collect($list)->countBy($key)->sortKeys()->all();
$summary = [
    'scanned_at' => now()->toIso8601String(),
    'grammar_items' => count($items),
    'all_current' => count($items) - count($missing),
    'missing' => count($missing),
    'by_part' => $count($missing, $part),
    'by_cause' => $count($missing, fn ($i) => $i['cause'] ?? 'no_stale_row'),
    'locale_states' => collect(LOCALES)->mapWithKeys(fn ($l) => [$l => $count($items, fn ($i) => $i['locales'][$l])])->all(),
    'gp' => ['eligible_shape' => count(array_filter($items, $gp)), 'missing' => count(array_filter($missing, $gp)),
        'by_part' => $count(array_filter($missing, $gp), $part)],
    'missing_by_topic' => collect($missing)->groupBy('topic')->map(fn ($g) => ['n' => $g->count(), 'A' => $g->filter(fn ($i) => $part($i) === 'A')->count(),
        'gp' => $g->filter($gp)->count(), 'spec' => $g->first()['spec_version'], 'cefr' => $g->countBy('cefr')->sortKeys()->all()])->sortKeys()->all(),
    'problems' => $problems,
];
file_put_contents("$out/scan.json", json_encode(['format' => 'xe10-scan/1', 'summary' => $summary, 'items' => $items], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
echo json_encode($summary, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)."\n";
