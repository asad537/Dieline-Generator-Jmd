<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 188260, 120 x 120 x 161 mm on 350g white paperboard (0.5 mm),
        // geometry from the Pacdora DXF export. Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'square-box-with-lid'], [
            'name' => 'Square Box with Lid',
            'style' => 'square-lid-base',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'square-lid-base',
                'length' => 120,
                'width' => 120,
                'depth' => 161,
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
