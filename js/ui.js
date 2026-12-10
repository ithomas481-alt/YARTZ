const THREE = window.THREE;
import { CONFIG, SCRATCH, CAM_FX } from './config.js';
import { audio, soundtrack } from './audio.js';
import { STATE, PLAYER, DOM, setHudValue, saveProgressToStorage, loadProgressFromStorage } from './state.js';
import {
    scene, camera, renderer, skyUniforms, horizonBand, sunGroup, moonGroup,
    starMat, brightStarMat, mtnRockMat, mtnSnowMat, foothillMat, cloudInstanced,
    hemiLight, dirLight, cabinLantern, porchLantern, skilletFishGroup, fishBodyMat,
    flaskOil, stirRod, targetCartOil, syringePlunger, pressHead, leverPivot,
    farmPlots, backpackGroup, BACKPACK_CABIN_POS, POND_POS, fishingRodGroup,
    bobberGroup, fishingLine, deviceOilMat, deviceOilMesh
} from './world.js';
import { zombies, spawnNightZombies, clearZombies, clearAllVapor, spawnSparkBurst } from './entities.js';

// 6. EXTENSIBLE INTERACTABLES REGISTRY
        // =========================================================================
        export const interactables = [
            {
                id: 'workbench',
                pos: new THREE.Vector3(-2.85, 0, -0.35),
                radius: 3.2,
                enabled: () => true,
                getPrompt: () => STATE.craftStage === 'done'
                    ? 'Press [E] to Store / Equip Sealed Cart'
                    : 'Press [E] to Use Cartridge Workbench',
                onInteract: () => openStationModal(true)
            },
            {
                id: 'backpack',
                pos: BACKPACK_CABIN_POS,
                radius: 3.2,
                enabled: () => !STATE.carryingBackpack,
                getPrompt: () => 'Press [E] to Pick Up & Open THE YART GRAVEYARD Backpack',
                onInteract: () => {
                    STATE.carryingBackpack = true;
                    backpackGroup.visible = false;
                    audio.playPickup();
                    showPopup('🎒 EQUIPPED "THE YART GRAVEYARD" BACKPACK! PRESS [G] ANYTIME TO OPEN', '#fbbf24');
                    toggleGraveyardModal(true);
                }
            },
            {
                id: 'herb_farm',
                pos: new THREE.Vector3(-5.8, 0, 5.4),
                radius: 2.8,
                enabled: () => true,
                getPrompt: () => {
                    const maturePlot = farmPlots.find((p) => p.growth >= 0.95);
                    if (STATE.farmWater <= 0.35 || !maturePlot) {
                        return `Press [E] to Water Herb Farm (${Math.round(STATE.farmWater * 100)}% Hydrated)`;
                    }
                    return 'Press [E] to Harvest Wild Herb 🌿 from Farm';
                },
                onInteract: () => {
                    const maturePlot = farmPlots.find((p) => p.growth >= 0.95);
                    if (STATE.farmWater <= 0.35 || !maturePlot) {
                        STATE.farmWater = 1.0;
                        audio.playWater();
                        showPopup('💧 HERB FARM WATERED! SOIL HYDRATION AT 100%', '#38bdf8');
                        updateHUD(true);
                    } else {
                        STATE.herbs += 1;
                        maturePlot.growth = 0.05;
                        maturePlot.mesh.scale.setScalar(0.2);
                        audio.playPickup();
                        showPopup('🌿 HARVESTED WILD BOTANICAL HERB FROM FARM!', '#4ade80');
                        updateHUD(true);
                    }
                }
            },
            {
                id: 'fishing_pond',
                pos: new THREE.Vector3(4.9, 0, 6.2),
                radius: 3.6,
                enabled: () => true,
                getPrompt: () => {
                    if (STATE.fishingState === 'reeling') return '🎣 REELING! Hold [E] or [LMB] to Keep Fish in Green Zone!';
                    if (STATE.fishingState === 'bite') return '❗ FISH ON! Press [E] NOW to Set the Hook!';
                    if (STATE.fishingState === 'waiting') return '🎣 Bobber in Water... Wait for Deep Plunge (or [E] to Pull)';
                    if (STATE.fishingState === 'charging') return '🎣 Release [E] to Cast!';
                    return 'Hold [E] to Charge Cast at Mountain Pond 🐟';
                },
                onInteract: () => {
                    if (STATE.fishingState === 'idle') {
                        STATE.fishingState = 'charging';
                        STATE.castCharge = 0.1;
                        STATE.castChargeDir = 1;
                        DOM.fishingHud.classList.remove('hidden');
                        DOM.fishChargeWrap.classList.remove('hidden');
                        DOM.fishReelWrap.classList.add('hidden');
                        DOM.fishHudTitle.textContent = '🎣 CHARGING CAST...';
                        DOM.fishHudHint.textContent = 'Release [E] to Launch Bobber!';
                        audio.playClick();
                    } else if (STATE.fishingState === 'waiting') {
                        resetFishingState();
                        audio.playClick();
                        showPopup('🐟 TOO EARLY! YOU SCARED THE FISH OFF.', '#94a3b8');
                    } else if (STATE.fishingState === 'bite') {
                        STATE.fishingState = 'reeling';
                        STATE.reelProgress = 0.32;
                        STATE.reelZonePos = 0.25;
                        STATE.reelZoneVel = 0;
                        STATE.reelFishPos = 0.38;
                        STATE.reelFishTarget = 0.72;
                        STATE.reelFishTimer = 0.6;

                        DOM.fishingHud.classList.remove('hidden');
                        DOM.fishChargeWrap.classList.add('hidden');
                        DOM.fishReelWrap.classList.remove('hidden');
                        DOM.fishHudTitle.textContent = STATE.fishingCatchIsGolden ? '✨ HOOKED GOLDEN TROUT!' : '🐟 HOOKED MOUNTAIN TROUT!';
                        DOM.fishHudHint.textContent = 'Hold [E] or [Left-Click] to Raise Zone!';
                        audio.playSplash();
                        CAM_FX.triggerShake(0.03, 0.25);
                    }
                }
            },
            {
                id: 'hearth_skillet',
                pos: new THREE.Vector3(2.35, 0, -1.5),
                radius: 2.7,
                enabled: () => true,
                getPrompt: () => {
                    if (STATE.cookingState === 'done') {
                        return 'Press [E] to Collect Hot Grilled Trout from Skillet 🍖';
                    }
                    if (STATE.cookingState === 'cooking') {
                        const pct = Math.min(100, Math.round((STATE.cookingTimer / 3.2) * 100));
                        return `🔥 Sizzling Trout in Cast-Iron Skillet... (${pct}%)`;
                    }
                    const totalRaw = STATE.rawTrout + STATE.rawGoldenTrout;
                    if (totalRaw > 0) {
                        return `Press [E] to Pan-Fry Trout in Hearth Skillet (${totalRaw} Raw)`;
                    }
                    return 'Hearth Cast-Iron Skillet (Catch Trout at Pond Outside First)';
                },
                onInteract: () => {
                    if (STATE.cookingState === 'done') {
                        STATE.cookingState = 'idle';
                        skilletFishGroup.visible = false;
                        audio.playPickup();
                        if (STATE.cookingIsGolden) {
                            STATE.cookedGoldenTrout += 1;
                            showPopup('✨ COLLECTED GRILLED GOLDEN TROUT! PRESS [F] TO EAT (+65% HUNGER + SPEED)', '#fbbf24');
                        } else {
                            STATE.cookedTrout += 1;
                            showPopup('🍖 COLLECTED GRILLED MOUNTAIN TROUT! PRESS [F] TO EAT (+42% HUNGER)', '#fb923c');
                        }
                        updateHUD(true);
                        return;
                    }
                    if (STATE.cookingState === 'cooking') {
                        showPopup('🔥 STILL SIZZLING OVER THE EMBERS — ALMOST DONE!', '#fb923c');
                        return;
                    }
                    if (STATE.rawGoldenTrout > 0) {
                        STATE.rawGoldenTrout -= 1;
                        STATE.cookingState = 'cooking';
                        STATE.cookingTimer = 0;
                        STATE.cookingIsGolden = true;
                        fishBodyMat.color.setHex(0xfbbf24);
                        skilletFishGroup.visible = true;
                        audio.playSizzle(0.9);
                        showPopup('🔥 PAN-FRYING GOLDEN BROOK TROUT OVER HEARTH EMBERS...', '#fbbf24');
                        updateHUD(true);
                    } else if (STATE.rawTrout > 0) {
                        STATE.rawTrout -= 1;
                        STATE.cookingState = 'cooking';
                        STATE.cookingTimer = 0;
                        STATE.cookingIsGolden = false;
                        fishBodyMat.color.setHex(0x94a3b8);
                        skilletFishGroup.visible = true;
                        audio.playSizzle(0.9);
                        showPopup('🔥 PAN-FRYING MOUNTAIN TROUT OVER HEARTH EMBERS...', '#fb923c');
                        updateHUD(true);
                    } else {
                        showPopup('🐟 NO RAW FISH! CATCH TROUT AT THE POND EAST OF THE CABIN.', '#94a3b8');
                    }
                }
            }
        ];

        // =========================================================================

// 10. UI RENDERING, WORKBENCH, RATIONS & MULTI-NIGHT PROGRESSION
        // =========================================================================
        let popupTimeout = null;
        export function showPopup(msg, color = '#fbbf24') {
            DOM.popupToast.textContent = msg;
            DOM.popupToast.style.color = color;
            DOM.popupToast.classList.remove('hidden');
            clearTimeout(popupTimeout);
            popupTimeout = setTimeout(() => DOM.popupToast.classList.add('hidden'), 2800);
        }

        function formatClock(sec) {
            const m = Math.floor(Math.max(0, sec) / 60);
            const s = Math.floor(Math.max(0, sec) % 60);
            return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        }

        export function buildRecipeButtons() {
            DOM.wbRecipeHeader.textContent =
                `1. Select Strain (${CONFIG.craftCost.herbs} Herbs + ${CONFIG.craftCost.shells} Shells + ${CONFIG.craftCost.coils} Coils)`;
            DOM.wbRecipeGrid.innerHTML = '';
            Object.entries(CONFIG.carts).forEach(([key, info]) => {
                if (!info.craftable) return;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 text-left transition cursor-pointer';
                btn.innerHTML = `
                    <div class="text-xs font-display font-bold ${info.titleClass || 'text-amber-300'}">${info.name}</div>
                    <div class="text-[11px] text-zinc-400 mt-1">${info.desc}</div>
                `;
                btn.addEventListener('click', () => beginBatchCook(key));
                DOM.wbRecipeGrid.appendChild(btn);
            });
        }
        buildRecipeButtons();

        export function applyEnvironmentMood() {
            const wave = CONFIG.nights[STATE.nightIndex] || CONFIG.nights[0];
            if (STATE.phase === 'day') {
                // Crisp Alpine Daylight with Clear View of Distant Snow-Capped Mountains
                scene.background.setHex(0x7dd3fc);
                scene.fog.color.setHex(0xbae6fd);
                scene.fog.density = 0.0115;

                skyUniforms.uTopColor.value.setHex(0x1d4ed8);
                skyUniforms.uHorizonColor.value.setHex(0xbae6fd);
                skyUniforms.uBottomColor.value.setHex(0xe0f2fe);
                horizonBand.material.color.setHex(0xe0f2fe);
                horizonBand.material.opacity = 0.28;

                sunGroup.visible = true;
                moonGroup.visible = false;
                starMat.opacity = 0.0;
                brightStarMat.opacity = 0.0;

                mtnRockMat.color.setHex(0x475569);
                mtnSnowMat.color.setHex(0xffffff);
                mtnSnowMat.emissive.setHex(0x7dd3fc);
                mtnSnowMat.emissiveIntensity = 0.16;
                foothillMat.color.setHex(0x334155);
                cloudInstanced.material.color.setHex(0xf8fafc);
                cloudInstanced.material.opacity = 0.85;

                hemiLight.color.setHex(0xe0f2fe);
                hemiLight.groundColor.setHex(0x334155);
                hemiLight.intensity = 0.92;
                dirLight.color.setHex(0xfffbeb);
                dirLight.position.set(24, 36, -34);
                dirLight.intensity = 1.18;
                cabinLantern.intensity = 1.15;
                porchLantern.intensity = 0.45;
                renderer.toneMappingExposure = 1.04;

                setHudValue('phaseLabel', DOM.hudPhaseLabel, 'textContent', `DAY ${wave.night} OF ${CONFIG.nights.length} • UNTIMED PREP`);
                setHudValue('timer', DOM.hudTimer, 'textContent', 'NO LIMIT');
                DOM.btnHudNight1.textContent = `Start Night ${wave.night} [N] →`;
                DOM.btnCcNight1.textContent = `🌙 Start Night ${wave.night} Shift (${formatClock(wave.duration)})`;
                DOM.btnHudNight1.classList.remove('hidden');
                DOM.hudObjective.textContent =
                    `Day ${wave.night} Prep: Farm herbs, catch & fry trout at the pond/hearth for Night ${wave.night} rations, and press carts.`;
            } else {
                // Deep Starry Night Sky with Glowing Full Moon & Moonlit Peaks
                scene.background.setHex(0x03060d);
                scene.fog.color.setHex(0x040812);
                scene.fog.density = 0.044 + STATE.nightIndex * 0.003;

                skyUniforms.uTopColor.value.setHex(0x02040a);
                skyUniforms.uHorizonColor.value.setHex(0x0a1324);
                skyUniforms.uBottomColor.value.setHex(0x050914);
                horizonBand.material.color.setHex(0x0f172a);
                horizonBand.material.opacity = 0.45;

                sunGroup.visible = false;
                moonGroup.visible = true;
                starMat.opacity = 0.92;
                brightStarMat.opacity = 0.96;

                mtnRockMat.color.setHex(0x0f172a);
                mtnSnowMat.color.setHex(0x94a3b8);
                mtnSnowMat.emissive.setHex(0x1e3a8a);
                mtnSnowMat.emissiveIntensity = 0.14;
                foothillMat.color.setHex(0x090d16);
                cloudInstanced.material.color.setHex(0x0f172a);
                cloudInstanced.material.opacity = 0.55;

                hemiLight.color.setHex(0x475569);
                hemiLight.groundColor.setHex(0x090d16);
                hemiLight.intensity = 0.24;
                dirLight.color.setHex(0x93c5fd);
                dirLight.position.set(-22, 32, -40);
                dirLight.intensity = 0.34;
                cabinLantern.intensity = 1.45;
                porchLantern.intensity = 1.5;
                renderer.toneMappingExposure = 0.85;

                setHudValue('phaseLabel', DOM.hudPhaseLabel, 'textContent', `NIGHT ${wave.night} OF ${CONFIG.nights.length} • SURVIVE`);
                DOM.btnHudNight1.classList.add('hidden');
                DOM.hudObjective.textContent =
                    `${wave.title} (${formatClock(wave.duration)}): Press [SHIFT] to Lock-On a zombie, smoke [Hold LMB] to charge, & blow a focused O-Ring [R] to banish it!`;
            }
        }

        export function startCurrentNightShift() {
            if (STATE.phase === 'night') return;
            soundtrack.start();
            const wave = CONFIG.nights[STATE.nightIndex] || CONFIG.nights[0];
            STATE.phase = 'night';
            STATE.nightTimer = wave.duration;
            STATE.farmWater = Math.max(0.15, STATE.farmWater - 0.45);
            applyEnvironmentMood();
            spawnNightZombies(wave.zombieCount);
            audio.playZombieGroan();
            CAM_FX.triggerShake(0.05, 0.4);
            showPopup(`🌙 ${wave.title.toUpperCase()} — CREATURES ADVANCING FROM THE FRONT!`, '#f87171');
        }

        export function handleDawnReached() {
            const clearedWave = CONFIG.nights[STATE.nightIndex];
            clearZombies();
            clearAllVapor();
            if (document.pointerLockElement) document.exitPointerLock();

            if (STATE.nightIndex >= CONFIG.nights.length - 1) {
                STATE.isPlaying = false;
                document.getElementById('win-crafted').textContent = STATE.craftedCount;
                document.getElementById('win-pacified').textContent = STATE.pacifiedTotal;
                document.getElementById('win-calm').textContent = `${Math.round(STATE.calm)}%`;
                DOM.victoryScreen.classList.remove('hidden');
                audio.playDawnChime();
                return;
            }

            STATE.isPlaying = false;
            STATE.nightIndex += 1;
            const nextWave = CONFIG.nights[STATE.nightIndex];

            farmPlots.forEach((p) => { p.growth = 1.0; p.mesh.scale.setScalar(1.0); });
            if (clearedWave.dawnBonusCarts) {
                clearedWave.dawnBonusCarts.forEach((bonus, i) => {
                    STATE.graveyardCarts.unshift({
                        id: `gy_dawn_${Date.now()}_${i}`,
                        name: bonus.name,
                        shells: bonus.shells,
                        coils: bonus.coils
                    });
                });
            }

            DOM.dawnKicker.textContent = `06:00 AM • NIGHT ${clearedWave.night} CLEARED`;
            DOM.dawnTitle.textContent = `Dawn Breaks — Day ${nextWave.night} Begins`;
            DOM.dawnDesc.textContent =
                `You survived Night ${clearedWave.night}. Your herb plots have matured overnight and ${clearedWave.dawnBonusCarts.length} salvaged dead carts were added to THE YART GRAVEYARD. Fish the pond, cook rations, and prepare for Night ${nextWave.night} (${nextWave.zombieCount} creatures)!`;
            document.getElementById('dawn-crafted').textContent = STATE.craftedCount;
            document.getElementById('dawn-pacified').textContent = STATE.pacifiedTotal;
            document.getElementById('dawn-calm').textContent = `${Math.round(STATE.calm)}%`;
            DOM.btnNextDay.textContent = `Begin Day ${nextWave.night} Prep →`;
            saveProgressToStorage();
            DOM.dawnScreen.classList.remove('hidden');
            audio.playDawnChime();
        }

        export function resumeNextDayPrep() {
            DOM.dawnScreen.classList.add('hidden');
            STATE.phase = 'day';
            STATE.isPlaying = true;
            applyEnvironmentMood();
            updateHUD(true);
            const nextWave = CONFIG.nights[STATE.nightIndex];
            showPopup(`☀️ DAY ${nextWave.night} PREP — FISH, COOK RATIONS, HARVEST HERBS & PRESS CARTS!`, '#4ade80');
        }

        export function consumeCookedRation() {
            if (STATE.cookedGoldenTrout > 0) {
                STATE.cookedGoldenTrout -= 1;
                STATE.hunger = Math.min(100, STATE.hunger + 65);
                STATE.calm = Math.min(100, STATE.calm + 18);
                STATE.speedBuffTimer = 28;
                audio.playEat();
                showPopup('✨ ATE GRILLED GOLDEN TROUT! +65% HUNGER, +18% CALM & 28s SPRINT BOOST!', '#fbbf24');
                updateHUD(true);
            } else if (STATE.cookedTrout > 0) {
                STATE.cookedTrout -= 1;
                STATE.hunger = Math.min(100, STATE.hunger + 42);
                STATE.calm = Math.min(100, STATE.calm + 8);
                audio.playEat();
                showPopup('🍖 ATE GRILLED MOUNTAIN TROUT! +42% HUNGER & +8% CALM!', '#fb923c');
                updateHUD(true);
            } else if (STATE.rawTrout + STATE.rawGoldenTrout > 0) {
                showPopup('🔥 FRY YOUR RAW TROUT IN THE CABIN FIREPLACE SKILLET BEFORE EATING!', '#fb923c');
            } else {
                showPopup('🐟 NO RATIONS! CATCH & FRY TROUT FROM THE MOUNTAIN POND!', '#94a3b8');
            }
        }
        if (DOM.btnHudEat) {
            DOM.btnHudEat.addEventListener('click', consumeCookedRation);
        }

        export function updateHUD(force = false) {
            setHudValue('crafted', DOM.hudCrafted, 'textContent', String(STATE.craftedCount));
            setHudValue('pacified', DOM.hudPacified, 'textContent', String(STATE.pacifiedTotal));
            setHudValue('herbs', DOM.hudHerbs, 'textContent', String(STATE.herbs));
            setHudValue('shells', DOM.hudShells, 'textContent', String(STATE.shells));
            setHudValue('coils', DOM.hudCoils, 'textContent', String(STATE.coils));
            setHudValue('rawFish', DOM.hudRawFish, 'textContent', String(STATE.rawTrout + STATE.rawGoldenTrout));
            setHudValue('cookedFish', DOM.hudCookedFish, 'textContent', String(STATE.cookedTrout + STATE.cookedGoldenTrout));
            setHudValue('stash', DOM.hudStashCount, 'textContent', String(STATE.cartStorage.length));

            const waterPct = Math.round(STATE.farmWater * 100);
            setHudValue('farmWater', DOM.hudFarmWater, 'textContent', `${waterPct}%`);
            setHudValue(
                'farmWaterClass',
                DOM.hudFarmWater,
                'className',
                waterPct <= 25 ? 'text-red-400 font-bold' : 'text-cyan-300 font-bold'
            );

            if (STATE.phase === 'night') {
                setHudValue('timer', DOM.hudTimer, 'textContent', formatClock(STATE.nightTimer));
            }

            const activeCart = STATE.cartStorage[STATE.activeCartIndex];
            if (activeCart) {
                const info = CONFIG.carts[activeCart.type];
                const oilPct = Math.round(activeCart.oil * 100);
                setHudValue('cartName', DOM.hudCartName, 'textContent', info.name);
                setHudValue('cartPerk', DOM.hudCartPerk, 'textContent', info.perkLabel);
                setHudValue('oilPct', DOM.hudOilPct, 'textContent', `${oilPct}%`);
                setHudValue('oilBar', DOM.hudOilBar, 'width', `${oilPct}%`);
                deviceOilMat.color.setHex(info.color);
                deviceOilMesh.scale.y = Math.max(0.05, activeCart.oil);
                deviceOilMesh.position.y = 0.004 + 0.044 * Math.max(0.05, activeCart.oil);
            } else {
                setHudValue('cartName', DOM.hudCartName, 'textContent', 'No Cart Equipped');
                setHudValue('cartPerk', DOM.hudCartPerk, 'textContent', 'Press a new cart at the workbench');
                setHudValue('oilPct', DOM.hudOilPct, 'textContent', '0%');
                setHudValue('oilBar', DOM.hudOilBar, 'width', '0%');
                deviceOilMesh.scale.y = 0.02;
            }

            if (STATE.oRingReady && STATE.lockedZombie) {
                setHudValue('oRingStatus', DOM.hudORingStatus, 'textContent', 'TARGET LOCKED! PRESS [R] FOR O-RING');
                setHudValue('oRingStatusClass', DOM.hudORingStatus, 'className', 'text-xs font-display font-bold text-sky-300 mt-1');
                setHudValue('oRingSub', DOM.hudORingSub, 'textContent', 'Focused O-Ring banishes locked target');
                setHudValue('oRingCardClass', DOM.hudORingCard, 'className', 'ps5-glass oring-ready-glow rounded-2xl px-4 py-3 w-64 text-center transition-all duration-200');
            } else if (STATE.oRingReady && !STATE.lockedZombie) {
                setHudValue('oRingStatus', DOM.hudORingStatus, 'textContent', 'PRESS [SHIFT] TO LOCK ON ZOMBIE!');
                setHudValue('oRingStatusClass', DOM.hudORingStatus, 'className', 'text-xs font-display font-bold text-amber-300 mt-1');
                setHudValue('oRingSub', DOM.hudORingSub, 'textContent', 'O-Ring charged — select target with [Shift]');
                setHudValue('oRingCardClass', DOM.hudORingCard, 'className', 'ps5-glass oring-ready-glow rounded-2xl px-4 py-3 w-64 text-center transition-all duration-200');
            } else if (STATE.lockedZombie) {
                setHudValue('oRingStatus', DOM.hudORingStatus, 'textContent', 'LOCKED! SMOKE [HOLD LMB] TO CHARGE');
                setHudValue('oRingStatusClass', DOM.hudORingStatus, 'className', 'text-xs font-display font-bold text-amber-300 mt-1');
                setHudValue('oRingSub', DOM.hudORingSub, 'textContent', 'Inhale a hit, then press [R] to banish');
                setHudValue('oRingCardClass', DOM.hudORingCard, 'className', 'ps5-glass rounded-2xl px-4 py-3 w-64 text-center transition-all duration-200');
            } else {
                setHudValue('oRingStatus', DOM.hudORingStatus, 'textContent', '[SHIFT] LOCK-ON • [HOLD LMB] SMOKE');
                setHudValue('oRingStatusClass', DOM.hudORingStatus, 'className', 'text-xs font-display font-bold text-zinc-400 mt-1');
                setHudValue('oRingSub', DOM.hudORingSub, 'textContent', 'Lock on a zombie [Shift], smoke, then [R]');
                setHudValue('oRingCardClass', DOM.hudORingCard, 'className', 'ps5-glass rounded-2xl px-4 py-3 w-64 text-center transition-all duration-200');
            }

            const calmPct = Math.round(STATE.calm);
            setHudValue('calmPct', DOM.hudCalmPct, 'textContent', `${calmPct}%`);
            setHudValue('calmBar', DOM.hudCalmBar, 'width', `${calmPct}%`);
            const vigOp = calmPct < 55 ? (((55 - calmPct) / 55) * 0.85).toFixed(2) : '0';
            setHudValue('panicVig', DOM.panicVignette, 'opacity', vigOp);

            const hungerPct = Math.round(STATE.hunger);
            setHudValue('hungerPct', DOM.hudHungerPct, 'textContent', `${hungerPct}%`);
            setHudValue('hungerBar', DOM.hudHungerBar, 'width', `${hungerPct}%`);
            setHudValue(
                'hungerBarClass',
                DOM.hudHungerBar,
                'className',
                hungerPct <= 20
                    ? 'h-full bg-red-500 transition-all duration-150'
                    : 'h-full bg-orange-400 transition-all duration-150'
            );
            setHudValue(
                'foodBag',
                DOM.hudFoodBag,
                'textContent',
                `🍖 ${STATE.cookedTrout} Trout • ✨ ${STATE.cookedGoldenTrout} Gold`
            );

            if (force || STATE.stationOpen) {
                setHudValue('wbHerbs', DOM.wbHerbs, 'textContent', `${STATE.herbs} / ${CONFIG.craftCost.herbs}`);
                setHudValue('wbShells', DOM.wbShells, 'textContent', `${STATE.shells} / ${CONFIG.craftCost.shells}`);
                setHudValue('wbCoils', DOM.wbCoils, 'textContent', `${STATE.coils} / ${CONFIG.craftCost.coils}`);
            }
        }

        export function renderStashList() {
            DOM.wbStashList.innerHTML = '';
            STATE.cartStorage.forEach((cart, idx) => {
                const info = CONFIG.carts[cart.type];
                const isEquipped = idx === STATE.activeCartIndex;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    isEquipped ? 'bg-amber-400/20 border-amber-400 text-white' : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                }`;
                btn.innerHTML = `
                    <div class="flex items-center justify-between text-[11px] font-display font-bold">
                        <span>[${idx + 1}] ${info.name}</span>
                        <span>${Math.round(cart.oil * 100)}%</span>
                    </div>
                    <div class="text-[10px] font-mono-tech text-zinc-400 mt-0.5">${isEquipped ? 'EQUIPPED' : 'Click to Equip'}</div>
                `;
                btn.addEventListener('click', () => {
                    STATE.activeCartIndex = idx;
                    audio.playClick();
                    renderStashList();
                    updateHUD(true);
                });
                DOM.wbStashList.appendChild(btn);
            });
        }

        export function renderGraveyardList() {
            DOM.graveyardList.innerHTML = '';
            if (STATE.graveyardCarts.length === 0) {
                DOM.graveyardList.innerHTML = '<div class="text-xs font-mono-tech text-zinc-400 py-4 text-center">Rucksack is empty. Finished carts at 0% oil automatically land here!</div>';
                return;
            }
            STATE.graveyardCarts.forEach((item, idx) => {
                const row = document.createElement('div');
                row.className = 'flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/10';
                row.innerHTML = `
                    <div>
                        <div class="text-xs font-display font-bold text-white">${item.name}</div>
                        <div class="text-[11px] font-mono-tech text-zinc-400">Yields: +${item.shells} 🧪 Shell, +${item.coils} ⚙️ Coil</div>
                    </div>
                    <button type="button" class="ps5-btn px-3.5 py-2 rounded-xl text-xs font-display font-bold cursor-pointer">
                        Salvage Parts
                    </button>
                `;
                row.querySelector('button').addEventListener('click', () => {
                    STATE.shells += item.shells;
                    STATE.coils += item.coils;
                    STATE.graveyardCarts.splice(idx, 1);
                    audio.playPickup();
                    showPopup(`SALVAGED +${item.shells} 🧪 SHELL & +${item.coils} ⚙️ COIL`, '#38bdf8');
                    renderGraveyardList();
                    updateHUD(true);
                });
                DOM.graveyardList.appendChild(row);
            });
        }

        export function openStationModal(open) {
            if (STATE.stationOpen && !open) {
                CAM_FX.workbenchExitPos.copy(camera.position);
                CAM_FX.workbenchExitQuat.copy(camera.quaternion);
                CAM_FX.workbenchExitBlend = 1.0;
            }
            STATE.stationOpen = open;
            if (open) {
                if (document.pointerLockElement) document.exitPointerLock();
                DOM.stationModal.classList.remove('hidden');
                renderStashList();
                updateWorkbenchUI();
                updateHUD(true);
            } else {
                DOM.stationModal.classList.add('hidden');
                STATE.isDraggingLab = false;
            }
        }

        export function toggleGraveyardModal(open) {
            STATE.graveyardOpen = open;
            if (open) {
                if (document.pointerLockElement) document.exitPointerLock();
                DOM.graveyardModal.classList.remove('hidden');
                renderGraveyardList();
            } else {
                DOM.graveyardModal.classList.add('hidden');
            }
        }

        export function toggleControlCenter(open) {
            STATE.ccOpen = open;
            if (open) {
                if (document.pointerLockElement) document.exitPointerLock();
                DOM.controlCenter.classList.remove('hidden');
            } else {
                DOM.controlCenter.classList.add('hidden');
            }
        }

        export function updateWorkbenchUI() {
            if (STATE.craftStage === 'idle') {
                DOM.wbRecipeSection.classList.remove('hidden');
                DOM.wbPhysicsSection.classList.add('hidden');
                DOM.wbDoneActions.classList.add('hidden');
                targetCartOil.scale.y = 0.05;
                syringePlunger.position.y = 1.44;
                leverPivot.rotation.x = 0;
                pressHead.position.y = 1.56;
                return;
            }

            DOM.wbRecipeSection.classList.add('hidden');
            DOM.wbPhysicsSection.classList.remove('hidden');

            if (STATE.craftStage === 'stir') {
                DOM.wbDoneActions.classList.add('hidden');
                const pct = Math.min(100, Math.round(STATE.craftProgress));
                DOM.wbStepTitle.textContent = 'Step 1/3: Stir & Boil Distillate';
                DOM.wbStepPct.textContent = `${pct}%`;
                DOM.wbStepBar.style.width = `${pct}%`;
                DOM.wbPadIcon.textContent = '🧪';
                DOM.wbPadInstruction.textContent = 'Hold Left-Click & Swirl Mouse Left/Right to Stir Flask';
            } else if (STATE.craftStage === 'inject') {
                DOM.wbDoneActions.classList.add('hidden');
                const pct = Math.min(100, Math.round(STATE.craftProgress));
                DOM.wbStepTitle.textContent = 'Step 2/3: Inject Oil into 510 Tank';
                DOM.wbStepPct.textContent = `${pct}%`;
                DOM.wbStepBar.style.width = `${pct}%`;
                DOM.wbPadIcon.textContent = '💉';
                DOM.wbPadInstruction.textContent = 'Hold Left-Click & Push Mouse DOWN to Depress Syringe';
                targetCartOil.scale.y = Math.max(0.05, STATE.craftProgress / 100);
                syringePlunger.position.y = 1.44 - (STATE.craftProgress / 100) * 0.16;
            } else if (STATE.craftStage === 'press') {
                DOM.wbDoneActions.classList.add('hidden');
                const pct = Math.min(100, Math.round(STATE.pressLeverPull * 100));
                DOM.wbStepTitle.textContent = 'Step 3/3: Pull Hydraulic Press Lever';
                DOM.wbStepPct.textContent = `${pct}%`;
                DOM.wbStepBar.style.width = `${pct}%`;
                DOM.wbPadIcon.textContent = '🗜️';
                DOM.wbPadInstruction.textContent = 'Hold Left-Click & Pull Mouse DOWN Against Spring to Seal Cap';
                leverPivot.rotation.x = STATE.pressLeverPull * 1.15;
                pressHead.position.y = 1.56 - STATE.pressLeverPull * 0.24;
            } else if (STATE.craftStage === 'done') {
                DOM.wbStepTitle.textContent = 'Sealed & Ready!';
                DOM.wbStepPct.textContent = '100%';
                DOM.wbStepBar.style.width = '100%';
                DOM.wbPadIcon.textContent = '✅';
                DOM.wbPadInstruction.textContent = 'Fresh 510 Cartridge Pressed! Store in Stash or Equip Now.';
                DOM.wbDoneActions.classList.remove('hidden');
            }
        }

        export function beginBatchCook(recipeKey) {
            const cost = CONFIG.craftCost;
            if (STATE.herbs < cost.herbs || STATE.shells < cost.shells || STATE.coils < cost.coils) {
                showPopup(`NEED ${cost.herbs} HERBS 🌿 + ${cost.shells} SHELLS 🧪 + ${cost.coils} COILS ⚙️!`, '#f87171');
                return;
            }
            STATE.herbs -= cost.herbs;
            STATE.shells -= cost.shells;
            STATE.coils -= cost.coils;
            STATE.craftRecipe = recipeKey;
            STATE.craftStage = 'stir';
            STATE.craftProgress = 0;
            STATE.pressLeverPull = 0;
            const info = CONFIG.carts[recipeKey];
            flaskOil.material.color.setHex(info.color);
            targetCartOil.material.color.setHex(info.color);
            audio.playClick();
            updateWorkbenchUI();
            updateHUD(true);
        }

        export function finalizeCraftedCart(equipImmediately) {
            const newCart = { id: `cart_${Date.now()}`, type: STATE.craftRecipe, oil: 1.0 };
            if (STATE.cartStorage.length < CONFIG.player.maxStash) {
                STATE.cartStorage.push(newCart);
                if (equipImmediately) STATE.activeCartIndex = STATE.cartStorage.length - 1;
            } else {
                STATE.cartStorage[STATE.activeCartIndex] = newCart;
            }
            STATE.craftedCount += 1;
            STATE.craftStage = 'idle';
            STATE.craftProgress = 0;
            STATE.pressLeverPull = 0;
            audio.playPressLock();
            saveProgressToStorage();
            showPopup(`PRESSED FRESH ${CONFIG.carts[newCart.type].name.toUpperCase()}!`, '#4ade80');
            renderStashList();
            updateWorkbenchUI();
            updateHUD(true);
        }

        // =========================================================================
        // 11. SESSION LIFECYCLE & STORY INTRO
        // =========================================================================
        export function resetWorldSession(targetPhase = 'day', playStory = false, preserveProgress = false) {
            audio.init();
            soundtrack.start();
            DOM.ps5Home.classList.add('hidden');
            DOM.dawnScreen.classList.add('hidden');
            DOM.victoryScreen.classList.add('hidden');
            DOM.gameoverScreen.classList.add('hidden');

            PLAYER.pos.set(0, CONFIG.player.eyeHeight, 1.2);
            PLAYER.yaw = Math.PI;
            PLAYER.pitch = 0;
            camera.up.set(0, 1, 0);
            camera.rotation.z = 0;
            camera.fov = CONFIG.player.baseFov;
            camera.updateProjectionMatrix();

            STATE.isPlaying = true;
            STATE.phase = targetPhase;
            STATE.invulnTimer = 0;
            STATE.oRingReady = false;
            CAM_FX.shakeIntensity = 0;
            CAM_FX.fovKick = 0;
            CAM_FX.chromatic = 0;
            CAM_FX.hitFlash = 0;
            CAM_FX.speedLines = 0;
            CAM_FX.bobTimer = 0;
            CAM_FX.bobAmount = 0;
            CAM_FX.strafeRoll = 0;
            CAM_FX.workbenchExitBlend = 0;

            if (!preserveProgress) {
                STATE.nightIndex = 0;
                STATE.herbs = 0;
                STATE.shells = 0;
                STATE.coils = 0;
                STATE.craftedCount = 0;
                STATE.pacifiedTotal = 0;
                STATE.carryingBackpack = false;
                backpackGroup.visible = true;
                backpackGroup.position.copy(BACKPACK_CABIN_POS);
                STATE.activeCartIndex = 0;
                STATE.cartStorage = [{ id: 'cart_init', type: 'reserve', oil: 0.45 }];
                STATE.graveyardCarts = CONFIG.initialGraveyard.map((item) => ({ ...item }));
                STATE.rawTrout = 0;
                STATE.rawGoldenTrout = 0;
                STATE.cookedTrout = 1;
                STATE.cookedGoldenTrout = 0;
            }

            const wave = CONFIG.nights[STATE.nightIndex] || CONFIG.nights[0];
            STATE.nightTimer = wave.duration;
            STATE.calm = 100;
            STATE.hunger = 85;
            STATE.speedBuffTimer = 0;
            resetFishingState();
            STATE.fishingTimer = 0;
            STATE.cookingState = 'idle';
            STATE.cookingTimer = 0;
            skilletFishGroup.visible = false;
            STATE.farmWater = 1.0;
            STATE.craftStage = 'idle';
            STATE.craftProgress = 0;
            STATE.pressLeverPull = 0;
            farmPlots.forEach((p) => { p.growth = 1.0; p.mesh.scale.setScalar(1.0); });
            clearAllVapor();

            applyEnvironmentMood();
            if (targetPhase === 'night') {
                spawnNightZombies(wave.zombieCount);
            } else {
                clearZombies();
            }

            if (playStory) {
                STATE.storyActive = true;
                STATE.storyTimer = 0;
                DOM.storyOverlay.classList.remove('hidden');
                DOM.gameHud.classList.add('hidden');
                DOM.crosshair.classList.add('hidden');
            } else {
                finishStoryIntro();
            }
            updateHUD(true);
        }

        export function finishStoryIntro() {
            STATE.storyActive = false;
            DOM.storyOverlay.classList.add('hidden');
            DOM.gameHud.classList.remove('hidden');
            DOM.crosshair.classList.remove('hidden');
            camera.position.copy(PLAYER.pos);
            camera.up.set(0, 1, 0);
            camera.rotation.z = 0;
        }

        // =========================================================================

export function resetFishingState() {
    STATE.fishingState = 'idle';
    STATE.castCharge = 0;
    bobberGroup.visible = false;
    fishingLine.visible = false;
    fishingRodGroup.rotation.z = -0.82;
    fishingRodGroup.rotation.x = 0;
    if (DOM.fishingHud) DOM.fishingHud.classList.add('hidden');
}

export function applySavedDataToState(saved) {
    if (!saved) return;
    if (typeof saved.nightIndex === 'number') STATE.nightIndex = Math.min(CONFIG.nights.length - 1, Math.max(0, saved.nightIndex));
    if (typeof saved.herbs === 'number') STATE.herbs = saved.herbs;
    if (typeof saved.shells === 'number') STATE.shells = saved.shells;
    if (typeof saved.coils === 'number') STATE.coils = saved.coils;
    if (typeof saved.craftedCount === 'number') STATE.craftedCount = saved.craftedCount;
    if (typeof saved.pacifiedTotal === 'number') STATE.pacifiedTotal = saved.pacifiedTotal;
    if (typeof saved.carryingBackpack === 'boolean') {
        STATE.carryingBackpack = saved.carryingBackpack;
        backpackGroup.visible = !saved.carryingBackpack;
    }
    if (Array.isArray(saved.cartStorage) && saved.cartStorage.length > 0) {
        STATE.cartStorage = saved.cartStorage;
        STATE.activeCartIndex = Math.min(saved.cartStorage.length - 1, Math.max(0, saved.activeCartIndex || 0));
    }
    if (Array.isArray(saved.graveyardCarts)) {
        STATE.graveyardCarts = saved.graveyardCarts;
    }
    if (typeof saved.rawTrout === 'number') STATE.rawTrout = saved.rawTrout;
    if (typeof saved.rawGoldenTrout === 'number') STATE.rawGoldenTrout = saved.rawGoldenTrout;
    if (typeof saved.cookedTrout === 'number') STATE.cookedTrout = saved.cookedTrout;
    if (typeof saved.cookedGoldenTrout === 'number') STATE.cookedGoldenTrout = saved.cookedGoldenTrout;
    if (typeof saved.calm === 'number') STATE.calm = saved.calm;
    if (typeof saved.hunger === 'number') STATE.hunger = saved.hunger;
}
