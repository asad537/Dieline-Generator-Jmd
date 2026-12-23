<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TuckLid110090MigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_23_170000_add_tuck_lid_110090_box.php';

    public function test_migrations_alone_install_the_tuck_lid_110090_preset(): void
    {
        $box = Product::where('slug', 'tuck-lid-110090')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('tuck-lid-110090', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'tuck-lid-110090',
            'length' => 164,
            'width' => 164,
            'depth' => 270,
            'thickness' => 0.5,
            'unit' => 'mm',
            'construction' => 'folding',
        ], $box->default_params);
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'tuck-lid-110090')->sole();
        $box->update(['name' => 'Custom Heart Lid', 'active' => false]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
