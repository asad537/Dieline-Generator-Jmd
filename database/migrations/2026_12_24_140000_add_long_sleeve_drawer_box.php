<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 360210, DXF at 304 x 84 x 84 mm on 2 mm greyboard.
        // Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'long-sleeve-drawer-gift-box'], [
            'name' => 'Long Sleeve Gift Drawer Box',
            'style' => 'long-sleeve-drawer',
            'construction' => 'rigid',
            'default_params' => [
                'style' => 'long-sleeve-drawer',
                'length' => 304,
                'width' => 84,
                'depth' => 84,
                'thickness' => 2,
                'unit' => 'mm',
                'construction' => 'rigid',
                'rigid' => ['boardThickness' => 2, 'turnIn' => 30, 'lidClearance' => 1],
                'flapSizes' => ['standard' => true],
            ],
            'active' => true,
        ]);
    }

    public function down(): void
    {
        // The product may predate this migration or be used by saved designs.
    }
};
