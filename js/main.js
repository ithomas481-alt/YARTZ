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
