<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 163020, Manufacture size 100.6 mm cube on 350g white paperboard (0.5 mm).
        // Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'boxes-with-lid-flower-types'], [
            'name' => 'Boxes with Lid (Flower Types)',
            'style' => 'flower-lid-base',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'flower-lid-base',
                'length' => 100.6,
                'width' => 100.6,
                'depth' => 100.6,
                'thickness' => 0.5,
                'unit' => 'mm',
                'construction' => 'folding',
            ],
            'active' => true,
        ]);
    }

    public function down(): void
    {
        // The product may predate this migration or be used by saved designs.
    }
};
