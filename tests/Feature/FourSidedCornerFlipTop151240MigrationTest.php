<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Pacdora 151240 factory DXF preset (120 mm cube, white t = 0.5): this checks
 * it installs and survives re-apply/rollback.
 */
class FourSidedCornerFlipTop151240MigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_24_140000_add_four_sided_corner_flip_top_box.php';

    public function test_migrations_alone_install_the_151240_preset(): void
    {
        $box = Product::where('slug', 'four-sided-corner-flip-top-box')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('Four-sided Corner Flip Top Box', $box->name);
        $this->assertSame('four-sided-corner-flip-top', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'four-sided-corner-flip-top',
            'length' => 120,
            'width' => 120,
            'depth' => 120,
            'thickness' => 0.5,
            'unit' => 'mm',
            'construction' => 'folding',
        ], $box->default_params);
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'four-sided-corner-flip-top-box')->sole();
        $box->update([
            'name' => 'Custom Corner Flip Top',
            'active' => false,
            'default_params' => array_replace($box->default_params, ['length' => 180]),
        ]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
