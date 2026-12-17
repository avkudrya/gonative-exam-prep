<?php
// XE-18 read-only check after apply: SELECT in a READ ONLY transaction that is rolled back; bank content only.
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use App\Models\Multi\Edu\Item;
use App\Services\Edu\Semantics\ItemExplanations;
use Illuminate\Support\Facades\DB;
$ids = [22366, 31081, 41025, 45601, 46020, 49712];
$db = DB::connection();
$db->statement('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
$db->beginTransaction();
$rows = $db->table('edu_item_explanations')->whereIn('item_id', $ids)->get(['id', 'item_id', 'language', 'text', 'provenance', 'status']);
$rev18 = json_decode(file_get_contents('resources/data/edu/explanations-xe18.json'), true)['items'];
$pt18 = collect(json_decode(file_get_contents('resources/data/edu/explanations-xe18-pt.json'), true)['items'])->keyBy('item_id');
$match = 0; $current = 0;
$x = app(ItemExplanations::class);
foreach ($rev18 as $e) {
    $item = Item::with('topic')->find($e['item_id']);
    foreach (['en', 'ru', 'uk', 'es', 'pl', 'pt'] as $l) {
        $want = $l === 'pt' ? $pt18[$e['item_id']]['pt'] : $e[$l];
        $match += (int) ($rows->where('item_id', $e['item_id'])->where('language', $l)->count() === 1 && $rows->where('item_id', $e['item_id'])->firstWhere('language', $l)->text === $want);
        $current += (int) ($x->current($item, $l, requireReview: true)?->text === $want);
    }
}
$out = [
    'rows_of_the_six' => $rows->count(),
    'rows_by_language' => $rows->countBy('language')->sortKeys()->all(),
    'texts_equal_bundles' => "$match of 36",
    'current_with_review' => "$current of 36",
    'provenance_status' => $rows->map(fn ($r) => "$r->provenance/$r->status")->countBy()->all(),
    'reviews' => $db->table('edu_content_reviews')->whereIn('reason', ['explanations_xe18', 'explanations_xe18_pt'])->selectRaw('reason, count(*) n')->groupBy('reason')->pluck('n', 'reason')->all(),
    'pt_rows_total' => $db->table('edu_item_explanations')->where('language', 'pt')->count(),
    'pt_items_distinct' => $db->table('edu_item_explanations')->where('language', 'pt')->distinct()->count('item_id'),
];
$db->rollBack();
echo json_encode($out, JSON_PRETTY_PRINT)."\n";
