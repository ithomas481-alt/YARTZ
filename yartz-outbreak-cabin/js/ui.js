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

// 5B. REALISTIC WATER SHADER, PLANAR REFLECTIONS & 30s BEARDED VEST AVATAR
        // =========================================================================
        const POND_POS = new THREE.Vector3(7.5, 0, 6.5);
        const WATER_Y = 0.055;
        const pondGroup = new THREE.Group();
        pondGroup.position.copy(POND_POS);

        const pondBed = new THREE.Mesh(
            new THREE.CircleGeometry(3.48, 32),
            new THREE.MeshStandardMaterial({ color: 0x09151a, roughness: 0.96 })
        );
        pondBed.rotation.x = -Math.PI / 2;
        pondBed.position.y = 0.008;
        pondBed.receiveShadow = true;

        // Custom GLSL Planar-Reflected Ripple Water Shader with Fresnel & Specular Glints
        const pondWaterUniforms = {
            tReflection: { value: reflectionRT.texture },
            uReflectionMatrix: { value: new THREE.Matrix4() },
            uTime: { value: 0 },
            uDeepColor: { value: new THREE.Color(0x062433) },
            uShallowColor: { value: new THREE.Color(0x0e4d64) },
            uSkyTint: { value: new THREE.Color(0x38bdf8) },
            uLightDir: { value: new THREE.Vector3(-0.35, 0.85, 0.4).normalize() },
            uCamPos: { value: new THREE.Vector3() },
            uPondCenter: { value: new THREE.Vector3(POND_POS.x, WATER_Y, POND_POS.z) },
            uRippleBoost: { value: 0.0 },
            uNightFactor: { value: 0.0 }
        };

        const pondWaterMat = new THREE.ShaderMaterial({
            uniforms: pondWaterUniforms,
            transparent: true,
            depthWrite: true,
            vertexShader: `
                uniform float uTime;
                uniform float uRippleBoost;
                uniform mat4 uReflectionMatrix;
                varying vec3 vWorldPos;
                varying vec2 vLocalXZ;
                varying vec3 vNormalW;
                varying vec4 vMirrorCoord;

                void main() {
                    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
                    vec2 xz = position.xz;
                    float distCenter = length(xz);

                    // Multi-directional wave displacement
                    float w1 = sin(xz.x * 4.2 + uTime * 2.1) * cos(xz.y * 3.8 - uTime * 1.7);
                    float w2 = sin((xz.x + xz.y) * 6.5 - uTime * 2.9);
                    float ringWave = sin(distCenter * 12.0 - uTime * 5.2) * exp(-distCenter * 0.65) * (0.35 + uRippleBoost);
                    float heightOffset = (w1 * 0.009 + w2 * 0.005 + ringWave * 0.014);

                    worldPosition.y += heightOffset;
                    vWorldPos = worldPosition.xyz;
                    vLocalXZ = xz;

                    // Analytical wave slope normal for crisp specular & refraction distortion
                    float dHx = cos(xz.x * 4.2 + uTime * 2.1) * 4.2 * cos(xz.y * 3.8 - uTime * 1.7) * 0.009
                              + cos((xz.x + xz.y) * 6.5 - uTime * 2.9) * 6.5 * 0.005;
                    float dHz = -sin(xz.x * 4.2 + uTime * 2.1) * sin(xz.y * 3.8 - uTime * 1.7) * 3.8 * 0.009
                              + cos((xz.x + xz.y) * 6.5 - uTime * 2.9) * 6.5 * 0.005;
                    vNormalW = normalize(vec3(-dHx * 1.8, 1.0, -dHz * 1.8));

                    // Project world water vertex directly into reflectionCam's UV space
                    vMirrorCoord = uReflectionMatrix * vec4(vWorldPos.x, 0.055, vWorldPos.z, 1.0);
                    gl_Position = projectionMatrix * viewMatrix * worldPosition;
                }
            `,
            fragmentShader: `
                uniform sampler2D tReflection;
                uniform float uTime;
                uniform vec3 uDeepColor;
                uniform vec3 uShallowColor;
                uniform vec3 uSkyTint;
                uniform vec3 uLightDir;
                uniform vec3 uCamPos;
                uniform vec3 uPondCenter;
                uniform float uRippleBoost;
                uniform float uNightFactor;

                varying vec3 vWorldPos;
                varying vec2 vLocalXZ;
                varying vec3 vNormalW;
                varying vec4 vMirrorCoord;

                void main() {
                    vec3 V = normalize(uCamPos - vWorldPos);

                    // Fine procedural micro-ripples in fragment space
                    float micro1 = sin(vLocalXZ.x * 16.0 + uTime * 3.2) * cos(vLocalXZ.y * 15.0 - uTime * 2.6);
                    float micro2 = cos((vLocalXZ.x - vLocalXZ.y) * 22.0 + uTime * 4.1);
                    vec3 N = normalize(vNormalW + vec3(micro1 * 0.045, 0.0, micro2 * 0.045));

                    // Exact world-to-reflection-texture projective lookup (zero sliding when looking around)
                    vec2 reflUV = vMirrorCoord.xy / max(0.0001, vMirrorCoord.w);
                    reflUV += N.xz * (0.018 + uRippleBoost * 0.014);
                    reflUV = clamp(reflUV, 0.002, 0.998);

                    vec3 reflColor = texture2D(tReflection, reflUV).rgb;

                    // Depth gradient from mossy shoreline to deep center
                    float radial = clamp(length(vLocalXZ) / 3.3, 0.0, 1.0);
                    vec3 waterBody = mix(uDeepColor, uShallowColor, pow(radial, 1.6));
                    waterBody = mix(waterBody, waterBody * 0.42, uNightFactor);

                    // Schlick Fresnel term: grazing angles reflect strongly, steep angles show water depth
                    float NdotV = max(dot(N, V), 0.0);
                    float fresnel = clamp(0.24 + 0.74 * pow(1.0 - NdotV, 3.2), 0.0, 0.94);

                    // Moon/Sun specular glint across wave crests
                    vec3 H = normalize(uLightDir + V);
                    float spec = pow(max(dot(N, H), 0.0), 64.0) * (1.15 - uNightFactor * 0.35);

                    vec3 finalColor = mix(waterBody, reflColor * 1.15 + uSkyTint * 0.05, fresnel) + vec3(0.85, 0.95, 1.0) * spec;

                    // Soft shoreline foam/feather edge
                    float edgeAlpha = smoothstep(3.32, 2.98, length(vLocalXZ));
                    float alpha = mix(0.76, 0.96, fresnel) * edgeAlpha;

                    gl_FragColor = vec4(finalColor, alpha);
                }
            `
        });

        const pondWater = new THREE.Mesh(new THREE.CircleGeometry(3.32, 48), pondWaterMat);
        pondWater.rotation.x = -Math.PI / 2;
        pondWater.position.y = WATER_Y;
        pondGroup.add(pondBed, pondWater);

        // Perimeter Mossy Rocks
        const rockMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92 });
        const mossMat = new THREE.MeshStandardMaterial({ color: 0x1e3a29, roughness: 0.9 });
        for (let r = 0; r < 16; r++) {
            const a = (r / 16) * Math.PI * 2;
            const dist = 3.25 + (r % 3) * 0.18;
            const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (r % 3) * 0.14, 0), r % 2 === 0 ? rockMat : mossMat);
            rock.position.set(Math.cos(a) * dist, 0.12, Math.sin(a) * dist);
            rock.rotation.set(r * 0.4, r * 0.7, 0);
            rock.scale.set(1.2, 0.75, 1.0);
            rock.castShadow = true;
            rock.receiveShadow = true;
            pondGroup.add(rock);
        }

        // Floating Lily Pads
        const lilyPadMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 });
        const lilyFlowerMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
        const lilyPads = [];
        [
            { x: 1.1, z: -1.2, s: 1.0, flower: true },
            { x: 1.65, z: -0.75, s: 0.78, flower: false },
            { x: -1.4, z: 1.35, s: 0.95, flower: true },
            { x: 0.45, z: 1.75, s: 0.85, flower: false }
        ].forEach((lp) => {
            const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * lp.s, 0.28 * lp.s, 0.02, 12, 1, false, 0, Math.PI * 1.82), lilyPadMat);
            pad.position.set(lp.x, 0.068, lp.z);
            if (lp.flower) {
                const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), lilyFlowerMat);
                fl.position.y = 0.03;
                pad.add(fl);
            }
            pondGroup.add(pad);
            lilyPads.push(pad);
        });

        // Wooden Dock Plank Extending Over the Water
        const dockDeck = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 1.15), wallMat);
        dockDeck.position.set(-2.75, 0.18, -0.35);
        dockDeck.castShadow = true;
        dockDeck.receiveShadow = true;
        pondGroup.add(dockDeck);
        [[-3.4, -0.8], [-3.4, 0.1], [-2.0, -0.8], [-2.0, 0.1]].forEach(([px, pz]) => {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 8), wallMat);
            post.position.set(px, 0.16, pz);
            pondGroup.add(post);
        });

        // 3D Fishing Rod Resting on Dock + Cast Line & Red/White Bobber
        const fishingRodGroup = new THREE.Group();
        const rodShaft = new THREE.Mesh(
            new THREE.CylinderGeometry(0.012, 0.028, 2.25, 8),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 })
        );
        rodShaft.position.set(0, 1.05, 0);
        const rodReel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, 0.06, 10),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 })
        );
        rodReel.rotation.z = Math.PI / 2;
        rodReel.position.set(0.04, 0.35, 0);
        fishingRodGroup.add(rodShaft, rodReel);
        fishingRodGroup.position.set(-2.05, 0.24, -0.15);
        fishingRodGroup.rotation.z = -0.82;
        pondGroup.add(fishingRodGroup);

        const bobberGroup = new THREE.Group();
        const bobberTop = new THREE.Mesh(
            new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        const bobberBot = new THREE.Mesh(
            new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xf8fafc })
        );
        bobberGroup.add(bobberTop, bobberBot);
        bobberGroup.position.set(0.25, 0.07, 0.15);
        bobberGroup.visible = false;
        pondGroup.add(bobberGroup);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-0.42, 1.75, -0.15),
            new THREE.Vector3(0.25, 0.11, 0.15)
        ]);
        const fishingLine = new THREE.Line(
            lineGeo,
            new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 })
        );
        fishingLine.visible = false;
        pondGroup.add(fishingLine);

        // Ambient Swimming Trout Silhouettes in the Pond
        const pondFishSilhouettes = [];
        const silhouetteMat = new THREE.MeshBasicMaterial({ color: 0x052838, transparent: true, opacity: 0.78 });
        for (let f = 0; f < 4; f++) {
            const swimFish = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.09), silhouetteMat);
            swimFish.position.y = 0.035;
            pondGroup.add(swimFish);
            pondFishSilhouettes.push({
                mesh: swimFish,
                angle: f * 1.57,
                radius: 1.1 + f * 0.45,
                speed: (f % 2 === 0 ? 1 : -1) * (0.45 + f * 0.1)
            });
        }

        scene.add(pondGroup);

        // =========================================================================

// 8. OBJECT-POOLED VOLUMETRIC VAPOR, VORTEX O-RINGS & EMBER/SPARK PARTICLES
        // =========================================================================
        const puffGeo = new THREE.DodecahedronGeometry(0.14, 1);
        const plumePool = [];
        const ringPool = [];

        for (let i = 0; i < CONFIG.vaporPool.maxPlumes; i++) {
            const mat = new THREE.MeshLambertMaterial({
                color: 0xe5e7eb, transparent: true, opacity: 0.48, depthWrite: false
            });
            const mesh = new THREE.Mesh(puffGeo, mat);
            mesh.visible = false;
            scene.add(mesh);
            plumePool.push({
                active: false,
                mesh,
                mat,
                vel: new THREE.Vector3(),
                age: 0,
                maxAge: 3.4,
                baseScale: 1,
                pacifyDuration: 18,
                slowFactor: 0.5,
                knockback: 0
            });
        }

        for (let i = 0; i < CONFIG.vaporPool.maxRings; i++) {
            const mat = new THREE.MeshLambertMaterial({
                color: 0xe5e7eb, transparent: true, opacity: 0.65, depthWrite: false
            });
            const group = new THREE.Group();
            group.visible = false;
            const radius = 0.22;
            for (let p = 0; p < CONFIG.vaporPool.ringPuffs; p++) {
                const a = (p / CONFIG.vaporPool.ringPuffs) * Math.PI * 2;
                const puff = new THREE.Mesh(puffGeo, mat);
                puff.position.set(Math.cos(a) * radius, Math.sin(a) * radius, (Math.random() - 0.5) * 0.03);
                const s = 0.46 + Math.random() * 0.16;
                puff.scale.set(s, s, s * 0.85);
                group.add(puff);
            }
            scene.add(group);
            ringPool.push({
                active: false,
                mesh: group,
                mat,
                vel: new THREE.Vector3(),
                age: 0,
                maxAge: 3.8,
                pacifyDuration: 22,
                slowFactor: 0.35,
                knockback: 7.5
            });
        }

        // Ambient Embers & Hit/Shockwave Spark Particle Pool
        const sparkGeo = new THREE.BoxGeometry(0.035, 0.035, 0.035);
        const sparkPool = [];
        for (let i = 0; i < CONFIG.sparksPool.maxParticles; i++) {
            const mat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 });
            const mesh = new THREE.Mesh(sparkGeo, mat);
            mesh.visible = false;
            scene.add(mesh);
            sparkPool.push({
                active: false,
                mesh,
                mat,
                vel: new THREE.Vector3(),
                age: 0,
                maxAge: 1.2
            });
        }

        function spawnSparkBurst(origin, colorHex, count = 14, speed = 4.5) {
            for (let i = 0; i < count; i++) {
                const sp = acquireFromPool(sparkPool);
                sp.active = true;
                sp.age = 0;
                sp.maxAge = 0.45 + Math.random() * 0.45;
                sp.mat.color.setHex(colorHex);
                sp.mat.opacity = 1.0;
                sp.mesh.position.copy(origin);
                const theta = Math.random() * Math.PI * 2;
                const up = 0.4 + Math.random() * 1.4;
                const spd = speed * (0.4 + Math.random() * 0.8);
                sp.vel.set(Math.cos(theta) * spd, up * spd * 0.55, Math.sin(theta) * spd);
                sp.mesh.visible = true;
            }
        }

        function acquireFromPool(pool) {
            let oldest = pool[0];
            for (let i = 0; i < pool.length; i++) {
                if (!pool[i].active) return pool[i];
                if (pool[i].age > oldest.age) oldest = pool[i];
            }
            return oldest;
        }

        function spawnVapor(isRing = false) {
            const activeCart = STATE.cartStorage[STATE.activeCartIndex];
            const info = activeCart ? CONFIG.carts[activeCart.type] : CONFIG.carts.reserve;

            SCRATCH.v1.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
            SCRATCH.v2.copy(camera.position).addScaledVector(SCRATCH.v1, 0.45);
            SCRATCH.v2.y -= 0.08;

            if (isRing) {
                const ring = acquireFromPool(ringPool);
                ring.active = true;
                ring.age = 0;
                ring.maxAge = 2.4;
                ring.pacifyDuration = Math.max(26, info.pacifyDuration);
                ring.slowFactor = Math.min(0.35, info.slowFactor);
                ring.knockback = 10.5;
                ring.mat.color.setHex(info.mist);
                ring.mat.opacity = 0.78;
                ring.mesh.position.copy(SCRATCH.v2);

                // Aim the compact focused O-Ring directly at the locked-on zombie
                if (STATE.lockedZombie) {
                    SCRATCH.v3.copy(STATE.lockedZombie.mesh.position);
                    SCRATCH.v3.y += 1.25;
                    SCRATCH.v1.subVectors(SCRATCH.v3, SCRATCH.v2).normalize();
                    ring.mesh.lookAt(SCRATCH.v3);
                } else {
                    ring.mesh.quaternion.copy(camera.quaternion);
                }

                // Compact, smaller precision O-Ring
                ring.mesh.scale.set(0.46, 0.46, 0.46);
                ring.vel.copy(SCRATCH.v1).multiplyScalar(7.6);
                ring.mesh.visible = true;

                spawnSparkBurst(SCRATCH.v2, info.color, 12, 4.2);
            } else {
                for (let i = 0; i < 6; i++) {
                    const puff = acquireFromPool(plumePool);
                    puff.active = true;
                    puff.age = 0;
                    puff.maxAge = 3.2 + Math.random() * 0.8;
                    puff.pacifyDuration = info.pacifyDuration;
                    puff.slowFactor = info.slowFactor;
                    puff.knockback = 0;
                    puff.mat.color.setHex(info.mist);
                    puff.mat.opacity = 0.48;
                    puff.mesh.position.set(
                        SCRATCH.v2.x + (Math.random() - 0.5) * 0.14,
                        SCRATCH.v2.y + (Math.random() - 0.5) * 0.12,
                        SCRATCH.v2.z + (Math.random() - 0.5) * 0.14
                    );
                    puff.baseScale = 0.65 + Math.random() * 0.5;
                    puff.mesh.scale.setScalar(puff.baseScale);
                    const speed = 2.4 + Math.random() * 1.3;
                    puff.vel.set(
                        SCRATCH.v1.x * speed + (Math.random() - 0.5) * 0.65,
                        SCRATCH.v1.y * speed + 0.25 + Math.random() * 0.35,
                        SCRATCH.v1.z * speed + (Math.random() - 0.5) * 0.65
                    );
                    puff.mesh.visible = true;
                }
            }
        }

        function clearAllVapor() {
            plumePool.forEach((p) => { p.active = false; p.mesh.visible = false; });
            ringPool.forEach((r) => { r.active = false; r.mesh.visible = false; });
            sparkPool.forEach((s) => { s.active = false; s.mesh.visible = false; });
        }

        // =========================================================================
        // 9. FRONT-ONLY AGGRESSIVE ZOMBIE AI (Doorway Lanes & Swarm Separation)
        // =========================================================================
        const zombies = [];
        const zSkinMat = new THREE.MeshStandardMaterial({ color: 0x3b4d42, roughness: 0.88 });
        const zCoatMat = new THREE.MeshStandardMaterial({ color: 0x181e26, roughness: 0.94 });

        // 3D Target Lock-On Bounding Box (Appears around the zombie locked with [Shift])
        const lockBoxGroup = new THREE.Group();
        const lockWireGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.95, 2.25, 0.95));
        const lockWireMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 });
        const lockWireBox = new THREE.LineSegments(lockWireGeo, lockWireMat);
        lockWireBox.position.y = 1.15;

        const lockBaseRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.70, 4),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
        );
        lockBaseRing.rotation.x = -Math.PI / 2;
        lockBaseRing.position.y = 0.04;

        const lockTopDiamond = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.14, 0),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
        );
        lockTopDiamond.position.y = 2.52;

        lockBoxGroup.add(lockWireBox, lockBaseRing, lockTopDiamond);
        lockBoxGroup.visible = false;
        scene.add(lockBoxGroup);

        function acquireOrCycleZombieLock() {
            const activeZombies = zombies.filter((z) => z.pacified <= 0 && z.mesh.position.distanceToSquared(PLAYER.pos) < 625);
            if (activeZombies.length === 0) {
                STATE.lockedZombie = null;
                lockBoxGroup.visible = false;
                return false;
            }
            // Sort candidates by proximity to center of screen / view direction
            SCRATCH.v1.set(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize();
            activeZombies.sort((a, b) => {
                SCRATCH.v2.subVectors(a.mesh.position, PLAYER.pos).setY(0);
                const distA = SCRATCH.v2.length();
                SCRATCH.v2.divideScalar(Math.max(0.01, distA));
                const scoreA = SCRATCH.v1.dot(SCRATCH.v2) * 3.0 - distA * 0.08;

                SCRATCH.v3.subVectors(b.mesh.position, PLAYER.pos).setY(0);
                const distB = SCRATCH.v3.length();
                SCRATCH.v3.divideScalar(Math.max(0.01, distB));
                const scoreB = SCRATCH.v1.dot(SCRATCH.v3) * 3.0 - distB * 0.08;

                return scoreB - scoreA;
            });

            if (STATE.lockedZombie && activeZombies.length > 1) {
                const curIdx = activeZombies.indexOf(STATE.lockedZombie);
                STATE.lockedZombie = activeZombies[(curIdx + 1) % activeZombies.length];
            } else {
                STATE.lockedZombie = activeZombies[0];
            }
            lockBoxGroup.position.copy(STATE.lockedZombie.mesh.position);
            lockBoxGroup.visible = true;
            snapCameraToZombie(STATE.lockedZombie, 1.0);
            return true;
        }

        function shortestAngleDelta(fromAngle, toAngle) {
            let diff = (toAngle - fromAngle) % (Math.PI * 2);
            if (diff > Math.PI) diff -= Math.PI * 2;
            if (diff < -Math.PI) diff += Math.PI * 2;
            return diff;
        }

        function snapCameraToZombie(zombie, blend = 1.0) {
            if (!zombie) return;
            const dx = zombie.mesh.position.x - PLAYER.pos.x;
            const dz = zombie.mesh.position.z - PLAYER.pos.z;
            const horizDist = Math.max(0.01, Math.hypot(dx, dz));
            const targetYaw = Math.atan2(-dx, -dz);
            const targetPitch = Math.max(-1.2, Math.min(1.2, Math.atan2(1.32 - PLAYER.pos.y, horizDist)));

            PLAYER.yaw += shortestAngleDelta(PLAYER.yaw, targetYaw) * blend;
            PLAYER.pitch += (targetPitch - PLAYER.pitch) * blend;
        }

        function spawnFrontSpawnCoords(index, total) {
            const spreadRatio = total > 1 ? (index / (total - 1)) - 0.5 : 0;
            const angle = spreadRatio * (Math.PI * 0.68) + (Math.random() - 0.5) * 0.22;
            const dist = 11.5 + Math.random() * 8.5;
            return {
                x: Math.sin(angle) * dist,
                z: 4.5 + Math.cos(angle) * dist
            };
        }

        function spawnNightZombies(count = 7) {
            clearZombies();
            for (let i = 0; i < count; i++) {
                const zg = new THREE.Group();
                const torso = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.88, 0.34), zCoatMat);
                torso.position.y = 1.25;
                torso.castShadow = true;
                const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.4, 0.38), zSkinMat);
                head.position.y = 1.9;
                head.castShadow = true;

                const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
                const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
                leftEye.position.set(-0.085, 1.92, 0.19);
                const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
                rightEye.position.set(0.085, 1.92, 0.19);

                const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.16), zSkinMat);
                leftArm.position.set(-0.38, 1.4, 0.28);
                leftArm.rotation.x = -1.25;
                const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.16), zSkinMat);
                rightArm.position.set(0.38, 1.4, 0.28);
                rightArm.rotation.x = -1.25;

                const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.84, 0.19), zCoatMat);
                leftLeg.position.set(-0.15, 0.42, 0);
                const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.84, 0.19), zCoatMat);
                rightLeg.position.set(0.15, 0.42, 0);

                zg.add(torso, head, leftEye, rightEye, leftArm, rightArm, leftLeg, rightLeg);

                const spawnPos = spawnFrontSpawnCoords(i, count);
                zg.position.set(spawnPos.x, 0, spawnPos.z);
                scene.add(zg);

                const laneRatio = count > 1 ? (i / (count - 1)) - 0.5 : 0;
                zombies.push({
                    mesh: zg,
                    leftArm,
                    rightArm,
                    leftLeg,
                    rightLeg,
                    eyeMat,
                    doorOffset: laneRatio * 1.25,
                    pacified: 0,
                    slowTimer: 0,
                    slowFactor: 1.0,
                    knockbackVel: new THREE.Vector3(),
                    lungeCooldown: 1.5 + Math.random() * 2.5,
                    lungeTimer: 0,
                    stride: Math.random() * Math.PI * 2,
                    groanCooldown: 2.5 + Math.random() * 5
                });
            }
        }

        function clearZombies() {
            while (zombies.length > 0) {
                const z = zombies.pop();
                scene.remove(z.mesh);
            }
            STATE.lockedZombie = null;
            if (typeof lockBoxGroup !== 'undefined') lockBoxGroup.visible = false;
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
