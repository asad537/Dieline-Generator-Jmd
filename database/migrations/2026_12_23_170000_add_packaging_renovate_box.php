<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 157080, Manufacture dimensions on 350g white. Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'packaging-renovate-box'], [
            'name' => 'Packaging Renovate Box',
            'style' => 'flip-top-renovate',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'flip-top-renovate',
                'length' => 150,
                'width' => 60,
                'depth' => 60,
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
