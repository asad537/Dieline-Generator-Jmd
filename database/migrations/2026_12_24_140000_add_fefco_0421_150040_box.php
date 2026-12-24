<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Pacdora 150040 FEFCO 0421, DXF size on E-flute 1.5 mm. Keep existing admin edits.
        Product::firstOrCreate(['slug' => 'fefco-0421-tray-hinged-lid'], [
            'name' => 'FEFCO 0421 Tray with Hinged Lid',
            'style' => 'fefco-0421',
            'construction' => 'corrugated',
            'default_params' => [
                'style' => 'fefco-0421',
                'length' => 310,
                'width' => 203.5,
                'depth' => 62,
                'thickness' => 1.5,
                'unit' => 'mm',
                'construction' => 'corrugated',
            ],
            'active' => true,
        ]);
    }

    public function down(): void
    {
        // The product may predate this migration or be used by saved designs.
    }
};
