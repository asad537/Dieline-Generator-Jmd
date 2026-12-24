<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PackagingRenovateMigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'migrations/2026_12_23_170000_add_packaging_renovate_box.php';

    public function test_migrations_alone_install_the_renovate_preset(): void
    {
        $box = Product::where('slug', 'packaging-renovate-box')->sole();
        $this->assertTrue($box->active);
        $this->assertSame('Packaging Renovate Box', $box->name);
        $this->assertSame('flip-top-renovate', $box->style);
        $this->assertSame('folding', $box->construction);
        $this->assertEquals([
            'style' => 'flip-top-renovate',
            'length' => 150,
            'width' => 60,
            'depth' => 60,
            'thickness' => 0.5,
            'unit' => 'mm',
            'construction' => 'folding',
        ], $box->default_params);
    }

    public function test_reapplying_and_rolling_back_preserve_all_existing_products(): void
    {
        $migration = require database_path(self::MIGRATION);
        $box = Product::where('slug', 'packaging-renovate-box')->sole();
        $box->update([
            'name' => 'Custom Renovate',
            'active' => false,
            'default_params' => array_replace($box->default_params, ['length' => 175]),
        ]);
        $before = DB::table('products')->orderBy('id')->get()->all();

        $migration->up();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
        $migration->down();
        $this->assertEquals($before, DB::table('products')->orderBy('id')->get()->all());
    }
}
