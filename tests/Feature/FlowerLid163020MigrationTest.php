<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class FlowerLid163020MigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_23_170000_add_flower_lid_box.php';

    public function test_migrations_alone_install_the_flower_lid_preset(): void
    {
        $box = Product::where('slug', 'boxes-with-lid-flower-types')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('Boxes with Lid (Flower Types)', $box->name);
        $this->assertSame('flower-lid-base', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'flower-lid-base',
            'length' => 100.6,
            'width' => 100.6,
            'depth' => 100.6,
            'thickness' => 0.5,
            'unit' => 'mm',
            'construction' => 'folding',
        ], $box->default_params);
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'boxes-with-lid-flower-types')->sole();
        $box->update([
            'name' => 'Custom Flower Lid',
            'active' => false,
            'default_params' => array_replace($box->default_params, ['length' => 120]),
        ]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
