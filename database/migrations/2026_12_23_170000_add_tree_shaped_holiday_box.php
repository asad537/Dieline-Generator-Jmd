<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

/** Adds the Tree-shaped Holiday Box (Pacdora 181600) to the box library. */
return new class extends Migration
{
    private const SLUG = 'tree-shaped-holiday-box';

    public function up(): void
    {
        if (! Product::exists()) return;

        Product::firstOrCreate(
            ['slug' => self::SLUG],
            [
                'name' => 'Tree-shaped Holiday Box',
                'style' => 'tree-holiday',
                'construction' => 'folding',
                'default_params' => [
                    'style' => 'tree-holiday',
                    'length' => 180,
                    'width' => 200,
                    'depth' => 60,
                    'thickness' => 0.5,
                    'unit' => 'mm',
                    'construction' => 'folding',
                ],
                'active' => true,
            ],
        );
    }

    public function down(): void
    {
        // Keep the product: saved designs may reference it.
    }
};
