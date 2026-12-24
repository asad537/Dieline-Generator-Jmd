<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DoubleEars161013MigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_24_140000_add_double_ears_lid_box.php';

    public function test_migrations_alone_install_the_double_ears_preset(): void
    {
        $box = Product::where('slug', 'boxes-with-lid-double-ears')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('Boxes with Lid (Double Ears)', $box->name);
        $this->assertSame('double-ears-lid-base', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'double-ears-lid-base',
            'length' => 202.6,
            'width' => 201.6,
            'depth' => 40.6,
            'thickness' => 0.5,
            'unit' => 'mm',
            'construction' => 'folding',
        ], $box->default_params);
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'boxes-with-lid-double-ears')->sole();
        $box->update([
            'name' => 'Custom Double Ears',
            'active' => false,
            'default_params' => array_replace($box->default_params, ['length' => 220]),
        ]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
