<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 36018007 Deep square perfume box: 230 x 220 x 60 mm Manufacture
        // dimensions on 2 mm greyboard, 20 mm turn-ins, 25 mm lid depth and the
        // interior frame standing 23 mm above the base. Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'deep-square-perfume-box'], [
            'name' => 'Deep Square Perfume Box',
            'style' => 'rigid-shoulder',
            'construction' => 'rigid',
            'default_params' => [
                'style' => 'rigid-shoulder',
                'length' => 230,
                'width' => 220,
                'depth' => 60,
                'thickness' => 2,
                'unit' => 'mm',
                'construction' => 'rigid',
                'rigid' => ['boardThickness' => 2, 'turnIn' => 20, 'lidDepth' => 25, 'shoulderHeight' => 23],
            ],
            'active' => true,
        ]);
    }

    public function down(): void
    {
        // The product may be used by saved designs.
    }
};
