<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Written to the OctagonFlipTopMigrationTest pattern; PHP is unavailable on
 * the implementation machine, so this test was not run there. */
class TreeHoliday181600MigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_23_170000_add_tree_shaped_holiday_box.php';

    public function test_migrations_alone_install_the_tree_preset(): void
    {
        $box = Product::where('slug', 'tree-shaped-holiday-box')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('Tree-shaped Holiday Box', $box->name);
        $this->assertSame('tree-holiday', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'tree-holiday',
            'length' => 180,
            'width' => 200,
            'depth' => 60,
            'thickness' => 0.5,
            'unit' => 'mm',
            'construction' => 'folding',
        ], $box->default_params);
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'tree-shaped-holiday-box')->sole();
        $box->update([
            'name' => 'Custom Tree',
            'active' => false,
            'default_params' => array_replace($box->default_params, ['length' => 200]),
        ]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
