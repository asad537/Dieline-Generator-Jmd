<?php

namespace Database\Seeders;

use App\Models\Product;
use Illuminate\Database\Seeder;

class GiftTuckSeeder extends Seeder
{
    public static function products(): array
    {
        $products = [];
        foreach ([
            ['tuck-tongue-inserts', 'Custom Dimensions tuck end box variations tongue inserts', 302, 102, 153.5, 1.5],
            ['tuck-roof-type', 'Custom Dimensions tuck end box variations roof type', 120.6, 60.6, 160.6, 0.5],
            ['tuck-lid', 'Custom Dimensions tuck end box variations lid', 120.6, 80.6, 161.1, 0.5],
            ['tuck-lid-110090', 'Custom Dimensions tuck end box variations lid 110090', 164, 164, 270, 0.5],
            ['christmas-heart-112060', 'Christmas Fruit Gift Box 112060', 120, 120, 120, 0.5],
            ['tuck-bottom-buckles', 'Custom Dimensions tuck end box variations bottom buckles', 200.6, 120.6, 250.3, 0.5],
            ['tuck-auto-lock-bottom', 'Custom Dimensions tuck end box variations auto lock bottom', 200.6, 120.6, 250.3, 0.5],
        ] as [$style, $name, $length, $width, $depth, $thickness]) {
            $construction = $style === 'tuck-tongue-inserts' ? 'corrugated' : 'folding';
            $products[] = [
                'slug' => $style, 'style' => $style, 'name' => $name, 'construction' => $construction,
                'default_params' => compact('style', 'length', 'width', 'depth', 'thickness', 'construction')
                    + ['unit' => 'mm'],
            ];
        }
        return $products;
    }

    public function run(): void
    {
        foreach (self::products() as $product) {
            Product::updateOrCreate(['slug' => $product['slug']], $product + ['active' => true]);
        }
    }
}
