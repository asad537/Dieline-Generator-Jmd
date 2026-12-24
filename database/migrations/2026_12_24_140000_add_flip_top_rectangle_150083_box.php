<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 150083, Manufacture dimensions on 350g white. Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'flip-top-rectangle-150083'], [
            'name' => 'Flip Top Rectangle Packaging Box',
            'style' => 'flip-top-rectangle-150083',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'flip-top-rectangle-150083',
                'length' => 150,
                'width' => 150,
                'depth' => 80,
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
