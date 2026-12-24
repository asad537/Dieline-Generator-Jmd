<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 151240 four-sided corner flip-top box. Factory DXF defaults:
        // Manufacture 120 mm cube on white paperboard (0.5 mm).
        // Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'four-sided-corner-flip-top-box'], [
            'name' => 'Four-sided Corner Flip Top Box',
            'style' => 'four-sided-corner-flip-top',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'four-sided-corner-flip-top',
                'length' => 120,
                'width' => 120,
                'depth' => 120,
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
