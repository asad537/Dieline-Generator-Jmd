<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 36601009 box with lid (body lotion), DXF-verified
        // 2026-12-24: rigid lid & base, 180 x 100 x 40 mm inside, 2 mm
        // board, turn-in 15, lid clearance 1.4. Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'box-with-lid-body-lotion'], [
            'name' => 'Box with Lid (Body Lotion)',
            'style' => 'lotion-lid-36601009',
            'construction' => 'rigid',
            'default_params' => [
                'style' => 'lotion-lid-36601009',
                'length' => 180,
                'width' => 100,
                'depth' => 40,
                'thickness' => 2,
                'unit' => 'mm',
                'construction' => 'rigid',
                'rigid' => ['boardThickness' => 2, 'turnIn' => 15, 'lidClearance' => 1.4],
            ],
            'active' => true,
        ]);
    }

    public function down(): void
    {
        // The product may predate this migration or be used by saved designs.
    }
};
