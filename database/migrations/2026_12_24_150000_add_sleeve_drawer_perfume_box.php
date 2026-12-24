<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

/** Adds the Sleeve Drawer Perfume Box (Pacdora 36201105, DXF 170x130x35 t2). */
return new class extends Migration
{
    private const SLUG = 'sleeve-drawer-perfume-box';

    public function up(): void
    {
        if (! Product::exists()) return;

        Product::firstOrCreate(
            ['slug' => self::SLUG],
            [
                'name' => 'Sleeve Drawer Perfume Box',
                'style' => 'rigid-drawer',
                'construction' => 'rigid',
                'default_params' => [
                    'style' => 'rigid-drawer',
                    'length' => 170,
                    'width' => 130,
                    'depth' => 35,
                    'thickness' => 2,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2, 'turnIn' => 20, 'lidClearance' => 1.5],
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
