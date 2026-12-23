<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 110090, Manufacture size on 0.5 mm white-350g. Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'tuck-lid-110090'], [
            'name' => 'Custom Dimensions tuck end box variations lid 110090',
            'style' => 'tuck-lid-110090',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'tuck-lid-110090',
                'length' => 164,
                'width' => 164,
                'depth' => 270,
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
