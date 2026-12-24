<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Pacdora 36021001 Drawer Gift Box catalogue entry. */
class DrawerGift36021001MigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_24_150000_add_drawer_gift_36021001_box.php';

    public function test_migrations_alone_install_the_drawer_gift_preset(): void
    {
        $box = Product::where('slug', 'drawer-gift-box-36021001')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('Drawer Gift Box', $box->name);
        $this->assertSame('drawer-gift-36021001', $box->style);
        $this->assertSame('rigid', $box->construction);
        $this->assertEquals([
            'style' => 'drawer-gift-36021001',
            'length' => 185,
            'width' => 133,
            'depth' => 100,
            'thickness' => 2,
            'unit' => 'mm',
            'construction' => 'rigid',
            'rigid' => ['boardThickness' => 2, 'turnIn' => 25, 'lidClearance' => 2],
        ], $box->default_params);
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'drawer-gift-box-36021001')->sole();
        $box->update([
            'name' => 'Custom Drawer',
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
