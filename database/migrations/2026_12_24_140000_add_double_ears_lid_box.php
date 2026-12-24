<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 161013, Manufacture size 202.6 x 201.6 x 40.6 mm on 350g white
        // paperboard (0.5 mm), from the DXF downloaded at defaults 2026-12-24.
        // Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'boxes-with-lid-double-ears'], [
            'name' => 'Boxes with Lid (Double Ears)',
            'style' => 'double-ears-lid-base',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'double-ears-lid-base',
                'length' => 202.6,
                'width' => 201.6,
                'depth' => 40.6,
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
