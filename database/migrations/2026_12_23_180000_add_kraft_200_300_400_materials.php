<?php

use App\Models\Material;
use Illuminate\Database\Migrations\Migration;

/** Adds the 200/300/400g kraft grades Pacdora lists for 110090 (verified 2026-12-23). */
return new class extends Migration
{
    public function up(): void
    {
        if (! Material::exists()) return;

        foreach ([
            'kraft-200g' => ['200g kraft paperboard', 0.24, 72],
            'kraft-300g' => ['300g kraft paperboard', 0.38, 84],
            'kraft-400g' => ['400g kraft paperboard', 0.54, 94],
        ] as $slug => [$name, $thicknessMm, $sortOrder]) {
            Material::firstOrCreate(['slug' => $slug], [
                'name' => $name,
                'category' => 'board',
                'active' => true,
                'properties' => [
                    'group' => 'Kraft Paperboard',
                    'thicknessMm' => $thicknessMm,
                    'sortOrder' => $sortOrder,
                    'outside' => '#c8a27a',
                    'inside' => '#b98f63',
                    'roughness' => 0.92,
                    'bumpScale' => 0.14,
                    'constructions' => ['folding', 'tray'],
                ],
            ]);
        }
    }

    public function down(): void
    {
        // Keep the materials: saved designs may reference them.
    }
};
