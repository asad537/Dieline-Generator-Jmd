<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 106010 back-open auto-lock bottom: 350g white,
        // Manufacture dimensions, recorded 120.6 x 60.6 x 161.6 mm.
        Product::firstOrCreate(['slug' => 'back-open-auto-lock'], [
            'name' => 'Back Open Box Auto Lock Bottom',
            'style' => 'back-open-auto-lock',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'back-open-auto-lock',
                'length' => 120.6,
                'width' => 60.6,
                'depth' => 161.6,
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
