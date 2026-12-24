<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration {
    public function up(): void
    {
        Product::updateOrCreate(['slug' => 'flip-top-box-with-handle-156200'], [
            'name' => 'Flip Top Box with Handle',
            'style' => 'flip-top-handle',
            'construction' => 'corrugated',
            'default_params' => ['style' => 'flip-top-handle', 'length' => 305, 'width' => 205.5, 'depth' => 100.5, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'corrugated'],
            'active' => true,
        ]);
    }

    public function down(): void
    {
        Product::where('slug', 'flip-top-box-with-handle-156200')->delete();
    }
};
