<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    /** Box styles, matching BoxStyle in resources/js/types/design.ts. */
    public const STYLES = [
        'mailer' => 'Mailer',
        'reverse-tuck' => 'Reverse Tuck',
        'straight-tuck' => 'Straight Tuck',
        'macaron' => 'Macaron Box',
        'gift-sleeve' => 'Gift Sleeve Box',
        'tuck-round-lock' => 'Tuck-End Round Lock Box',
        'tuck-snap-lock' => 'Tuck End Box Snap Lock',
        'back-open-auto-lock' => 'Back Open Box Auto Lock Bottom',
        'burger' => 'Burger',
        'tray' => 'Tray',
        'sleeve' => 'Sleeve',
        'rigid-lid-base' => 'Rigid Lid & Base',
        'rigid-magnetic' => 'Rigid Magnetic',
        'rigid-drawer' => 'Rigid Drawer',
        'rigid-shoulder' => 'Rigid Shoulder',
        'rigid-book' => 'Rigid Book',
        'rigid-double-door-open' => 'Double Door Open Luxury Box',
        'rigid-double-door' => 'Rigid Double Door',
        'rigid-magnetic-gift' => 'Magnetic Gift Box',
        'rigid-flip-magnetic' => 'Flip Top Magnetic Perfume Box',
        'rigid-tube' => 'Paper Tube Box (cylinder)',
        'rsc' => 'Shipping Box (FEFCO 0201 / 0200 / 0203)',
        'full-overlap' => 'Full Overlap Carton (0203)',
        'half-slotted' => 'Half Slotted Carton (0200)',
        'five-panel-folder' => 'Five Panel Folder (0410)',
        'seal-end' => 'Seal End Box',
        'auto-bottom' => 'Auto-Bottom Box',
        'four-corner-tray' => 'Four Corner Tray',
        'lid-base' => 'Lid & Base (folding)',
        'fefco-0300' => 'FEFCO 0300 Full Telescope',
        'fefco-0331' => 'FEFCO 0331 Full Telescope Container',
        'self-lock-tray' => 'Self-Locking Tray',
        'hinged-lid-tray' => 'Pizza Box / Bakery Box',
        'drawer' => 'Drawer Box (folding)',
        'gable' => 'Gable Box',
        'fefco-0217' => 'FEFCO 0217 Carrying Handle',
        'carry-handle' => 'Carry Handle Box',
        'flip-top' => 'Flip Top Box',
        'display' => 'Counter Display Box',
        'pillow' => 'Pillow Box',
        'shopping-bag' => 'Paper Shopping Bag',
        'polygon' => 'Hexagon / Octagon Box',
        'hexagon-tuck-variation' => 'Custom Dimensions Tuck End Box Variations Hexagon Dieline',
        'flip-cover-151070' => 'Custom Dimensions Flip Top Boxes Flip Covers Dieline',
        'flip-top-handle' => 'Flip Top Box with Handle',
        'buttonhole-ampoule' => 'Buttonhole Ampoule Box Dieline',
        'fefco-0409' => 'FEFCO Five Panel Folder (FPF)',
        'fefco-0421' => 'FEFCO 0421 Tray with Hinged Lid',
        'barbie-gift' => 'Barbie Gift Box',
        'barbie-favor-112100' => 'Barbie Favor Box',
        'tray-handles' => 'Custom Dimensions Tray Boxes Handle',
        'house-gift' => 'House Gift Box',
        'tuck-tongue-inserts' => 'Custom Dimensions tuck end box variations tongue inserts',
        'tuck-roof-type' => 'Custom Dimensions tuck end box variations roof type',
        'tuck-lid' => 'Custom Dimensions tuck end box variations lid',
        'tuck-lid-110090' => 'Custom Dimensions tuck end box variations lid 110090',
        'tuck-bottom-buckles' => 'Custom Dimensions tuck end box variations bottom buckles',
        'tuck-auto-lock-bottom' => 'Custom Dimensions tuck end box variations auto lock bottom',
        'popcorn' => 'Popcorn Box',
        'cord-gable' => 'Roofing Cord Buckle Bottom Box',
        'cake-bag' => 'Cake Paper Bag',
        'cake-gable' => 'Cake Box with Window',
        'tuck-top-display' => 'Tuck Top Display Box',
        'cube' => 'Cube Folding Box',
        'flip-top-gift' => 'Flip Top Gift Box',
        'square-mailer' => 'Open Square Mailer Box',
        'double-snap-lock' => 'Double Snap Lock Auto Bottom Flip Top Box',
        'inserts-dividers' => 'Inserts & Dividers',
        'flip-top-insert' => 'Flip Top Box with Rectangular Insert',
        'hex-lid-base' => 'Hexagon Box with Lid',
        'roll-lid-base' => 'Double Wall Box with Lid',
        'lock-lid-base' => 'Locking Box with Lid',
        'flower-lid-base' => 'Boxes with Lid (Flower Types)',
        'four-sided-corner-flip-top' => 'Four-sided Corner Flip Top Box',
        'square-lid-base' => 'Square Box with Lid',
        'double-ears-lid-base' => 'Boxes with Lid (Double Ears)',
        'flip-top-easy' => 'Easy Flip Top Box',
        'flip-top-renovate' => 'Packaging Renovate Box',
        'flip-top-rectangle-150083' => 'Flip Top Rectangle Packaging Box',
        'octagon-flip-top' => 'Octagon Flip Top Box',
        'hanging-display' => 'Hanging Display Box',
        'hook-window' => 'Square Hanging Toy Box with Window',
        'fish-hang' => 'Hanging fish-shaped box',
        'insert-divider' => 'Custom Dimensions Inserts/Dividers One-Piece',
        'divider-folds' => 'Custom Dimensions Inserts/Dividers Folds',
        'insert-covered' => 'Custom Dimensions Inserts/Dividers Full-Covered',
        'insert-tuck' => 'Custom Dimensions Tuck End Folding Inserts',
        'insert-support' => 'Custom Dimensions Inserts/Dividers Supports',
        'envelope' => 'Envelope',
        'folder' => 'Presentation Folder',
        'insert' => 'Box Insert',
        'tree-holiday' => 'Tree-shaped Holiday Box',
        'long-sleeve-drawer' => 'Long Sleeve Gift Drawer Box',
        'polygonal-lid-181220' => 'Variable Quantity Polygonal Box with Lid',
        'drawer-gift-36021001' => 'Drawer Gift Box',
    ];

    /**
     * Options each style understands, matching STYLE_OPTIONS in resources/js/lib/dieline/index.ts.
     * The admin form only shows these; a product of one style can be saved with different options
     * to make a variant (e.g. "Window Box" = reverse tuck + window).
     */
    public const STYLE_OPTIONS = [
        'reverse-tuck' => ['bottom', 'hangTab', 'window', 'partyFavor', 'arcOverlap', 'bodyLotion'],
        'straight-tuck' => ['bottom', 'hangTab', 'window'],
        'gable' => ['bottom', 'window'],
        'carry-handle' => ['bottom', 'window'],
        'flip-top' => ['bottom', 'window', 'lockFlipTop'],
        'rsc' => ['flaps'],
        'lid-base' => ['window', 'perfumeLid'],
        'hinged-lid-tray' => ['window'],
        'drawer' => ['window'],
        'rigid-book' => ['doubleDoor'],
        'pillow' => ['window'],
        'shopping-bag' => ['window'],
        'polygon' => ['sides', 'window'],
        'envelope' => ['window'],
        'tuck-round-lock' => ['window'],
        'tuck-snap-lock' => ['window'],
        'back-open-auto-lock' => ['window'],
        'flip-top-renovate' => ['window'],
        'flip-top-rectangle-150083' => ['window'],
        'tuck-lid-110090' => ['window'],
        'insert' => ['holes'],
    ];

    public const BOTTOMS = ['tuck' => 'Tuck', 'snap-lock' => 'Snap lock (1-2-3)', 'auto-lock' => 'Auto lock (crash lock)'];

    public const FLAPS = ['rsc' => 'Flaps meet (RSC, 0201)', 'fol' => 'Full overlap (0203)', 'hsc' => 'Open top (HSC, 0200)'];

    /** What the boxes are used for: the groups of the box library (/boxes/{key}). */
    public const CATEGORIES = [
        'gift' => ['label' => 'Gift & Luxury', 'description' => 'Boxes that make opening them part of the present.'],
        'food' => ['label' => 'Food & Bakery', 'description' => 'From pizza and burgers to cakes and popcorn.'],
        'beauty' => ['label' => 'Beauty & Health', 'description' => 'Cartons for creams, perfumes and medicines.'],
        'retail' => ['label' => 'Retail & Display', 'description' => 'Made to stand out on a shelf, a hook or a counter.'],
        'shipping' => ['label' => 'Shipping & Mailing', 'description' => 'Sturdy boxes that arrive in one piece.'],
        'party' => ['label' => 'Party & Favours', 'description' => 'Small boxes for guests, sweets and celebrations.'],
        'trays' => ['label' => 'Trays & Inserts', 'description' => 'Open trays, and inserts that hold products in place.'],
        'bags' => ['label' => 'Bags & Stationery', 'description' => 'Paper bags, envelopes and folders.'],
    ];

    /** The categories a box (by slug) starts with, until they are set in the admin. */
    public const DEFAULT_CATEGORIES = [
        'mailer-box' => ['shipping', 'gift'],
        'sweet-box' => ['gift'],
        'square-cosmetics-jar-box' => ['gift'],
        'face-cream-open-tuck-end-box' => ['gift'],
        'flip-top-magnetic-gift-box' => ['gift'],
        'drawer-gift-box' => ['gift'],
        'fefco-0427-roll-end-tray' => ['gift'],
        'square-gift-cake-box-with-lid' => ['gift'],
        'double-snap-lock-auto-bottom-flip-top-box' => ['gift'],
        'reverse-tuck' => ['retail', 'beauty'],
        'straight-tuck' => ['retail', 'beauty'],
        'gift-tuck-end-box' => ['gift'],
        'custom-dimensions-tuck-end-hexagon' => ['gift'],
        'custom-dimensions-flip-top-flip-covers' => ['gift'],
        'flip-top-box-with-handle-156200' => ['gift'],
        'buttonhole-ampoule-box' => ['gift'],
        'burger-box' => ['food'],
        'tray' => ['trays', 'food'],
        'sleeve' => ['retail', 'gift', 'food'],
        'rigid-lid-base' => ['gift', 'beauty'],
        'rigid-magnetic' => ['gift', 'beauty'],
        'rigid-drawer' => ['gift', 'beauty'],
        'square-drawer-gift-box' => ['gift'],
        'long-sleeve-drawer-gift-box' => ['gift'],
        'sleeve-drawer-perfume-box' => ['gift', 'beauty'],
        'drawer-gift-box-36021001' => ['gift'],
        'rigid-shoulder' => ['gift', 'beauty'],
        'rigid-book' => ['gift'],
        'double-door-luxury-box' => ['gift'],
        'shipping-box' => ['shipping'],
        'lid-base-box' => ['gift', 'retail'],
        'fefco-0300-full-telescope' => ['gift'],
        'fefco-0331-full-telescope' => ['gift'],
        'perfume-box-with-lid' => ['gift', 'beauty'],
        'self-lock-tray' => ['trays', 'food'],
        'tuck-top-tray' => ['food'],
        'drawer-box' => ['gift', 'retail'],
        'gable-box' => ['food', 'party', 'gift'],
        'fefco-0217-carrying-handle' => ['gift'],
        'carry-handle-box' => ['food', 'trays'],
        'flip-top-box' => ['gift', 'retail'],
        'lock-flip-top-152020' => ['gift'],
        'buttonhole-face-cream-box' => ['gift'],
        'body-lotion-box' => ['gift', 'beauty'],
        'party-favor-box' => ['gift', 'party'],
        'arc-overlap-lids-box' => ['gift'],
        'display-box' => ['retail'],
        'pillow-box' => ['gift', 'party'],
        'shopping-bag' => ['bags', 'gift', 'retail'],
        'hexagon-box' => ['gift', 'party'],
        'octagon-box' => ['gift', 'party'],
        'envelope' => ['bags', 'shipping'],
        'presentation-folder' => ['bags'],
        'box-insert' => ['trays'],
        'auto-lock-bottom-box' => ['retail', 'beauty'],
        'snap-lock-bottom-box' => ['retail', 'beauty'],
        'window-box' => ['retail', 'beauty', 'food'],
        'hanging-window-box' => ['retail'],
        'bakery-window-box' => ['food', 'party'],
        'full-overlap' => ['shipping'],
        'half-slotted' => ['shipping'],
        'five-panel-folder' => ['shipping'],
        'fefco-0409-gift' => ['gift'],
        'fefco-0421-tray-hinged-lid' => ['trays', 'shipping'],
        'barbie-gift-box' => ['gift'],
        'barbie-favor-box' => ['gift', 'party'],
        'tray-boxes-handle' => ['gift'],
        'house-gift-box' => ['gift'],
        'tuck-tongue-inserts' => ['gift'],
        'tuck-roof-type' => ['gift'],
        'tuck-lid' => ['gift'],
        'tuck-lid-110090' => ['gift'],
        'tuck-bottom-buckles' => ['gift'],
        'tuck-auto-lock-bottom' => ['gift'],
        'square-double-opening-perfume-box' => ['gift'],
        'deep-square-perfume-box' => ['gift', 'beauty'],
        'seal-end' => ['food', 'retail'],
        'popcorn-box' => ['food', 'party'],
        'roofing-cord-buckle-bottom-box' => ['gift', 'party'],
        'cake-paper-bag' => ['bags', 'food'],
        'cake-box-with-window' => ['gift', 'food'],
        'flip-top-gift-box' => ['gift'],
        'custom-dimensions-boxes-with-lid' => ['gift'],
        'board-game-box-with-lid' => ['gift'],
        'double-door-open-luxury-box' => ['gift'],
        'double-door-rigid-gift-box' => ['gift'],
        'magnetic-gift-box' => ['gift'],
        'luxury-box-with-lid' => ['gift'],
        'hand-cream-box-with-lid' => ['gift', 'beauty'],
        'tuck-top-display-box' => ['gift'],
        'cube-folding-box' => ['gift'],
        'macaron-box' => ['food', 'gift'],
        'gift-sleeve-box' => ['gift'],
        'tuck-round-lock' => ['gift', 'retail'],
        'tuck-snap-lock' => ['retail', 'beauty'],
        'back-open-auto-lock' => ['retail', 'beauty'],
        'box-with-lid' => ['gift'],
        'boxes-with-lid-flower-types' => ['gift'],
        'four-sided-corner-flip-top-box' => ['gift', 'retail'],
        'easy-flip-top-box' => ['gift', 'retail'],
        'packaging-renovate-box' => ['gift', 'retail'],
        'flip-top-rectangle-150083' => ['gift', 'retail'],
        'octagon-flip-top' => ['gift', 'retail'],
        'hanging-display-box' => ['gift'],
        'square-hanging-toy-box-with-window' => ['gift'],
        'hanging-fish-shaped-box' => ['gift'],
        'custom-dimensions-inserts-dividers-one-piece' => ['trays'],
        'custom-dimensions-inserts-dividers-folds' => ['trays'],
        'custom-dimensions-inserts-dividers-full-covered' => ['trays'],
        'custom-dimensions-tuck-end-folding-inserts' => ['trays'],
        'custom-dimensions-inserts-dividers-supports' => ['trays'],
        'open-square-mailer-box' => ['shipping', 'gift'],
        'inserts-dividers' => ['gift'],
        'custom-dimensions-flip-top-boxes-rectangular-inserts' => ['gift'],
        'auto-bottom' => ['retail', 'beauty'],
        'four-corner-tray' => ['trays', 'food'],
    ];

    protected $fillable = [
        'name',
        'slug',
        'style',
        'construction',
        'default_params',
        'categories',
        'glb_url',
        'thumbnail',
        'active',
    ];

    protected function casts(): array
    {
        return [
            'default_params' => 'array',
            'categories' => 'array',
            'active' => 'boolean',
        ];
    }

    /** Where the boxes' 3D pictures are kept, made by scripts/box-pictures.mjs: public/images/boxes/{slug}.webp. */
    public const PICTURES = 'images/boxes';

    /**
     * The box's picture: the one set for it, else the one made for it ahead (its file's time on the address, so a
     * new picture is fetched again). Null when it has neither: the browser draws it then.
     */
    public function pictureUrl(): ?string
    {
        if ($this->thumbnail) return $this->thumbnail;
        $file = public_path(self::PICTURES.'/'.$this->slug.'.webp');

        return is_file($file) ? '/'.self::PICTURES.'/'.$this->slug.'.webp?v='.filemtime($file) : null;
    }

    /** @return list<string> Keys of CATEGORIES, in their order. */
    public function categoryKeys(): array
    {
        $keys = $this->categories ?? self::DEFAULT_CATEGORIES[$this->slug] ?? [];

        return array_values(array_intersect(array_keys(self::CATEGORIES), $keys));
    }

    public static function constructionFor(string $style): string
    {
        return match (true) {
            str_starts_with($style, 'rigid-') => 'rigid',
            in_array($style, ['mailer', 'rsc', 'full-overlap', 'half-slotted', 'five-panel-folder', 'tuck-tongue-inserts', 'octagon-flip-top'], true) => 'corrugated',
            default => 'folding',
        };
    }

    public static function supportsOption(?string $style, string $option): bool
    {
        return in_array($option, self::STYLE_OPTIONS[$style] ?? [], true);
    }

    /** Keeps only the options the style understands, with the types the dieline engine expects. */
    public static function cleanOptions(string $style, array $options): array
    {
        $clean = [];
        foreach (self::STYLE_OPTIONS[$style] ?? [] as $key) {
            $value = $options[$key] ?? null;
            if ($value === null || $value === '' || $value === []) {
                continue;
            }
            $clean[$key] = match ($key) {
                'window', 'hangTab', 'partyFavor', 'doubleDoor', 'arcOverlap', 'perfumeLid', 'lockFlipTop', 'bodyLotion' => (bool) $value,
                'sides' => (int) $value === 8 ? 8 : 6,
                'holes' => [
                    'rows' => max(1, min(12, (int) ($value['rows'] ?? 2))),
                    'cols' => max(1, min(12, (int) ($value['cols'] ?? 3))),
                    'shape' => ($value['shape'] ?? 'round') === 'square' ? 'square' : 'round',
                ],
                default => (string) $value,
            };
            if ($clean[$key] === false) {
                unset($clean[$key]);
            }
        }

        return $clean;
    }

    protected static function booted(): void
    {
        // The editor reads style/construction from default_params (BoxParams), so keep them in sync.
        static::saving(function (Product $product) {
            $params = $product->default_params ?? [];
            $params['style'] = $product->style;
            $params['construction'] = $product->construction;
            foreach (['length', 'width', 'depth', 'thickness'] as $key) {
                if (isset($params[$key]) && is_numeric($params[$key])) {
                    $params[$key] = (float) $params[$key];
                }
            }
            if ($product->construction !== 'rigid') {
                unset($params['rigid']);
            } elseif (isset($params['rigid']) && is_array($params['rigid'])) {
                $params['rigid'] = array_map(
                    fn ($v) => is_numeric($v) ? (float) $v : $v,
                    array_filter($params['rigid'], fn ($v) => $v !== null && $v !== ''),
                );
            }
            $options = self::cleanOptions($product->style, is_array($params['options'] ?? null) ? $params['options'] : []);
            if ($options) {
                $params['options'] = $options;
            } else {
                unset($params['options']);
            }
            $product->default_params = $params;
        });
    }
}
