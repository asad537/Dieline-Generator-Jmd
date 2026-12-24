<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 110080, Manufacture dimensions 230 x 10 x 310 mm on 350g
        // white paperboard (public page + free DXF, 2026-12-23).
        Product::firstOrCreate(['slug' => 'tuck-round-lock'], [
            'name' => 'Tuck-End Round Lock Box',
            'style' => 'tuck-round-lock',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'tuck-round-lock',
                'length' => 230,
                'width' => 10,
                'depth' => 310,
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
