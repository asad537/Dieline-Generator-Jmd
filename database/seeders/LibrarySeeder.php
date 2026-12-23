<?php

namespace Database\Seeders;

use App\Models\Icon;
use App\Models\Material;
use App\Models\Pattern;
use Illuminate\Database\Seeder;

/**
 * Starter content for the editor library (icons, patterns, materials). Safe to run again:
 * rows are matched by name / slug and updated, never duplicated. Admins add more in Filament.
 */
class LibrarySeeder extends Seeder
{
    private const INK = '#0f172a';

    public function run(): void
    {
        // Replace legacy ungrouped 'white'/'kraft' placeholders when seeding the full catalog.
        Material::whereIn('slug', ['white', 'kraft'])->delete();

        foreach ($this->materials() as $slug => [$name, $category, $properties]) {
            Material::updateOrCreate(['slug' => $slug], ['name' => $name, 'category' => $category, 'properties' => $properties, 'active' => true]);
        }

        foreach ($this->icons() as $name => [$category, $body]) {
            Icon::updateOrCreate(['name' => $name], ['category' => $category, 'svg' => $this->svg('0 0 24 24', $body), 'active' => true]);
        }

        foreach ($this->patterns() as $name => [$category, $viewBox, $body]) {
            Pattern::updateOrCreate(['name' => $name], ['category' => $category, 'svg' => $this->svg($viewBox, $body), 'active' => true]);
        }
    }

    private function svg(string $viewBox, string $body): string
    {
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'.$viewBox.'">'.$body.'</svg>';
    }

    /**
     * Starter board and wrap-paper materials grouped for the editor's cascading selector, each with
     * the kinds of box it can be used for (Material::CONSTRUCTIONS).
     *
     * @return array<string, array{0: string, 1: string, 2: array<string, mixed>}>
     */
    private function materials(): array
    {
        return [
            'envelope-white-100g' => ['100 gsm uncoated white paper', 'board', ['group' => 'Envelope Paper', 'sortOrder' => 1, 'outside' => '#f8fafc', 'inside' => '#f8fafc', 'roughness' => 0.8, 'bumpScale' => 0, 'constructions' => ['paper']]],
            'envelope-kraft-120g' => ['120 gsm kraft paper', 'board', ['group' => 'Envelope Paper', 'sortOrder' => 2, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.9, 'bumpScale' => 0.1, 'constructions' => ['paper']]],
            // White Paperboard
            'white-custom' => ['Custom white paperboard', 'board', ['group' => 'White Paperboard', 'customizable' => true, 'sortOrder' => 55, 'outside' => '#f8fafc', 'inside' => '#eef1f4', 'roughness' => 0.75, 'bumpScale' => 0, 'constructions' => ['folding', 'tray', 'paper']]],
            'white-210g' => ['210g white paperboard(0.27mm)', 'board', ['group' => 'White Paperboard', 'thicknessMm' => 0.27, 'sortOrder' => 10, 'outside' => '#f8fafc', 'inside' => '#eef1f4', 'roughness' => 0.72, 'bumpScale' => 0, 'constructions' => ['folding', 'tray']]],
            'white-250g' => ['250g white paperboard(0.35mm)', 'board', ['group' => 'White Paperboard', 'thicknessMm' => 0.35, 'sortOrder' => 20, 'outside' => '#f8fafc', 'inside' => '#eef1f4', 'roughness' => 0.74, 'bumpScale' => 0, 'constructions' => ['folding', 'tray']]],
            'white-300g' => ['300g white paperboard(0.42mm)', 'board', ['group' => 'White Paperboard', 'thicknessMm' => 0.42, 'sortOrder' => 30, 'outside' => '#f8fafc', 'inside' => '#eef1f4', 'roughness' => 0.76, 'bumpScale' => 0, 'constructions' => ['folding', 'tray']]],
            'white-350g' => ['350g white paperboard(0.5mm)', 'board', ['group' => 'White Paperboard', 'thicknessMm' => 0.5, 'sortOrder' => 40, 'outside' => '#f8fafc', 'inside' => '#eef1f4', 'roughness' => 0.78, 'bumpScale' => 0, 'constructions' => ['folding', 'tray']]],
            'white-400g' => ['400g white paperboard(0.55mm)', 'board', ['group' => 'White Paperboard', 'thicknessMm' => 0.55, 'sortOrder' => 50, 'outside' => '#f8fafc', 'inside' => '#eef1f4', 'roughness' => 0.8, 'bumpScale' => 0, 'constructions' => ['folding', 'tray']]],

            // Kraft Paperboard
            'kraft-120g' => ['120g kraft paperboard(0.14mm)', 'board', ['group' => 'Kraft Paperboard', 'thicknessMm' => 0.14, 'sortOrder' => 60, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.9, 'bumpScale' => 0.12, 'constructions' => ['paper', 'rigid']]],
            'kraft-190g' => ['190g kraft paperboard(0.26mm)', 'board', ['group' => 'Kraft Paperboard', 'thicknessMm' => 0.26, 'sortOrder' => 70, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.91, 'bumpScale' => 0.14, 'constructions' => ['folding', 'tray']]],
            'kraft-200g' => ['200g kraft paperboard', 'board', ['group' => 'Kraft Paperboard', 'thicknessMm' => 0.24, 'sortOrder' => 72, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.91, 'bumpScale' => 0.14, 'constructions' => ['folding', 'tray']]],
            'kraft-250g' => ['250g kraft paperboard(0.33mm)', 'board', ['group' => 'Kraft Paperboard', 'thicknessMm' => 0.33, 'sortOrder' => 80, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.92, 'bumpScale' => 0.14, 'constructions' => ['folding', 'tray']]],
            'kraft-350g' => ['350g kraft paperboard(0.46mm)', 'board', ['group' => 'Kraft Paperboard', 'thicknessMm' => 0.46, 'sortOrder' => 90, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.93, 'bumpScale' => 0.15, 'constructions' => ['folding', 'tray']]],
            'kraft-300g' => ['300g kraft paperboard', 'board', ['group' => 'Kraft Paperboard', 'thicknessMm' => 0.38, 'sortOrder' => 84, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.92, 'bumpScale' => 0.14, 'constructions' => ['folding', 'tray']]],
            'kraft-400g' => ['400g kraft paperboard', 'board', ['group' => 'Kraft Paperboard', 'thicknessMm' => 0.54, 'sortOrder' => 94, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.93, 'bumpScale' => 0.15, 'constructions' => ['folding', 'tray']]],
            'kraft-custom' => ['Custom kraft paperboard', 'board', ['group' => 'Kraft Paperboard', 'customizable' => true, 'sortOrder' => 100, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.92, 'bumpScale' => 0.14, 'constructions' => ['folding', 'tray', 'paper', 'rigid']]],

            // Art Paper
            'art-157g' => ['157g art paper(0.15mm)', 'board', ['group' => 'Art Paper', 'thicknessMm' => 0.15, 'sortOrder' => 105, 'outside' => '#fcfcfd', 'inside' => '#f1f5f9', 'roughness' => 0.42, 'bumpScale' => 0, 'constructions' => ['paper', 'rigid']]],
            'art-200g' => ['200g art paper(0.2mm)', 'board', ['group' => 'Art Paper', 'thicknessMm' => 0.2, 'sortOrder' => 110, 'outside' => '#fcfcfd', 'inside' => '#f1f5f9', 'roughness' => 0.42, 'bumpScale' => 0, 'constructions' => ['folding', 'paper', 'rigid']]],
            'art-350g' => ['350g art paper(0.32mm)', 'board', ['group' => 'Art Paper', 'thicknessMm' => 0.32, 'sortOrder' => 120, 'outside' => '#fcfcfd', 'inside' => '#f1f5f9', 'roughness' => 0.45, 'bumpScale' => 0, 'constructions' => ['folding', 'tray']]],
            'art-custom' => ['Custom art paper', 'board', ['group' => 'Art Paper', 'customizable' => true, 'sortOrder' => 130, 'outside' => '#fcfcfd', 'inside' => '#f1f5f9', 'roughness' => 0.44, 'bumpScale' => 0, 'constructions' => ['folding', 'tray', 'paper', 'rigid']]],

            // Corrugated Board
            'corrugated-n' => ['N-flute', 'board', ['group' => 'Corrugated Board', 'thicknessMm' => 1, 'sortOrder' => 140, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.88, 'bumpScale' => 0.16, 'constructions' => ['tray', 'mailer']]],
            'corrugated-f' => ['F-flute', 'board', ['group' => 'Corrugated Board', 'thicknessMm' => 1.2, 'sortOrder' => 150, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.88, 'bumpScale' => 0.16, 'constructions' => ['tray', 'mailer']]],
            'corrugated-e' => ['E-flute', 'board', ['group' => 'Corrugated Board', 'thicknessMm' => 1.5, 'sortOrder' => 160, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.9, 'bumpScale' => 0.18, 'constructions' => ['tray', 'mailer', 'corrugated']]],
            'corrugated-b' => ['B-flute', 'board', ['group' => 'Corrugated Board', 'thicknessMm' => 3.0, 'sortOrder' => 170, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.92, 'bumpScale' => 0.2, 'constructions' => ['mailer', 'corrugated']]],
            'corrugated-c' => ['C-flute', 'board', ['group' => 'Corrugated Board', 'thicknessMm' => 4.0, 'sortOrder' => 171, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.92, 'bumpScale' => 0.2, 'constructions' => ['tray']]],
            'corrugated-be' => ['BE-flute', 'board', ['group' => 'Corrugated Board', 'thicknessMm' => 4, 'sortOrder' => 172, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.92, 'bumpScale' => 0.2, 'constructions' => ['tray']]],
            'corrugated-a' => ['A-flute', 'board', ['group' => 'Corrugated Board', 'thicknessMm' => 5.0, 'sortOrder' => 173, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.92, 'bumpScale' => 0.2, 'constructions' => ['tray']]],
            'corrugated-custom' => ['Custom corrugated board', 'board', ['group' => 'Corrugated Board', 'customizable' => true, 'sortOrder' => 180, 'outside' => '#c8a27a', 'inside' => '#b98f63', 'roughness' => 0.9, 'bumpScale' => 0.18, 'constructions' => ['tray', 'mailer', 'corrugated']]],

            // Greyboard: the board inside a rigid box
            'greyboard-1-5' => ['1.5mm greyboard', 'greyboard', ['group' => 'Greyboard', 'thicknessMm' => 1.5, 'sortOrder' => 191, 'outside' => '#a8a59e', 'inside' => '#a8a59e', 'roughness' => 0.95, 'bumpScale' => 0.1, 'constructions' => ['rigid']]],
            'greyboard-2' => ['2mm greyboard', 'greyboard', ['group' => 'Greyboard', 'thicknessMm' => 2, 'sortOrder' => 192, 'outside' => '#a8a59e', 'inside' => '#a8a59e', 'roughness' => 0.95, 'bumpScale' => 0.1, 'constructions' => ['rigid']]],
            'greyboard-2-5' => ['2.5mm greyboard', 'greyboard', ['group' => 'Greyboard', 'thicknessMm' => 2.5, 'sortOrder' => 193, 'outside' => '#a8a59e', 'inside' => '#a8a59e', 'roughness' => 0.95, 'bumpScale' => 0.1, 'constructions' => ['rigid']]],
            'greyboard-3' => ['3mm greyboard', 'greyboard', ['group' => 'Greyboard', 'thicknessMm' => 3, 'sortOrder' => 194, 'outside' => '#a8a59e', 'inside' => '#a8a59e', 'roughness' => 0.95, 'bumpScale' => 0.1, 'constructions' => ['rigid']]],

            // Specialty & Rigid wraps
            'transparent' => ['Transparent', 'board', ['group' => 'Specialty', 'sortOrder' => 190, 'outside' => '#e6f0f7', 'inside' => '#e6f0f7', 'roughness' => 0.15, 'bumpScale' => 0, 'constructions' => ['folding']]],
            'wrap-paper' => ['Wrap Paper', 'wrap', ['group' => 'Rigid & Wrap', 'sortOrder' => 200, 'outside' => '#f4f1ea', 'inside' => '#e9e4d8', 'roughness' => 0.68, 'bumpScale' => 0.08, 'constructions' => ['rigid']]],
            'linen' => ['Linen', 'wrap', ['group' => 'Rigid & Wrap', 'sortOrder' => 210, 'outside' => '#ede7dc', 'inside' => '#e2dacb', 'roughness' => 0.88, 'bumpScale' => 0.35, 'constructions' => ['rigid']]],
            'leatherette' => ['Leatherette', 'wrap', ['group' => 'Rigid & Wrap', 'sortOrder' => 220, 'outside' => '#2b2d34', 'inside' => '#3a3d45', 'roughness' => 0.56, 'bumpScale' => 0.45, 'constructions' => ['rigid']]],
        ];
    }

    /** @return array<string, array{0: string, 1: string}> */
    private function icons(): array
    {
        $ink = self::INK;
        $line = 'fill="none" stroke="'.$ink.'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

        return [
            'This side up' => ['Handling', '<path '.$line.' d="M7 20V5M4 8l3-3 3 3M17 20V5M14 8l3-3 3 3"/><path '.$line.' d="M3 21h18"/>'],
            'Fragile' => ['Handling', '<path '.$line.' d="M7 3h10l-1 6a4 4 0 0 1-8 0L7 3zM12 13v7M8 21h8"/><path '.$line.' d="M11 3l1.5 3-2 2"/>'],
            'Keep dry' => ['Handling', '<path '.$line.' d="M3 12a9 9 0 0 1 18 0H3zM12 12v6a2 2 0 0 0 4 0"/><path '.$line.' d="M6 4l-1 2M10 2.5l-.5 1.5M18 4l1 2"/>'],
            'Recyclable' => ['Eco', '<path '.$line.' d="M9 5.5l3-3 3 3M12 2.5v7M4.5 15l-1.5 4h4.5M3 19l5-8.5M19.5 15l1.5 4h-4.5M21 19l-5-8.5M8 21h8"/>'],
            'Leaf' => ['Eco', '<path '.$line.' d="M5 19c0-8 5-14 15-15-1 10-7 15-15 15zM5 19l8-8"/>'],
            'Heart' => ['Decorative', '<path fill="'.$ink.'" d="M12 20.5l-1.4-1.3C5.4 14.6 2 11.5 2 7.7 2 4.6 4.4 2.2 7.5 2.2c1.7 0 3.4.8 4.5 2.1 1.1-1.3 2.8-2.1 4.5-2.1 3.1 0 5.5 2.4 5.5 5.5 0 3.8-3.4 6.9-8.6 11.5L12 20.5z"/>'],
            'Star' => ['Decorative', '<path fill="'.$ink.'" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/>'],
            'Badge check' => ['Decorative', '<circle '.$line.' cx="12" cy="12" r="9"/><path '.$line.' d="M8 12.5l2.5 2.5L16 9.5"/>'],
            'Box' => ['Shipping', '<path '.$line.' d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5v-9zM3 7.5l9 4.5 9-4.5M12 12v9"/>'],
            'Truck' => ['Shipping', '<path '.$line.' d="M2 6h11v10H2zM13 9h4l4 4v3h-8zM6 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01"/>'],
        ];
    }

    /** @return array<string, array{0: string, 1: string, 2: string}> */
    private function patterns(): array
    {
        $ink = self::INK;

        return [
            'Polka dots' => ['Geometric', '0 0 20 20', '<circle cx="5" cy="5" r="2.2" fill="'.$ink.'"/><circle cx="15" cy="15" r="2.2" fill="'.$ink.'"/>'],
            'Diagonal stripes' => ['Geometric', '0 0 20 20', '<path d="M-5 5L5-5M0 20L20 0M15 25L25 15" stroke="'.$ink.'" stroke-width="3"/>'],
            'Grid' => ['Geometric', '0 0 20 20', '<path d="M0 10h20M10 0v20" stroke="'.$ink.'" stroke-width="1.2" fill="none"/>'],
            'Chevron' => ['Geometric', '0 0 24 12', '<path d="M0 10l6-6 6 6 6-6 6 6" stroke="'.$ink.'" stroke-width="2" fill="none"/>'],
            'Waves' => ['Organic', '0 0 40 12', '<path d="M0 6c5-6 10-6 20 0s15 6 20 0" stroke="'.$ink.'" stroke-width="1.6" fill="none"/>'],
        ];
    }
}
