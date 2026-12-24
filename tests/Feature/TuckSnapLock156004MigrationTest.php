<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TuckSnapLock156004MigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_24_140000_add_tuck_snap_lock_156004_box.php';

    public function test_migrations_alone_install_the_tuck_snap_lock_preset(): void
    {
        $box = Product::where('slug', 'tuck-end-box-snap-lock')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('Tuck End Box Snap Lock', $box->name);
        $this->assertSame('tuck-snap-lock', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'tuck-snap-lock',
            'length' => 162.5,
            'width' => 102,
            'depth' => 82,
            'thickness' => 0.5,
            'unit' => 'mm',
            'construction' => 'folding',
        ], $box->default_params);
        $this->assertSame(['retail', 'beauty'], $box->categoryKeys());
        $this->assertSame(['window'], Product::STYLE_OPTIONS['tuck-snap-lock']);
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'tuck-end-box-snap-lock')->sole();
        $box->update(['name' => 'Custom Snap Lock', 'active' => false]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
