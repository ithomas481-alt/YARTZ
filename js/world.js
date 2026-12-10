const THREE = window.THREE;
import { CONFIG, SCRATCH, CAM_FX } from './config.js';
import { STATE, PLAYER, DOM } from './state.js';

// 4. THREE.JS LOW-RES RETRO BUFFER + RICH MODERN SHADOWS & LIGHTING
        // =========================================================================
        const container = document.getElementById('canvas-container');
        export const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0b0e14);
        scene.fog = new THREE.FogExp2(0x0b0e14, 0.042);

        export const camera = new THREE.PerspectiveCamera(CONFIG.player.baseFov, window.innerWidth / window.innerHeight, 0.1, 140);
        camera.position.copy(PLAYER.pos);
        camera.up.set(0, 1, 0);
        camera.layers.enable(0);
        camera.layers.disable(1); // Layer 1 is reserved for the third-person reflection avatar

        export const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.96;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(renderer.domElement);

        // Real-Time Planar Reflection RenderTarget & Mirrored Virtual Camera
        const reflectionRT = new THREE.WebGLRenderTarget(256, 256, {
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter,
            format: THREE.RGBAFormat
        });
        const reflectionCam = new THREE.PerspectiveCamera(CONFIG.player.baseFov, window.innerWidth / window.innerHeight, 0.1, 140);
        reflectionCam.layers.enable(0);
        reflectionCam.layers.enable(1); // Sees the third-person player avatar in water reflections!

        export function applyRenderResolution() {
            const preset = CONFIG.render.presets[CONFIG.render.activePreset] || CONFIG.render.presets['360'];
            const w = window.innerWidth;
            const h = window.innerHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            reflectionCam.aspect = w / h;
            reflectionCam.updateProjectionMatrix();

            if (preset.height === 0) {
                renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
                renderer.setSize(w, h, false);
                reflectionRT.setSize(Math.max(256, Math.round(w * 0.5)), Math.max(256, Math.round(h * 0.5)));
            } else {
                const targetH = preset.height;
                const targetW = Math.max(160, Math.round(targetH * (w / h)));
                renderer.setPixelRatio(1);
                renderer.setSize(targetW, targetH, false);
                reflectionRT.setSize(targetW, targetH);
            }

            if (DOM.homeResBadge) DOM.homeResBadge.textContent = preset.badge;
            if (DOM.ccResLabel) DOM.ccResLabel.textContent = preset.label;
        }
        applyRenderResolution();

        export function setResolutionPreset(presetKey) {
            if (!CONFIG.render.presets[presetKey]) return;
            CONFIG.render.activePreset = presetKey;
            ['240', '360', '480', 'hd'].forEach((k) => {
                const btn = document.getElementById(`res-${k}`);
                if (btn) btn.classList.toggle('res-btn-active', k === presetKey);
            });
            applyRenderResolution();
        }

        function makeWoodTexture() {
            const c = document.createElement('canvas');
            c.width = 128; c.height = 128;
            const g = c.getContext('2d');
            g.fillStyle = '#3d281a';
            g.fillRect(0, 0, 128, 128);
            for (let y = 0; y < 128; y += 16) {
                g.fillStyle = '#25170e';
                g.fillRect(0, y, 128, 2);
                g.fillStyle = '#4e3524';
                g.fillRect(0, y + 2, 128, 2);
            }
            for (let i = 0; i < 240; i++) {
                g.fillStyle = i % 2 === 0 ? 'rgba(15, 8, 4, 0.22)' : 'rgba(92, 58, 36, 0.1)';
                g.fillRect(Math.random() * 128, Math.random() * 128, 14 + Math.random() * 22, 1);
            }
            const tex = new THREE.CanvasTexture(c);
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(3, 3);
            tex.magFilter = THREE.NearestFilter;
            tex.minFilter = THREE.NearestMipmapLinearFilter;
            return tex;
        }

        function makeForestFloorTexture() {
            const c = document.createElement('canvas');
            c.width = 128; c.height = 128;
            const g = c.getContext('2d');
            g.fillStyle = '#141c18';
            g.fillRect(0, 0, 128, 128);
            for (let i = 0; i < 520; i++) {
                const shade = Math.random();
                g.fillStyle = shade < 0.35 ? '#1b2620' : shade < 0.7 ? '#241b14' : '#0f1613';
                g.fillRect(Math.floor(Math.random() * 64) * 2, Math.floor(Math.random() * 64) * 2, 2, 2);
            }
            const tex = new THREE.CanvasTexture(c);
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(32, 32);
            tex.magFilter = THREE.NearestFilter;
            tex.minFilter = THREE.NearestMipmapLinearFilter;
            return tex;
        }

        const woodTex = makeWoodTexture();
        const groundTex = makeForestFloorTexture();

        // Sky Dome with Vertical Atmospheric Gradient Shader (Crisp Alpine Day & Deep Starry Night)
        export const skyUniforms = {
            uTopColor: { value: new THREE.Color(0x2563eb) },
            uHorizonColor: { value: new THREE.Color(0xbae6fd) },
            uBottomColor: { value: new THREE.Color(0xe0f2fe) }
        };
        const skyDome = new THREE.Mesh(
            new THREE.SphereGeometry(95, 28, 20),
            new THREE.ShaderMaterial({
                uniforms: skyUniforms,
                side: THREE.BackSide,
                depthWrite: false,
                vertexShader: `
                    varying vec3 vWorldPos;
                    void main() {
                        vec4 wp = modelMatrix * vec4(position, 1.0);
                        vWorldPos = wp.xyz;
                        gl_Position = projectionMatrix * viewMatrix * wp;
                    }
                `,
                fragmentShader: `
                    uniform vec3 uTopColor;
                    uniform vec3 uHorizonColor;
                    uniform vec3 uBottomColor;
                    varying vec3 vWorldPos;
                    void main() {
                        float h = normalize(vWorldPos).y;
                        vec3 col = mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.65));
                        col = mix(uBottomColor, col, smoothstep(-0.08, 0.08, h));
                        gl_FragColor = vec4(col, 1.0);
                    }
                `
            })
        );
        scene.add(skyDome);

        export const horizonBand = new THREE.Mesh(
            new THREE.CylinderGeometry(86, 86, 20, 32, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.35, side: THREE.BackSide, depthWrite: false })
        );
        horizonBand.position.y = 7;
        scene.add(horizonBand);

        // Daytime Radiant Alpine Sun + Halo
        export const sunGroup = new THREE.Group();
        const sunCore = new THREE.Mesh(
            new THREE.SphereGeometry(3.2, 16, 16),
            new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
        );
        const sunHalo = new THREE.Mesh(
            new THREE.SphereGeometry(5.6, 16, 16),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.24, fog: false, depthWrite: false })
        );
        sunGroup.add(sunCore, sunHalo);
        sunGroup.position.set(34, 42, -52);
        scene.add(sunGroup);

        // Nighttime Procedural Cratered Full Moon + Atmospheric Moonlight Halo
        function makeMoonTexture() {
            const c = document.createElement('canvas');
            c.width = 128; c.height = 128;
            const g = c.getContext('2d');
            const grad = g.createRadialGradient(54, 50, 8, 64, 64, 62);
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.65, '#e2e8f0');
            grad.addColorStop(1, '#94a3b8');
            g.fillStyle = grad;
            g.fillRect(0, 0, 128, 128);
            const craters = [
                [42, 40, 11], [76, 36, 8], [58, 72, 14], [84, 76, 9],
                [35, 78, 7], [66, 52, 6], [48, 96, 8], [92, 54, 6]
            ];
            craters.forEach(([cx, cy, cr]) => {
                g.fillStyle = 'rgba(100, 116, 139, 0.26)';
                g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.fill();
                g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
                g.lineWidth = 1.5;
                g.beginPath(); g.arc(cx - 1, cy - 1, cr * 0.9, 0, Math.PI * 2); g.stroke();
            });
            const tex = new THREE.CanvasTexture(c);
            tex.magFilter = THREE.NearestFilter;
            return tex;
        }
        export const moonGroup = new THREE.Group();
        const moonMesh = new THREE.Mesh(
            new THREE.SphereGeometry(3.8, 20, 20),
            new THREE.MeshBasicMaterial({ map: makeMoonTexture(), color: 0xf8fafc, fog: false })
        );
        export const moonHaloInner = new THREE.Mesh(
            new THREE.SphereGeometry(6.2, 16, 16),
            new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.22, fog: false, depthWrite: false })
        );
        const moonHaloOuter = new THREE.Mesh(
            new THREE.SphereGeometry(10.5, 16, 16),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08, fog: false, depthWrite: false })
        );
        moonGroup.add(moonMesh, moonHaloInner, moonHaloOuter);
        moonGroup.position.set(-28, 36, -54);
        moonGroup.visible = false;
        scene.add(moonGroup);

        // Rich Multi-Layer Starfield (Bright & Subtle Twinkling Stars)
        const starGeo = new THREE.BufferGeometry();
        const STAR_COUNT = 650;
        const starPositions = new Float32Array(STAR_COUNT * 3);
        for (let i = 0; i < STAR_COUNT; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.random() * Math.PI * 0.46;
            const r = 84;
            starPositions[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
            starPositions[i * 3 + 1] = Math.cos(phi) * r + 7;
            starPositions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
        export const starMat = new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.62, transparent: true, opacity: 0.0, fog: false });
        const starPoints = new THREE.Points(starGeo, starMat);
        scene.add(starPoints);

        const brightStarGeo = new THREE.BufferGeometry();
        const BRIGHT_STAR_COUNT = 120;
        const brightStarPositions = new Float32Array(BRIGHT_STAR_COUNT * 3);
        for (let i = 0; i < BRIGHT_STAR_COUNT; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.random() * Math.PI * 0.42;
            const r = 82;
            brightStarPositions[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
            brightStarPositions[i * 3 + 1] = Math.cos(phi) * r + 9;
            brightStarPositions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
        }
        brightStarGeo.setAttribute('position', new THREE.BufferAttribute(brightStarPositions, 3));
        export const brightStarMat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 1.05, transparent: true, opacity: 0.0, fog: false });
        const brightStarPoints = new THREE.Points(brightStarGeo, brightStarMat);
        scene.add(brightStarPoints);

        // Instanced Clouds
        const CLOUD_COUNT = 14;
        const PUFFS_PER_CLOUD = 4;
        export const cloudData = [];
        export const cloudInstanced = new THREE.InstancedMesh(
            new THREE.DodecahedronGeometry(3.8, 1),
            new THREE.MeshLambertMaterial({ color: 0x1e2530, transparent: true, opacity: 0.72 }),
            CLOUD_COUNT * PUFFS_PER_CLOUD
        );
        let cIdx = 0;
        for (let i = 0; i < CLOUD_COUNT; i++) {
            const base = {
                x: (Math.random() - 0.5) * 110,
                y: 22 + Math.random() * 10,
                z: (Math.random() - 0.5) * 110,
                puffs: []
            };
            for (let p = 0; p < PUFFS_PER_CLOUD; p++) {
                const s = 0.85 + Math.random() * 0.65;
                base.puffs.push({
                    idx: cIdx++,
                    ox: (p - 1.5) * 3.2,
                    oy: (Math.random() - 0.5) * 1.1,
                    oz: (Math.random() - 0.5) * 2.2,
                    sx: 1.5 * s,
                    sy: 0.55 * s,
                    sz: 1.1 * s
                });
            }
            cloudData.push(base);
        }
        scene.add(cloudInstanced);

        // Modern Lighting & Soft Shadows
        export const hemiLight = new THREE.HemisphereLight(0x64748b, 0x0f172a, 0.56);
        scene.add(hemiLight);

        export const dirLight = new THREE.DirectionalLight(0x94a3b8, 0.72);
        dirLight.position.set(-18, 30, 22);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 1024;
        dirLight.shadow.mapSize.height = 1024;
        dirLight.shadow.camera.near = 2;
        dirLight.shadow.camera.far = 75;
        const dShadow = 22;
        dirLight.shadow.camera.left = -dShadow;
        dirLight.shadow.camera.right = dShadow;
        dirLight.shadow.camera.top = dShadow;
        dirLight.shadow.camera.bottom = -dShadow;
        dirLight.shadow.bias = -0.0008;
        scene.add(dirLight);

        // Hanging Cabin Lantern Fixture + Warm PointLight
        const lanternFixture = new THREE.Group();
        const lanternChain = new THREE.Mesh(
            new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 })
        );
        lanternChain.position.y = 3.15;
        const lanternBulb = new THREE.Mesh(
            new THREE.CylinderGeometry(0.09, 0.11, 0.24, 10),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
        );
        lanternBulb.position.y = 2.82;
        lanternFixture.add(lanternChain, lanternBulb);
        lanternFixture.position.set(0, 0, -0.5);
        scene.add(lanternFixture);

        export const cabinLantern = new THREE.PointLight(0xf59e0b, 1.6, 13, 1.5);
        cabinLantern.position.set(0, 2.75, -0.5);
        scene.add(cabinLantern);

        // Porch Warning Beacon Light
        export const porchLantern = new THREE.PointLight(0x38bdf8, 1.0, 14, 1.6);
        porchLantern.position.set(0, 2.65, 4.4);
        scene.add(porchLantern);

        export const hearthLight = new THREE.PointLight(0xea580c, 1.45, 8.5, 1.7);
        hearthLight.position.set(3.2, 0.85, -1.5);
        scene.add(hearthLight);

        // Tactical Flashlight with Shadow Casting
        export const flashlight = new THREE.SpotLight(0xf8fafc, 3.0, 28, Math.PI * 0.2, 0.42, 1.15);
        flashlight.position.set(0.18, -0.15, 0);
        flashlight.target.position.set(0, -0.2, -8);
        flashlight.castShadow = true;
        flashlight.shadow.mapSize.width = 512;
        flashlight.shadow.mapSize.height = 512;
        flashlight.shadow.camera.near = 0.4;
        flashlight.shadow.camera.far = 28;
        camera.add(flashlight);
        camera.add(flashlight.target);
        scene.add(camera);

        // Textured Forest Ground + Cobblestone Front Path
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(160, 160),
            new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94 })
        );
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);

        const frontTrail = new THREE.Mesh(
            new THREE.PlaneGeometry(3.2, 26),
            new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.96 })
        );
        frontTrail.rotation.x = -Math.PI / 2;
        frontTrail.position.set(0, 0.015, 17);
        frontTrail.receiveShadow = true;
        scene.add(frontTrail);

        // Instanced Pine Forest & Mountains (Clearing kept around cabin & fishing pond)
        const treeCoords = [];
        for (let i = 0; i < 65; i++) {
            const angle = (i / 65) * Math.PI * 2 + Math.random() * 0.15;
            const dist = 13.5 + Math.random() * 34;
            const tx = Math.cos(angle) * dist;
            const tz = Math.sin(angle) * dist;
            if (Math.abs(tx) < 8.5 && tz > -6 && tz < 14) continue;
            if (Math.hypot(tx - 7.5, tz - 6.5) < 5.2) continue;
            treeCoords.push({ x: tx, z: tz, rot: Math.random() * Math.PI * 2 });
        }

        const trunkInst = new THREE.InstancedMesh(
            new THREE.CylinderGeometry(0.22, 0.34, 2.6, 7),
            new THREE.MeshStandardMaterial({ color: 0x291a10, roughness: 0.9 }),
            treeCoords.length
        );
        trunkInst.castShadow = true;
        trunkInst.receiveShadow = true;

        const foliageInst = new THREE.InstancedMesh(
            new THREE.ConeGeometry(2.1, 3.0, 7),
            new THREE.MeshStandardMaterial({ color: 0x0f261b, roughness: 0.88 }),
            treeCoords.length * 3
        );
        foliageInst.castShadow = true;

        let fIdx = 0;
        treeCoords.forEach((t, i) => {
            SCRATCH.pos.set(t.x, 1.3, t.z);
            SCRATCH.euler.set(0, t.rot, 0);
            SCRATCH.q1.setFromEuler(SCRATCH.euler);
            SCRATCH.scale.set(1, 1, 1);
            SCRATCH.mat4.compose(SCRATCH.pos, SCRATCH.q1, SCRATCH.scale);
            trunkInst.setMatrixAt(i, SCRATCH.mat4);

            for (let b = 0; b < 3; b++) {
                const s = 1 - b * 0.21;
                SCRATCH.pos.set(t.x, 3.1 + b * 1.5, t.z);
                SCRATCH.scale.set(s, 1 - b * 0.13, s);
                SCRATCH.mat4.compose(SCRATCH.pos, SCRATCH.q1, SCRATCH.scale);
                foliageInst.setMatrixAt(fIdx++, SCRATCH.mat4);
            }
        });
        scene.add(trunkInst, foliageInst);

        // Snow-Capped Alpine Mountain Range Ring (Granite Slopes + Crisp White Snow Peaks + Ridge Foothills)
        const alpineRangeGroup = new THREE.Group();
        export const mtnRockMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92, flatShading: true });
        export const mtnSnowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.08, roughness: 0.65, flatShading: true });
        export const foothillMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95, flatShading: true });

        const PEAK_COUNT = 22;
        for (let i = 0; i < PEAK_COUNT; i++) {
            const a = (i / PEAK_COUNT) * Math.PI * 2 + (i % 2 === 0 ? 0.04 : -0.03);
            const dist = 64 + (i % 3) * 4.5;
            const baseRadius = 17 + (i % 4) * 3.2;
            const peakHeight = 25 + ((i * 7) % 5) * 4.2;

            const peakGroup = new THREE.Group();

            // Lower rocky alpine body
            const rockCone = new THREE.Mesh(
                new THREE.ConeGeometry(baseRadius, peakHeight, 7),
                mtnRockMat
            );
            rockCone.position.y = peakHeight * 0.46;
            peakGroup.add(rockCone);

            // Upper snow-capped summit & glacial ridges
            const snowHeight = peakHeight * 0.46;
            const snowRadius = baseRadius * 0.465;
            const snowCap = new THREE.Mesh(
                new THREE.ConeGeometry(snowRadius, snowHeight, 7),
                mtnSnowMat
            );
            snowCap.position.y = peakHeight * 0.46 + (peakHeight - snowHeight) * 0.5 + 0.08;
            peakGroup.add(snowCap);

            // Secondary side ridge peak for natural jagged mountain silhouette
            const subHeight = peakHeight * 0.68;
            const subRock = new THREE.Mesh(
                new THREE.ConeGeometry(baseRadius * 0.62, subHeight, 6),
                foothillMat
            );
            subRock.position.set(baseRadius * 0.45, subHeight * 0.44, 2.2);
            const subSnow = new THREE.Mesh(
                new THREE.ConeGeometry(baseRadius * 0.26, subHeight * 0.4, 6),
                mtnSnowMat
            );
            subSnow.position.set(baseRadius * 0.45, subHeight * 0.44 + (subHeight * 0.3) + 0.05, 2.2);
            peakGroup.add(subRock, subSnow);

            peakGroup.position.set(Math.cos(a) * dist, -0.5, Math.sin(a) * dist);
            peakGroup.rotation.y = -a + Math.PI * 0.5;
            alpineRangeGroup.add(peakGroup);
        }
        scene.add(alpineRangeGroup);

        // =========================================================================
        // 5. CABIN ARCHITECTURE, WORKBENCH, FARM, BACKPACK & FISHING POND
        // =========================================================================
        const cabinGroup = new THREE.Group();
        const wallMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.86 });
        const floorMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x8c6244, roughness: 0.84 });
        const roofMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.92 });

        const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.24, 6.4), floorMat);
        cabinFloor.position.set(0, 0.12, -0.5);
        cabinFloor.receiveShadow = true;
        const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.22, 2.4), floorMat);
        porchDeck.position.set(0, 0.11, 3.9);
        porchDeck.receiveShadow = true;
        cabinGroup.add(cabinFloor, porchDeck);

        const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.3, 0.28), wallMat);
        backWall.position.set(0, 1.75, -3.6);
        backWall.castShadow = true;
        backWall.receiveShadow = true;
        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.3, 6.4), wallMat);
        leftWall.position.set(-4.0, 1.75, -0.5);
        leftWall.castShadow = true;
        leftWall.receiveShadow = true;
        const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.3, 6.4), wallMat);
        rightWall.position.set(4.0, 1.75, -0.5);
        rightWall.castShadow = true;
        rightWall.receiveShadow = true;

        const frontLeftWall = new THREE.Mesh(new THREE.BoxGeometry(2.95, 3.3, 0.28), wallMat);
        frontLeftWall.position.set(-2.55, 1.75, 2.65);
        frontLeftWall.castShadow = true;
        const frontRightWall = new THREE.Mesh(new THREE.BoxGeometry(2.95, 3.3, 0.28), wallMat);
        frontRightWall.position.set(2.55, 1.75, 2.65);
        frontRightWall.castShadow = true;
        const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 0.28), wallMat);
        doorHeader.position.set(0, 2.98, 2.65);
        cabinGroup.add(backWall, leftWall, rightWall, frontLeftWall, frontRightWall, doorHeader);

        // Glowing Cyan Doorway Threshold Strip
        const thresholdStrip = new THREE.Mesh(
            new THREE.BoxGeometry(2.05, 0.03, 0.18),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        thresholdStrip.position.set(0, 0.24, 2.65);
        cabinGroup.add(thresholdStrip);

        const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 9.2), roofMat);
        roofLeft.position.set(-2.15, 4.15, 0.65);
        roofLeft.rotation.z = 0.42;
        roofLeft.castShadow = true;
        const roofRight = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 9.2), roofMat);
        roofRight.position.set(2.15, 4.15, 0.65);
        roofRight.rotation.z = -0.42;
        roofRight.castShadow = true;
        cabinGroup.add(roofLeft, roofRight);

        [-3.85, -1.25, 1.25, 3.85].forEach((px) => {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.9, 0.18), wallMat);
            post.position.set(px, 1.55, 4.95);
            post.castShadow = true;
            cabinGroup.add(post);
        });

        const stoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92 });
        const fireplace = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.6, 1.8), stoneMat);
        fireplace.position.set(3.35, 1.4, -1.5);
        fireplace.castShadow = true;
        const embers = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.32, 0.95),
            new THREE.MeshBasicMaterial({ color: 0xf97316 })
        );
        embers.position.set(2.9, 0.42, -1.5);
        cabinGroup.add(fireplace, embers);

        // Hearth Cast-Iron Skillet & Sizzling Fish Mesh
        const skilletGroup = new THREE.Group();
        const skilletMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.85, roughness: 0.35 });
        const skilletPan = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.06, 16), skilletMat);
        const skilletRim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.018, 8, 16), skilletMat);
        skilletRim.rotation.x = Math.PI / 2;
        skilletRim.position.y = 0.03;
        const skilletHandle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.025, 0.045), skilletMat);
        skilletHandle.position.set(-0.36, 0.03, 0);
        skilletGroup.add(skilletPan, skilletRim, skilletHandle);

        export const skilletFishGroup = new THREE.Group();
        export const fishBodyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.2 });
        const fishBody = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), fishBodyMat);
        fishBody.scale.set(1.75, 0.42, 0.72);
        const fishTail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 4), fishBodyMat);
        fishTail.rotation.z = Math.PI / 2;
        fishTail.position.set(0.16, 0, 0);
        skilletFishGroup.add(fishBody, fishTail);
        skilletFishGroup.position.y = 0.045;
        skilletFishGroup.visible = false;
        skilletGroup.add(skilletFishGroup);

        skilletGroup.position.set(2.86, 0.61, -1.5);
        cabinGroup.add(skilletGroup);

        const bunkFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 1.15), wallMat);
        bunkFrame.position.set(-2.65, 0.55, -2.85);
        const mattress = new THREE.Mesh(
            new THREE.BoxGeometry(2.05, 0.2, 1.02),
            new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
        );
        mattress.position.set(-2.65, 0.78, -2.85);
        cabinGroup.add(bunkFrame, mattress);
        scene.add(cabinGroup);

        // 3D Cartridge Workbench
        const benchGroup = new THREE.Group();
        const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 2.2), wallMat);
        tableTop.position.y = 0.92;
        tableTop.castShadow = true;
        tableTop.receiveShadow = true;
        benchGroup.add(tableTop);
        [[-0.52, -0.95], [0.52, -0.95], [-0.52, 0.95], [0.52, 0.95]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, 0.1), wallMat);
            leg.position.set(lx, 0.46, lz);
            benchGroup.add(leg);
        });

        export const glassMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff, transparent: true, opacity: 0.38, roughness: 0.1, metalness: 0.05
        });
        const flaskMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.34, 16), glassMat);
        flaskMesh.position.set(0.05, 1.15, -0.45);
        export const flaskOil = new THREE.Mesh(
            new THREE.CylinderGeometry(0.115, 0.135, 0.14, 16),
            new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45 })
        );
        flaskOil.position.set(0.05, 1.06, -0.45);
        export const stirRod = new THREE.Mesh(
            new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8 })
        );
        stirRod.position.set(0.05, 1.22, -0.45);
        stirRod.rotation.z = 0.22;
        benchGroup.add(flaskMesh, flaskOil, stirRod);

        const targetCartGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.26, 16), glassMat);
        targetCartGlass.position.set(0.05, 1.11, 0.05);
        export const targetCartOil = new THREE.Mesh(
            new THREE.CylinderGeometry(0.056, 0.056, 0.22, 16),
            new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.4 })
        );
        targetCartOil.position.set(0.05, 1.01, 0.05);
        targetCartOil.scale.y = 0.05;

        export const syringePlunger = new THREE.Mesh(
            new THREE.CylinderGeometry(0.032, 0.032, 0.24, 12),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 })
        );
        syringePlunger.position.set(0.05, 1.44, 0.05);
        benchGroup.add(targetCartGlass, targetCartOil, syringePlunger);

        const pressStand = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.65, 0.16),
            new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 })
        );
        pressStand.position.set(-0.18, 1.3, 0.52);
        export const pressHead = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.14, 0.24),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 })
        );
        pressHead.position.set(-0.06, 1.56, 0.52);

        export const leverPivot = new THREE.Group();
        leverPivot.position.set(-0.06, 1.56, 0.62);
        const leverArm = new THREE.Mesh(
            new THREE.CylinderGeometry(0.016, 0.016, 0.48, 10),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85 })
        );
        leverArm.position.set(0, 0.22, 0);
        const leverGrip = new THREE.Mesh(
            new THREE.SphereGeometry(0.042, 12, 12),
            new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
        );
        leverGrip.position.set(0, 0.46, 0);
        leverPivot.add(leverArm, leverGrip);
        benchGroup.add(pressStand, pressHead, leverPivot);

        benchGroup.position.set(-3.15, 0.22, -0.35);
        scene.add(benchGroup);

        // Botanical Herb Farm
        const farmGroup = new THREE.Group();
        export const soilMat = new THREE.MeshStandardMaterial({ color: 0x29170c, roughness: 0.95 });
        const planterBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.36, 1.9), wallMat);
        planterBox.position.y = 0.18;
        planterBox.castShadow = true;
        planterBox.receiveShadow = true;
        const soilBed = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.12, 1.68), soilMat);
        soilBed.position.y = 0.34;
        soilBed.receiveShadow = true;
        farmGroup.add(planterBox, soilBed);

        const canGroup = new THREE.Group();
        const canBody = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.18, 0.34, 14),
            new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.45, roughness: 0.4 })
        );
        canBody.position.y = 0.17;
        const canSpout = new THREE.Mesh(
            new THREE.CylinderGeometry(0.02, 0.04, 0.32, 10),
            new THREE.MeshStandardMaterial({ color: 0x0369a1, metalness: 0.5 })
        );
        canSpout.position.set(0.18, 0.24, 0);
        canSpout.rotation.z = -0.75;
        canGroup.add(canBody, canSpout);
        canGroup.position.set(1.55, 0, 0.4);
        farmGroup.add(canGroup);

        export const farmPlots = [];
        const herbLeafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });
        const herbBudMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x15803d, emissiveIntensity: 0.4 });
        for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
                const plant = new THREE.Group();
                const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.35, 8), herbLeafMat);
                stem.position.y = 0.17;
                plant.add(stem);
                for (let l = 0; l < 4; l++) {
                    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), herbLeafMat);
                    leaf.position.set(Math.cos(l * 1.57) * 0.1, 0.24, Math.sin(l * 1.57) * 0.1);
                    leaf.rotation.z = Math.cos(l * 1.57) * 0.65;
                    leaf.rotation.x = Math.sin(l * 1.57) * 0.65;
                    plant.add(leaf);
                }
                const bud = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), herbBudMat);
                bud.position.y = 0.36;
                plant.add(bud);

                plant.position.set(-0.75 + c * 0.75, 0.38, -0.4 + r * 0.8);
                farmGroup.add(plant);
                farmPlots.push({ mesh: plant, growth: 1.0 });
            }
        }
        farmGroup.position.set(-5.8, 0.0, 5.4);
        scene.add(farmGroup);

        // Physical 3D Backpack: "THE YART GRAVEYARD"
        export const backpackGroup = new THREE.Group();
        const packBodyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
        const packTrimMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.7 });
        const packZipMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.25 });

        const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), packBodyMat);
        packMain.position.y = 0.28;
        const packTop = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.46, 12), packBodyMat);
        packTop.rotation.z = Math.PI / 2;
        packTop.position.set(0, 0.54, 0);
        const frontPouch = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.08), packTrimMat);
        frontPouch.position.set(0, 0.2, 0.16);
        const zipperBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.02), packZipMat);
        zipperBar.position.set(0, 0.31, 0.205);
        backpackGroup.add(packMain, packTop, frontPouch, zipperBar);

        [-0.14, 0.14].forEach((sx) => {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.04), packTrimMat);
            strap.position.set(sx, 0.28, -0.14);
            strap.rotation.x = 0.12;
            backpackGroup.add(strap);
        });
        const topLoop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 14, Math.PI), packTrimMat);
        topLoop.position.set(0, 0.65, -0.04);
        const peekCart = new THREE.Mesh(
            new THREE.CylinderGeometry(0.025, 0.025, 0.16, 10),
            new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.4 })
        );
        peekCart.position.set(0.12, 0.58, 0.06);
        peekCart.rotation.z = -0.35;
        backpackGroup.add(topLoop, peekCart);

        export const BACKPACK_CABIN_POS = new THREE.Vector3(-2.15, 0.24, -2.05);
        backpackGroup.position.copy(BACKPACK_CABIN_POS);
        backpackGroup.rotation.y = 0.55;
        scene.add(backpackGroup);

        // =========================================================================
        // 5B. REALISTIC WATER SHADER, PLANAR REFLECTIONS & 30s BEARDED VEST AVATAR
        // =========================================================================
        export const POND_POS = new THREE.Vector3(7.5, 0, 6.5);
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
        export const lilyPads = [];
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
        export const fishingRodGroup = new THREE.Group();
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

        export const bobberGroup = new THREE.Group();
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
        export const fishingLine = new THREE.Line(
            lineGeo,
            new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 })
        );
        fishingLine.visible = false;
        pondGroup.add(fishingLine);

        // Ambient Swimming Trout Silhouettes in the Pond
        export const pondFishSilhouettes = [];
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
        // 5C. THIRD-PERSON REFLECTION AVATAR (30s Guy, Trimmed Beard, Military Vest)
        // =========================================================================
        function buildPlayerReflectionAvatar() {
            const avatar = new THREE.Group();

            const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8a484, roughness: 0.72 });
            const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1613, roughness: 0.88 });
            const beardMat = new THREE.MeshStandardMaterial({ color: 0x241c18, roughness: 0.92 });
            const shirtMat = new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.85 });
            const vestMat = new THREE.MeshStandardMaterial({ color: 0x4b583e, roughness: 0.78 }); // Olive-drab tactical vest
            const pouchMat = new THREE.MeshStandardMaterial({ color: 0x3b4630, roughness: 0.82 });
            const buckleMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.6, roughness: 0.35 });
            const pantsMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.9 });
            const bootMat = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.8 });

            // Boots & Cargo Legs
            const leftLeg = new THREE.Group();
            const lThigh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.76, 0.18), pantsMat);
            lThigh.position.y = -0.36;
            const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.26), bootMat);
            lBoot.position.set(0, -0.76, -0.03);
            leftLeg.add(lThigh, lBoot);
            leftLeg.position.set(-0.13, 0.84, 0);

            const rightLeg = new THREE.Group();
            const rThigh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.76, 0.18), pantsMat);
            rThigh.position.y = -0.36;
            const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.26), bootMat);
            rBoot.position.set(0, -0.76, -0.03);
            rightLeg.add(rThigh, rBoot);
            rightLeg.position.set(0.13, 0.84, 0);

            // Base Rugged Shirt Torso
            const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.26), shirtMat);
            torso.position.y = 1.16;

            // Olive-Drab Tactical Military Vest + Shoulder Straps + MOLLE Pouches & Buckles
            const vestMain = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.56, 0.31), vestMat);
            vestMain.position.y = 1.18;
            avatar.add(vestMain);

            [-0.16, 0.16].forEach((sx) => {
                const shoulderStrap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.32), vestMat);
                shoulderStrap.position.set(sx, 1.48, 0);
                const chestBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.03), buckleMat);
                chestBuckle.position.set(sx, 1.38, -0.16);
                avatar.add(shoulderStrap, chestBuckle);
            });

            // Front Mag Pouches & Utility Admin Pouch (Facing -Z, player's forward direction)
            const adminPouch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.06), pouchMat);
            adminPouch.position.set(0, 1.31, -0.175);
            avatar.add(adminPouch);

            [-0.14, 0, 0.14].forEach((px) => {
                const magPouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.17, 0.07), pouchMat);
                magPouch.position.set(px, 1.07, -0.18);
                const flap = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.04, 0.075), vestMat);
                flap.position.set(px, 1.14, -0.182);
                avatar.add(magPouch, flap);
            });

            // Back Hydration / MOLLE Pack on Vest
            const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.08), pouchMat);
            backPack.position.set(0, 1.20, 0.18);
            avatar.add(backPack);

            // Arms (Rolled-up sleeves + forearms)
            const leftArm = new THREE.Group();
            const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.15), shirtMat);
            lSleeve.position.y = -0.12;
            const lForearm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.30, 0.12), skinMat);
            lForearm.position.y = -0.38;
            leftArm.add(lSleeve, lForearm);
            leftArm.position.set(-0.32, 1.42, 0);

            const rightArm = new THREE.Group();
            const rSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.15), shirtMat);
            rSleeve.position.y = -0.12;
            const rForearm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.30, 0.12), skinMat);
            rForearm.position.y = -0.38;
            rightArm.add(rSleeve, rForearm);
            rightArm.position.set(0.32, 1.42, 0);

            // Head, 30s Dark Messy Hair, Eyes & Trimmed Short Beard / Mustache
            const headGroup = new THREE.Group();
            headGroup.position.set(0, 1.66, 0);

            const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 10), skinMat);
            neck.position.y = -0.14;
            const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.29, 0.27), skinMat);

            // Hair crown + textured side/back hair
            const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.29), hairMat);
            hairTop.position.set(0, 0.14, 0.01);
            const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.22, 0.08), hairMat);
            hairBack.position.set(0, 0.04, 0.11);
            const hairFrontFringe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.06), hairMat);
            hairFrontFringe.position.set(-0.02, 0.11, -0.13);

            // Brows & Eyes
            const eyeDarkMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
            const lEye = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.02), eyeDarkMat);
            lEye.position.set(-0.058, 0.02, -0.138);
            const rEye = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.02), eyeDarkMat);
            rEye.position.set(0.058, 0.02, -0.138);

            // Trimmed Short Beard (Jawline, Chin, Cheeks & Mustache)
            const beardJaw = new THREE.Mesh(new THREE.BoxGeometry(0.272, 0.105, 0.278), beardMat);
            beardJaw.position.set(0, -0.095, -0.004);
            const chinBeard = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.045, 0.05), beardMat);
            chinBeard.position.set(0, -0.13, -0.125);
            const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.03), beardMat);
            mustache.position.set(0, -0.045, -0.138);

            headGroup.add(neck, skull, hairTop, hairBack, hairFrontFringe, lEye, rEye, beardJaw, chinBeard, mustache);

            avatar.add(leftLeg, rightLeg, torso, leftArm, rightArm, headGroup);

            // Assign entire avatar hierarchy strictly to Layer 1 (invisible in 1st-person, visible in water reflection!)
            avatar.traverse((child) => {
                child.layers.set(1);
            });

            scene.add(avatar);
            return { root: avatar, leftLeg, rightLeg, leftArm, rightArm, headGroup };
        }
        const playerAvatar = buildPlayerReflectionAvatar();

        // Planar Reflection Pass Helper (Mirrors main camera across WATER_Y plane)
        const REFLECTION_BIAS_MATRIX = new THREE.Matrix4().set(
            0.5, 0.0, 0.0, 0.5,
            0.0, 0.5, 0.0, 0.5,
            0.0, 0.0, 0.5, 0.5,
            0.0, 0.0, 0.0, 1.0
        );

        export function renderWaterPlanarReflection(nowSeconds) {
            const pondDistSq =
                (camera.position.x - POND_POS.x) * (camera.position.x - POND_POS.x) +
                (camera.position.z - POND_POS.z) * (camera.position.z - POND_POS.z);

            // Sync 3rd-person bearded military-vest avatar to player position & orientation
            playerAvatar.root.position.set(PLAYER.pos.x, 0, PLAYER.pos.z);
            playerAvatar.root.rotation.y = PLAYER.yaw;
            playerAvatar.headGroup.rotation.x = Math.max(-0.45, Math.min(0.45, PLAYER.pitch * 0.65));

            const walkSwing = Math.sin(CAM_FX.bobTimer) * 0.45 * CAM_FX.bobAmount;
            playerAvatar.leftLeg.rotation.x = walkSwing;
            playerAvatar.rightLeg.rotation.x = -walkSwing;
            playerAvatar.leftArm.rotation.x = -walkSwing * 0.65;
            playerAvatar.rightArm.rotation.x = STATE.inhaling ? -1.15 : walkSwing * 0.65;

            pondWaterUniforms.uTime.value = nowSeconds;
            pondWaterUniforms.uCamPos.value.copy(camera.position);
            pondWaterUniforms.uNightFactor.value = STATE.phase === 'night' ? 1.0 : 0.0;
            pondWaterUniforms.uRippleBoost.value = STATE.fishingState === 'reeling' ? 1.4 : (STATE.fishingState === 'bite' ? 1.0 : (STATE.fishingState === 'waiting' ? 0.35 : 0.0));

            // Only render planar reflection pass when player is within 24m of the pond
            if (pondDistSq > 576) return;

            reflectionCam.fov = camera.fov;
            reflectionCam.aspect = camera.aspect;
            reflectionCam.near = camera.near;
            reflectionCam.far = camera.far;
            reflectionCam.updateProjectionMatrix();

            // Mirror camera position across y = WATER_Y
            reflectionCam.position.set(
                camera.position.x,
                2.0 * WATER_Y - camera.position.y,
                camera.position.z
            );

            // Compute mirrored look-at target & mirrored camera roll/up vector
            camera.updateMatrixWorld(true);
            SCRATCH.v1.set(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position);
            SCRATCH.v1.y = 2.0 * WATER_Y - SCRATCH.v1.y;
            SCRATCH.v2.set(0, 1, 0).applyQuaternion(camera.quaternion);
            SCRATCH.v2.y = -SCRATCH.v2.y;
            reflectionCam.up.copy(SCRATCH.v2).normalize();
            reflectionCam.lookAt(SCRATCH.v1);
            reflectionCam.updateMatrixWorld(true);

            // Build exact projective texture matrix: Bias * Proj * View_reflection
            pondWaterUniforms.uReflectionMatrix.value
                .copy(REFLECTION_BIAS_MATRIX)
                .multiply(reflectionCam.projectionMatrix)
                .multiply(reflectionCam.matrixWorldInverse);

            // Clip everything below the water plane so underwater pond bed/rocks don't bleed into the reflection
            const prevClipPlanes = renderer.clippingPlanes;
            const waterClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y + 0.01);
            renderer.clippingPlanes = [waterClipPlane];

            const prevTarget = renderer.getRenderTarget();
            const prevShadowAuto = renderer.shadowMap.autoUpdate;
            const prevFogDensity = scene.fog.density;
            renderer.shadowMap.autoUpdate = false;
            pondWater.visible = false;
            scene.fog.density = prevFogDensity * 0.45;

            renderer.setRenderTarget(reflectionRT);
            renderer.clear();
            renderer.render(scene, reflectionCam);

            renderer.clippingPlanes = prevClipPlanes;
            scene.fog.density = prevFogDensity;
            pondWater.visible = true;
            renderer.shadowMap.autoUpdate = prevShadowAuto;
            renderer.setRenderTarget(prevTarget);
        }

        // =========================================================================

// 7. FIRST-PERSON 510 DEVICE WITH SCULPTED DUCKBILL MOUTHPIECE
        // =========================================================================
        export const deviceGroup = new THREE.Group();
        const batMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.022, 0.022, 0.16, 16),
            new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.75, roughness: 0.25 })
        );
        batMesh.position.y = -0.08;

        export const ledRing = new THREE.Mesh(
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

        export const deviceOilMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, transparent: true, opacity: 0.88
        });
        export const deviceOilMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.088, 16), deviceOilMat);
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
