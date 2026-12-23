<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TuckRoundLockMigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_23_170800_add_tuck_round_lock_box.php';

    public function test_migrations_alone_install_the_tuck_round_lock_preset(): void
    {
        $box = Product::where('slug', 'tuck-round-lock')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('Tuck-End Round Lock Box', $box->name);
        $this->assertSame('tuck-round-lock', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'tuck-round-lock',
            'length' => 230,
            'width' => 10,
            'depth' => 310,
            'thickness' => 0.5,
            'unit' => 'mm',
            'construction' => 'folding',
        ], $box->default_params);
        $this->assertSame(['gift', 'retail'], $box->categoryKeys());
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'tuck-round-lock')->sole();
        $box->update([
            'name' => 'Custom Round Lock',
            'active' => false,
            'default_params' => array_replace($box->default_params, ['length' => 250]),
        ]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
