<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ChristmasHeart112060MigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_24_140000_add_christmas_heart_112060_box.php';

    public function test_migrations_alone_install_the_christmas_heart_112060_preset(): void
    {
        $box = Product::where('slug', 'christmas-heart-112060')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('christmas-heart-112060', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'christmas-heart-112060',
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
        $box = Product::where('slug', 'christmas-heart-112060')->sole();
        $box->update(['name' => 'Custom Christmas Heart', 'active' => false]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
