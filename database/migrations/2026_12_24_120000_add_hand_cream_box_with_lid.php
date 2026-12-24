<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

/** Adds the Hand Cream Box with Lid (Pacdora 36601008, not 366010) to the box library. */
return new class extends Migration
{
    private const SLUG = 'hand-cream-box-with-lid';

    public function up(): void
    {
        // An empty table is filled by ProductSeeder, which has this box.
        if (! Product::exists() || Product::where('slug', self::SLUG)->exists()) return;

        Product::create([
            'name' => 'Hand Cream Box with Lid',
            'slug' => self::SLUG,
            'style' => 'rigid-lid-base',
            'construction' => 'rigid',
            'default_params' => [
                'style' => 'rigid-lid-base',
                'length' => 180,
                'width' => 120,
                'depth' => 55,
                'thickness' => 2,
                'unit' => 'mm',
                'construction' => 'rigid',
                'rigid' => ['boardThickness' => 2, 'turnIn' => 15, 'lidClearance' => 1.4],
            ],
            'active' => true,
        ]);
    }

    public function down(): void
    {
        Product::where('slug', self::SLUG)->delete();
    }
};
