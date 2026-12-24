<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

/** Adds the Flip Top Magnetic Perfume Box (Pacdora 36101109, DXF 184x130x42.15 t2). */
return new class extends Migration
{
    private const SLUG = 'flip-top-magnetic-perfume-box';

    public function up(): void
    {
        if (! Product::exists()) return;

        Product::firstOrCreate(
            ['slug' => self::SLUG],
            [
                'name' => 'Flip Top Magnetic Perfume Box',
                'style' => 'rigid-flip-magnetic',
                'construction' => 'rigid',
                'default_params' => [
                    'style' => 'rigid-flip-magnetic',
                    'length' => 184,
                    'width' => 130,
                    'depth' => 40.15,
                    'thickness' => 2,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2, 'turnIn' => 30.3, 'lidDepth' => 44.65, 'lidClearance' => 1.5, 'magnet' => true],
                ],
                'active' => true,
            ],
        );
    }

    public function down(): void
    {
        // Keep the product: saved designs may reference it.
    }
};
