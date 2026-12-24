<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 156004 "Tuck end box snap lock", signed-in DXF
        // 2026-12-24: Manufacture 162.5 x 102 x 82 mm.
        Product::firstOrCreate(['slug' => 'tuck-end-box-snap-lock'], [
            'name' => 'Tuck End Box Snap Lock',
            'style' => 'tuck-snap-lock',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'tuck-snap-lock',
                'length' => 162.5,
                'width' => 102,
                'depth' => 82,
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
