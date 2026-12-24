<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

/** Adds Inserts/Dividers Folds (Pacdora 311030, 202 x 154 x 52 mm B-flute) to the box library (under Trays & Inserts). */
return new class extends Migration
{
    private const SLUG = 'custom-dimensions-inserts-dividers-folds';

    public function up(): void
    {
        // An empty table is filled by ProductSeeder, which has this box.
        if (! Product::exists() || Product::where('slug', self::SLUG)->exists()) return;

        Product::create([
            'name' => 'Custom Dimensions Inserts/Dividers Folds',
            'slug' => self::SLUG,
            'style' => 'divider-folds',
            'construction' => 'folding',
            'default_params' => [
                'style' => 'divider-folds',
                'length' => 202,
                'width' => 154,
                'depth' => 52,
                'thickness' => 3,
                'unit' => 'mm',
                'construction' => 'folding',
            ],
            'active' => true,
        ]);
    }

    public function down(): void
    {
        Product::where('slug', self::SLUG)->delete();
    }
};
