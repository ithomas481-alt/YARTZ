const THREE = window.THREE;
import { CONFIG, SCRATCH } from './config.js';
import { audio } from './audio.js';
import { STATE, PLAYER } from './state.js';
import { scene, camera } from './world.js';

// 8. OBJECT-POOLED VOLUMETRIC VAPOR, VORTEX O-RINGS & EMBER/SPARK PARTICLES
        // =========================================================================
        const puffGeo = new THREE.DodecahedronGeometry(0.14, 1);
        export const plumePool = [];
        export const ringPool = [];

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
        export const sparkPool = [];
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

        export function spawnSparkBurst(origin, colorHex, count = 14, speed = 4.5) {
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

        export function spawnVapor(isRing = false) {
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

        export function clearAllVapor() {
            plumePool.forEach((p) => { p.active = false; p.mesh.visible = false; });
            ringPool.forEach((r) => { r.active = false; r.mesh.visible = false; });
            sparkPool.forEach((s) => { s.active = false; s.mesh.visible = false; });
        }

        // =========================================================================
        // 9. FRONT-ONLY AGGRESSIVE ZOMBIE AI (Doorway Lanes & Swarm Separation)
        // =========================================================================
        export const zombies = [];
        const zSkinMat = new THREE.MeshStandardMaterial({ color: 0x3b4d42, roughness: 0.88 });
        const zCoatMat = new THREE.MeshStandardMaterial({ color: 0x181e26, roughness: 0.94 });

        // 3D Target Lock-On Bounding Box (Appears around the zombie locked with [Shift])
        export const lockBoxGroup = new THREE.Group();
        const lockWireGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.95, 2.25, 0.95));
        export const lockWireMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 });
        export const lockWireBox = new THREE.LineSegments(lockWireGeo, lockWireMat);
        lockWireBox.position.y = 1.15;

        export const lockBaseRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.70, 4),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
        );
        lockBaseRing.rotation.x = -Math.PI / 2;
        lockBaseRing.position.y = 0.04;

        export const lockTopDiamond = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.14, 0),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
        );
        lockTopDiamond.position.y = 2.52;

        lockBoxGroup.add(lockWireBox, lockBaseRing, lockTopDiamond);
        lockBoxGroup.visible = false;
        scene.add(lockBoxGroup);

        export function acquireOrCycleZombieLock() {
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

        export function snapCameraToZombie(zombie, blend = 1.0) {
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

        export function spawnNightZombies(count = 7) {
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

        export function clearZombies() {
            while (zombies.length > 0) {
                const z = zombies.pop();
                scene.remove(z.mesh);
            }
            STATE.lockedZombie = null;
            if (typeof lockBoxGroup !== 'undefined') lockBoxGroup.visible = false;
        }

        // =========================================================================
