<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 181220, DXF reference L60 (apothem) x H180 on 0.5 mm white board.
        // Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'variable-quantity-polygonal-box-with-lid'], [
            'name' => 'Variable Quantity Polygonal Box with Lid',
            'style' => 'polygonal-lid-181220',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'polygonal-lid-181220',
                'length' => 60,
                'width' => 60,
                'depth' => 180,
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
