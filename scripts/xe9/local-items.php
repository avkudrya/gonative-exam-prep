<?php
/*
 * XE-9.0 (docs/phase-4/P4.18-xe9-explanations.md): a PRELIMINARY export of the 170 items WG's bundle bank-ai/gptopup wrote to
 * production on 2026-12-04 (ids 50805-50974), built without any MySQL connection, for the free token count only:
 *   - items: MultiAdmin resources/data/edu/grammar-items-gptopup.json (payloads, primary topic, content_hash), ids from WG's
 *     publication receipt (insert order = operation order; checked against the receipt's ids per cell);
 *   - topics and specifications: WG's local SQLite copy of the bank (tmp/gp-bank-topup/base.sqlite, opened read only). Each
 *     specification is checked against the version and spec_hash the bundle pinned (ApplyBankAi checked the same pins in
 *     production when it wrote the items).
 * Same shape as scripts/xe8/export-items.php (tmp/xe9/items.json, topics.json), every item part B (no explanation rows).
 * The frozen request files are rebuilt from export-items.php (production, SELECT only) before anything is sent; their SHA must
 * match the counted ones or they are counted again.
 *
 * usage: php scripts/xe9/local-items.php
 */
const MA = '/Users/avkudrya/Documents/Projects/My/MultiVerse/MultiAdmin';
const WG = '/Users/avkudrya/Documents/Projects/My/WEB-APPS/worksheet-generator';
require MA.'/vendor/autoload.php';

use App\Services\Edu\Ai\StepRunner;

$bundleRaw = file_get_contents(MA.'/resources/data/edu/grammar-items-gptopup.json');
$bundle = json_decode($bundleRaw, true, 512, JSON_THROW_ON_ERROR);
$receipt = json_decode(file_get_contents(WG.'/docs/plan/gp-bank-topup/publication-receipt.json'), true, 512, JSON_THROW_ON_ERROR);
hash('sha256', $bundleRaw) === $receipt['bundle']['sha256'] || exit("bundle SHA differs from the publication receipt\n");
$ids = $receipt['item_ids'];
count($ids) === count($bundle['operations']) || exit("id count differs\n");
$cellOf = [];
foreach ($receipt['item_ids_by_primary_cell'] as $cell => $list) {
    foreach ($list as $id) {
        $cellOf[$id] = $cell;
    }
}

$pdo = new PDO('sqlite:'.WG.'/tmp/gp-bank-topup/base.sqlite', null, null, [PDO::SQLITE_ATTR_OPEN_FLAGS => PDO::SQLITE_OPEN_READONLY,
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$servable = array_map(fn ($s) => $s->value, App\Enums\Edu\ContentStatus::servable());
$topicRow = $pdo->prepare("select * from edu_topics where learning_language = 'en' and slug = ?");
$specRow = $pdo->prepare('select version, spec, status from edu_topic_specs where topic_id = ? order by version desc');
$children = $pdo->prepare('select count(*) from edu_topics where parent_id = ? and status in ('.implode(',', array_fill(0, count($servable), '?')).')');

$topics = [];
$topic = function (string $slug) use (&$topics, $topicRow, $specRow, $children, $servable, $bundle, $pdo): array {
    if (isset($topics[$slug])) {
        return $topics[$slug];
    }
    $topicRow->execute([$slug]);
    $t = $topicRow->fetch(PDO::FETCH_ASSOC) ?: exit("no topic $slug\n");
    $specRow->execute([$t['id']]);
    $versions = $specRow->fetchAll(PDO::FETCH_ASSOC);
    $latest = null;
    foreach ($versions as $v) {
        if (in_array($v['status'], $servable, true)) {
            $latest = $v;
            break;
        }
    }
    $spec = null;
    if ($latest) {
        $raw = json_decode($latest['spec'], true, 512, JSON_THROW_ON_ERROR);
        $pin = $bundle['topic_specs'][$slug] ?? null;
        if ($pin) {
            $pinned = $raw;
            unset($pinned['format']);
            ((int) $latest['version'] === $pin['version'] && StepRunner::fingerprint($pinned) === $pin['spec_hash'])
                || exit("specification of $slug differs from the bundle's pin\n");
        }
        // ReferenceBuilder::spec() view, as in scripts/xe8/export-items.php.
        $data = array_diff_key($raw, array_flip(['format', 'coverage_notes', 'terminology']));
        foreach ($data as $section => $entries) {
            if (is_array($entries) && array_is_list($entries)) {
                $data[$section] = array_map(fn ($e) => is_array($e) ? array_diff_key($e, array_flip(['source_quote', 'added'])) : $e, $entries);
            }
        }
        $spec = ['version' => (int) $latest['version'], 'spec' => $data, 'pinned' => (bool) $pin];
    }
    $parent = $t['parent_id'] ? $pdo->query('select slug from edu_topics where id = '.(int) $t['parent_id'])->fetchColumn() : null;
    $children->execute([$t['id'], ...$servable]);

    return $topics[$slug] = ['id' => (int) $t['id'], 'slug' => $slug, 'category' => $t['category'], 'parent' => $parent,
        'cefr' => [$t['cefr_min'], $t['cefr_max']], 'status' => $t['status'], 'children' => (int) $children->fetchColumn(),
        'meta' => json_decode((string) $t['meta'], true), 'spec' => $spec];
};

$gpTypes = ['multiple_choice', 'gap_choice', 'gap_fill', 'ordering'];
$items = [];
foreach ($bundle['operations'] as $k => $op) {
    $id = $ids[$k];
    ($cellOf[$id] ?? null) === $op['cell'] || exit("id $id is not in cell {$op['cell']} of the receipt\n");
    $primary = array_values(array_filter($op['topics'], fn ($t) => $t['primary']));
    count($primary) === 1 || exit("item $id: no single primary topic\n");
    $t = $topic($primary[0]['slug']);
    foreach ($op['topics'] as $link) {
        $topic($link['slug']);
    }
    ($t['spec']['pinned'] ?? false) || exit("item $id: primary topic {$t['slug']} not pinned by the bundle\n");
    // Grammar Practice (SelfPractice\Bank::eligible): GP type, schema v1, servable primary topic; since 2026-12 a topic with subtopics
    // offers its own items too, so no leaf condition.
    $items[] = ['id' => $id, 'uuid' => null, 'type' => $op['type'], 'cefr' => $op['cefr'], 'topic_id' => $t['id'], 'topic' => $t['slug'],
        'payload' => $op['payload'], 'content_hash' => $op['content_hash'], 'provenance' => $bundle['provenance'], 'source_ref' => $op['source_ref'],
        'status' => $bundle['status_after'], 'generator_model' => $op['generator_model'], 'prompt_version' => $op['prompt_version'], 'skills' => [],
        'item_topics' => array_map(fn ($l) => ['topic' => $l['slug'], 'primary' => $l['primary']], $op['topics']),
        'part' => 'B', 'gp' => in_array($op['type'], $gpTypes, true) && in_array($t['status'], $servable, true), 'cell' => $op['cell'], 'explanations' => []];
}

$out = __DIR__.'/../../tmp/xe9';
is_dir($out) || mkdir($out, 0777, true);
$meta = ['source' => 'local-preliminary', 'bundle_sha256' => $receipt['bundle']['sha256'], 'receipt_applied_at' => $receipt['applied_at_utc'],
    'exported_at' => gmdate('c'), 'scanned_at' => null];
file_put_contents("$out/items.json", json_encode(['format' => 'xe9-items/1'] + $meta + ['items' => $items], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
file_put_contents("$out/topics.json", json_encode(['format' => 'xe9-topics/1', 'source' => 'local-preliminary', 'topics' => array_values($topics)],
    JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
$by = fn (callable $f) => array_count_values(array_map($f, $items));
$cells = $by(fn ($i) => $i['cell']);
ksort($cells);
echo json_encode(['items' => count($items), 'gp' => count(array_filter($items, fn ($i) => $i['gp'])), 'types' => $by(fn ($i) => $i['type']),
    'levels' => $by(fn ($i) => $i['cefr']), 'cells' => $cells,
    'topics' => array_map(fn ($t) => "{$t['slug']} v{$t['spec']['version']} children={$t['children']}", array_values($topics))], JSON_PRETTY_PRINT)."\n";
