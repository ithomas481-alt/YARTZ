const THREE = window.THREE;
import { CONFIG, SCRATCH, CAM_FX } from './config.js';
import { audio, soundtrack } from './audio.js';
import { STATE, PLAYER, DOM, setHudValue, saveProgressToStorage, loadProgressFromStorage } from './state.js';
import {
    scene, camera, renderer, applyRenderResolution, setResolutionPreset,
    moonHaloInner, starMat, brightStarMat, cloudData, cloudInstanced,
    hearthLight, flashlight, skilletFishGroup, fishBodyMat, stirRod,
    soilMat, farmPlots, backpackGroup, POND_POS, lilyPads,
    fishingRodGroup, bobberGroup, fishingLine, pondFishSilhouettes,
    renderWaterPlanarReflection, deviceGroup, ledRing
} from './world.js';
import {
    plumePool, ringPool, sparkPool, spawnSparkBurst, spawnVapor,
    zombies, lockBoxGroup, lockWireMat, lockWireBox, lockBaseRing,
    lockTopDiamond, acquireOrCycleZombieLock, snapCameraToZombie
} from './entities.js';
import {
    interactables, showPopup, startCurrentNightShift, handleDawnReached,
    resumeNextDayPrep, consumeCookedRation, updateHUD, openStationModal,
    toggleGraveyardModal, toggleControlCenter, updateWorkbenchUI,
    finalizeCraftedCart, resetWorldSession, finishStoryIntro,
    resetFishingState, applySavedDataToState
} from './ui.js';

// 10. UI RENDERING, WORKBENCH, RATIONS & MULTI-NIGHT PROGRESSION
        // =========================================================================
        let popupTimeout = null;
        function showPopup(msg, color = '#fbbf24') {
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

        function buildRecipeButtons() {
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

        function applyEnvironmentMood() {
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

        function startCurrentNightShift() {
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

        function handleDawnReached() {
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
            DOM.dawnScreen.classList.remove('hidden');
            audio.playDawnChime();
        }

        function resumeNextDayPrep() {
            DOM.dawnScreen.classList.add('hidden');
            STATE.phase = 'day';
            STATE.isPlaying = true;
            applyEnvironmentMood();
            updateHUD(true);
            const nextWave = CONFIG.nights[STATE.nightIndex];
            showPopup(`☀️ DAY ${nextWave.night} PREP — FISH, COOK RATIONS, HARVEST HERBS & PRESS CARTS!`, '#4ade80');
        }

        function consumeCookedRation() {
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

        function updateHUD(force = false) {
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

        function renderStashList() {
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

        function renderGraveyardList() {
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

        function openStationModal(open) {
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

        function toggleGraveyardModal(open) {
            STATE.graveyardOpen = open;
            if (open) {
                if (document.pointerLockElement) document.exitPointerLock();
                DOM.graveyardModal.classList.remove('hidden');
                renderGraveyardList();
            } else {
                DOM.graveyardModal.classList.add('hidden');
            }
        }

        function toggleControlCenter(open) {
            STATE.ccOpen = open;
            if (open) {
                if (document.pointerLockElement) document.exitPointerLock();
                DOM.controlCenter.classList.remove('hidden');
            } else {
                DOM.controlCenter.classList.add('hidden');
            }
        }

        function updateWorkbenchUI() {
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

        function beginBatchCook(recipeKey) {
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

        function finalizeCraftedCart(equipImmediately) {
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
            showPopup(`PRESSED FRESH ${CONFIG.carts[newCart.type].name.toUpperCase()}!`, '#4ade80');
            renderStashList();
            updateWorkbenchUI();
            updateHUD(true);
        }

        // =========================================================================
        // 11. SESSION LIFECYCLE & STORY INTRO
        // =========================================================================
        function resetWorldSession(targetPhase = 'day', playStory = false, preserveProgress = false) {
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

        function finishStoryIntro() {
            STATE.storyActive = false;
            DOM.storyOverlay.classList.add('hidden');
            DOM.gameHud.classList.remove('hidden');
            DOM.crosshair.classList.remove('hidden');
            camera.position.copy(PLAYER.pos);
            camera.up.set(0, 1, 0);
            camera.rotation.z = 0;
        }

        // =========================================================================
        // 12. EVENT LISTENERS (RESOLUTION PRESETS, WALKMAN & CONTROLS)
        // =========================================================================
        const modeDescriptions = {
            story_day: 'Rendered in crispy low-resolution retro pixels with modern dynamic shadows and volumetric lighting. Experience the VHS outbreak log, catch trout at the mountain pond, fry rations over the hearth embers, tend your herb farm, and press 4 specialized 510 strains to survive all 3 nights!',
            quick_day: 'Jump straight into Day 1 outside Blackridge Cabin in retro low-res mode. Fish the mountain pond, pan-fry trout in the hearth skillet, water your herb farm, and press carts before triggering Night 1.',
            night1: 'Drop immediately into the pitch-dark Night 1 shift with aggressive creatures assaulting from the front doorway.'
        };

        ['tile-story-day', 'tile-quick-day', 'tile-night1'].forEach((id) => {
            document.getElementById(id).addEventListener('click', () => {
                document.querySelectorAll('.ps5-tile').forEach((t) => t.classList.remove('active-tile'));
                document.getElementById(id).classList.add('active-tile');
                STATE.selectedMenuMode = id === 'tile-story-day' ? 'story_day' : id === 'tile-quick-day' ? 'quick_day' : 'night1';
                DOM.ps5ModeDesc.textContent = modeDescriptions[STATE.selectedMenuMode];
                audio.init();
                soundtrack.start();
                audio.playClick();
            });
        });

        ['240', '360', '480', 'hd'].forEach((presetKey) => {
            const btn = document.getElementById(`res-${presetKey}`);
            if (btn) {
                btn.addEventListener('click', () => {
                    setResolutionPreset(presetKey);
                    audio.playClick();
                    showPopup(`📺 RENDER RESOLUTION: ${DOM.ccResLabel.textContent}`, '#fbbf24');
                });
            }
        });

        document.getElementById('btn-ps5-play').addEventListener('click', () => {
            if (STATE.selectedMenuMode === 'story_day') resetWorldSession('day', true, false);
            else if (STATE.selectedMenuMode === 'quick_day') resetWorldSession('day', false, false);
            else resetWorldSession('night', false, false);
        });
        document.getElementById('btn-ps5-skip').addEventListener('click', () => resetWorldSession('day', false, false));
        document.getElementById('btn-skip-story').addEventListener('click', finishStoryIntro);
        DOM.btnHudNight1.addEventListener('click', startCurrentNightShift);
        document.getElementById('btn-hud-cc').addEventListener('click', () => toggleControlCenter(true));
        document.getElementById('btn-cc-resume').addEventListener('click', () => toggleControlCenter(false));
        DOM.btnCcNight1.addEventListener('click', () => { toggleControlCenter(false); startCurrentNightShift(); });
        document.getElementById('btn-cc-flashlight').addEventListener('click', () => {
            STATE.flashlightOn = !STATE.flashlightOn;
            flashlight.visible = STATE.flashlightOn;
            audio.playClick();
        });
        document.getElementById('btn-cc-home').addEventListener('click', () => {
            STATE.isPlaying = false;
            toggleControlCenter(false);
            openStationModal(false);
            toggleGraveyardModal(false);
            DOM.gameHud.classList.add('hidden');
            DOM.crosshair.classList.add('hidden');
            DOM.ps5Home.classList.remove('hidden');
        });

        // Personal Walkman Deck & Drag-and-Drop Audio File Listeners
        const musicFileInput = document.getElementById('music-file-input');
        const musicDropOverlay = document.getElementById('music-drop-overlay');
        let dragDepth = 0;

        function handleLoadedMusicFiles(files) {
            const added = soundtrack.addFiles(files);
            if (added > 0) {
                audio.init();
                audio.playPickup();
                showPopup(`🎧 LOADED ${added} TRACK${added > 1 ? 'S' : ''} INTO WALKMAN!`, '#fbbf24');
            }
        }

        document.getElementById('btn-home-load-music').addEventListener('click', () => {
            musicFileInput.click();
        });
        musicFileInput.addEventListener('change', (e) => {
            handleLoadedMusicFiles(e.target.files);
            e.target.value = '';
        });

        document.getElementById('btn-home-music-toggle').addEventListener('click', () => {
            const isMuted = soundtrack.toggleMute();
            showPopup(isMuted ? '🔇 WALKMAN PAUSED' : '🎧 WALKMAN PLAYING', '#fbbf24');
        });
        document.getElementById('btn-hud-music-toggle').addEventListener('click', () => {
            const isMuted = soundtrack.toggleMute();
            showPopup(isMuted ? '🔇 WALKMAN PAUSED' : '🎧 WALKMAN PLAYING', '#fbbf24');
        });
        document.getElementById('btn-hud-music-prev').addEventListener('click', () => {
            soundtrack.prev();
            showPopup(`⏮ ${soundtrack.getCurrentTrack().title}`, '#fbbf24');
        });
        document.getElementById('btn-hud-music-next').addEventListener('click', () => {
            soundtrack.next();
            showPopup(`⏭ ${soundtrack.getCurrentTrack().title}`, '#fbbf24');
        });

        window.addEventListener('dragenter', (e) => {
            if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
                e.preventDefault();
                dragDepth += 1;
                musicDropOverlay.classList.remove('hidden');
            }
        });
        window.addEventListener('dragover', (e) => {
            if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
                e.preventDefault();
            }
        });
        window.addEventListener('dragleave', (e) => {
            if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
                dragDepth = Math.max(0, dragDepth - 1);
                if (dragDepth === 0) musicDropOverlay.classList.add('hidden');
            }
        });
        window.addEventListener('drop', (e) => {
            if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                e.preventDefault();
                dragDepth = 0;
                musicDropOverlay.classList.add('hidden');
                handleLoadedMusicFiles(e.dataTransfer.files);
            }
        });

        if (DOM.btnCcMusicMute) {
            DOM.btnCcMusicMute.addEventListener('click', () => {
                const isMuted = soundtrack.toggleMute();
                showPopup(isMuted ? '🔇 SOUNDTRACK MUTED' : '🎵 SOUNDTRACK UNMUTED', '#fbbf24');
            });
        }
        if (DOM.ccMusicVol) {
            DOM.ccMusicVol.addEventListener('input', (e) => {
                const pct = parseInt(e.target.value, 10) || 0;
                soundtrack.setVolume(pct / 100);
                if (DOM.ccMusicVolPct) DOM.ccMusicVolPct.textContent = `${pct}%`;
            });
        }

        document.getElementById('btn-close-station').addEventListener('click', () => openStationModal(false));
        document.getElementById('btn-close-graveyard').addEventListener('click', () => toggleGraveyardModal(false));
        document.getElementById('btn-demo-kit').addEventListener('click', () => {
            const cost = CONFIG.craftCost;
            STATE.herbs += cost.herbs;
            STATE.shells += cost.shells;
            STATE.coils += cost.coils;
            audio.playPickup();
            showPopup(`+${cost.herbs} HERBS 🌿, +${cost.shells} SHELLS 🧪, +${cost.coils} COILS ⚙️ ADDED`, '#fbbf24');
            updateHUD(true);
        });
        document.getElementById('btn-store-cart').addEventListener('click', () => finalizeCraftedCart(false));
        document.getElementById('btn-equip-cart').addEventListener('click', () => finalizeCraftedCart(true));
        DOM.btnNextDay.addEventListener('click', resumeNextDayPrep);
        document.getElementById('btn-win-replay').addEventListener('click', () => resetWorldSession('day', false, false));
        document.getElementById('btn-retry').addEventListener('click', () => resetWorldSession(STATE.phase, false, true));

        document.getElementById('wb-drag-pad').addEventListener('mousedown', (e) => {
            STATE.isDraggingLab = true;
            STATE.lastMouseX = e.clientX;
            STATE.lastMouseY = e.clientY;
        });

        function handleLabMouseMove(dx, dy) {
            if (!STATE.stationOpen || !STATE.isDraggingLab) return;
            if (STATE.craftStage === 'stir') {
                STATE.craftProgress = Math.min(100, STATE.craftProgress + Math.hypot(dx, dy) * 0.22);
                stirRod.rotation.y += dx * 0.08;
                if (STATE.craftProgress >= 100) {
                    STATE.craftStage = 'inject';
                    STATE.craftProgress = 0;
                    audio.playClick();
                }
                updateWorkbenchUI();
            } else if (STATE.craftStage === 'inject') {
                if (dy > 0) {
                    STATE.craftProgress = Math.min(100, STATE.craftProgress + dy * 0.38);
                    if (STATE.craftProgress >= 100) {
                        STATE.craftStage = 'press';
                        STATE.pressLeverPull = 0;
                        audio.playClick();
                    }
                    updateWorkbenchUI();
                }
            } else if (STATE.craftStage === 'press') {
                if (dy > 0) {
                    STATE.pressLeverPull = Math.min(1, STATE.pressLeverPull + dy * 0.0048);
                    if (STATE.pressLeverPull >= 1) {
                        STATE.craftStage = 'done';
                        audio.playPressLock();
                    }
                    updateWorkbenchUI();
                }
            }
        }

        

        const keys = {};
        window.addEventListener('keydown', (e) => {
            const k = e.key.toLowerCase();
            if (e.key.startsWith('Arrow')) e.preventDefault();
            keys[k] = true;

            if (!soundtrack.started && !soundtrack.muted) {
                soundtrack.start();
            }

            if (k === 'm') {
                const isMuted = soundtrack.toggleMute();
                showPopup(isMuted ? '🔇 SOUNDTRACK MUTED' : '🎵 SOUNDTRACK UNMUTED', '#fbbf24');
                return;
            }
            if (e.key === '[') {
                soundtrack.prev();
                if (soundtrack.tracks.length > 1) showPopup(`⏮ ${soundtrack.getCurrentTrack().title}`, '#fbbf24');
                return;
            }
            if (e.key === ']') {
                soundtrack.next();
                if (soundtrack.tracks.length > 1) showPopup(`⏭ ${soundtrack.getCurrentTrack().title}`, '#fbbf24');
                return;
            }

            if (STATE.storyActive && e.code === 'Space') {
                e.preventDefault();
                finishStoryIntro();
                return;
            }
            if (!STATE.isPlaying || STATE.storyActive) return;

            if (e.key === 'Tab') {
                e.preventDefault();
                toggleControlCenter(!STATE.ccOpen);
                return;
            }
            if (k === 'g') {
                if (!STATE.carryingBackpack) {
                    const distPack = Math.hypot(PLAYER.pos.x - backpackGroup.position.x, PLAYER.pos.z - backpackGroup.position.z);
                    if (distPack > 3.2) {
                        showPopup('🎒 WALK OVER TO THE BACKPACK IN THE CABIN TO PICK IT UP FIRST!', '#fbbf24');
                        return;
                    }
                    STATE.carryingBackpack = true;
                    backpackGroup.visible = false;
                    audio.playPickup();
                }
                toggleGraveyardModal(!STATE.graveyardOpen);
                return;
            }
            if (k === 't') {
                STATE.flashlightOn = !STATE.flashlightOn;
                flashlight.visible = STATE.flashlightOn;
                audio.playClick();
                return;
            }
            if (k === 'n' && STATE.phase === 'day') {
                startCurrentNightShift();
                return;
            }
            if (k === 'f' && !STATE.stationOpen && !STATE.graveyardOpen && !STATE.ccOpen) {
                consumeCookedRation();
                return;
            }
            if (k >= '1' && k <= '6') {
                const idx = parseInt(k, 10) - 1;
                if (idx < STATE.cartStorage.length) {
                    STATE.activeCartIndex = idx;
                    audio.playClick();
                    updateHUD(true);
                    showPopup(`EQUIPPED: ${CONFIG.carts[STATE.cartStorage[idx].type].name.toUpperCase()}`, '#fbbf24');
                }
                return;
            }
            // [Shift] Target Lock-On System: Places a 3D glowing box on a zombie
            if (e.key === 'Shift' && !e.repeat && !STATE.stationOpen && !STATE.graveyardOpen && !STATE.ccOpen) {
                if (STATE.phase !== 'night' || zombies.length === 0) {
                    showPopup('🎯 NO NIGHT CREATURES NEARBY TO LOCK ONTO!', '#94a3b8');
                    return;
                }
                if (acquireOrCycleZombieLock()) {
                    audio.playTone(760, 'sine', 0.08, 0.09, 1080);
                    showPopup('🎯 TARGET LOCKED! SMOKE [HOLD LMB] & PRESS [R] TO BLOW O-RING!', '#38bdf8');
                    updateHUD(true);
                } else {
                    showPopup('🎯 NO ACTIVE CREATURES IN RANGE TO LOCK ONTO!', '#94a3b8');
                }
                return;
            }

            // Smoke-Charged Blow O's: Sends a compact O-Ring at the locked-on zombie to make it leave!
            if (k === 'r' && !STATE.stationOpen && !STATE.graveyardOpen && !STATE.ccOpen) {
                if (!STATE.oRingReady) {
                    showPopup('💨 SMOKE YOUR YART [HOLD LMB] FIRST TO CHARGE AN O-RING!', '#94a3b8');
                    return;
                }
                if (!STATE.lockedZombie || STATE.lockedZombie.pacified > 0) {
                    showPopup('🎯 PRESS [SHIFT] TO LOCK ONTO A ZOMBIE FIRST!', '#fbbf24');
                    return;
                }
                const targetZ = STATE.lockedZombie;
                STATE.oRingReady = false;
                STATE.calm = Math.min(100, STATE.calm + 12);
                spawnVapor(true);
                audio.playExhale(true);
                CAM_FX.triggerShake(0.055, 0.28);

                SCRATCH.v1.subVectors(targetZ.mesh.position, PLAYER.pos).setY(0).normalize();
                targetZ.knockbackVel.copy(SCRATCH.v1).multiplyScalar(11.0);
                targetZ.pacified = 26;
                targetZ.eyeMat.color.setHex(0x38bdf8);
                STATE.pacifiedTotal += 1;

                STATE.lockedZombie = null;
                lockBoxGroup.visible = false;

                showPopup('⭕ FOCUSED O-RING HIT! LOCKED CREATURE RETREATING INTO THE FOG!', '#38bdf8');
                updateHUD(true);
                return;
            }
            if (k === 'e') {
                if (e.repeat) return;
                if (STATE.stationOpen) { openStationModal(false); return; }
                if (STATE.graveyardOpen) { toggleGraveyardModal(false); return; }
                if (STATE.nearbyTarget) STATE.nearbyTarget.onInteract();
            }
        });
        window.addEventListener('keyup', (e) => {
            const k = e.key.toLowerCase();
            keys[k] = false;

            if (k === 'e' && STATE.fishingState === 'charging') {
                const power = Math.max(0.25, STATE.castCharge);
                STATE.fishingState = 'waiting';
                STATE.castDistance = 0.5 + power * 1.9;
                STATE.fishingCatchIsGolden = Math.random() < (0.14 + power * 0.28);
                STATE.nibbleCount = 1 + Math.floor(Math.random() * 2);
                STATE.fishingTimer = 1.6 + Math.random() * 1.5;

                bobberGroup.position.set(-1.3 + STATE.castDistance, 0.07, -0.15 + (Math.random() - 0.5) * 0.8);
                bobberGroup.visible = true;
                fishingLine.visible = true;
                fishingRodGroup.rotation.z = -1.02;

                DOM.fishingHud.classList.add('hidden');
                audio.playSplash();
                SCRATCH.v3.set(POND_POS.x + bobberGroup.position.x, 0.08, POND_POS.z + bobberGroup.position.z);
                spawnSparkBurst(SCRATCH.v3, 0xbae6fd, 8, 2.4);
                showPopup(power > 0.82 ? '🎯 SWEET SPOT CAST! HIGHER GOLDEN TROUT CHANCE!' : '🎣 BOBBER IN THE WATER — WAIT FOR THE DEEP PLUNGE!', '#38bdf8');
            }
        });

        function checkDepletedCart() {
            const activeCart = STATE.cartStorage[STATE.activeCartIndex];
            if (activeCart && activeCart.oil <= 0.003) {
                const info = CONFIG.carts[activeCart.type];
                STATE.graveyardCarts.unshift({
                    id: `gy_${Date.now()}`,
                    name: `Empty ${info.name}`,
                    shells: 1,
                    coils: 1
                });
                STATE.cartStorage.splice(STATE.activeCartIndex, 1);
                STATE.activeCartIndex = Math.max(0, STATE.cartStorage.length - 1);
                showPopup(`EMPTY ${info.name.toUpperCase()} TOSSED INTO THE YART GRAVEYARD!`, '#fbbf24');
            }
        }

        let isMouseDown = false;
        renderer.domElement.addEventListener('mousedown', (e) => {
            if (!soundtrack.started && !soundtrack.muted) soundtrack.start();
            if (!STATE.isPlaying || STATE.storyActive || STATE.ccOpen || STATE.graveyardOpen) return;
            isMouseDown = true;
            STATE.lastMouseX = e.clientX;
            STATE.lastMouseY = e.clientY;

            if (STATE.stationOpen) {
                STATE.isDraggingLab = true;
                return;
            }
            if (STATE.fishingState === 'reeling') {
                return;
            }
            if (document.pointerLockElement !== renderer.domElement && renderer.domElement.requestPointerLock) {
                try {
                    const p = renderer.domElement.requestPointerLock();
                    if (p && p.catch) p.catch(() => {});
                } catch (_) {}
            }
            const activeCart = STATE.cartStorage[STATE.activeCartIndex];
            if (activeCart && activeCart.oil > 0.003) {
                STATE.inhaling = true;
                DOM.crosshair.classList.add('inhaling');
                DOM.inhaleHaze.style.opacity = '1';
                audio.startInhale();
            } else {
                showPopup('CART IS EMPTY! PRESS A NEW CART AT THE WORKBENCH', '#f87171');
            }
        });

        window.addEventListener('mouseup', () => {
            isMouseDown = false;
            STATE.isDraggingLab = false;
            if (STATE.inhaling) {
                STATE.inhaling = false;
                DOM.crosshair.classList.remove('inhaling');
                DOM.inhaleHaze.style.opacity = '0';
                audio.stopInhale();
                if (STATE.inhaleCharge > 0.12) {
                    spawnVapor(false);
                    audio.playExhale(false);
                    if (!STATE.oRingReady) {
                        STATE.oRingReady = true;
                        showPopup(STATE.lockedZombie ? '💨 O-RING CHARGED! PRESS [R] TO BANISH LOCKED ZOMBIE!' : '💨 O-RING CHARGED! PRESS [SHIFT] TO LOCK ON A ZOMBIE, THEN [R]!', '#38bdf8');
                    }
                }
                STATE.inhaleCharge = 0;
                updateHUD(true);
            }
        });

        window.addEventListener('mousemove', (e) => {
            const dx = e.movementX !== undefined && document.pointerLockElement === renderer.domElement
                ? e.movementX
                : e.clientX - STATE.lastMouseX;
            const dy = e.movementY !== undefined && document.pointerLockElement === renderer.domElement
                ? e.movementY
                : e.clientY - STATE.lastMouseY;
            STATE.lastMouseX = e.clientX;
            STATE.lastMouseY = e.clientY;

            if (STATE.stationOpen) {
                handleLabMouseMove(dx, dy);
                return;
            }
            if (!STATE.isPlaying || STATE.storyActive || STATE.graveyardOpen || STATE.ccOpen) return;
            if (document.pointerLockElement === renderer.domElement || isMouseDown) {
                PLAYER.yaw -= dx * 0.0024;
                PLAYER.pitch = Math.max(-1.35, Math.min(1.35, PLAYER.pitch - dy * 0.0024));
            }
        });

        window.addEventListener('resize', applyRenderResolution);

        // =========================================================================
        // 13. MAIN SIMULATION & RENDER LOOP (Fishing, Cooking, Hunger & Front AI)
        // =========================================================================
        let lastTime = performance.now();
        let lastClockMinute = -1;
        let emberTimer = 0;
        const DEVICE_REST_POS = new THREE.Vector3(0.24, -0.22, -0.42);
        const DEVICE_INHALE_POS = new THREE.Vector3(0.04, -0.11, -0.26);
        const BENCH_CAM_TARGET = new THREE.Vector3(-2.15, 1.72, -0.35);

        function updateVaporList(pool, dt, isRing, pacifyRadiusSq) {
            for (let i = 0; i < pool.length; i++) {
                const vc = pool[i];
                if (!vc.active) continue;

                vc.age += dt;
                if (vc.age >= vc.maxAge) {
                    vc.active = false;
                    vc.mesh.visible = false;
                    continue;
                }

                const lifeRatio = vc.age / vc.maxAge;
                vc.vel.multiplyScalar(Math.pow(0.28, dt));
                vc.vel.y += dt * (isRing ? 0.16 : 0.34);
                vc.mesh.position.addScaledVector(vc.vel, dt);

                if (
                    Math.abs(vc.mesh.position.x) < 3.9 &&
                    vc.mesh.position.z > -3.5 &&
                    vc.mesh.position.z < 2.6 &&
                    vc.mesh.position.y > 3.1
                ) {
                    vc.mesh.position.y = 3.1;
                    vc.vel.y = 0;
                }

                if (isRing) {
                    const expand = 0.46 + lifeRatio * 0.85;
                    vc.mesh.scale.set(expand, expand, 0.55 + lifeRatio * 0.45);
                    vc.mesh.rotation.z += dt * 2.4;
                } else {
                    vc.mesh.scale.setScalar(vc.baseScale * (1 + lifeRatio * 2.2));
                }
                vc.mat.opacity = (isRing ? 0.78 : 0.45) * (1 - lifeRatio);

                // Regular smoke clouds no longer banish everyone; only a focused O-Ring affects the struck/locked target!
                if (!isRing) continue;

                for (let zIdx = 0; zIdx < zombies.length; zIdx++) {
                    const z = zombies[zIdx];
                    const dx = z.mesh.position.x - vc.mesh.position.x;
                    const dz = z.mesh.position.z - vc.mesh.position.z;
                    if (dx * dx + dz * dz < 2.25) {
                        if (vc.slowFactor < 0.3) {
                            z.slowTimer = 10;
                            z.slowFactor = vc.slowFactor;
                        }
                        if (vc.knockback > 0) {
                            SCRATCH.v1.subVectors(z.mesh.position, PLAYER.pos).setY(0).normalize();
                            z.knockbackVel.copy(SCRATCH.v1).multiplyScalar(vc.knockback);
                        }
                        if (z.pacified <= 0) {
                            z.pacified = vc.pacifyDuration;
                            z.eyeMat.color.setHex(0x38bdf8);
                            STATE.pacifiedTotal += 1;
                            STATE.calm = Math.min(100, STATE.calm + 12);
                            if (STATE.lockedZombie === z) {
                                STATE.lockedZombie = null;
                                lockBoxGroup.visible = false;
                            }
                        }
                    }
                }
            }
        }

        function updateSparks(dt) {
            for (let i = 0; i < sparkPool.length; i++) {
                const sp = sparkPool[i];
                if (!sp.active) continue;
                sp.age += dt;
                if (sp.age >= sp.maxAge) {
                    sp.active = false;
                    sp.mesh.visible = false;
                    continue;
                }
                sp.vel.y -= dt * 7.5;
                sp.mesh.position.addScaledVector(sp.vel, dt);
                sp.mat.opacity = 1 - sp.age / sp.maxAge;
            }
        }

        function updateCameraVisualEffects(dt, isMoving, strafeInput, turnInput) {
            if (CAM_FX.hitFlash > 0) {
                CAM_FX.hitFlash = Math.max(0, CAM_FX.hitFlash - dt * 2.4);
                DOM.hitFlash.style.opacity = CAM_FX.hitFlash.toFixed(2);
            }
            if (CAM_FX.chromatic > 0) {
                CAM_FX.chromatic = Math.max(0, CAM_FX.chromatic - dt * 1.9);
                DOM.chromaticOverlay.style.opacity = CAM_FX.chromatic.toFixed(2);
            }
            if (CAM_FX.speedLines > 0) {
                CAM_FX.speedLines = Math.max(0, CAM_FX.speedLines - dt * 2.1);
                DOM.speedLines.style.opacity = CAM_FX.speedLines.toFixed(2);
            }

            const inhaleZoom = STATE.inhaling ? -3.5 * STATE.inhaleCharge : 0;
            const speedFovBoost = STATE.speedBuffTimer > 0 && isMoving ? 3.5 : 0;
            CAM_FX.fovKick *= Math.pow(0.06, dt);
            const targetFov = CONFIG.player.baseFov + inhaleZoom + speedFovBoost + CAM_FX.fovKick;
            if (Math.abs(camera.fov - targetFov) > 0.04) {
                camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 14);
                camera.updateProjectionMatrix();
            }

            const targetBob = isMoving ? 1.0 : 0.0;
            CAM_FX.bobAmount += (targetBob - CAM_FX.bobAmount) * Math.min(1, dt * 10);

            if (isMoving) {
                CAM_FX.bobTimer += dt * 10.5;
                const halfCycle = Math.floor(CAM_FX.bobTimer / Math.PI);
                if (halfCycle !== CAM_FX.lastStepHalfCycle) {
                    CAM_FX.lastStepHalfCycle = halfCycle;
                    audio.playFootstep();
                    CAM_FX.triggerShake(0.011, 0.09);
                }
            }

            const targetStrafeRoll = -strafeInput * 0.022 - turnInput * 0.014;
            CAM_FX.strafeRoll += (targetStrafeRoll - CAM_FX.strafeRoll) * Math.min(1, dt * 10);

            if (!STATE.stationOpen && !STATE.graveyardOpen && !STATE.ccOpen) {
                const bobY = Math.sin(CAM_FX.bobTimer * 2) * 0.042 * CAM_FX.bobAmount;
                const bobX = Math.cos(CAM_FX.bobTimer) * 0.026 * CAM_FX.bobAmount;
                const bobRoll = Math.cos(CAM_FX.bobTimer) * 0.012 * CAM_FX.bobAmount;

                SCRATCH.v1.set(Math.cos(PLAYER.yaw), 0, -Math.sin(PLAYER.yaw));
                camera.position.x += SCRATCH.v1.x * bobX;
                camera.position.z += SCRATCH.v1.z * bobX;
                camera.position.y += bobY;

                SCRATCH.euler.set(PLAYER.pitch, PLAYER.yaw, CAM_FX.strafeRoll + bobRoll, 'YXZ');
                camera.quaternion.setFromEuler(SCRATCH.euler);

                if (CAM_FX.workbenchExitBlend > 0.001) {
                    CAM_FX.workbenchExitBlend = Math.max(0, CAM_FX.workbenchExitBlend - dt * 6.5);
                    const t = CAM_FX.workbenchExitBlend * CAM_FX.workbenchExitBlend;
                    camera.position.lerp(CAM_FX.workbenchExitPos, t);
                    SCRATCH.q2.copy(camera.quaternion).slerp(CAM_FX.workbenchExitQuat, t);
                    camera.quaternion.copy(SCRATCH.q2);
                }
            }

            if (CAM_FX.shakeIntensity > 0.0005) {
                CAM_FX.shakeTime += dt;
                const progress = Math.min(1, CAM_FX.shakeTime / Math.max(0.05, CAM_FX.shakeDuration));
                const decay = 1 - progress;
                const mag = CAM_FX.shakeIntensity * decay;
                camera.position.x += (Math.random() * 2 - 1) * mag;
                camera.position.y += (Math.random() * 2 - 1) * mag;
                camera.position.z += (Math.random() * 2 - 1) * mag;
                if (progress >= 1) CAM_FX.shakeIntensity = 0;
            }
        }

        function animate(now = performance.now()) {
            requestAnimationFrame(animate);
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;

            const currentMin = Math.floor(now / 60000);
            if (currentMin !== lastClockMinute) {
                lastClockMinute = currentMin;
                DOM.ps5Clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            }

            // Update Instanced Clouds
            SCRATCH.q1.identity();
            for (let i = 0; i < cloudData.length; i++) {
                const c = cloudData[i];
                c.x += dt * 0.65;
                if (c.x > 60) c.x = -60;
                for (let p = 0; p < c.puffs.length; p++) {
                    const puff = c.puffs[p];
                    SCRATCH.pos.set(c.x + puff.ox, c.y + puff.oy, c.z + puff.oz);
                    SCRATCH.scale.set(puff.sx, puff.sy, puff.sz);
                    SCRATCH.mat4.compose(SCRATCH.pos, SCRATCH.q1, SCRATCH.scale);
                    cloudInstanced.setMatrixAt(puff.idx, SCRATCH.mat4);
                }
            }
            cloudInstanced.instanceMatrix.needsUpdate = true;

            if (STATE.phase === 'night') {
                starMat.opacity = 0.78 + Math.sin(now * 0.0022) * 0.16;
                brightStarMat.opacity = 0.80 + Math.cos(now * 0.0035) * 0.20;
                moonHaloInner.scale.setScalar(1.0 + Math.sin(now * 0.0018) * 0.04);
            }

            hearthLight.intensity = 1.2 + Math.sin(now * 0.011) * 0.3;
            emberTimer += dt;
            if (emberTimer > 0.35) {
                emberTimer = 0;
                SCRATCH.v1.set(2.9 + (Math.random() - 0.5) * 0.3, 0.55, -1.5 + (Math.random() - 0.5) * 0.4);
                spawnSparkBurst(SCRATCH.v1, 0xf97316, 1, 1.2);
            }
            updateSparks(dt);

            // VHS Story Intro Camera Cuts
            if (STATE.isPlaying && STATE.storyActive) {
                STATE.storyTimer += dt;
                if (STATE.storyTimer < 4.5) {
                    setHudValue('storyTs', DOM.storyTimestamp, 'textContent', 'DEC 07, 2026 • 04:12 PM — BLACKRIDGE CABIN');
                    setHudValue('storyCap', DOM.storyCaption, 'textContent', '"The emergency broadcast cut out an hour ago. Roads down the mountain are blocked..."');
                    camera.position.set(-1.5 + STATE.storyTimer * 0.2, 1.85, 0.8);
                    camera.lookAt(-3.1, 1.15, -0.35);
                } else if (STATE.storyTimer < 9.0) {
                    setHudValue('storyTs', DOM.storyTimestamp, 'textContent', 'DEC 07, 2026 • 04:13 PM — FISHING POND & HERB PLANTER');
                    setHudValue('storyCap', DOM.storyCaption, 'textContent', '"Catch trout at the pond, fry rations on the hearth skillet, salvage THE YART GRAVEYARD, and hold the cabin!"');
                    camera.position.set(1.2, 2.3, 9.5 - (STATE.storyTimer - 4.5) * 0.35);
                    camera.lookAt(5.5, 0.4, 6.2);
                } else {
                    finishStoryIntro();
                }
                renderer.render(scene, camera);
                return;
            }

            if (STATE.isPlaying) {
                if (STATE.invulnTimer > 0) STATE.invulnTimer = Math.max(0, STATE.invulnTimer - dt);
                if (STATE.speedBuffTimer > 0) STATE.speedBuffTimer = Math.max(0, STATE.speedBuffTimer - dt);

                let isMoving = false;
                let strafeInput = 0;
                let turnInput = 0;

                // 1. Camera & First-Person Movement (WASD Move + Arrow Keys Turn/Look)
                if (STATE.stationOpen) {
                    camera.position.lerp(BENCH_CAM_TARGET, 0.16);
                    camera.up.set(0, 1, 0);
                    camera.lookAt(-3.15, 1.24, -0.35);

                    if (STATE.craftStage === 'press' && !STATE.isDraggingLab && STATE.pressLeverPull > 0) {
                        STATE.pressLeverPull = Math.max(0, STATE.pressLeverPull - dt * 1.4);
                        updateWorkbenchUI();
                    }
                } else if (!STATE.graveyardOpen && !STATE.ccOpen) {
                    if (keys['arrowleft']) {
                        PLAYER.yaw += CONFIG.player.turnSpeed * dt;
                        turnInput -= 1;
                    }
                    if (keys['arrowright']) {
                        PLAYER.yaw -= CONFIG.player.turnSpeed * dt;
                        turnInput += 1;
                    }
                    if (keys['arrowup']) {
                        PLAYER.pitch = Math.min(1.35, PLAYER.pitch + CONFIG.player.pitchSpeed * dt);
                    }
                    if (keys['arrowdown']) {
                        PLAYER.pitch = Math.max(-1.35, PLAYER.pitch - CONFIG.player.pitchSpeed * dt);
                    }

                    SCRATCH.v1.set(-Math.sin(PLAYER.yaw), 0, -Math.cos(PLAYER.yaw));
                    SCRATCH.v2.set(Math.cos(PLAYER.yaw), 0, -Math.sin(PLAYER.yaw));
                    SCRATCH.v3.set(0, 0, 0);

                    if (keys['w']) SCRATCH.v3.add(SCRATCH.v1);
                    if (keys['s']) SCRATCH.v3.sub(SCRATCH.v1);
                    if (keys['d']) { SCRATCH.v3.add(SCRATCH.v2); strafeInput += 1; }
                    if (keys['a']) { SCRATCH.v3.sub(SCRATCH.v2); strafeInput -= 1; }

                    if (SCRATCH.v3.lengthSq() > 0) {
                        isMoving = true;
                        const hungerMult = STATE.hunger <= 20 ? 0.68 : 1.0;
                        const buffMult = STATE.speedBuffTimer > 0 ? 1.24 : 1.0;
                        const moveSpeed = PLAYER.speed * hungerMult * buffMult;

                        SCRATCH.v3.normalize().multiplyScalar(moveSpeed * dt);
                        let nextX = PLAYER.pos.x + SCRATCH.v3.x;
                        let nextZ = PLAYER.pos.z + SCRATCH.v3.z;

                        // Keep player out of deep fishing pond center
                        const pondDist = Math.hypot(nextX - POND_POS.x, nextZ - POND_POS.z);
                        if (pondDist < 2.65) {
                            const pushAngle = Math.atan2(nextZ - POND_POS.z, nextX - POND_POS.x);
                            nextX = POND_POS.x + Math.cos(pushAngle) * 2.65;
                            nextZ = POND_POS.z + Math.sin(pushAngle) * 2.65;
                        }

                        const blockedBack = Math.abs(nextZ - (-3.6)) < 0.42 && Math.abs(nextX) < 4.2;
                        const blockedLeft = Math.abs(nextX - (-4.0)) < 0.42 && nextZ > -3.7 && nextZ < 2.8;
                        const blockedRight = Math.abs(nextX - 4.0) < 0.42 && nextZ > -3.7 && nextZ < 2.8;
                        const blockedFront = Math.abs(nextZ - 2.65) < 0.42 && Math.abs(nextX) < 4.2 && Math.abs(nextX) > 1.05;

                        if (!blockedBack && !blockedLeft && !blockedRight && !blockedFront) {
                            const b = CONFIG.player.worldBound;
                            PLAYER.pos.x = Math.max(-b, Math.min(b, nextX));
                            PLAYER.pos.z = Math.max(-b, Math.min(b, nextZ));
                        }
                    }

                    camera.position.copy(PLAYER.pos);
                }

                updateCameraVisualEffects(dt, isMoving, strafeInput, turnInput);

                // 1B. Hunger Drain, Fishing Pond Simulation & Hearth Skillet Cooking
                const hungerDrainRate = STATE.phase === 'night' ? 0.58 : 0.26;
                STATE.hunger = Math.max(0, STATE.hunger - hungerDrainRate * dt);
                if (STATE.hunger <= 0) {
                    STATE.calm = Math.max(0, STATE.calm - 2.6 * dt);
                    if (STATE.calm <= 0) {
                        STATE.isPlaying = false;
                        if (document.pointerLockElement) document.exitPointerLock();
                        DOM.gameoverScreen.classList.remove('hidden');
                        return;
                    }
                }

                // Animate pond water shimmer, lily pads & swimming trout
                // Animate pond lily pads & swimming trout
                for (let l = 0; l < lilyPads.length; l++) {
                    lilyPads[l].position.y = 0.068 + Math.sin(now * 0.0025 + l) * 0.008;
                }
                for (let f = 0; f < pondFishSilhouettes.length; f++) {
                    const sf = pondFishSilhouettes[f];
                    sf.angle += sf.speed * dt;
                    sf.mesh.position.x = Math.cos(sf.angle) * sf.radius;
                    sf.mesh.position.z = Math.sin(sf.angle) * sf.radius;
                    sf.mesh.rotation.y = -sf.angle;
                }

                // Dynamic 3D Fishing Line + Multi-Stage Fishing Minigame
                if (STATE.fishingState === 'charging') {
                    STATE.castCharge += STATE.castChargeDir * dt * 1.35;
                    if (STATE.castCharge >= 1) { STATE.castCharge = 1; STATE.castChargeDir = -1; }
                    if (STATE.castCharge <= 0.1) { STATE.castCharge = 0.1; STATE.castChargeDir = 1; }
                    const pct = Math.round(STATE.castCharge * 100);
                    DOM.fishChargeBar.style.width = `${pct}%`;
                    DOM.fishHudPct.textContent = `${pct}%`;
                    fishingRodGroup.rotation.z = -0.82 + STATE.castCharge * 0.45;
                } else if (STATE.fishingState === 'waiting') {
                    STATE.fishingTimer -= dt;
                    bobberGroup.position.y = 0.07 + Math.sin(now * 0.006) * 0.012;

                    if (STATE.fishingTimer <= 0) {
                        if (STATE.nibbleCount > 0) {
                            STATE.nibbleCount -= 1;
                            STATE.fishingTimer = 1.1 + Math.random() * 1.2;
                            bobberGroup.position.y = 0.035;
                            audio.playTone(320, 'sine', 0.06, 0.05, 220);
                            SCRATCH.v3.set(POND_POS.x + bobberGroup.position.x, 0.08, POND_POS.z + bobberGroup.position.z);
                            spawnSparkBurst(SCRATCH.v3, 0xbae6fd, 3, 1.2);
                        } else {
                            STATE.fishingState = 'bite';
                            STATE.fishingBiteWindow = 3.2;
                            audio.playBiteAlert();
                            showPopup('❗ BIG BITE! PRESS [E] NOW TO HOOK IT!', '#fbbf24');
                        }
                    }
                } else if (STATE.fishingState === 'bite') {
                    STATE.fishingBiteWindow -= dt;
                    bobberGroup.position.y = -0.02 + Math.sin(now * 0.036) * 0.03;
                    if (Math.random() < dt * 10) {
                        SCRATCH.v3.set(POND_POS.x + bobberGroup.position.x, 0.08, POND_POS.z + bobberGroup.position.z);
                        spawnSparkBurst(SCRATCH.v3, 0xbae6fd, 3, 1.8);
                    }
                    if (STATE.fishingBiteWindow <= 0) {
                        resetFishingState();
                        showPopup('🐟 THE FISH SLIPPED THE HOOK!', '#94a3b8');
                    }
                } else if (STATE.fishingState === 'reeling') {
                    const isPulling = Boolean(keys['e'] || isMouseDown);
                    const zoneWidth = STATE.fishingCatchIsGolden ? 0.22 : 0.28;

                    const accel = isPulling ? 2.45 : -2.15;
                    STATE.reelZoneVel += accel * dt;
                    STATE.reelZoneVel *= Math.pow(0.08, dt);
                    STATE.reelZonePos += STATE.reelZoneVel * dt;

                    if (STATE.reelZonePos < 0) {
                        STATE.reelZonePos = 0;
                        STATE.reelZoneVel = Math.max(0, -STATE.reelZoneVel * 0.35);
                    } else if (STATE.reelZonePos > 1 - zoneWidth) {
                        STATE.reelZonePos = 1 - zoneWidth;
                        STATE.reelZoneVel = Math.min(0, -STATE.reelZoneVel * 0.35);
                    }

                    STATE.reelFishTimer -= dt;
                    if (STATE.reelFishTimer <= 0) {
                        STATE.reelFishTimer = (STATE.fishingCatchIsGolden ? 0.35 : 0.55) + Math.random() * 0.65;
                        STATE.reelFishTarget = Math.random();
                    }
                    const fishSpeed = STATE.fishingCatchIsGolden ? 2.3 : 1.45;
                    STATE.reelFishPos += (STATE.reelFishTarget - STATE.reelFishPos) * Math.min(1, dt * fishSpeed);

                    const insideZone = STATE.reelFishPos >= STATE.reelZonePos && STATE.reelFishPos <= (STATE.reelZonePos + zoneWidth);
                    if (insideZone) {
                        STATE.reelProgress = Math.min(1, STATE.reelProgress + dt * 0.34);
                        DOM.fishCatchZone.style.borderColor = '#4ade80';
                        DOM.fishCatchZone.style.backgroundColor = 'rgba(74, 222, 128, 0.38)';
                        STATE.reelClickTimer -= dt;
                        if (STATE.reelClickTimer <= 0) {
                            STATE.reelClickTimer = 0.14;
                            audio.playTone(540 + STATE.reelProgress * 320, 'triangle', 0.035, 0.04);
                        }
                    } else {
                        STATE.reelProgress = Math.max(0, STATE.reelProgress - dt * 0.24);
                        DOM.fishCatchZone.style.borderColor = '#f87171';
                        DOM.fishCatchZone.style.backgroundColor = 'rgba(248, 113, 113, 0.32)';
                    }

                    bobberGroup.position.x = THREE.MathUtils.lerp(bobberGroup.position.x, -1.6 + (1 - STATE.reelProgress) * STATE.castDistance, dt * 3);
                    bobberGroup.position.z += Math.sin(now * 0.018) * dt * 1.4;
                    bobberGroup.position.y = 0.04 + Math.sin(now * 0.03) * 0.025;
                    fishingRodGroup.rotation.z = -1.08 - (isPulling ? 0.16 : 0.04) + Math.sin(now * 0.04) * 0.03;

                    if (Math.random() < dt * 14) {
                        SCRATCH.v3.set(POND_POS.x + bobberGroup.position.x, 0.08, POND_POS.z + bobberGroup.position.z);
                        spawnSparkBurst(SCRATCH.v3, 0xe0f2fe, 2, 2.2);
                    }

                    const progPct = Math.round(STATE.reelProgress * 100);
                    DOM.fishCatchZone.style.left = `${(STATE.reelZonePos * 100).toFixed(1)}%`;
                    DOM.fishCatchZone.style.width = `${(zoneWidth * 100).toFixed(1)}%`;
                    DOM.fishTargetMarker.style.left = `${(STATE.reelFishPos * 100).toFixed(1)}%`;
                    DOM.fishTargetMarker.textContent = STATE.fishingCatchIsGolden ? '✨' : '🐟';
                    DOM.fishProgressBar.style.width = `${progPct}%`;
                    DOM.fishHudPct.textContent = `${progPct}%`;

                    if (STATE.reelProgress >= 1) {
                        const wasGolden = STATE.fishingCatchIsGolden;
                        resetFishingState();
                        audio.playSplash();
                        audio.playPickup();
                        if (wasGolden) {
                            STATE.rawGoldenTrout += 1;
                            showPopup('✨ REELED IN A RARE GOLDEN BROOK TROUT! FRY AT HEARTH!', '#fbbf24');
                        } else {
                            STATE.rawTrout += 1;
                            showPopup('🐟 REELED IN MOUNTAIN TROUT! FRY AT HEARTH SKILLET!', '#38bdf8');
                        }
                        updateHUD(true);
                    } else if (STATE.reelProgress <= 0) {
                        resetFishingState();
                        audio.playTone(140, 'sawtooth', 0.22, 0.09, 65);
                        showPopup('💥 SNAP! THE FISH BROKE FREE FROM THE LINE!', '#f87171');
                    }
                }

                if (fishingLine.visible) {
                    const posAttr = fishingLine.geometry.attributes.position;
                    posAttr.setXYZ(1, bobberGroup.position.x, bobberGroup.position.y + 0.04, bobberGroup.position.z);
                    posAttr.needsUpdate = true;
                }

                // Hearth skillet pan-frying timer & sizzling sparks
                if (STATE.cookingState === 'cooking') {
                    STATE.cookingTimer += dt;
                    skilletFishGroup.position.y = 0.045 + Math.abs(Math.sin(now * 0.025)) * 0.012;
                    if (Math.random() < dt * 6) {
                        SCRATCH.v3.set(2.86, 0.68, -1.5);
                        spawnSparkBurst(SCRATCH.v3, 0xfb923c, 2, 1.4);
                    }
                    if (STATE.cookingTimer >= 3.2) {
                        STATE.cookingState = 'done';
                        fishBodyMat.color.setHex(STATE.cookingIsGolden ? 0xf59e0b : 0xb45309);
                        audio.playSizzle(0.45);
                        audio.playPickup();
                        showPopup('🍖 TROUT FINISHED FRYING! PRESS [E] AT SKILLET TO COLLECT!', '#4ade80');
                    }
                }

                // 2. First-Person 510 Device Inhale
                const activeCart = STATE.cartStorage[STATE.activeCartIndex];
                if (STATE.inhaling) {
                    if (activeCart && activeCart.oil > 0.003) {
                        const info = CONFIG.carts[activeCart.type];
                        activeCart.oil = Math.max(0, activeCart.oil - dt * info.burnRate);
                        STATE.inhaleCharge = Math.min(1, STATE.inhaleCharge + dt * 0.9);
                        STATE.calm = Math.min(100, STATE.calm + dt * info.calmRate);
                        deviceGroup.position.lerp(DEVICE_INHALE_POS, 0.22);
                        ledRing.material.color.setHex(info.color);
                        if (activeCart.oil <= 0.003) {
                            STATE.inhaling = false;
                            DOM.inhaleHaze.style.opacity = '0';
                            audio.stopInhale();
                            spawnVapor(false);
                            if (!STATE.oRingReady) {
                                STATE.oRingReady = true;
                                showPopup(STATE.lockedZombie ? '💨 O-RING CHARGED! PRESS [R] TO BANISH LOCKED ZOMBIE!' : '💨 O-RING CHARGED! PRESS [SHIFT] TO LOCK ON A ZOMBIE, THEN [R]!', '#38bdf8');
                            }
                            checkDepletedCart();
                        }
                    }
                } else {
                    deviceGroup.position.lerp(DEVICE_REST_POS, 0.16);
                    ledRing.material.color.setHex(STATE.oRingReady ? 0x38bdf8 : 0x64748b);
                }

                // 3. Herb Farm Hydration & Growth
                STATE.farmWater = Math.max(0, STATE.farmWater - dt * 0.0065);
                soilMat.color.setHex(STATE.farmWater > 0.25 ? 0x29170c : 0x574335);
                for (let i = 0; i < farmPlots.length; i++) {
                    const p = farmPlots[i];
                    if (STATE.farmWater > 0.15 && p.growth < 1.0) {
                        p.growth = Math.min(1.0, p.growth + dt * 0.085);
                        p.mesh.scale.setScalar(0.25 + p.growth * 0.75);
                    }
                }

                // 4. Update Pooled Volumetric Vapor & O-Rings
                const wave = CONFIG.nights[STATE.nightIndex] || CONFIG.nights[0];
                const pacifyRadiusSq = wave.vaporRadius * wave.vaporRadius;
                updateVaporList(plumePool, dt, false, pacifyRadiusSq);
                updateVaporList(ringPool, dt, true, pacifyRadiusSq);

                // 5. Night Shift Timer & Aggressive Front-Assault Zombie AI
                if (STATE.phase === 'night') {
                    if (STATE.lockedZombie) {
                        if (STATE.lockedZombie.pacified > 0 || !zombies.includes(STATE.lockedZombie)) {
                            STATE.lockedZombie = null;
                            lockBoxGroup.visible = false;
                        } else {
                            lockBoxGroup.visible = true;
                            lockBoxGroup.position.copy(STATE.lockedZombie.mesh.position);
                            lockWireBox.rotation.y = now * 0.0018;
                            lockBaseRing.rotation.z = -now * 0.0025;
                            lockTopDiamond.rotation.y = now * 0.004;
                            lockTopDiamond.position.y = 2.52 + Math.sin(now * 0.006) * 0.08;
                            lockWireMat.color.setHex(STATE.oRingReady ? 0x38bdf8 : 0xfbbf24);

                            // Keep camera smoothly locked onto the targeted zombie as either of you moves
                            if (!STATE.stationOpen && !STATE.graveyardOpen && !STATE.ccOpen) {
                                snapCameraToZombie(STATE.lockedZombie, Math.min(1, dt * 12));
                                SCRATCH.euler.set(PLAYER.pitch, PLAYER.yaw, CAM_FX.strafeRoll, 'YXZ');
                                camera.quaternion.setFromEuler(SCRATCH.euler);
                            }
                        }
                    } else {
                        lockBoxGroup.visible = false;
                    }
                    STATE.nightTimer -= dt;
                    if (STATE.nightTimer <= 0) {
                        handleDawnReached();
                        return;
                    }

                    const playerInsideCabin = Math.abs(PLAYER.pos.x) < 3.85 && PLAYER.pos.z > -3.45 && PLAYER.pos.z < 2.55;
                    const hitRadiusSq = wave.hitRadius * wave.hitRadius;

                    for (let i = 0; i < zombies.length; i++) {
                        const z = zombies[i];
                        z.groanCooldown -= dt;
                        if (z.groanCooldown <= 0) {
                            z.groanCooldown = 6 + Math.random() * 7;
                            if (z.mesh.position.distanceToSquared(PLAYER.pos) < 225) audio.playZombieGroan();
                        }

                        if (z.knockbackVel.lengthSq() > 0.02) {
                            z.mesh.position.addScaledVector(z.knockbackVel, dt);
                            z.knockbackVel.multiplyScalar(Math.pow(0.08, dt));
                        }

                        if (z.slowTimer > 0) {
                            z.slowTimer -= dt;
                            if (z.slowTimer <= 0) z.slowFactor = 1.0;
                        }

                        if (z.pacified > 0) {
                            z.pacified -= dt;
                            if (z.pacified <= 0) z.eyeMat.color.setHex(0xff2a2a);
                            SCRATCH.v1.set(z.mesh.position.x * 0.25, 0, 14 - z.mesh.position.z).normalize();
                            z.mesh.position.addScaledVector(SCRATCH.v1, dt * 1.4 * z.slowFactor);
                            z.mesh.lookAt(z.mesh.position.x + SCRATCH.v1.x, 0, z.mesh.position.z + SCRATCH.v1.z);
                            continue;
                        }

                        const zombieOutsideCabin = z.mesh.position.z > 2.45;
                        if (playerInsideCabin && zombieOutsideCabin) {
                            const funnelX = Math.max(-0.72, Math.min(0.72, z.doorOffset));
                            SCRATCH.v1.set(funnelX, 0, 2.2);
                        } else {
                            SCRATCH.v1.set(PLAYER.pos.x, 0, PLAYER.pos.z);
                        }

                        SCRATCH.v2.subVectors(SCRATCH.v1, z.mesh.position);
                        const dist = SCRATCH.v2.length();

                        SCRATCH.v3.set(0, 0, 0);
                        for (let j = 0; j < zombies.length; j++) {
                            if (i === j) continue;
                            const other = zombies[j];
                            const dx = z.mesh.position.x - other.mesh.position.x;
                            const dz = z.mesh.position.z - other.mesh.position.z;
                            const dSq = dx * dx + dz * dz;
                            if (dSq > 0.0001 && dSq < 0.95) {
                                const inv = (0.95 - dSq) / Math.sqrt(dSq);
                                SCRATCH.v3.x += dx * inv;
                                SCRATCH.v3.z += dz * inv;
                            }
                        }

                        const distToPlayerSq = z.mesh.position.distanceToSquared(PLAYER.pos);
                        if (z.lungeCooldown > 0) z.lungeCooldown -= dt;
                        if (z.lungeTimer > 0) z.lungeTimer -= dt;
                        if (distToPlayerSq < 24 && z.lungeCooldown <= 0 && z.lungeTimer <= 0) {
                            z.lungeTimer = 0.45;
                            z.lungeCooldown = 2.8 + Math.random() * 1.5;
                        }

                        if (dist > 0.45) {
                            SCRATCH.v2.divideScalar(dist).addScaledVector(SCRATCH.v3, 0.55).normalize();
                            let baseSpeed = playerInsideCabin && zombieOutsideCabin ? wave.prowlSpeed : wave.chaseSpeed;
                            if (z.lungeTimer > 0) baseSpeed = wave.lungeSpeed;
                            const speed = baseSpeed * z.slowFactor;

                            z.mesh.position.addScaledVector(SCRATCH.v2, speed * dt);
                            z.mesh.lookAt(z.mesh.position.x + SCRATCH.v2.x, 0, z.mesh.position.z + SCRATCH.v2.z);

                            z.stride += dt * speed * 5.2;
                            z.leftLeg.rotation.x = Math.sin(z.stride) * 0.65;
                            z.rightLeg.rotation.x = -Math.sin(z.stride) * 0.65;
                            z.leftArm.rotation.x = -1.25 + Math.sin(z.stride * 1.2) * 0.25;
                            z.rightArm.rotation.x = -1.25 - Math.sin(z.stride * 1.2) * 0.25;
                        }

                        if (distToPlayerSq < hitRadiusSq && STATE.invulnTimer <= 0) {
                            STATE.calm = Math.max(0, STATE.calm - wave.hitDamage);
                            STATE.invulnTimer = wave.hitCooldown;
                            CAM_FX.triggerHit();
                            audio.playPlayerHit();
                            spawnSparkBurst(PLAYER.pos, 0xef4444, 16, 4.8);
                            showPopup('🩸 HIT TAKEN! SMOKE [HOLD LMB] & PRESS [R] TO PUSH BACK!', '#f87171');
                            updateHUD(true);

                            if (STATE.calm <= 0) {
                                STATE.isPlaying = false;
                                if (document.pointerLockElement) document.exitPointerLock();
                                DOM.gameoverScreen.classList.remove('hidden');
                                return;
                            }
                        }
                    }
                }

                // 6. Registry-Driven Proximity Detection
                let bestTarget = null;
                let bestDistSq = Infinity;
                for (let i = 0; i < interactables.length; i++) {
                    const item = interactables[i];
                    if (!item.enabled()) continue;
                    const dx = PLAYER.pos.x - item.pos.x;
                    const dz = PLAYER.pos.z - item.pos.z;
                    const dSq = dx * dx + dz * dz;
                    if (dSq < item.radius * item.radius && dSq < bestDistSq) {
                        bestDistSq = dSq;
                        bestTarget = item;
                    }
                }

                STATE.nearbyTarget = bestTarget;
                if (bestTarget && !STATE.stationOpen && !STATE.graveyardOpen && !STATE.ccOpen) {
                    DOM.interactPrompt.classList.remove('hidden');
                    setHudValue('promptText', DOM.interactPrompt, 'textContent', bestTarget.getPrompt());
                } else {
                    DOM.interactPrompt.classList.add('hidden');
                }

                updateHUD(false);
            }

            renderWaterPlanarReflection(now * 0.001);
            renderer.render(scene, camera);
        }

        if (document.readyState === 'complete' || document.readyState === 'interactive') {
            animate();
        } else {
            window.addEventListener('load', () => animate());
        }

// Support direct Google Sites / URL stage deep-links:
// e.g. ?stage=day1, ?stage=night1, ?stage=day2, ?stage=night2, ?stage=day3, ?stage=night3
(() => {
    const params = new URLSearchParams(window.location.search);
    const stageParam = (params.get('stage') || '').toLowerCase();
    if (!stageParam) return;

    const saved = loadProgressFromStorage();
    const match = stageParam.match(/^(day|night)([1-3])$/);
    if (match) {
        const mode = match[1];
        const nightIdx = parseInt(match[2], 10) - 1;
        resetWorldSession(mode, false, false);
        if (saved) applySavedDataToState(saved);
        STATE.nightIndex = nightIdx;
        if (mode === 'night') {
            STATE.phase = 'day';
            startCurrentNightShift();
        } else {
            STATE.phase = 'day';
            updateHUD(true);
        }
    }
})();
