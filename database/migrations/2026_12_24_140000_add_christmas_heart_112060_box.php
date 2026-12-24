<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 112060 Christmas fruit gift box, 120 mm cube on 0.5 mm white board.
        // Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'christmas-heart-112060'], [
            'name' => 'Christmas Fruit Gift Box 112060',
            'style' => 'christmas-heart-112060',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'christmas-heart-112060',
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
