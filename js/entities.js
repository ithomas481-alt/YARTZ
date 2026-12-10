const THREE = window.THREE;
import { CONFIG, SCRATCH } from './config.js';
import { audio } from './audio.js';
import { STATE, PLAYER } from './state.js';
import { scene, camera } from './world.js';

// 6. EXTENSIBLE INTERACTABLES REGISTRY
        // =========================================================================
        const interactables = [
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
        // 7. FIRST-PERSON 510 DEVICE WITH SCULPTED DUCKBILL MOUTHPIECE
        // =========================================================================
        const deviceGroup = new THREE.Group();
        const batMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.022, 0.022, 0.16, 16),
            new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.75, roughness: 0.25 })
        );
        batMesh.position.y = -0.08;

        const ledRing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.023, 0.023, 0.012, 16),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        ledRing.position.y = -0.01;

        const tankGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.095, 16), glassMat);
        tankGlass.position.y = 0.048;

        const centerPost = new THREE.Mesh(
            new THREE.CylinderGeometry(0.006, 0.006, 0.095, 10),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })
        );
        centerPost.position.y = 0.048;

        const deviceOilMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, transparent: true, opacity: 0.88
        });
        const deviceOilMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.088, 16), deviceOilMat);
        deviceOilMesh.position.y = 0.046;

        const duckbillGroup = new THREE.Group();
        const chromeCollar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.0215, 0.0215, 0.014, 16),
            new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9, roughness: 0.18 })
        );
        const tipBodyMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.22, metalness: 0.15 });
        const tipLower = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.026, 18), tipBodyMat);
        tipLower.position.y = 0.018;
        tipLower.scale.set(1.0, 1.0, 0.72);
        const tipUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.017, 0.024, 18), tipBodyMat);
        tipUpper.position.y = 0.041;
        tipUpper.scale.set(1.12, 1.0, 0.44);
        const lipRim = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0028, 10, 18), tipBodyMat);
        lipRim.rotation.x = Math.PI / 2;
        lipRim.position.y = 0.053;
        lipRim.scale.set(1.18, 0.46, 1.0);
        const boreHole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.005, 0.005, 0.004, 12),
            new THREE.MeshBasicMaterial({ color: 0x000000 })
        );
        boreHole.position.y = 0.0535;
        duckbillGroup.add(chromeCollar, tipLower, tipUpper, lipRim, boreHole);
        duckbillGroup.position.y = 0.102;

        deviceGroup.add(batMesh, ledRing, tankGlass, centerPost, deviceOilMesh, duckbillGroup);
        deviceGroup.position.set(0.24, -0.22, -0.42);
        deviceGroup.rotation.set(0.18, -0.25, 0.12);
        camera.add(deviceGroup);

        // =========================================================================
