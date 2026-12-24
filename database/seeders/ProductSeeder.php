<?php

namespace Database\Seeders;

use App\Models\Material;
use App\Models\Product;
use Illuminate\Database\Seeder;

class ProductSeeder extends Seeder
{
    public function run(): void
    {
        $products = [
            [
                'name' => 'Mailer Box',
                'slug' => 'mailer-box',
                'style' => 'mailer',
                'construction' => 'corrugated',
                'default_params' => ['style' => 'mailer', 'length' => 300, 'width' => 200, 'depth' => 60, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'corrugated'],
            ],
            [
                'name' => 'Reverse Tuck Box',
                'slug' => 'reverse-tuck',
                'style' => 'reverse-tuck',
                'construction' => 'folding',
                'default_params' => ['style' => 'reverse-tuck', 'length' => 100, 'width' => 60, 'depth' => 140, 'thickness' => 0.4, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Straight Tuck Box',
                'slug' => 'straight-tuck',
                'style' => 'straight-tuck',
                'construction' => 'folding',
                'default_params' => ['style' => 'straight-tuck', 'length' => 100, 'width' => 60, 'depth' => 140, 'thickness' => 0.4, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Burger Box',
                'slug' => 'burger-box',
                'style' => 'burger',
                'construction' => 'folding',
                'default_params' => ['style' => 'burger', 'length' => 115, 'width' => 115, 'depth' => 85, 'thickness' => 0.4, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Open Tray',
                'slug' => 'tray',
                'style' => 'tray',
                'construction' => 'folding',
                'default_params' => ['style' => 'tray', 'length' => 180, 'width' => 120, 'depth' => 45, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Box Sleeve',
                'slug' => 'sleeve',
                'style' => 'sleeve',
                'construction' => 'folding',
                'default_params' => ['style' => 'sleeve', 'length' => 55, 'width' => 20, 'depth' => 105, 'thickness' => 0.35, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Rigid Lid & Base',
                'slug' => 'rigid-lid-base',
                'style' => 'rigid-lid-base',
                'construction' => 'rigid',
                'default_params' => [
                    'style' => 'rigid-lid-base',
                    'length' => 200,
                    'width' => 150,
                    'depth' => 60,
                    'thickness' => 2.0,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2.0, 'turnIn' => 15, 'lidDepth' => 30, 'lidClearance' => 1.5],
                ],
            ],
            [
                'name' => 'Rigid Magnetic Closure',
                'slug' => 'rigid-magnetic',
                'style' => 'rigid-magnetic',
                'construction' => 'rigid',
                'default_params' => [
                    'style' => 'rigid-magnetic',
                    'length' => 220,
                    'width' => 160,
                    'depth' => 70,
                    'thickness' => 2.0,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2.0, 'turnIn' => 18, 'magnet' => true],
                ],
            ],
            [
                'name' => 'Rigid Drawer Box',
                'slug' => 'rigid-drawer',
                'style' => 'rigid-drawer',
                'construction' => 'rigid',
                'default_params' => [
                    'style' => 'rigid-drawer',
                    'length' => 180,
                    'width' => 120,
                    'depth' => 45,
                    'thickness' => 2.0,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2.0, 'turnIn' => 16, 'lidClearance' => 1.5, 'ribbonPull' => true],
                ],
            ],
            [
                'name' => 'Square Drawer Gift Box',
                'slug' => 'square-drawer-gift-box',
                'style' => 'rigid-drawer',
                'construction' => 'rigid',
                'default_params' => ['style' => 'rigid-drawer', 'length' => 210, 'width' => 210, 'depth' => 60, 'thickness' => 2, 'unit' => 'mm', 'construction' => 'rigid', 'rigid' => ['boardThickness' => 2, 'turnIn' => 16, 'lidClearance' => 1.5, 'ribbonPull' => true]],
            ],
            [
                'name' => 'Long Sleeve Gift Drawer Box',
                'slug' => 'long-sleeve-drawer-gift-box',
                'style' => 'long-sleeve-drawer',
                'construction' => 'rigid',
                // Pacdora 360210, DXF at 304 x 84 x 84 mm on 2 mm greyboard (2026-12-24):
                // rigid drawer tube with a shorter sleeve sliding over it.
                'default_params' => ['style' => 'long-sleeve-drawer', 'length' => 304, 'width' => 84, 'depth' => 84, 'thickness' => 2, 'unit' => 'mm', 'construction' => 'rigid', 'rigid' => ['boardThickness' => 2, 'turnIn' => 30, 'lidClearance' => 1], 'flapSizes' => ['standard' => true]],
            ],
            [
                'name' => 'Sleeve Drawer Perfume Box',
                'slug' => 'sleeve-drawer-perfume-box',
                'style' => 'rigid-drawer',
                'construction' => 'rigid',
                // Pacdora 36201105 DXF 170 x 130 x 35 mm, board 2 mm, five sheets.
                'default_params' => ['style' => 'rigid-drawer', 'length' => 170, 'width' => 130, 'depth' => 35, 'thickness' => 2, 'unit' => 'mm', 'construction' => 'rigid', 'rigid' => ['boardThickness' => 2, 'turnIn' => 20, 'lidClearance' => 1.5]],
            ],
            [
                'name' => 'FEFCO Five panel folder (FPF)',
                'slug' => 'fefco-0409-gift',
                'style' => 'fefco-0409',
                'construction' => 'corrugated',
                'default_params' => ['style' => 'fefco-0409', 'length' => 305, 'width' => 202, 'depth' => 62, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'corrugated'],
            ],
            [
                'name' => 'FEFCO 0421 Tray with Hinged Lid',
                'slug' => 'fefco-0421-tray-hinged-lid',
                'style' => 'fefco-0421',
                'construction' => 'corrugated',
                // Pacdora 150040 DXF: 310 x 203.5 x 62 mm, E-flute 1.5 mm.
                'default_params' => ['style' => 'fefco-0421', 'length' => 310, 'width' => 203.5, 'depth' => 62, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'corrugated'],
            ],
            [
                'name' => 'Barbie favor box',
                'slug' => 'barbie-favor-box',
                'style' => 'barbie-favor-112100',
                'construction' => 'folding',
                'default_params' => ['style' => 'barbie-favor-112100', 'length' => 150, 'width' => 93, 'depth' => 350, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Barbie gift box',
                'slug' => 'barbie-gift-box',
                'style' => 'barbie-gift',
                'construction' => 'folding',
                'default_params' => ['style' => 'barbie-gift', 'length' => 120, 'width' => 60, 'depth' => 180, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Custom Dimensions Tray Boxes Handle',
                'slug' => 'tray-boxes-handle',
                'style' => 'tray-handles',
                'construction' => 'folding',
                'default_params' => ['style' => 'tray-handles', 'length' => 91, 'width' => 61, 'depth' => 41, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'House Gift Box',
                'slug' => 'house-gift-box',
                'style' => 'house-gift',
                'construction' => 'folding',
                'default_params' => ['style' => 'house-gift', 'length' => 140, 'width' => 125, 'depth' => 105, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Square Double opening perfume box',
                'slug' => 'square-double-opening-perfume-box',
                'style' => 'rigid-lid-base',
                'construction' => 'rigid',
                'default_params' => ['style' => 'rigid-lid-base', 'length' => 230, 'width' => 220, 'depth' => 60, 'thickness' => 2, 'unit' => 'mm', 'construction' => 'rigid', 'rigid' => ['boardThickness' => 2, 'turnIn' => 20, 'lidClearance' => 1.9, 'reference' => 'square-double-opening-perfume']],
            ],
            [
                'name' => 'Deep Square Perfume Box',
                'slug' => 'deep-square-perfume-box',
                'style' => 'rigid-shoulder',
                'construction' => 'rigid',
                // Pacdora 36018007: 230 x 220 x 60 mm Manufacture, 2 mm board,
                // 20 mm turn-ins, 25 mm lid, interior frame 23 mm above the base.
                'default_params' => ['style' => 'rigid-shoulder', 'length' => 230, 'width' => 220, 'depth' => 60, 'thickness' => 2, 'unit' => 'mm', 'construction' => 'rigid', 'rigid' => ['boardThickness' => 2, 'turnIn' => 20, 'lidDepth' => 25, 'shoulderHeight' => 23]],
            ],
            [
                'name' => 'Rigid Shoulder & Neck',
                'slug' => 'rigid-shoulder',
                'style' => 'rigid-shoulder',
                'construction' => 'rigid',
                'default_params' => [
                    'style' => 'rigid-shoulder',
                    'length' => 180,
                    'width' => 130,
                    'depth' => 75,
                    'thickness' => 2.0,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2.0, 'turnIn' => 18, 'lidDepth' => 35, 'lidClearance' => 1.5, 'shoulderHeight' => 20],
                ],
            ],
            [
                'name' => 'Rigid Book Style',
                'slug' => 'rigid-book',
                'style' => 'rigid-book',
                'construction' => 'rigid',
                'default_params' => [
                    'style' => 'rigid-book',
                    'length' => 210,
                    'width' => 150,
                    'depth' => 55,
                    'thickness' => 2.0,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2.0, 'turnIn' => 18],
                ],
            ],
            [
                'name' => 'Cake Paper Bag',
                'slug' => 'cake-paper-bag',
                'style' => 'cake-bag',
                'construction' => 'folding',
                // Pacdora 18022001: 6.2992 × 3.9606 × 3.9606 in.
                'default_params' => ['style' => 'cake-bag', 'length' => 160, 'width' => 100.6, 'depth' => 100.6, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Tuck Top Display Box',
                'slug' => 'tuck-top-display-box',
                'style' => 'tuck-top-display',
                'construction' => 'folding',
                // Pacdora 15130001: 4.0551 × 4.2126 × 2.874 in.
                'default_params' => ['style' => 'tuck-top-display', 'length' => 103, 'width' => 107, 'depth' => 73, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Open Square Mailer Box',
                'slug' => 'open-square-mailer-box',
                'style' => 'square-mailer',
                'construction' => 'folding',
                // Pacdora 15001001: 5.9055 × 5.9055 × 1.9685 in, E-flute.
                'default_params' => ['style' => 'square-mailer', 'length' => 150, 'width' => 150, 'depth' => 50, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Gift Sleeve Box',
                'slug' => 'gift-sleeve-box',
                'style' => 'gift-sleeve',
                'construction' => 'folding',
                // Pacdora 128022: 7.8976 × 4.3543 × 2.0079 in, 350g white board.
                'default_params' => ['style' => 'gift-sleeve', 'length' => 200.6, 'width' => 110.6, 'depth' => 51, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Tuck-End Round Lock Box',
                'slug' => 'tuck-round-lock',
                'style' => 'tuck-round-lock',
                'construction' => 'folding',
                // Pacdora 110080, Manufacture dimensions 230 x 10 x 310 mm on 350g white (public page + free DXF, 2026-12-23).
                'default_params' => ['style' => 'tuck-round-lock', 'length' => 230, 'width' => 10, 'depth' => 310, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Tuck End Box Snap Lock',
                'slug' => 'tuck-end-box-snap-lock',
                'style' => 'tuck-snap-lock',
                'construction' => 'folding',
                // Pacdora 156004, signed-in DXF 2026-12-24: 162.5 x 102 x 82 mm.
                'default_params' => ['style' => 'tuck-snap-lock', 'length' => 162.5, 'width' => 102, 'depth' => 82, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Back Open Box Auto Lock Bottom',
                'slug' => 'back-open-auto-lock',
                'style' => 'back-open-auto-lock',
                'construction' => 'folding',
                // Pacdora 106010: 350g white, Manufacture dimensions (public page 2026-12-24);
                // recorded size 120.6 x 60.6 x 161.6 mm. No DXF in browser_downloads this run.
                'default_params' => ['style' => 'back-open-auto-lock', 'length' => 120.6, 'width' => 60.6, 'depth' => 161.6, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Macaron Box',
                'slug' => 'macaron-box',
                'style' => 'macaron',
                'construction' => 'folding',
                // Pacdora 10263003: 2.3622 × 2.3622 × 7.0866 in, 350g white board.
                'default_params' => ['style' => 'macaron', 'length' => 60, 'width' => 60, 'depth' => 180, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Cube Folding Box',
                'slug' => 'cube-folding-box',
                'style' => 'cube',
                'construction' => 'folding',
                // Pacdora 101612: 3.9606 × 3.9606 × 3.6063 in.
                'default_params' => ['style' => 'cube', 'length' => 100.6, 'width' => 100.6, 'depth' => 91.6, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Luxury Box with Lid',
                'slug' => 'luxury-box-with-lid',
                'style' => 'rigid-lid-base',
                'construction' => 'rigid',
                // Pacdora 366010: 7.0866 × 3.937 × 1.5748 in.
                'default_params' => [
                    'style' => 'rigid-lid-base',
                    'length' => 180,
                    'width' => 100,
                    'depth' => 40,
                    'thickness' => 2,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2, 'turnIn' => 15, 'lidClearance' => 1.4],
                ],
            ],
            [
                'name' => 'Hand Cream Box with Lid',
                'slug' => 'hand-cream-box-with-lid',
                'style' => 'rigid-lid-base',
                'construction' => 'rigid',
                // Pacdora 36601008 (not 366010): 180 x 120 x 55 mm, 2 mm greyboard, DXF-measured.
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
            ],
            [
                'name' => 'Magnetic Gift Box',
                'slug' => 'magnetic-gift-box',
                'style' => 'rigid-magnetic-gift',
                'construction' => 'rigid',
                // Inside size (Pacdora 36101102: 11.8898 × 8.4646 × 2.9921 in with its boards).
                'default_params' => [
                    'style' => 'rigid-magnetic-gift',
                    'length' => 184,
                    'width' => 104,
                    'depth' => 42.15,
                    'thickness' => 2,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 2, 'turnIn' => 30, 'lidClearance' => 1.5, 'magnet' => true],
                ],
            ],
            [
                'name' => 'Flip Top Magnetic Perfume Box',
                'slug' => 'flip-top-magnetic-perfume-box',
                'style' => 'rigid-flip-magnetic',
                'construction' => 'rigid',
                // Pacdora 36101109 DXF 184 x 130 x 42.15 mm, board 2 mm; depth is inside (42.15-2).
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
            ],
            [
                'name' => 'Double Door Open Luxury Box',
                'slug' => 'double-door-open-luxury-box',
                'style' => 'rigid-double-door-open',
                'construction' => 'rigid',
                // 362080 manufacture size 123 × 103 × 41.5 mm; the generator uses inside size.
                'default_params' => [
                    'style' => 'rigid-double-door-open', 'length' => 120, 'width' => 100, 'depth' => 40,
                    'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 1.5, 'turnIn' => 15, 'lidClearance' => 1.4],
                ],
            ],
            [
                'name' => 'Double Door Rigid Gift Box',
                'slug' => 'double-door-rigid-gift-box',
                'style' => 'rigid-double-door',
                'construction' => 'rigid',
                // Inside size (Pacdora 362081: 4.8425 × 4.0551 × 1.6339 in with its boards).
                'default_params' => [
                    'style' => 'rigid-double-door',
                    'length' => 120,
                    'width' => 100,
                    'depth' => 40,
                    'thickness' => 1.5,
                    'unit' => 'mm',
                    'construction' => 'rigid',
                    'rigid' => ['boardThickness' => 1.5, 'turnIn' => 15, 'lidClearance' => 1.4],
                ],
            ],
            [
                'name' => 'Full Overlap Carton (0203)',
                'slug' => 'full-overlap',
                'style' => 'full-overlap',
                'construction' => 'corrugated',
                'default_params' => ['style' => 'full-overlap', 'length' => 300, 'width' => 200, 'depth' => 150, 'thickness' => 3, 'unit' => 'mm', 'construction' => 'corrugated'],
            ],
            [
                'name' => 'Half Slotted Carton (0200)',
                'slug' => 'half-slotted',
                'style' => 'half-slotted',
                'construction' => 'corrugated',
                'default_params' => ['style' => 'half-slotted', 'length' => 300, 'width' => 200, 'depth' => 150, 'thickness' => 3, 'unit' => 'mm', 'construction' => 'corrugated'],
            ],
            [
                'name' => 'Five Panel Folder (0410)',
                'slug' => 'five-panel-folder',
                'style' => 'five-panel-folder',
                'construction' => 'corrugated',
                'default_params' => ['style' => 'five-panel-folder', 'length' => 400, 'width' => 120, 'depth' => 80, 'thickness' => 3, 'unit' => 'mm', 'construction' => 'corrugated'],
            ],
            [
                'name' => 'Seal End Box',
                'slug' => 'seal-end',
                'style' => 'seal-end',
                'construction' => 'folding',
                'default_params' => ['style' => 'seal-end', 'length' => 120, 'width' => 80, 'depth' => 150, 'thickness' => 0.4, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Popcorn Box',
                'slug' => 'popcorn-box',
                'style' => 'popcorn',
                'construction' => 'folding',
                // Length × width = the foot; depth = a wall's height (the tub widens to the top).
                'default_params' => ['style' => 'popcorn', 'length' => 64, 'width' => 64, 'depth' => 106, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Roofing Cord Buckle Bottom Box',
                'slug' => 'roofing-cord-buckle-bottom-box',
                'style' => 'cord-gable',
                'construction' => 'folding',
                // Depth = the walls, up to the roof (Pacdora 112047: 2.7559 × 1.9685 × 2.3622 in).
                'default_params' => ['style' => 'cord-gable', 'length' => 70, 'width' => 50, 'depth' => 60, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Flip Top Gift Box',
                'slug' => 'flip-top-gift-box',
                'style' => 'flip-top-gift',
                'construction' => 'folding',
                // E-flute, crease to crease (Pacdora 15001103: 11.9685 × 11.9685 × 3.9764 in).
                'default_params' => ['style' => 'flip-top-gift', 'length' => 304, 'width' => 304, 'depth' => 101, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Buttonhole Ampoule Box Dieline',
                'slug' => 'buttonhole-ampoule-box',
                'style' => 'buttonhole-ampoule',
                'construction' => 'folding',
                'default_params' => ['style' => 'buttonhole-ampoule', 'length' => 44, 'width' => 39, 'depth' => 60, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Custom Dimensions Flip Top Boxes Flip Covers Dieline',
                'slug' => 'custom-dimensions-flip-top-flip-covers',
                'style' => 'flip-cover-151070',
                'construction' => 'corrugated',
                'default_params' => ['style' => 'flip-cover-151070', 'length' => 302, 'width' => 205.5, 'depth' => 52, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'corrugated'],
            ],
            [
                'name' => 'Flip Top Box with Handle',
                'slug' => 'flip-top-box-with-handle-156200',
                'style' => 'flip-top-handle',
                'construction' => 'corrugated',
                // Pacdora 156200, E-flute (DXF 2026-12-24: 305 × 205.5 × 100.5 mm).
                'default_params' => ['style' => 'flip-top-handle', 'length' => 305, 'width' => 205.5, 'depth' => 100.5, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'corrugated'],
            ],
            [
                'name' => 'Custom Dimensions Boxes with Lid',
                'slug' => 'custom-dimensions-boxes-with-lid',
                'style' => 'hex-lid-base',
                'construction' => 'folding',
                // A hexagon sized by its side and height, crease to crease (Pacdora 161080: 2.4252 × 1.7953 in, 350g white).
                'default_params' => ['style' => 'hex-lid-base', 'length' => 61.6, 'width' => 61.6, 'depth' => 45.6, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Box with Lid',
                'slug' => 'box-with-lid',
                'style' => 'lock-lid-base',
                'construction' => 'folding',
                // Two trays whose walls lock with tabs, crease to crease (Pacdora 160024: 11.8898 × 11.8898 × 9.8819 in, E-flute).
                'default_params' => ['style' => 'lock-lid-base', 'length' => 302, 'width' => 302, 'depth' => 251, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Tree-shaped Holiday Box',
                'slug' => 'tree-shaped-holiday-box',
                'style' => 'tree-holiday',
                'construction' => 'folding',
                // Two pieces (body and lid), tree panels plus perimeter band, Manufacture (Pacdora 181600: 180 x 200 x 60 mm, 350g white).
                'default_params' => ['style' => 'tree-holiday', 'length' => 180, 'width' => 200, 'depth' => 60, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Boxes with Lid (Flower Types)',
                'slug' => 'boxes-with-lid-flower-types',
                'style' => 'flower-lid-base',
                'construction' => 'folding',
                // Scalloped flower-petal lid over a double-wall base tray, Manufacture size
                // (Pacdora 163020: 3.9606 in cube, 350g white; corrugated disabled there).
                'default_params' => ['style' => 'flower-lid-base', 'length' => 100.6, 'width' => 100.6, 'depth' => 100.6, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Four-sided Corner Flip Top Box',
                'slug' => 'four-sided-corner-flip-top-box',
                'style' => 'four-sided-corner-flip-top',
                'construction' => 'folding',
                // Pacdora 151240 factory DXF: Manufacture 120 mm cube on white
                // board t = 0.5 mm (350g white).
                'default_params' => ['style' => 'four-sided-corner-flip-top', 'length' => 120, 'width' => 120, 'depth' => 120, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Box with Lid (Body Lotion)',
                'slug' => 'box-with-lid-body-lotion',
                'style' => 'lotion-lid-36601009',
                'construction' => 'rigid',
                // Pacdora 36601009 DXF: 180 x 100 x 40 mm inside, 2 mm board,
                // turn-in 15, lid clearance 1.4, four parts (board + wrap x2).
                'default_params' => ['style' => 'lotion-lid-36601009', 'length' => 180, 'width' => 100, 'depth' => 40, 'thickness' => 2, 'unit' => 'mm', 'construction' => 'rigid', 'rigid' => ['boardThickness' => 2, 'turnIn' => 15, 'lidClearance' => 1.4]],
            ],
            [
                'name' => 'Square Box with Lid',
                'slug' => 'square-box-with-lid',
                'style' => 'square-lid-base',
                'construction' => 'folding',
                // Hinged lid with tuck, half side walls and a double divider
                // (Pacdora 188260: 120 x 120 x 161 mm, 350g white, DXF-verified).
                'default_params' => ['style' => 'square-lid-base', 'length' => 120, 'width' => 120, 'depth' => 161, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Variable Quantity Polygonal Box with Lid',
                'slug' => 'variable-quantity-polygonal-box-with-lid',
                'style' => 'polygonal-lid-181220',
                'construction' => 'folding',
                // Pentagonal tube with a separate lid cap (Pacdora 181220 DXF: L60 apothem x H180, white 0.5; materials unverified).
                'default_params' => ['style' => 'polygonal-lid-181220', 'length' => 60, 'width' => 60, 'depth' => 180, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Boxes with Lid (Double Ears)',
                'slug' => 'boxes-with-lid-double-ears',
                'style' => 'double-ears-lid-base',
                'construction' => 'folding',
                // Double-wall lid and base trays, two corner ears per corner, Manufacture size
                // (Pacdora 161013: 202.6 x 201.6 x 40.6 mm, 350g white, DXF 2026-12-24).
                'default_params' => ['style' => 'double-ears-lid-base', 'length' => 202.6, 'width' => 201.6, 'depth' => 40.6, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Open Gift Box',
                'slug' => 'open-gift-box',
                'style' => 'rigid-open-gift',
                'construction' => 'rigid',
                // Peaked-flap rigid cover over a tray, six sheets (Pacdora 36011001:
                // 184 x 104 x 42 mm, 2 mm greyboard with wrap paper, from its DXF).
                'default_params' => ['style' => 'rigid-open-gift', 'length' => 184, 'width' => 104, 'depth' => 42, 'thickness' => 2, 'unit' => 'mm', 'construction' => 'rigid', 'rigid' => ['boardThickness' => 2, 'turnIn' => 15]],
            ],
            [
                'name' => 'Easy Flip Top Box',
                'slug' => 'easy-flip-top-box',
                'style' => 'flip-top-easy',
                'construction' => 'folding',
                // The top shuts in two halves over hooks, without glue, crease to crease (Pacdora 152210: 3.9606 × 5.9291 × 3.9803 in, 350g white).
                'default_params' => ['style' => 'flip-top-easy', 'length' => 100.6, 'width' => 150.6, 'depth' => 101.1, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Packaging Renovate Box',
                'slug' => 'packaging-renovate-box',
                'style' => 'flip-top-renovate',
                'construction' => 'folding',
                // Pacdora 157080, Manufacture dimensions 150 x 60 x 60 mm on 350g white (public page + DXF, 2026-12-23).
                'default_params' => ['style' => 'flip-top-renovate', 'length' => 150, 'width' => 60, 'depth' => 60, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Flip Top Rectangle Packaging Box',
                'slug' => 'flip-top-rectangle-150083',
                'style' => 'flip-top-rectangle-150083',
                'construction' => 'folding',
                // Pacdora 150083, Manufacture dimensions 150 x 150 x 80 mm on 350g white (DXF, 2026-12-24).
                'default_params' => ['style' => 'flip-top-rectangle-150083', 'length' => 150, 'width' => 150, 'depth' => 80, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Drawer Gift Box',
                'slug' => 'drawer-gift-box-36021001',
                'style' => 'drawer-gift-36021001',
                'construction' => 'rigid',
                // Pacdora 36021001, Manufacture dimensions 185 x 133 x 100 mm on 2 mm board (signed-in DXF, 2026-12-24): six rigid pieces, drawer tube in a shorter case tube.
                'default_params' => ['style' => 'drawer-gift-36021001', 'length' => 185, 'width' => 133, 'depth' => 100, 'thickness' => 2, 'unit' => 'mm', 'construction' => 'rigid', 'rigid' => ['boardThickness' => 2, 'turnIn' => 25, 'lidClearance' => 2]],
            ],
            [
                'name' => 'Octagon Flip Top Box',
                'slug' => 'octagon-flip-top',
                'style' => 'octagon-flip-top',
                'construction' => 'corrugated',
                // Pacdora 158080, fixed Manufacture size on 1.5 mm E-flute.
                'default_params' => ['style' => 'octagon-flip-top', 'length' => 250, 'width' => 250, 'depth' => 50, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'corrugated'],
            ],
            [
                'name' => 'Hanging Display Box',
                'slug' => 'hanging-display-box',
                'style' => 'hanging-display',
                'construction' => 'folding',
                // A tuck end box whose back opens, with a hang tab on its top wall, crease to crease (Pacdora 102660: 4.7244 × 1.5748 × 7.0866 in, 350g white).
                'default_params' => ['style' => 'hanging-display', 'length' => 120, 'width' => 40, 'depth' => 180, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Square Hanging Toy Box with Window',
                'slug' => 'square-hanging-toy-box-with-window',
                'style' => 'hook-window',
                'construction' => 'folding',
                // A tuck end box with a window in its front and a two ply hang tab on its back, crease to crease (Pacdora 102622: 4.0157 × 4.0157 × 4.0157 in, 350g white).
                'default_params' => ['style' => 'hook-window', 'length' => 102, 'width' => 102, 'depth' => 102, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Hanging fish-shaped box',
                'slug' => 'hanging-fish-shaped-box',
                'style' => 'fish-hang',
                'construction' => 'folding',
                // A flat fish with a fin, and a tail with a hanging hole, plus a head piece cut apart, crease to crease (Pacdora 189020: 3.1732 × 0.811 × 7.1102 in, 350g white).
                'default_params' => ['style' => 'fish-hang', 'length' => 80.6, 'width' => 20.6, 'depth' => 180.6, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Custom Dimensions Inserts/Dividers One-Piece',
                'slug' => 'custom-dimensions-inserts-dividers-one-piece',
                'style' => 'insert-divider',
                'construction' => 'folding',
                // A ring of eight panels round a square hole that folds into two cells, one up and one down, crease to crease (Pacdora 311050: 2.0472 × 1.2598 × 1.6142 in, E-flute).
                'default_params' => ['style' => 'insert-divider', 'length' => 52, 'width' => 32, 'depth' => 41, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Custom Dimensions Inserts/Dividers Folds',
                'slug' => 'custom-dimensions-inserts-dividers-folds',
                'style' => 'divider-folds',
                'construction' => 'folding',
                // Two bases joined by a folded central divider strip with tie straps, crease to crease (Pacdora 311030 DXF: 202 x 154 x 52 mm, B-flute corrugated, 3 mm).
                'default_params' => ['style' => 'divider-folds', 'length' => 202, 'width' => 154, 'depth' => 52, 'thickness' => 3, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Custom Dimensions Inserts/Dividers Full-Covered',
                'slug' => 'custom-dimensions-inserts-dividers-full-covered',
                'style' => 'insert-covered',
                'construction' => 'folding',
                // A covered block with a hollow tube at each end, its two covers meeting on top, crease to crease (Pacdora 310270: 11.8898 × 7.9528 × 2.4409 in, E-flute).
                'default_params' => ['style' => 'insert-covered', 'length' => 302, 'width' => 202, 'depth' => 62, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Custom Dimensions Inserts/Dividers Supports',
                'slug' => 'custom-dimensions-inserts-dividers-supports',
                'style' => 'insert-support',
                'construction' => 'folding',
                // A platform with a pocket, its walls down round it and a shelf under it, crease to crease on the top (Pacdora 310140: 7.8976 × 3.9606 × 1.9803 in, 350g white paperboard).
                'default_params' => ['style' => 'insert-support', 'length' => 200.6, 'width' => 100.6, 'depth' => 50.3, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Custom Dimensions Tuck End Folding Inserts',
                'slug' => 'custom-dimensions-tuck-end-folding-inserts',
                'style' => 'insert-tuck',
                'construction' => 'folding',
                // A base with a hollow tube at each end, shut by a lid with a front, a tuck under the base and side flaps, crease to crease on the lid (Pacdora 310190: 11.8898 × 7.9528 × 2.0472 in, E-flute).
                'default_params' => ['style' => 'insert-tuck', 'length' => 302, 'width' => 202, 'depth' => 52, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Custom Dimensions Flip Top Boxes Rectangular Inserts',
                'slug' => 'custom-dimensions-flip-top-boxes-rectangular-inserts',
                'style' => 'flip-top-insert',
                'construction' => 'folding',
                // The flip top gift box with an insert on its front wall, crease to crease (Pacdora 150170: 12.3228 × 7.9528 × 2.4409 in, E-flute).
                'default_params' => ['style' => 'flip-top-insert', 'length' => 313, 'width' => 202, 'depth' => 62, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Inserts & Dividers',
                'slug' => 'inserts-dividers',
                'style' => 'inserts-dividers',
                'construction' => 'folding',
                'default_params' => ['style' => 'inserts-dividers', 'length' => 52, 'width' => 52, 'depth' => 150, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Cake Box with Window',
                'slug' => 'cake-box-with-window',
                'style' => 'cake-gable',
                'construction' => 'folding',
                // A pitched roof that ends in a handle, snap-lock bottom, crease to crease (Pacdora 11229001: 8.6614 × 4.3307 × 4.7244 in, 350g white).
                'default_params' => ['style' => 'cake-gable', 'length' => 220, 'width' => 110, 'depth' => 120, 'thickness' => 0.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Custom Dimensions Tuck End Box Variations Hexagon Dieline',
                'slug' => 'custom-dimensions-tuck-end-hexagon',
                'style' => 'hexagon-tuck-variation',
                'construction' => 'folding',
                // Rounded defaults close to the Pacdora reference dimensions.
                'default_params' => ['style' => 'hexagon-tuck-variation', 'length' => 61, 'width' => 160, 'depth' => 61, 'thickness' => 0.35, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Board Game Box with Lid',
                'slug' => 'board-game-box-with-lid',
                'style' => 'roll-lid-base',
                'construction' => 'folding',
                // Two trays with rolled double walls, crease to crease (Pacdora 160160: 14.2126 × 10.2756 × 2.0472 in, E-flute).
                'default_params' => ['style' => 'roll-lid-base', 'length' => 361, 'width' => 261, 'depth' => 52, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Auto-Bottom Box',
                'slug' => 'auto-bottom',
                'style' => 'auto-bottom',
                'construction' => 'folding',
                'default_params' => ['style' => 'auto-bottom', 'length' => 100, 'width' => 60, 'depth' => 140, 'thickness' => 0.4, 'unit' => 'mm', 'construction' => 'folding'],
            ],
            [
                'name' => 'Four Corner Tray',
                'slug' => 'four-corner-tray',
                'style' => 'four-corner-tray',
                'construction' => 'folding',
                'default_params' => ['style' => 'four-corner-tray', 'length' => 180, 'width' => 120, 'depth' => 50, 'thickness' => 1.5, 'unit' => 'mm', 'construction' => 'folding'],
            ],
        ];

        $products = array_merge($products, GiftTuckSeeder::products());
        foreach ($products as $product) {
            Product::updateOrCreate(['slug' => $product['slug']], $product + ['active' => true]);
        }

        $materials = [
            ['name' => 'White SBS / Coated', 'slug' => 'white', 'category' => 'standard', 'properties' => ['color' => '#ffffff', 'roughness' => 0.45]],
            ['name' => 'Natural Kraft', 'slug' => 'kraft', 'category' => 'standard', 'properties' => ['color' => '#c29b6f', 'roughness' => 0.85]],
            ['name' => 'Transparent / Clear', 'slug' => 'transparent', 'category' => 'specialty', 'properties' => ['transmission' => 0.9, 'roughness' => 0.15]],
            ['name' => 'Wrap Paper', 'slug' => 'wrap-paper', 'category' => 'rigid', 'properties' => ['color' => '#f8fafc', 'roughness' => 0.55]],
            ['name' => 'Linen Texture', 'slug' => 'linen', 'category' => 'rigid', 'properties' => ['color' => '#ebe6dd', 'roughness' => 0.8]],
            ['name' => 'Leatherette', 'slug' => 'leatherette', 'category' => 'rigid', 'properties' => ['color' => '#2b2b2b', 'roughness' => 0.65]],
        ];

        foreach ($materials as $material) {
            Material::updateOrCreate(['slug' => $material['slug']], $material + ['active' => true]);
        }
    }
}
