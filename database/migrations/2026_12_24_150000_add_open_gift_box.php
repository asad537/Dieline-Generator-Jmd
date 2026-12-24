<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 36011001, 184 x 104 x 42 mm on 2 mm greyboard with wrap
        // paper, from its DXF. Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'open-gift-box'], [
            'name' => 'Open Gift Box',
            'style' => 'rigid-open-gift',
            'construction' => 'rigid',
            'default_params' => [
                'style' => 'rigid-open-gift',
                'length' => 184,
                'width' => 104,
                'depth' => 42,
                'thickness' => 2,
                'unit' => 'mm',
                'construction' => 'rigid',
                'rigid' => ['boardThickness' => 2, 'turnIn' => 15],
            ],
            'active' => true,
        ]);
    }

    public function down(): void
    {
        // The product may predate this migration or be used by saved designs.
    }
};
