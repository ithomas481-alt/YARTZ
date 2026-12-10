// Game Configuration, Pre-allocated Scratch Math & Camera FX State
const THREE = window.THREE;

// 1. DATA-DRIVEN GAME CONFIGURATION & RETRO PIXEL BUFFER SETTINGS
        // =========================================================================
        export const CONFIG = {
            render: {
                presets: {
                    '240': { height: 135, label: '240×135 (PS1 Ultra)', badge: '240×135 ULTRA' },
                    '360': { height: 202, label: '360×202 (PS1/PS2)', badge: '360×202 RETRO' },
                    '480': { height: 270, label: '480×270 (PS2 Crisp)', badge: '480×270 CRISP' },
                    'hd':  { height: 0,   label: 'Native HD', badge: 'NATIVE HD' }
                },
                activePreset: '360'
            },
            soundtrack: {
                url: 'https://github.com/ithomas481-alt/WheelieGame/releases/download/tag/choose.peace.-.sleepwalker.mp3',
                title: 'choose.peace - sleepwalker',
                defaultVolume: 0.45
            },
            player: {
                eyeHeight: 1.72,
                speed: 4.5,
                turnSpeed: 2.35,
                pitchSpeed: 1.45,
                worldBound: 42,
                maxStash: 6,
                baseFov: 68
            },
            craftCost: { herbs: 3, shells: 2, coils: 2 },
            carts: {
                reserve: {
                    name: 'Last Reserve',
                    color: 0xf59e0b,
                    mist: 0xe5e7eb,
                    burnRate: 0.022,
                    calmRate: 16,
                    pacifyDuration: 18,
                    slowFactor: 0.55,
                    perkLabel: 'Balanced Mist • Standard Calming Aura',
                    craftable: false
                },
                pine: {
                    name: 'Pine Resin 510',
                    color: 0xfbbf24,
                    mist: 0xfde68a,
                    burnRate: 0.016,
                    calmRate: 20,
                    pacifyDuration: 26,
                    slowFactor: 0.45,
                    craftable: true,
                    titleClass: 'text-amber-300',
                    perkLabel: 'Heavy Resin • 60s Tank • 26s Calm',
                    desc: 'Ultra-slow burn golden resin; 26s zombie calm aura'
                },
                berry: {
                    name: 'Mountain Berry 510',
                    color: 0xc084fc,
                    mist: 0xe9d5ff,
                    burnRate: 0.019,
                    calmRate: 28,
                    pacifyDuration: 20,
                    slowFactor: 0.50,
                    craftable: true,
                    titleClass: 'text-purple-300',
                    perkLabel: 'Euphoric Mist • +28/s Calm Boost',
                    desc: 'Sweet violet mist; rapid composure & sanity recovery'
                },
                menthol: {
                    name: 'Arctic Menthol 510',
                    color: 0x38bdf8,
                    mist: 0xbae6fd,
                    burnRate: 0.017,
                    calmRate: 19,
                    pacifyDuration: 22,
                    slowFactor: 0.15,
                    craftable: true,
                    titleClass: 'text-sky-300',
                    perkLabel: 'Cryo Vapor • Freezes Zombie Speed',
                    desc: 'Sub-zero frost cloud; slows nearby creatures by 85%'
                },
                solstice: {
                    name: 'Golden Solstice 2G',
                    color: 0x4ade80,
                    mist: 0xbbf7d0,
                    burnRate: 0.011,
                    calmRate: 24,
                    pacifyDuration: 30,
                    slowFactor: 0.35,
                    craftable: true,
                    titleClass: 'text-emerald-300',
                    perkLabel: '2G XL Tank • 90s Duration • 30s Calm',
                    desc: 'Double-capacity 2G live rosin; lasts nearly 2x longer'
                }
            },
            nights: [
                {
                    night: 1,
                    title: 'Night 1 • First Tremors',
                    duration: 150,
                    zombieCount: 7,
                    prowlSpeed: 2.35,
                    chaseSpeed: 3.45,
                    lungeSpeed: 5.4,
                    hitRadius: 1.95,
                    hitDamage: 28,
                    hitCooldown: 0.72,
                    vaporRadius: 2.6,
                    dawnBonusCarts: [
                        { name: 'Porch Salvage: Pine 510', shells: 1, coils: 1 },
                        { name: 'Porch Salvage: Menthol 510', shells: 1, coils: 1 }
                    ]
                },
                {
                    night: 2,
                    title: 'Night 2 • Deep Fog Pack',
                    duration: 180,
                    zombieCount: 10,
                    prowlSpeed: 2.65,
                    chaseSpeed: 3.85,
                    lungeSpeed: 5.9,
                    hitRadius: 2.05,
                    hitDamage: 32,
                    hitCooldown: 0.65,
                    vaporRadius: 2.6,
                    dawnBonusCarts: [
                        { name: 'Trail Cache: Solstice 2G', shells: 2, coils: 1 },
                        { name: 'Trail Cache: Berry 510', shells: 1, coils: 2 }
                    ]
                },
                {
                    night: 3,
                    title: 'Night 3 • Blackridge Swarm',
                    duration: 210,
                    zombieCount: 13,
                    prowlSpeed: 2.95,
                    chaseSpeed: 4.2,
                    lungeSpeed: 6.4,
                    hitRadius: 2.15,
                    hitDamage: 36,
                    hitCooldown: 0.58,
                    vaporRadius: 2.7,
                    dawnBonusCarts: []
                }
            ],
            vaporPool: {
                maxPlumes: 72,
                maxRings: 10,
                ringPuffs: 18
            },
            sparksPool: {
                maxParticles: 65
            },
            initialGraveyard: [
                { id: 'gy_1', name: 'Cracked Pine 510', shells: 1, coils: 1 },
                { id: 'gy_2', name: 'Burnt Coil Reserve', shells: 1, coils: 1 },
                { id: 'gy_3', name: 'Dead Mountain Berry', shells: 1, coils: 1 },
                { id: 'gy_4', name: 'Leaked Arctic Menthol', shells: 1, coils: 1 }
            ]
        };

        // Pre-allocated Scratch Math Objects (Zero per-frame GC allocations)
        export const SCRATCH = {
            v1: new THREE.Vector3(),
            v2: new THREE.Vector3(),
            v3: new THREE.Vector3(),
            q1: new THREE.Quaternion(),
            q2: new THREE.Quaternion(),
            euler: new THREE.Euler(0, 0, 0, 'YXZ'),
            mat4: new THREE.Matrix4(),
            pos: new THREE.Vector3(),
            scale: new THREE.Vector3()
        };

        // Camera Visual Effects & Movement Physics Controller
        export const CAM_FX = {
            shakeIntensity: 0,
            shakeDuration: 0,
            shakeTime: 0,
            fovKick: 0,
            chromatic: 0,
            hitFlash: 0,
            speedLines: 0,
            bobTimer: 0,
            bobAmount: 0,
            strafeRoll: 0,
            lastStepHalfCycle: 0,
            workbenchExitBlend: 0,
            workbenchExitPos: new THREE.Vector3(),
            workbenchExitQuat: new THREE.Quaternion(),
            triggerShake(intensity, duration) {
                this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
                this.shakeDuration = Math.max(this.shakeDuration, duration);
                this.shakeTime = 0;
            },
            triggerHit() {
                this.triggerShake(0.085, 0.42);
                this.fovKick = 5.5;
                this.chromatic = 1.0;
                this.hitFlash = 0.95;
            },
            triggerORingShockwave() {
                this.triggerShake(0.11, 0.55);
                this.fovKick = -6.5;
                this.chromatic = 1.0;
                this.speedLines = 1.0;
            }
        };

        // =========================================================================
