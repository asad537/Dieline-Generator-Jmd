<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

/** Adds the Drawer Gift Box (Pacdora 36021001) to the box library. */
return new class extends Migration
{
    private const SLUG = 'drawer-gift-box-36021001';

    public function up(): void
    {
        if (! Product::exists()) return;

        Product::firstOrCreate(
            ['slug' => self::SLUG],
            [
                'name' => 'Drawer Gift Box',
                'style' => 'drawer-gift-36021001',
                'construction' => 'rigid',
                'default_params' => [
                    'style' => 'drawer-gift-36021001',
                    'length' => 185,
                    'width' => 133,
                    'depth' => 100,
                    'thickness' => 2,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2, 'turnIn' => 25, 'lidClearance' => 2],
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
