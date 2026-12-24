<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PolygonalLid181220MigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_24_140000_add_polygonal_lid_181220_box.php';

    public function test_migrations_alone_install_the_polygonal_lid_preset(): void
    {
        $box = Product::where('slug', 'variable-quantity-polygonal-box-with-lid')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('Variable Quantity Polygonal Box with Lid', $box->name);
        $this->assertSame('polygonal-lid-181220', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'polygonal-lid-181220',
            'length' => 60,
            'width' => 60,
            'depth' => 180,
            'thickness' => 0.5,
            'unit' => 'mm',
            'construction' => 'folding',
        ], $box->default_params);
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'variable-quantity-polygonal-box-with-lid')->sole();
        $box->update([
            'name' => 'Custom Polygonal Lid',
            'active' => false,
            'default_params' => array_replace($box->default_params, ['length' => 70]),
        ]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
