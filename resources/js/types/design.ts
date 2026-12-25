export type Pt = {
    x: number;
    y: number;
};

export type UvFace = {
    id: string;
    name: string;
    uvPolygon: Pt[];
};

export type BoxStyle =
    | 'mailer'
    | 'reverse-tuck'
    | 'straight-tuck'
    | 'macaron'
    | 'burger'
    | 'tray'
    | 'sleeve'
    | 'rsc'
    | 'full-overlap'
    | 'half-slotted'
    | 'five-panel-folder'
    | 'seal-end'
    | 'gable'
    | 'fefco-0217'
    | 'fefco-0409'
    | 'fefco-0421'
    | 'auto-bottom'
    | 'four-corner-tray'
    | 'rigid-lid-base'
    | 'rigid-magnetic'
    | 'rigid-drawer'
    | 'rigid-shoulder'
    | 'rigid-book'
    | 'rigid-double-door-open'
    | 'rigid-double-door'
    | 'rigid-magnetic-gift'
    | 'rigid-flip-magnetic' | 'rigid-open-gift'
    | 'rigid-tube'
    | 'lid-base'
    | 'fefco-0300'
    | 'fefco-0331'
    | 'self-lock-tray'
    | 'hinged-lid-tray'
    | 'drawer'
    | 'carry-handle'
    | 'flip-top'
    | 'display'
    | 'pillow'
    | 'shopping-bag'
    | 'polygon'
    | 'hexagon-tuck-variation'
    | 'flip-cover-151070'
    | 'flip-top-handle'
    | 'buttonhole-ampoule'
    | 'barbie-gift'
    | 'tray-handles'
    | 'house-gift'
    | 'tuck-tongue-inserts'
    | 'tuck-roof-type'
    | 'tuck-lid'
    | 'tuck-lid-110090'
    | 'christmas-heart-112060'
    | 'tuck-bottom-buckles'
    | 'tuck-auto-lock-bottom'
    | 'cake-bag'
    | 'cake-gable'
    | 'tuck-top-display'
    | 'cube'
    | 'square-mailer'
    | 'double-snap-lock'
    | 'inserts-dividers'
    | 'flip-top-insert'
    | 'gift-sleeve'
    | 'tuck-round-lock'
    | 'tuck-snap-lock'
    | 'back-open-auto-lock'
    | 'lock-lid-base'
    | 'flower-lid-base'
    | 'flip-top-rectangle-150083'
    | 'fefco-0421-150040'
    | 'barbie-favor-112100'
    | 'long-sleeve-drawer-360210'
    | 'polygonal-lid-181220'
    | 'four-sided-corner-flip-top'
    | 'lotion-lid-36601009'
    | 'square-lid-base'
    | 'double-ears-lid-base'
    | 'flip-top-easy'
    | 'flip-top-renovate'
    | 'octagon-flip-top'
    | 'hanging-display'
    | 'hook-window'
    | 'fish-hang'
    | 'insert-divider'
    | 'divider-folds'
    | 'insert-covered'
    | 'insert-tuck'
    | 'insert-support'
    | 'popcorn'
    | 'cord-gable'
    | 'flip-top-gift'
    | 'hex-lid-base'
    | 'roll-lid-base'
    | 'envelope'
    | 'folder'
    | 'tree-holiday'
    | 'long-sleeve-drawer' | 'drawer-gift-36021001'
    | 'insert';

/** How the bottom of a carton closes: tuck flap, 1-2-3 snap lock, or pre-glued auto (crash) lock. */
export type BottomStyle = 'tuck' | 'snap-lock' | 'auto-lock';

/**
 * Variations on a base style. Each style supports only some of these (STYLE_OPTIONS in
 * lib/dieline); the rest are ignored. Products in the admin save them in default_params.
 */
export type BoxOptions = {
    sweetBox?: boolean;
    cosmeticsJar?: boolean;
    fefco0427?: boolean;
    giftTuckEnd?: boolean;
    lockFlipTop?: boolean;
    /** Exact measured 151011 Manufacture profile; never inferred from thickness. */
    fivePanelProfile?: '151011-manufacture-b3' | '151011-manufacture-white350' | '151011-manufacture-kraft350';
    perfumeLid?: boolean;
    arcOverlap?: boolean;
    doubleDoor?: boolean;
    partyFavor?: boolean;
    /** Internal product variant: Pacdora buttonhole face cream carton. */
    buttonholeFaceCream?: boolean;
    bodyLotion?: boolean;
    /** Explicit measured manufacture profile; not inferred from a custom board thickness. */
    fefco0409StockProof?: '151010-a5' | '151010-ab7';
    /** Explicit selected stock for an exact 151010 paper fixture. */
    fefco0409PaperProof?: 'white-210g' | 'white-300g' | 'white-400g' | 'kraft-190g' | 'white-custom' | 'kraft-custom';
    /** Explicit selected stock for an exact 151010 corrugated fixture. */
    fefco0409CorrugatedProof?: 'corrugated-f' | 'corrugated-bc' | 'corrugated-custom';
    bottom?: BottomStyle;
    /** Window cutout in the style's main display panel. */
    window?: boolean;
    /** Two-ply hang tab with a euro slot above the back panel (tuck end cartons). */
    hangTab?: boolean;
    /** Reverse tuck with a crash/auto-lock bottom (Pacdora 100242 "double tray"): tuck top, locking bottom. */
    doubleTray?: boolean;
    /** Polygon boxes: hexagon or octagon. */
    sides?: 6 | 8;
    /** Shipping boxes: regular slotted (RSC), half slotted (no top flaps) or full overlap. */
    flaps?: 'rsc' | 'hsc' | 'fol';
    /** Internal opt-in for the measured 200010 B-flute Manufacture fixture; never infer from thickness. */
    rscReference?: 'pacdora-200010-b3-manufacture-v1';
    /** Box inserts: a grid of product holes in the top. */
    holes?: { rows: number; cols: number; shape: 'round' | 'square' };
};

export type BoxParams = {
    /** Transient editor geometry selection; not a persisted product default. */
    flipTopGiftWhite300Profile?: true;
    flipTopGiftWhite350Profile?: true;
    /** Transient 161015 identity used only by the generator. */
    telescopicWhite350Profile?: true;
    telescopicStock?: string;
    pizzaStock?: string;
    /** Select the 105014 Manufacture profile only on new catalogue designs. */
    autoLock105014?: true;
    /** Only fresh 112700, 112730 and 105014 at their measured White 350 settings. */
    white350Pose?: boolean;
    /** Use printable wrap bleed for local fallbacks when a fresh rigid preset is resized. */
    rigidLocalPreview?: true;
    /** Keep the original catalogue route when two entries share the same drawing. */
    doubleDoorAlias?: true;
    rigidCoreProfile?: 360101 | 360180 | 361011 | 362011 | 36201105 | 36001004 | 362080 | 362081 | 36101102 | 366010 | 36011001 | 36601008 | 36018007;
    sleeve240012?: true;
    pillow187000?: true;
    sealEndStock?: string;
    frontTab151120?: true;
    drawer128030?: true;
    measuredEditorStock?: string;
    measuredPaperPreset?: true;
    /** true and all-stocks are legacy fixed-size profiles. Custom keeps edits in Manufacture mode. */
    mailer150010Manufacture?: true | 'all-stocks' | 'custom';
    /** Explicit B-flute Inside selection uses the same numbers as Manufacture. */
    mailer150010BInside?: true;
    flipCoverSequence151070?: true;
    cakeBagStock?: string;
    fishHangStock?: string;
    /** Fresh catalogue measurements and assembly only. */
    straightTuck102600?: true;
    snapLock102010?: true;
    reverseTuck100010?: true;
    reverseTuckStock?: string;
    halfSlotted201010?: boolean;
    giftTuck102610?: boolean;
    carryStock?: string;
    /** The edited mode persists, while stock identity comes from the active material. */
    telescopicSizeMode?: 'manufacture' | 'inside' | 'outer';
    style: BoxStyle;
    length: number;
    width: number;
    depth: number;
    thickness: number;
    unit: 'mm' | 'in';
    construction: 'folding' | 'rigid' | 'corrugated';
    rigid?: {
        boardThickness: number;
        turnIn: number;
        lidDepth?: number;
        lidClearance?: number;
        shoulderHeight?: number;
        magnet?: boolean;
        ribbonPull?: boolean;
        /** Product-specific box-with-lid reference construction. */
        reference?: 'square-double-opening-perfume';
    };
    options?: BoxOptions;
    /** Flap sizes set by the customer, in the box's unit (lib/dieline/flaps.ts). */
    flapSizes?: FlapSizes;
    /** Pillow flap settings stored in millimetres. */
    pillowDetails?: { thumb?: number; thumbDepth?: number; windowLength?: number; windowWidth?: number; windowRadius?: number; glue?: number; bleed?: number };
    /** Paper shopping bag construction details stored in millimetres. */
    bagDetails?: { glue?: number; glueTaper?: number; hem?: number; handleSpacing?: number; handleOffset?: number; holeRadius?: number; bottomPanel?: number; bleed?: number };
};

export type FlapKeyBase =
    | CartonFlapKey
    | 'glueRadius' | 'glueEndDrop' | 'backDepth' | 'backInset' | 'backTransition' | 'backRadius'
    | 'sealDepth' | 'sealShoulder' | 'sealCornerRadius' | 'slotDepth' | 'slotWidth'
    | 'pocketDepth' | 'pocketAngle' | 'pocketRadius' | 'pocketDepthRight' | 'pocketAngleRight' | 'pocketRadiusRight' | 'glueRight' | 'glueAngleRight' | 'spineGap'
    | 'relief' | 'wallTaper' | 'wallRadius' | 'holeRadius' | 'holeSize'
    | 'cols' | 'rows' | 'marginX' | 'marginY';

/** Size keys used by fixed reference dielines; these are displayed, not edited. */
export type ReferenceFlapKey =
    | 'gableGlue' | 'gableGT' | 'gableSnap' | 'gableS1' | 'gableK3' | 'gableMT' | 'gableMR' | 'gableMR1' | 'gableBR' | 'gableRY' | 'gableHandle' | 'gableHR' | 'gableSW' | 'gableSD' | 'gableHT' | 'gableR1' | 'gableR' | 'gableSR' | 'gableMating' | 'gableHR1' | 'gableHX' | 'gableAngle' | 'gableBleed'
    | 'drawerBody' | 'drawerBodyCT' | 'drawerBodyOF4' | 'drawerBodyR1' | 'drawerCorner' | 'drawerXR' | 'drawerX2' | 'drawerOF1' | 'drawerD2' | 'drawerR' | 'drawerL1' | 'drawerW1' | 'drawerS' | 'drawerT' | 'drawerSleeve' | 'drawerTW' | 'drawerTD' | 'drawerGlue' | 'drawerGT' | 'drawerFold' | 'drawerGap' | 'drawerBleed'
    | 'pizzaRear' | 'pizzaNX' | 'pizzaLocks' | 'pizzaSW' | 'pizzaSP' | 'pizzaCR' | 'pizzaSW1' | 'pizzaInner' | 'pizzaD2' | 'pizzaSX' | 'pizzaLid' | 'pizzaMT' | 'pizzaMR' | 'pizzaThumb' | 'pizzaR2' | 'pizzaR3' | 'pizzaSlot' | 'pizzaSW2' | 'pizzaFront' | 'pizzaFold' | 'pizzaLayer' | 'pizzaBleed'
    | 'traySD1' | 'traySW1' | 'traySP' | 'trayCR' | 'traySWW' | 'traySWW1' | 'traySP1' | 'trayCR1' | 'trayDC'
    | 'trayLongLocks' | 'trayShortLocks' | 'trayInner' | 'traySide' | 'trayFold' | 'traySecond' | 'trayFlap' | 'trayClosure' | 'trayBleed';

/** Editable size keys introduced with the newer Pacdora reference dielines. */
export type ExtendedCartonFlapKey =
    | 'fefcoCornerAngle' | 'fefcoCornerRadius' | 'fefcoThumbDepth' | 'fefcoThumbRadius' | 'fefcoThumbOffset' | 'fefcoSecondLayerOffset'
    | 'handleWidth' | 'handleHeight' | 'handleRadius' | 'handleTop' | 'handleCorner'
    | 'cornerRadius' | 'backFlap' | 'lockLength' | 'thumbRadius'
    | 'lockCount' | 'gapWidth' | 'gapHeight' | 'gapRadius' | 'innerBody' | 'innerSetback' | 'backAngle' | 'rootRadius' | 'stepRadius'
    | 'lockTab' | 'linerRadius' | 'linerStrip' | 'linerAngle' | 'linerEndAngle' | 'linerHeight' | 'linerLength' | 'linerWall' | 'linerStripLength' | 'linerThumb' | 'linerThumbDepth'
    | 'tabTopRadius' | 'slitRadius' | 'lidTabTopRadius' | 'lidSlitRadius'
    | 'hookHeight' | 'hookLength' | 'hookRadius' | 'hookTopRadius' | 'outerLength' | 'outerWidth' | 'outerHeight' | 'tabStep'
    | 'baseRadius' | 'baseRaise'
    | 'innerGap' | 'innerFoot' | 'innerRadius' | 'outerRadius' | 'tongueRise' | 'tongueShoulder' | 'tongueTip' | 'slotLength' | 'slotHeight' | 'slitLength' | 'secondOffset'
    | 'doorInnerTurnIn' | 'doorOuterTurnIn' | 'doorInnerEar' | 'doorOuterEar' | 'doorConnectionFlap'
    | 'ampouleSlots'
    | 'treeL1' | 'treeL2' | 'treeW1' | 'treeLidGlueAngle' | 'treeSlopeFlap1' | 'treeSlopeFlap2'
    | 'roundLockGlue' | 'roundLockSide' | 'roundLockLidWall' | 'roundLockArch' | 'roundLockRise'
    | 'roundLockSlotWidth' | 'roundLockSlotHeight' | 'roundLockBottom' | 'roundLockRadius' | 'roundLockNeck'
    | 'renovateWing' | 'renovateLid' | 'renovateTip' | 'renovateSleeve' | 'renovateGlue'
    | 'ampouleSlots' | 'petalDepth' | 'petalRadius' | 'polygonSides' | 'drawerGiftEndFlap' | 'drawerGiftSideFlap'
    | 'drawerGiftGlue' | 'drawerGiftCaseDepth' | 'giftTurnIn' | 'giftEar' | 'giftFlap' | 'giftMagnet'
    | 'handCreamTurnIn' | 'handCreamEar';

export type FlapKey = FlapKeyBase | ReferenceFlapKey | ExtendedCartonFlapKey;

export type CartonFlapKey =
    | 'gableGlue' | 'gableGT' | 'gableSnap' | 'gableS1' | 'gableK3' | 'gableMT' | 'gableMR' | 'gableMR1' | 'gableBR' | 'gableRY' | 'gableHandle' | 'gableHR' | 'gableSW' | 'gableSD' | 'gableHT' | 'gableR1' | 'gableR' | 'gableSR' | 'gableMating' | 'gableHR1' | 'gableHX' | 'gableAngle' | 'gableBleed'
    | 'drawerBody' | 'drawerBodyCT' | 'drawerBodyOF4' | 'drawerBodyR1' | 'drawerCorner' | 'drawerXR' | 'drawerX2' | 'drawerOF1' | 'drawerD2' | 'drawerR' | 'drawerL1' | 'drawerW1' | 'drawerS' | 'drawerT' | 'drawerSleeve' | 'drawerTW' | 'drawerTD' | 'drawerGlue' | 'drawerGT' | 'drawerFold' | 'drawerGap' | 'drawerBleed'
    | 'pizzaRear' | 'pizzaNX' | 'pizzaLocks' | 'pizzaSW' | 'pizzaSP' | 'pizzaCR' | 'pizzaSW1' | 'pizzaInner' | 'pizzaD2' | 'pizzaSX' | 'pizzaLid' | 'pizzaMT' | 'pizzaMR' | 'pizzaThumb' | 'pizzaR2' | 'pizzaR3' | 'pizzaSlot' | 'pizzaSW2' | 'pizzaFront' | 'pizzaFold' | 'pizzaLayer' | 'pizzaBleed'
    | 'traySD1' | 'traySW1' | 'traySP' | 'trayCR' | 'traySWW' | 'traySWW1' | 'traySP1' | 'trayCR1' | 'trayDC'
    | 'trayLongLocks' | 'trayShortLocks' | 'trayInner' | 'traySide' | 'trayFold' | 'traySecond' | 'trayFlap' | 'trayClosure' | 'trayBleed'
    | 'glue'
    | 'rscMain'
    | 'rscSide'
    | 'rscShared'
    | 'rscFold'
    | 'glueAngle'
    | 'tuck'
    | 'tuckAngle'
    | 'tuckRadius'
    | 'tuckGap'
    | 'lock'
    | 'lockOffset'
    | 'lockNotch'
    | 'lockRadius'
    | 'dust'
    | 'dustAngle'
    | 'dustRadius'
    | 'dustGap'
    | 'dustFoot'
    | 'dustShoulderWidth'
    | 'dustShoulderHeight'
    | 'dustLidGap'
    | 'dustLidTop'
    | 'dustLidFoot'
    | 'dustRelief'
    | 'dustOffset'
    | 'bleed'
    // Hang tab, and the auto lock bottom.
    | 'hangTab'
    | 'hangHoleWidth'
    | 'hangHoleHeight'
    | 'autoHook'
    | 'autoAngle'
    | 'autoStep'
    | 'autoRadius'
    | 'autoTabGap'
    | 'autoTabRadius'
    | 'autoGap'
    | 'autoSideAngle'
    | 'autoRelief'
    // Slotted boxes, the five panel folder and the four corner tray.
    | 'slot'
    | 'slotRadius'
    | 'foldOffset'
    | 'flapMain'
    | 'flapSide'
    | 'flapSideBottom'
    | 'lidDepth'
    | 'lidFlap'
    | 'cornerFlap'
    | 'tab'
    | 'tabAngle'
    | 'tabRadius'
    | 'thumbWidth'
    | 'thumbDepth'
    | 'foldAngle'
    // Seal end carton.
    | 'roof'
    | 'ridge'
    | 'ridgeTab'
    | 'roofGlue'
    | 'houseReinforcement'
    | 'houseGableTab'
    | 'houseRibbonSlot'
    | 'houseRibbonLength'
    | 'houseRibbonOffset'
    | 'houseRibbonRadius'
    | 'buckleGlueEnd'
    | 'buckleStep'
    | 'buckleSideDepth'
    | 'buckleTaper'
    | 'buckleRadius'
    | 'buckleRootRadius'
    | 'buckleRelief'
    | 'buckleHandleWidth'
    | 'buckleHandleDepth'
    | 'buckleHandleOffset'
    | 'buckleTopRadius'
    | 'buckleSlotRadius'
    | 'buckleLock'
    | 'buckleHandle'
    | 'autoGiftRun'
    | 'autoGiftTaper'
    | 'autoGiftStep'
    | 'autoGiftTipRadius'
    | 'autoGiftInset'
    | 'autoGiftDiagonal'
    | 'autoGiftSide'
    | 'autoGiftClearance'
    | 'autoGiftHandleInset'
    | 'houseGlueEnd'
    | 'houseLockStep'
    | 'houseLockTaper'
    | 'houseLockInset'
    | 'houseSideTaper'
    | 'houseLockClearance'
    | 'houseLockRadius'
    | 'houseLockRelief'
    | 'houseTabTip'
    | 'houseSlotLength'
    | 'houseSlotDepth'
    | 'houseTabAngle'
    | 'houseTabDepth'
    | 'closure'
    | 'closureAngle'
    | 'closureRadius'
    // Popcorn box.
    | 'topFront'
    | 'topSide'
    | 'notchDepth'
    | 'sideTab'
    | 'sideTabReach'
    | 'sideTabRadius'
    | 'tongueRadius'
    // Hexagon box with lid.
    | 'lidInnerWall'
    | 'lidCornerFlap'
    | 'innerRelief'
    | 'partGap'
    // Board game box with lid.
    | 'shoulder'
    | 'endFlap'
    | 'lidEndFlap'
    // Roofing cord box.
    | 'gableHeight'
    | 'cordSpacing'
    | 'cordRadius'
    | 'notchWidth'
    | 'lockGap'
    // Flip top gift box.
    | 'lockSpacing'
    // Bakery box with window.
    | 'lidTab'
    | 'lidTabWidth'
    | 'lidTabRadius'
    | 'liner'
    | 'wing'
    | 'wingNotch'
    | 'wingRadius'
    | 'innerWall'
    | 'innerChamfer'
    | 'platform'
    | 'legAngle'
    | 'mailerCorner' | 'mailerLockCount' | 'mailerSlotLength' | 'mailerSlotPitch'
    | 'mailerInner' | 'mailerLidSide' | 'mailerLidAngle' | 'mailerLidRadius'
    | 'mailerFront' | 'mailerFrontRadius'
    | 'mailerCornerSetback' | 'mailerCornerRadius' | 'mailerInnerSetback' | 'mailerInnerBody'
    | 'mailerSlotWidth' | 'mailerSlotOffset' | 'mailerTabDepth' | 'mailerTabClearance'
    | 'mailerLidRelief' | 'mailerFrontChamfer' | 'trayFlap' | 'trayRim' | 'trayInnerInset' | 'trayFoldOffset' | 'sleeveGlue' | 'sleeveGT' | 'sleeveThumb' | 'sleeveThumbOffset' | 'fefcoGlue' | 'fefcoSnap' | 'fefcoHandle' | 'fefcoSlot' | 'fefcoOffset' | 'fefcoGT' | 'fefcoS1' | 'fefcoK3' | 'fefcoMT' | 'fefcoMR' | 'fefcoMR1' | 'fefcoBR' | 'fefcoRY' | 'fefcoHR' | 'fefcoSW' | 'fefcoSD' | 'fefcoSP' | 'fefcoHT' | 'fefcoR1' | 'fefcoR' | 'fefcoHR1' | 'fefcoHX' | 'telescopeFit' | 'telescopeTrayCorner' | 'telescopeLidCorner' | 'telescopeShared' | 'telescopeLidHeight' | 'telescopeFoldOffset' | 'telescopeSpacing' | 'ampouleSlots'
    ;

/** Only the sizes that were changed. `standard`: the others follow Pacdora's box (new boxes), not the older shape. */
export type FlapSizes = Partial<Record<FlapKey, number>> & { standard?: boolean };

export type FoldCurvePoint = {
    /** Normalized panel stage progress in 0..1. */
    at: number;
    /** Target fold angle in degrees at this point (relative to flat). */
    angle: number;
};

export type DielineSizeSpec = {
    inner: { length: number; width: number; depth: number };
    knife: { length: number; width: number; depth: number };
    outer: { length: number; width: number; depth: number };
    /** Flap-over-flap crease offset (mm), e.g. outer flap step over inner dust flaps. */
    foldOffset: number;
};

export type Panel = {
    id: string;
    name: string;
    polygon: Pt[];
    hinge?: { a: Pt; b: Pt };
    parentId?: string;
    foldAngle: number;
    /** Degrees a root wall leans out from upright when the box stands (a tub that widens to the top). */
    lean?: number;
    /** Generator-defined [start, end] window in global fold progress (0..1). */
    foldStage?: [number, number];
    /** Keep a child panel flat in world space until its own fold stage starts. */
    foldHoldFlat?: boolean;
    /** Optional multi-phase fold curve over normalized panel progress (0..1), e.g. tuck insertion curl. */
    foldCurve?: FoldCurvePoint[];
    /**
     * How `foldCurve` moves between its points: 'smooth' (default) eases in and out of each one;
     * 'linear' goes straight on, for a dense curve sampled from a motion (panels moving as one
     * mechanism keep their points in step, and the motion does not pause at each point).
     */
    foldCurveEase?: 'smooth' | 'linear';
    /**
     * 'tuck': a tuck flap on a closing lid (parallel hinges). Its angle is driven by the lid's, not
     * by its own stage: as the lid swings shut the flap already points the way it points when
     * closed (curled a little further mid-way), so it slides in behind the wall instead of
     * swinging out over it and through it.
     *
     * 'gusset': one half of a tray's corner gusset (the corner square split on its diagonal, the
     * halves joined by a crease there). While its wall comes up it turns with it so the two halves
     * stay joined, folding in along the corner's bisector (135° when the walls are square); over
     * its own stage it then lies down to `foldAngle` (180 on its own wall, 90 on the other).
     *
     * 'floor-strip': a strip on the free edge of an inner wall that folds back down inside its
     * wall (parent 180°, grandparent the wall), ending flat on the floor. Inner wall and strip
     * together are longer than the wall is high, so as the inner wall comes down the strip turns
     * ahead of its own stage just enough to keep its edge on the floor instead of through it.
     */
    foldFollow?: 'tuck' | 'tuck-insert' | 'gusset' | 'floor-strip';
    /** Extra room in mm to guide a tuck toward the back wall during insertion. Released as the lid seats. */
    tuckInsertionClearance?: number;
    /** Fraction of the lid turn used to release that clearance. Defaults to the final 5%. */
    tuckInsertionRelease?: number;
    /**
     * Id of a panel this one also turns with, about that panel's own hinge, as if glued to it: a
     * paper bag's bottom corner, hinged on its wall's corner crease and wrapped onto the gusset
     * flap beside it, goes in with that flap. The two hinges must meet at this panel's hinge start.
     */
    rideOn?: string;
    /**
     * Crash lock (auto lock) bottom: from global progress `from` on, this flap's angle is not its
     * own but set by the box corner it is glued across. A long flap's glue tab is glued to the side
     * flap next to it, so at that corner the wall crease, the two flaps' creases and the tab's 45°
     * crease all meet in one point: a spherical four-bar linkage with one degree of freedom. As the
     * tube is flattened and opened again, the corner's angle drives the flaps (role 'flap', both
     * flaps turn alike) and the tab's fold on its crease (role 'tab'). `corner` is the id of the
     * panel whose hinge is that wall crease. Role 'hook' (a long flap's deep half) follows its own
     * flap instead (hookFlexDeg). The '-in' roles are for a bottom folded right in against the walls'
     * insides before the carton is flattened (the real knocked-down carton), the mirror image of the
     * hanging one across the bottom plane: 'flap-in' turns 180° − α, 'tab-in' folds its tab the
     * other way, and 'side-in' (a side flap) comes down slower than the linkage (sideInDeg) so it
     * clears the wall opening beside it. From `from` on the linkage drives the panel.
     * On a divider, 'divider-tab' and 'divider-return' follow the opening corner from the
     * flat sheet, keeping the outer edges of the two tabs joined to the adjacent walls.
     */
    foldLink?: {
        corner: string;
        role: 'flap' | 'flap-in' | 'side-in' | 'tab' | 'tab-in' | 'hook' | 'divider-tab' | 'divider-return';
        from: number;
        closedBiasDeg?: number;
        /** Final degrees of the long flap's turn over which its hook straightens. */
        hookReleaseDeg?: number;
    };
    /** Tiny static angle bias (degrees) at closed state to avoid coplanar z-fighting (e.g. ±0.2). */
    foldBiasDeg?: number;
    /** Temporary flex after the main turn. Degrees sampled at equal intervals from global progress `from` to 1, with zero at both ends. */
    foldBiasCurve?: { from: number; offsets: number[] };
    /** Smooth bend radius (mm) rendered across the crease in 3D. */
    hingeRadius?: number;
    side: 'outside' | 'inside';
    part?: DesignPartKey;
    /** Cut-outs inside the panel (windows, handle holes, euro slots, insert holes). */
    holes?: Pt[][];
    /** Extra crease lines inside the panel that the 3D view does not fold (bag gussets, glue tabs). */
    creases?: { a: Pt; b: Pt }[];
    /** Continuous board seams outside the fold tree. Both adjacent faces hide the flute here. */
    joinedEdges?: { a: Pt; b: Pt }[];
    solidCreases?: { a: Pt; b: Pt }[];
    /**
     * Short cut lines inside the panel that take no board out: the nicks across a tuck crease at
     * its shoulders. Drawn as cuts on the sheet; the 3D view ignores them.
     */
    slits?: { a: Pt; b: Pt }[];
    /**
     * Stretches of the panel's hinge that are perforated instead of creased (a cut-crease that
     * folds easily, e.g. a drawer's lock strip): drawn as short cuts with gaps, no crease line.
     */
    perforations?: { a: Pt; b: Pt }[];
    /** Measured number of centred cuts per stretch, where the end margins differ from a full gap. */
    perforationCount?: number;
    /**
     * Stretches of the panel's hinge with no line on them: the board is cut just beside the crease
     * there (a lock slot cut as one line, half a millimetre into the base), so it does not fold.
     */
    hingeGaps?: { a: Pt; b: Pt }[];
    /**
     * The real crease when it is curved (pillow box ends). In 3D a flap on a curved crease does not
     * swing about a line: closed, it is the mirror image of its parent's surface across the plane
     * of the crease (curved-crease folding); over its foldStage it turns from carrying on its
     * parent's surface to that. Flaps joined by a `bends` edge are one piece and share one plane.
     */
    hingePath?: Pt[];
    /**
     * 'bend': the board bends here without a crease line (pillow box sides). Not cut either.
     * 'glued': the edge stays cut and is no crease: the panel is not joined to its parent on the
     * sheet but glued to a neighbour along this line, and in 3D turns about it as if hinged there
     * (a paper bag's bottom corner at the glued seam).
     */
    hingeKind?: 'crease' | 'bend' | 'glued';
    /**
     * For a 'bend' hinge: the band (mm before and after the hinge line; negative = into the
     * parent) the bend is spread over, so the board curves smoothly (a cylinder) instead of
     * kinking along one line. Without it the bend is a sharp fold.
     */
    bendSpan?: [number, number];
    /**
     * The panel's own surface curls (a cylinder about lines parallel to its hinge) by `angle`
     * degrees (positive = towards its inside), spread evenly from the hinge to its far edge, over
     * `stage` (default: its foldStage). For flaps lying on a curved panel (a pillow box glue flap).
     */
    curl?: { angle: number; stage?: [number, number] };
    /**
     * The sheet this panel is on rolls into a cylinder (a paper tube): the line a–b along the tube
     * stays put while both sides come round, towards the inside, until they meet opposite it.
     * Everything on the sheet (the overlap, the curled edge) gives the same line and radius, so it
     * moves as one. `a` and `b` are the ends of the tube's wall: with `rim`, the strip beyond that
     * end then curls in over the edge, half a turn round `radius`, and on down the inside.
     */
    roll?: {
        a: Pt;
        b: Pt;
        radius: number;
        stage: [number, number];
        rim?: { end: 'a' | 'b'; radius: number; stage: [number, number] };
    };
    /** Thickness of this panel in 3D as a share of the board's (paper glued on board), default 1. */
    boardScale?: number;
    /** Stacking layer when closed (0 = outermost), for overlaps the automatic layering cannot see. */
    stackLayer?: number;
    /**
     * Part of the panel's own fold progress (0..1) over which its `stackLayer` offset comes in.
     * Default [0.85, 1]: flaps settle into their layer as they shut. A lock tab that tucks in under
     * another flap sets an earlier window, so it is lifted clear before it lies down.
     */
    stackFade?: [number, number];
    /**
     * Layer the panel sits at before its `stackFade` window (default 0). It moves to `stackLayer`
     * across the window. A panel that ends turned over relative to its parent (its layers then
     * count the other way) uses it to change sides, e.g. a folder's pocket as the cover closes.
     */
    stackLayerFrom?: number;
    /**
     * Id of the panel this one is a piece of: one face of board split only so it can fold (or
     * stack) on its own, e.g. a snap lock tab. It takes that panel's colour, letter and selection.
     */
    faceOf?: string;
    /** Preview panel is folded with its source sheet sides reversed. */
    reverseTextureSides?: boolean;
    /** Source sheet bounds for a 3D panel whose preview geometry has been repositioned or resized. */
    textureBounds?: { minX: number; minY: number; width: number; height: number };
    /** Floor depth available below the folded wrapping-paper tips in 3D. */
    wrapFloorDepth?: number;
    /** Edges shared with a neighbouring panel where the board is continuous (no cut, no crease). */
    bends?: { a: Pt; b: Pt }[];
};

export type DielineResult = {
    /** Orientation, framing or edge rendering for a measured fresh catalogue drawing. */
    previewTemplate?: 240012 | 187000 | 16001002 | 160024 | 128022 | 36601008 | 36018007;
    /** Flat masks for stock-specific 2D layers when the folding panels must stay unchanged. */
    flatPanels?: Panel[];
    panels: Panel[];
    cutPath: string;
    creasePaths: string[];
    solidCreasePaths?: string[];
    bleedPath: string;
    /** Include the print bleed as its own layer in DXF, not an operation for the cutter. */
    dxfBleed?: boolean;
    /** Present on the measured 362011 drawer, whose tray slides to the viewer’s right. */
    drawerOpensRight?: true;
    /** Native paths at each rigid sheet's local origin, retained for single-part exports. */
    partPaths?: Record<string, { cutPath: string; creasePaths: string[]; bleedPath: string }>;
    /** The bleed (mm) when the generator sets its own instead of BLEED_MM; the editor then shows it as board. */
    bleed?: number;
    safePath: string;
    overallSize: { width: number; height: number };
    /** Reference width to the wall, excluding a projecting tab on the far side. */
    editorWidth?: number;
    /** Nominal editor height from the reference origin. Exports always use the full knife bounds. */
    editorHeight?: { mm: number; labelMm: number; anchor?: 'top-left' };
    /** Top-to-bottom nominal dimensions for stacked pieces. Export bounds stay independent. */
    editorStack?: { part: string; x: number; y: number; width: number; height: number }[];
    /** Whether panel polygons lie on the inside face ('inside', default) or neutral centerline ('center'). */
    foldPlane?: 'inside' | 'center';
    /** Derived inner / knife / outer dimensions (mm) when provided by the generator. */
    sizes?: DielineSizeSpec;
    /** Rigid boxes: the printed parts in this result (panels carry `part`), e.g. ['lid', 'base', 'liner']. */
    parts?: string[];
    /** Rigid boxes: chipboard blanks to cut (mm), the cutting list for the factory. */
    chipboard?: ChipboardPiece[];
    /**
     * The parts are shown and designed together on this one sheet (Pacdora style), not one part
     * per tab: artwork lives on the whole sheet and each part takes its own area of it.
     */
    combinedSheet?: boolean;
    /** Names drawn above the sheets of a combined sheet: left edge x, baseline y and width (mm). */
    sheetLabels?: SheetLabel[];
};

export type SheetLabel = { text: string; x: number; y: number; width: number };

export type ChipboardPiece = {
    part: DesignPartKey;
    name: string;
    width: number;
    height: number;
    quantity: number;
};

export type DielineLineTag = {
    id: string;
    path: string;
    tag: 'cut' | 'fold';
    label?: string;
};

export type BoxSource =
    | { kind: 'parametric'; params: BoxParams }
    | {
        kind: 'uploaded-dieline';
        fileId: string;
        panels: Panel[];
        foldMapped: boolean;
        lines?: DielineLineTag[];
        /** Size of the drawing in mm (after the unit conversion / the customer's scale). */
        widthMm?: number;
        heightMm?: number;
        /** Unit the file was drawn in (mm, cm, in, pt, px, or "assumed mm"). */
        unit?: string;
        /** Things the customer should check (unit guessed, no panels found, …). */
        warnings?: string[];
        /** The customer confirmed (or corrected) the real size. */
        scaleConfirmed?: boolean;
    }
    | { kind: 'uploaded-model'; glbUrl: string; uvLayout: UvFace[] }
    | { kind: 'photo-mockup'; photoUrl: string; quad: [Pt, Pt, Pt, Pt] };

export type CanvasObject = {
    id: string;
    type: 'image' | 'text' | 'shape' | 'icon' | 'qr' | 'barcode' | 'pattern' | 'group';
    side: 'outside' | 'inside';
    panelId?: string;
    props: Record<string, unknown>;
    locked?: boolean;
    effect?: 'none' | 'emboss' | 'deboss';
};

/**
 * A printed or cut sheet of a multi-part (rigid) box. `*-board` sheets are the chipboard itself
 * (cut, not printed); `sleeve-a` / `sleeve-b` are the two L-shaped neck wraps of a shoulder box.
 */
export type DesignPartKey =
    | 'lid'
    | 'base'
    | 'drawer'
    | 'drawer-board'
    | 'sleeve'
    | 'sleeve-board'
    | 'tray'
    | 'liner'
    | 'base-board'
    | 'lid-board'
    | 'lid-liner'
    | 'back-strip'
    | 'sleeve-a'
    | 'sleeve-b'
    | 'sleeve-a-board'
    | 'sleeve-b-board'
    | 'tube'
    | 'neck'
    | 'lid-cap'
    | 'base-cap'
    | 'bottom-board'
    | 'connect-left'
    | 'connect-right'
    | 'case'
    | 'case-board'
    | 'case-end-board'
    | 'drawer-front-board';

export type Design = {
    source: BoxSource;
    outside: CanvasObject[];
    inside: CanvasObject[];
    parts?: Partial<Record<DesignPartKey, { outside: CanvasObject[]; inside: CanvasObject[] }>>;
    faceColors: Record<string, string>;
    material: 'white' | 'kraft' | 'transparent' | 'wrap-paper' | 'linen' | 'leatherette' | string;
    finish?: {
        lamination?: 'matte' | 'gloss' | 'soft-touch';
        foil?: 'gold' | 'silver' | 'none';
        spotUv?: boolean;
    };
};
