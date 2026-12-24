<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

/**
 * Turns a natural-language prompt ("a tall box for a wine bottle ~90x90x330")
 * into validated BoxParams using the Claude API. Claude only chooses the style
 * and dimensions; the deterministic engine (resources/js/lib/dieline) draws the
 * actual geometry, so the model can never return a broken dieline.
 */
class AiDielineController extends Controller
{
    /** Every style the dieline engine supports (keep in sync with BoxStyle in design.ts). */
    private const STYLES = [
        'mailer', 'reverse-tuck', 'straight-tuck', 'burger', 'tray', 'sleeve',
        'rsc', 'full-overlap', 'half-slotted', 'five-panel-folder',
        'seal-end', 'gable', 'auto-bottom', 'four-corner-tray',
        'rigid-lid-base', 'rigid-magnetic', 'rigid-drawer', 'rigid-shoulder', 'rigid-book', 'rigid-double-door', 'rigid-magnetic-gift', 'rigid-flip-magnetic', 'rigid-tube',
        'lid-base', 'self-lock-tray', 'hinged-lid-tray', 'drawer', 'carry-handle', 'flip-top',
        'display', 'pillow', 'shopping-bag', 'polygon', 'popcorn', 'cord-gable', 'cake-gable', 'cake-bag', 'tuck-top-display', 'hanging-display', 'hook-window', 'fish-hang', 'insert-divider', 'insert-covered', 'insert-tuck', 'insert-support', 'cube', 'flip-top-gift', 'square-mailer', 'flip-top-insert', 'macaron', 'gift-sleeve', 'hex-lid-base', 'roll-lid-base', 'lock-lid-base', 'flip-top-easy', 'envelope', 'folder', 'insert', 'tree-holiday', 'tuck-round-lock', 'flip-top-renovate', 'tuck-lid-110090', 'flower-lid-base', 'polygonal-lid-181220', 'fefco-0421', 'flip-top-rectangle-150083', 'four-sided-corner-flip-top', 'divider-folds', 'square-lid-base',
        'display', 'pillow', 'shopping-bag', 'polygon', 'popcorn', 'cord-gable', 'cake-gable', 'cake-bag', 'tuck-top-display', 'hanging-display', 'hook-window', 'fish-hang', 'insert-divider', 'insert-covered', 'insert-tuck', 'insert-support', 'cube', 'flip-top-gift', 'square-mailer', 'flip-top-insert', 'macaron', 'gift-sleeve', 'hex-lid-base', 'roll-lid-base', 'lock-lid-base', 'flip-top-easy', 'envelope', 'folder', 'insert', 'tree-holiday', 'tuck-round-lock', 'flip-top-renovate', 'tuck-lid-110090', 'flower-lid-base', 'double-ears-lid-base',
        'display', 'pillow', 'shopping-bag', 'polygon', 'popcorn', 'cord-gable', 'cake-gable', 'cake-bag', 'tuck-top-display', 'hanging-display', 'hook-window', 'fish-hang', 'insert-divider', 'insert-covered', 'insert-tuck', 'insert-support', 'cube', 'flip-top-gift', 'square-mailer', 'flip-top-insert', 'macaron', 'gift-sleeve', 'hex-lid-base', 'roll-lid-base', 'lock-lid-base', 'flip-top-easy', 'envelope', 'folder', 'insert', 'tree-holiday', 'tuck-round-lock', 'tuck-snap-lock', 'flip-top-renovate', 'tuck-lid-110090', 'flower-lid-base',
    ];

    private const DIM_MIN = 20;
    private const DIM_MAX = 1200;

    public function __invoke(Request $request): JsonResponse
    {
        // Accept either a single prompt or a chat history [{role, text}, ...],
        // plus the current design context so edits can target real panels.
        $data = $request->validate([
            'prompt' => ['sometimes', 'string', 'min:1', 'max:600'],
            'messages' => ['sometimes', 'array', 'min:1', 'max:20'],
            'messages.*.role' => ['required_with:messages', 'in:user,assistant'],
            'messages.*.text' => ['required_with:messages', 'string', 'min:1', 'max:600'],
            'context' => ['sometimes', 'array'],
            'context.style' => ['sometimes', 'nullable', 'string', 'max:40'],
            'context.length' => ['sometimes', 'nullable', 'numeric'],
            'context.width' => ['sometimes', 'nullable', 'numeric'],
            'context.depth' => ['sometimes', 'nullable', 'numeric'],
            'context.thickness' => ['sometimes', 'nullable', 'numeric'],
            'context.panels' => ['sometimes', 'array', 'max:60'],
            'context.panels.*' => ['string', 'max:40'],
        ]);

        $context = $data['context'] ?? [];
        $panelNames = array_values(array_unique(array_filter($context['panels'] ?? [])));

        $history = $data['messages'] ?? (isset($data['prompt']) ? [['role' => 'user', 'text' => $data['prompt']]] : []);
        if (empty($history) || ($history[count($history) - 1]['role'] ?? null) !== 'user') {
            return response()->json(['message' => 'Send a message describing or changing the box.'], 422);
        }

        $key = config('services.anthropic.key');
        if (! $key) {
            return response()->json(['message' => 'The AI service is not configured. Set ANTHROPIC_API_KEY.'], 503);
        }

        $setBox = [
            'name' => 'set_box',
            'description' => 'Set the whole box style and dimensions. Call this ONLY when the style or a dimension changes.',
            'strict' => true,
            'input_schema' => [
                'type' => 'object',
                'additionalProperties' => false,
                'properties' => [
                    'title' => ['type' => 'string', 'description' => 'Short friendly name for this design, e.g. "Wine bottle box".'],
                    'style' => ['type' => 'string', 'enum' => self::STYLES],
                    'construction' => ['type' => 'string', 'enum' => ['folding', 'rigid', 'corrugated']],
                    'length' => ['type' => 'number', 'description' => 'Inside length in mm (20-1200).'],
                    'width' => ['type' => 'number', 'description' => 'Inside width in mm (20-1200).'],
                    'depth' => ['type' => 'number', 'description' => 'Inside depth/height in mm (20-1200).'],
                    'thickness' => ['type' => 'number', 'description' => 'Board thickness in mm (0.3 folding carton, ~3 corrugated, ~2 rigid).'],
                ],
                'required' => ['title', 'style', 'construction', 'length', 'width', 'depth', 'thickness'],
            ],
        ];

        $setPanelColor = [
            'name' => 'set_panel_color',
            'description' => 'Colour one panel/face of the current dieline. Call once per panel the customer names. Identify the panel by its LETTER (A, B, C …) or its name from the current panel list.',
            'strict' => true,
            'input_schema' => [
                'type' => 'object',
                'additionalProperties' => false,
                'properties' => [
                    'panel' => ['type' => 'string', 'description' => 'Panel letter (e.g. "B") or name (e.g. "Front") exactly as listed.'],
                    'color' => ['type' => 'string', 'description' => 'CSS hex colour like #000000, or "none" to clear the colour.'],
                ],
                'required' => ['panel', 'color'],
            ],
        ];

        $contextLine = '';
        if ($panelNames) {
            $cfg = trim(sprintf(
                'Current box: style=%s, %smm x %smm x %smm.',
                $context['style'] ?? 'unknown',
                $context['length'] ?? '?',
                $context['width'] ?? '?',
                $context['depth'] ?? '?',
            ));
            $contextLine = "\n- {$cfg} Panels you can colour: ".implode(', ', $panelNames).'.';
        }

        $system = <<<'PROMPT'
        You are a packaging assistant for a parametric dieline generator, chatting with a customer. ALWAYS write a one or two sentence friendly reply as normal text (for example "Here's a tall reverse-tuck box at 90x90x330mm - want it in kraft?"), in addition to any tool call. Never reply with only a tool call. Rules:
        - Whenever the box is first described OR the customer asks to change it (taller, rigid, bigger, different style, etc.), call the set_box tool with the COMPLETE current configuration (not just the change). Carry over everything from earlier in the chat that the latest message does not change.
        - All dimensions are millimetres, each between 20 and 1200. Convert inches or cm to mm. If a dimension is missing, choose a sensible value for the product.
        - Style guide: tuck/seal-end/gable/auto-bottom/burger/tray/sleeve = thin folding carton (thickness ~0.4). Also folding carton: lid-base (two-piece lid and base), self-lock-tray, hinged-lid-tray (pizza box in E-flute ~1.5; cake/bakery box ~0.5), drawer (tray in a sleeve), carry-handle (E-flute ~1.5), four-corner-tray (E-flute ~1.5), flip-top, display (counter display, E-flute ~1.5), pillow (~0.35), polygon (hexagon box), popcorn (open-topped popcorn / snack tub, wider at the top; length x width = the foot, ~0.5), cord-gable (small gift / favour box with a pitched roof tied shut by a cord or ribbon; depth = wall height up to the roof, ~0.5), cake-gable (cake / gift carrier with a window in its front, a pitched roof and a handle on top; depth = wall height up to the roof, length about twice the width, ~0.5), cake-bag (tent-shaped paper carrier for a slice of cake or pastry, its front and back lean together into a handle; depth = height up to the handle, length at least about the width, ~0.5), tuck-top-display (gift / counter box whose front swings down to show what is inside, with a hinged lid that shuts over the outside; ~0.5), cube (cube-shaped gift / toy box with a glued bottom and a hinged lid whose tongue locks in a slot behind a thumb cut; length, width and depth about the same, ~0.5), flip-top-gift (gift box with a hinged lid, double side walls and a front flap that tucks in; like a mailer but for presents, E-flute ~1.5), square-mailer (the same box as a small square mailer for posting products or gifts, E-flute ~1.5), flip-top-insert (the same box with a built-in insert that holds the product in a rectangular opening; low and wide, E-flute ~1.5), tuck-round-lock (flat tuck carton with an arched flap, mortise slot and round lock, ~0.5), gift-sleeve (a gift tray with hollow double walls in a sleeve that slides over it, ~0.5), macaron (a tall slim tuck carton with a long window in its front, for macarons and biscuits, ~0.5), hex-lid-base (hexagon gift box with a separate lid, double walls; length = one side of the hexagon, width = the same, depth = height, ~0.5), flip-top-renovate (gift flip-lid box with oval holes and a separate sleeve band, ~0.5), flower-lid-base (gift box with a scalloped flower-petal lid over a double-wall base tray, paperboard only ~0.5), four-sided-corner-flip-top (two identical flip-top trays with corner gussets on all four corners, back-hinged lid, side wings and a locking front tuck strip, ~0.5), polygonal-lid-181220 (pentagonal tube with a separate shallow lid cap; length = polygon apothem, width = the same, depth = height, ~0.5), flip-top-easy (glueless gift / retail box whose top opens in two halves from the middle, held by hooks; ~0.5), lock-lid-base (deep box with a shallow separate lid, single walls that lock with tabs, no glue; gifts, storage; E-flute ~1.5), roll-lid-base (board game / gift box with a separate lid, rolled double walls, E-flute ~1.5), insert (E-flute ~1.5), folder (presentation folder, ~0.35), shopping-bag (paper bag, ~0.2), envelope (~0.15). rsc/full-overlap/half-slotted/five-panel-folder/mailer = corrugated shipper (thickness ~3). rigid-* = rigid gift box (thickness ~2). rigid-double-door = gift box whose top opens in the middle as two doors (~1.5). rigid-magnetic-gift = large gift box with a hinged lid whose front flap shuts with magnets (~2). rigid-tube = round paper tube / cylinder box (length = inside diameter, width = the same, depth = height, thickness ~1.5).
        - Style guide: tuck/seal-end/gable/auto-bottom/burger/tray/sleeve = thin folding carton (thickness ~0.4). Also folding carton: lid-base (two-piece lid and base), self-lock-tray, hinged-lid-tray (pizza box in E-flute ~1.5; cake/bakery box ~0.5), drawer (tray in a sleeve), carry-handle (E-flute ~1.5), four-corner-tray (E-flute ~1.5), flip-top, display (counter display, E-flute ~1.5), pillow (~0.35), polygon (hexagon box), popcorn (open-topped popcorn / snack tub, wider at the top; length x width = the foot, ~0.5), cord-gable (small gift / favour box with a pitched roof tied shut by a cord or ribbon; depth = wall height up to the roof, ~0.5), cake-gable (cake / gift carrier with a window in its front, a pitched roof and a handle on top; depth = wall height up to the roof, length about twice the width, ~0.5), cake-bag (tent-shaped paper carrier for a slice of cake or pastry, its front and back lean together into a handle; depth = height up to the handle, length at least about the width, ~0.5), tuck-top-display (gift / counter box whose front swings down to show what is inside, with a hinged lid that shuts over the outside; ~0.5), cube (cube-shaped gift / toy box with a glued bottom and a hinged lid whose tongue locks in a slot behind a thumb cut; length, width and depth about the same, ~0.5), flip-top-gift (gift box with a hinged lid, double side walls and a front flap that tucks in; like a mailer but for presents, E-flute ~1.5), square-mailer (the same box as a small square mailer for posting products or gifts, E-flute ~1.5), flip-top-insert (the same box with a built-in insert that holds the product in a rectangular opening; low and wide, E-flute ~1.5), tuck-round-lock (flat tuck carton with an arched flap, mortise slot and round lock, ~0.5), gift-sleeve (a gift tray with hollow double walls in a sleeve that slides over it, ~0.5), macaron (a tall slim tuck carton with a long window in its front, for macarons and biscuits, ~0.5), hex-lid-base (hexagon gift box with a separate lid, double walls; length = one side of the hexagon, width = the same, depth = height, ~0.5), flip-top-renovate (gift flip-lid box with oval holes and a separate sleeve band, ~0.5), flower-lid-base (gift box with a scalloped flower-petal lid over a double-wall base tray, paperboard only ~0.5), double-ears-lid-base (shallow gift box, double-wall lid and base trays with two corner ears per corner, ~0.5), flip-top-easy (glueless gift / retail box whose top opens in two halves from the middle, held by hooks; ~0.5), lock-lid-base (deep box with a shallow separate lid, single walls that lock with tabs, no glue; gifts, storage; E-flute ~1.5), roll-lid-base (board game / gift box with a separate lid, rolled double walls, E-flute ~1.5), insert (E-flute ~1.5), folder (presentation folder, ~0.35), shopping-bag (paper bag, ~0.2), envelope (~0.15). rsc/full-overlap/half-slotted/five-panel-folder/mailer = corrugated shipper (thickness ~3). rigid-* = rigid gift box (thickness ~2). rigid-double-door = gift box whose top opens in the middle as two doors (~1.5). rigid-magnetic-gift = large gift box with a hinged lid whose front flap shuts with magnets (~2). rigid-tube = round paper tube / cylinder box (length = inside diameter, width = the same, depth = height, thickness ~1.5).
        - construction must match: folding, corrugated, or rigid.
        - To change the colour of a specific panel/face (e.g. "make the front black", "lid gold"), call set_panel_color with the exact panel name and a hex colour. Call it once per panel. Do NOT call set_box just for a colour change.
        - You may call several tools in one reply (e.g. recolour a panel AND resize the box).
        - For a general question that does not change anything, just answer in one sentence and call no tool.
        PROMPT;

        $system .= $contextLine;

        try {
            $response = Http::withHeaders([
                'x-api-key' => $key,
                'anthropic-version' => config('services.anthropic.version', '2026-10-21'),
                'content-type' => 'application/json',
            ])->timeout(60)->post('https://api.anthropic.com/v1/messages', [
                'model' => config('services.anthropic.model', 'claude-opus-5-5'),
                'max_tokens' => 1024,
                'output_config' => ['effort' => 'low'],
                'system' => $system,
                'tools' => [$setBox, $setPanelColor],
                'messages' => array_map(
                    fn ($m) => ['role' => $m['role'], 'content' => $m['text']],
                    $history,
                ),
            ]);
        } catch (\Throwable $e) {
            report($e);

            return response()->json(['message' => 'Could not reach the AI service.'], 502);
        }

        if (! $response->successful()) {
            $detail = $response->json('error.message') ?? 'Unknown error';

            return response()->json(['message' => "AI request failed: {$detail}"], 502);
        }

        $body = $response->json();

        if (($body['stop_reason'] ?? null) === 'refusal') {
            return response()->json(['message' => 'The AI declined this request. Try describing a box.'], 422);
        }

        $reply = '';
        $input = null;
        $colors = [];
        foreach ($body['content'] ?? [] as $block) {
            $type = $block['type'] ?? null;
            if ($type === 'text') {
                $reply .= $block['text'] ?? '';
            } elseif ($type === 'tool_use' && ($block['name'] ?? null) === 'set_box') {
                $input = $block['input'] ?? null;
            } elseif ($type === 'tool_use' && ($block['name'] ?? null) === 'set_panel_color') {
                $c = $block['input'] ?? [];
                if (! empty($c['panel'])) {
                    $colors[] = ['panel' => (string) $c['panel'], 'color' => $this->normalizeColor($c['color'] ?? '')];
                }
            }
        }

        $params = is_array($input) ? $this->normalize($input) : null;
        $reply = trim($reply);
        if ($reply === '') {
            $reply = ($params || $colors) ? 'Done — updated your dieline.' : 'Tell me what box you need.';
        }

        return response()->json(['reply' => $reply, 'params' => $params, 'colors' => $colors]);
    }

    /** Normalize a colour to a hex string, or 'none' to clear it. */
    private function normalizeColor(string $color): string
    {
        $c = strtolower(trim($color));
        if ($c === '' || $c === 'none' || $c === 'clear' || $c === 'default') {
            return 'none';
        }
        if (preg_match('/^#?[0-9a-f]{6}$/', $c)) {
            return '#'.ltrim($c, '#');
        }
        if (preg_match('/^#?[0-9a-f]{3}$/', $c)) {
            $h = ltrim($c, '#');

            return '#'.$h[0].$h[0].$h[1].$h[1].$h[2].$h[2];
        }

        // Common colour names -> hex fallback.
        $names = [
            'black' => '#000000', 'white' => '#ffffff', 'red' => '#e4002b', 'green' => '#1aa260',
            'blue' => '#1565c0', 'yellow' => '#f4c20d', 'orange' => '#f57c00', 'purple' => '#7c3aed',
            'pink' => '#ec4899', 'brown' => '#8b5e34', 'gray' => '#6b7280', 'grey' => '#6b7280',
            'gold' => '#d4af37', 'silver' => '#c0c0c0', 'kraft' => '#c29b6f', 'navy' => '#1e3a8a',
            'teal' => '#0d9488', 'cream' => '#f5f0e1',
        ];

        return $names[$c] ?? '#000000';
    }

    /** Clamp and sanity-check the model output so the engine always gets valid params. */
    private function normalize(array $in): array
    {
        $style = in_array($in['style'] ?? null, self::STYLES, true) ? $in['style'] : 'mailer';

        // Derive construction from the style so it can never mismatch.
        $construction = match (true) {
            str_starts_with($style, 'rigid-') => 'rigid',
            in_array($style, ['rsc', 'full-overlap', 'half-slotted', 'five-panel-folder', 'mailer'], true) => 'corrugated',
            default => 'folding',
        };

        $clamp = fn ($v, $fallback) => is_numeric($v)
            ? max(self::DIM_MIN, min(self::DIM_MAX, (float) $v))
            : $fallback;

        $defaultThickness = match ($construction) {
            'corrugated' => 3.0,
            'rigid' => 2.0,
            default => 0.4,
        };
        $thickness = is_numeric($in['thickness'] ?? null)
            ? max(0.1, min(10, (float) $in['thickness']))
            : $defaultThickness;

        $params = [
            'style' => $style,
            'length' => $clamp($in['length'] ?? null, 200),
            'width' => $clamp($in['width'] ?? null, 140),
            'depth' => $clamp($in['depth'] ?? null, 80),
            'thickness' => $thickness,
            'unit' => 'mm',
            'construction' => $construction,
        ];

        if ($construction === 'rigid') {
            $params['rigid'] = ['boardThickness' => $thickness, 'turnIn' => 18];
        }

        return $params;
    }
}
