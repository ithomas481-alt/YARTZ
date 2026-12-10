const THREE = window.THREE;
import { CONFIG } from './config.js';

// 3. GAME STATE & HUD CACHE
        // =========================================================================
        export const STATE = {
            selectedMenuMode: 'story_day',
            isPlaying: false,
            storyActive: false,
            storyTimer: 0,
            phase: 'day', // 'day' | 'night'
            nightIndex: 0,
            nightTimer: 150,
            calm: 100,
            hunger: 85,
            rawTrout: 0,
            rawGoldenTrout: 0,
            cookedTrout: 1,
            cookedGoldenTrout: 0,
            speedBuffTimer: 0,
            fishingState: 'idle', // 'idle' | 'charging' | 'waiting' | 'bite' | 'reeling'
            castCharge: 0,
            castChargeDir: 1,
            castDistance: 1.0,
            nibbleCount: 0,
            fishingTimer: 0,
            fishingBiteWindow: 0,
            fishingCatchIsGolden: false,
            reelProgress: 0.30,
            reelZonePos: 0.25,
            reelZoneVel: 0,
            reelFishPos: 0.35,
            reelFishTarget: 0.65,
            reelFishTimer: 0,
            reelClickTimer: 0,
            cookingState: 'idle', // 'idle' | 'cooking' | 'done'
            cookingTimer: 0,
            cookingIsGolden: false,
            invulnTimer: 0,
            oRingReady: false,
            lockedZombie: null,
            inhaling: false,
            inhaleCharge: 0,
            flashlightOn: true,
            stationOpen: false,
            graveyardOpen: false,
            ccOpen: false,
            carryingBackpack: false,
            nearbyTarget: null,
            herbs: 0,
            shells: 0,
            coils: 0,
            farmWater: 1.0,
            craftStage: 'idle',
            craftRecipe: 'pine',
            craftProgress: 0,
            pressLeverPull: 0,
            isDraggingLab: false,
            lastMouseX: 0,
            lastMouseY: 0,
            activeCartIndex: 0,
            cartStorage: [{ id: 'cart_init', type: 'reserve', oil: 0.45 }],
            graveyardCarts: [],
            craftedCount: 0,
            pacifiedTotal: 0
        };

        export const PLAYER = {
            pos: new THREE.Vector3(0, CONFIG.player.eyeHeight, 1.2),
            yaw: Math.PI,
            pitch: 0,
            speed: CONFIG.player.speed
        };

        export const DOM = {
            ps5Home: document.getElementById('ps5-home'),
            ps5Clock: document.getElementById('ps5-clock'),
            ps5ModeDesc: document.getElementById('ps5-mode-desc'),
            homeResBadge: document.getElementById('home-res-badge'),
            storyOverlay: document.getElementById('story-overlay'),
            storyTimestamp: document.getElementById('story-timestamp'),
            storyCaption: document.getElementById('story-caption'),
            gameHud: document.getElementById('game-hud'),
            crosshair: document.getElementById('crosshair'),
            panicVignette: document.getElementById('panic-vignette'),
            hitFlash: document.getElementById('hit-flash'),
            chromaticOverlay: document.getElementById('chromatic-overlay'),
            speedLines: document.getElementById('speed-lines'),
            inhaleHaze: document.getElementById('inhale-haze'),
            hudPhaseLabel: document.getElementById('hud-phase-label'),
            hudTimer: document.getElementById('hud-timer'),
            hudCrafted: document.getElementById('hud-crafted'),
            hudPacified: document.getElementById('hud-pacified'),
            hudObjective: document.getElementById('hud-objective'),
            hudHerbs: document.getElementById('hud-herbs'),
            hudShells: document.getElementById('hud-shells'),
            hudCoils: document.getElementById('hud-coils'),
            hudRawFish: document.getElementById('hud-raw-fish'),
            hudCookedFish: document.getElementById('hud-cooked-fish'),
            hudFarmWater: document.getElementById('hud-farm-water'),
            hudStashCount: document.getElementById('hud-stash-count'),
            btnHudNight1: document.getElementById('btn-hud-night1'),
            btnCcNight1: document.getElementById('btn-cc-night1'),
            btnCcMusicMute: document.getElementById('btn-cc-music-mute'),
            ccMusicVol: document.getElementById('cc-music-vol'),
            ccMusicVolPct: document.getElementById('cc-music-vol-pct'),
            ccResLabel: document.getElementById('cc-res-label'),
            popupToast: document.getElementById('popup-toast'),
            interactPrompt: document.getElementById('interact-prompt'),
            fishingHud: document.getElementById('fishing-minigame-hud'),
            fishHudTitle: document.getElementById('fish-hud-title'),
            fishHudPct: document.getElementById('fish-hud-pct'),
            fishChargeWrap: document.getElementById('fish-charge-wrap'),
            fishChargeBar: document.getElementById('fish-charge-bar'),
            fishReelWrap: document.getElementById('fish-reel-wrap'),
            fishCatchZone: document.getElementById('fish-catch-zone'),
            fishTargetMarker: document.getElementById('fish-target-marker'),
            fishProgressBar: document.getElementById('fish-progress-bar'),
            fishHudHint: document.getElementById('fish-hud-hint'),
            hudCartName: document.getElementById('hud-cart-name'),
            hudCartPerk: document.getElementById('hud-cart-perk'),
            hudOilPct: document.getElementById('hud-oil-pct'),
            hudOilBar: document.getElementById('hud-oil-bar'),
            hudORingCard: document.getElementById('hud-oring-card'),
            hudORingStatus: document.getElementById('hud-oring-status'),
            hudORingSub: document.getElementById('hud-oring-sub'),
            hudCalmPct: document.getElementById('hud-calm-pct'),
            hudCalmBar: document.getElementById('hud-calm-bar'),
            hudHungerPct: document.getElementById('hud-hunger-pct'),
            hudHungerBar: document.getElementById('hud-hunger-bar'),
            hudFoodBag: document.getElementById('hud-food-bag'),
            btnHudEat: document.getElementById('btn-hud-eat'),
            stationModal: document.getElementById('station-modal'),
            wbHerbs: document.getElementById('wb-herbs'),
            wbShells: document.getElementById('wb-shells'),
            wbCoils: document.getElementById('wb-coils'),
            wbRecipeHeader: document.getElementById('wb-recipe-header'),
            wbRecipeGrid: document.getElementById('wb-recipe-grid'),
            wbRecipeSection: document.getElementById('wb-recipe-section'),
            wbPhysicsSection: document.getElementById('wb-physics-section'),
            wbDoneActions: document.getElementById('wb-done-actions'),
            wbStepTitle: document.getElementById('wb-step-title'),
            wbStepPct: document.getElementById('wb-step-pct'),
            wbStepBar: document.getElementById('wb-step-bar'),
            wbPadIcon: document.getElementById('wb-pad-icon'),
            wbPadInstruction: document.getElementById('wb-pad-instruction'),
            wbStashList: document.getElementById('wb-stash-list'),
            graveyardModal: document.getElementById('graveyard-modal'),
            graveyardList: document.getElementById('graveyard-list'),
            controlCenter: document.getElementById('control-center'),
            dawnScreen: document.getElementById('dawn-screen'),
            dawnKicker: document.getElementById('dawn-kicker'),
            dawnTitle: document.getElementById('dawn-title'),
            dawnDesc: document.getElementById('dawn-desc'),
            btnNextDay: document.getElementById('btn-next-day'),
            victoryScreen: document.getElementById('victory-screen'),
            gameoverScreen: document.getElementById('gameover-screen')
        };

        const hudCache = {};
        export function setHudValue(key, el, prop, val) {
            if (!el) return;
            if (hudCache[key] !== val) {
                hudCache[key] = val;
                if (prop === 'width') el.style.width = val;
                else if (prop === 'opacity') el.style.opacity = val;
                else el[prop] = val;
            }
        }

        // =========================================================================

const SAVE_KEY = 'yartz_outbreak_cabin_save_v1';

export function saveProgressToStorage() {
    try {
        const payload = {
            nightIndex: STATE.nightIndex,
            herbs: STATE.herbs,
            shells: STATE.shells,
            coils: STATE.coils,
            craftedCount: STATE.craftedCount,
            pacifiedTotal: STATE.pacifiedTotal,
            carryingBackpack: STATE.carryingBackpack,
            activeCartIndex: STATE.activeCartIndex,
            cartStorage: STATE.cartStorage,
            graveyardCarts: STATE.graveyardCarts,
            rawTrout: STATE.rawTrout,
            rawGoldenTrout: STATE.rawGoldenTrout,
            cookedTrout: STATE.cookedTrout,
            cookedGoldenTrout: STATE.cookedGoldenTrout,
            calm: STATE.calm,
            hunger: STATE.hunger
        };
        localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch (_) {}
}

export function loadProgressFromStorage() {
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch (_) {
        return null;
    }
}
