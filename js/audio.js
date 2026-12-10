import { CONFIG } from './config.js';

// 2. PROCEDURAL WEB AUDIO ENGINE + WALKMAN / SOUNDTRACK DECK
        // =========================================================================
        class SoundEngine {
            constructor() {
                this.ctx = null;
                this.noiseBuffer = null;
                this.inhaleSource = null;
                this.inhaleGain = null;
            }
            init() {
                if (!this.ctx) {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (AudioCtx) {
                        this.ctx = new AudioCtx();
                        this.noiseBuffer = this._buildPinkNoiseBuffer(2.0);
                    }
                }
                if (this.ctx && this.ctx.state === 'suspended') {
                    this.ctx.resume().catch(() => {});
                }
            }
            _buildPinkNoiseBuffer(seconds) {
                const sampleRate = this.ctx.sampleRate;
                const length = Math.floor(sampleRate * seconds);
                const buffer = this.ctx.createBuffer(1, length, sampleRate);
                const data = buffer.getChannelData(0);
                let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
                for (let i = 0; i < length; i++) {
                    const white = Math.random() * 2 - 1;
                    b0 = 0.99886 * b0 + white * 0.0555179;
                    b1 = 0.99332 * b1 + white * 0.0750759;
                    b2 = 0.96900 * b2 + white * 0.1538520;
                    b3 = 0.86650 * b3 + white * 0.3104856;
                    b4 = 0.55000 * b4 + white * 0.5329522;
                    b5 = -0.7616 * b5 - white * 0.0168980;
                    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
                    b6 = white * 0.115926;
                }
                return buffer;
            }
            playTone(freq, type, duration, vol = 0.08, slideTo = null) {
                if (!this.ctx) return;
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, now);
                if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
                gain.gain.setValueAtTime(vol, now);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + duration);
            }
            playFootstep() {
                this.playTone(95 + Math.random() * 20, 'triangle', 0.065, 0.032, 42);
            }
            playPickup() { this.playTone(520, 'sine', 0.14, 0.08, 780); }
            playWater() {
                this.playTone(320, 'triangle', 0.25, 0.09, 540);
                setTimeout(() => this.playTone(420, 'sine', 0.22, 0.07, 660), 90);
            }
            playClick() { this.playTone(880, 'triangle', 0.06, 0.07, 440); }
            playPressLock() {
                this.playTone(190, 'sawtooth', 0.15, 0.12, 95);
                setTimeout(() => this.playTone(620, 'sine', 0.22, 0.09, 880), 80);
            }
            playDawnChime() {
                this.playTone(392, 'sine', 0.55, 0.08, 523.25);
                setTimeout(() => this.playTone(523.25, 'sine', 0.65, 0.08, 659.25), 180);
            }
            playPlayerHit() {
                this.playTone(115, 'sawtooth', 0.28, 0.16, 42);
                setTimeout(() => this.playTone(680, 'sine', 0.18, 0.09, 980), 90);
            }
            playSplash() {
                if (this.ctx && this.noiseBuffer) {
                    const now = this.ctx.currentTime;
                    const src = this.ctx.createBufferSource();
                    src.buffer = this.noiseBuffer;
                    const filter = this.ctx.createBiquadFilter();
                    filter.type = 'bandpass';
                    filter.frequency.setValueAtTime(750, now);
                    filter.Q.setValueAtTime(1.8, now);
                    const gain = this.ctx.createGain();
                    gain.gain.setValueAtTime(0.24, now);
                    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
                    src.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.ctx.destination);
                    src.start(now);
                    src.stop(now + 0.34);
                }
                this.playTone(260, 'sine', 0.18, 0.07, 480);
            }
            playBiteAlert() {
                this.playTone(740, 'triangle', 0.09, 0.12, 980);
                setTimeout(() => this.playTone(980, 'triangle', 0.11, 0.12, 1180), 95);
            }
            playSizzle(duration = 0.65) {
                if (this.ctx && this.noiseBuffer) {
                    const now = this.ctx.currentTime;
                    const src = this.ctx.createBufferSource();
                    src.buffer = this.noiseBuffer;
                    const filter = this.ctx.createBiquadFilter();
                    filter.type = 'highpass';
                    filter.frequency.setValueAtTime(2400, now);
                    const gain = this.ctx.createGain();
                    gain.gain.setValueAtTime(0.16, now);
                    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
                    src.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.ctx.destination);
                    src.start(now);
                    src.stop(now + duration + 0.02);
                }
            }
            playEat() {
                this.playTone(240, 'triangle', 0.08, 0.09, 140);
                setTimeout(() => this.playTone(280, 'triangle', 0.08, 0.09, 160), 95);
                setTimeout(() => this.playTone(460, 'sine', 0.14, 0.08, 620), 190);
            }
            startInhale() {
                this.init();
                if (!this.ctx || !this.noiseBuffer || this.inhaleSource) return;
                const now = this.ctx.currentTime;
                const src = this.ctx.createBufferSource();
                src.buffer = this.noiseBuffer;
                src.loop = true;

                const filter = this.ctx.createBiquadFilter();
                filter.type = 'bandpass';
                filter.frequency.setValueAtTime(480, now);
                filter.Q.setValueAtTime(1.4, now);

                const gain = this.ctx.createGain();
                gain.gain.setValueAtTime(0.001, now);
                gain.gain.linearRampToValueAtTime(0.24, now + 0.22);

                src.connect(filter);
                filter.connect(gain);
                gain.connect(this.ctx.destination);
                src.start(now);

                this.inhaleSource = src;
                this.inhaleGain = gain;
            }
            stopInhale() {
                if (this.inhaleSource && this.ctx) {
                    const now = this.ctx.currentTime;
                    this.inhaleGain.gain.linearRampToValueAtTime(0.0001, now + 0.1);
                    this.inhaleSource.stop(now + 0.11);
                    this.inhaleSource = null;
                    this.inhaleGain = null;
                }
            }
            playExhale(isRing = false) {
                if (this.ctx && this.noiseBuffer) {
                    const now = this.ctx.currentTime;
                    const src = this.ctx.createBufferSource();
                    src.buffer = this.noiseBuffer;
                    const filter = this.ctx.createBiquadFilter();
                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(isRing ? 420 : 280, now);
                    const gain = this.ctx.createGain();
                    gain.gain.setValueAtTime(isRing ? 0.28 : 0.25, now);
                    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isRing ? 0.45 : 0.55));
                    src.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.ctx.destination);
                    src.start(now);
                    src.stop(now + (isRing ? 0.46 : 0.56));
                }
                if (isRing) {
                    this.playTone(140, 'sine', 0.48, 0.15, 38);
                    this.playTone(440, 'triangle', 0.24, 0.08, 190);
                } else {
                    this.playTone(155, 'sine', 0.45, 0.04, 65);
                }
            }
            playZombieGroan() {
                this.playTone(92 + Math.random() * 25, 'sawtooth', 0.75, 0.06, 54);
            }
        }
        export const audio = new SoundEngine();

        // Shared Looping Soundtrack + Personal Walkman Queue Controller
        class SoundtrackPlayer {
            constructor(defaultUrl, defaultTitle, defaultVolume = 0.45) {
                this.defaultTrack = { title: defaultTitle, url: defaultUrl, isCustom: false };
                this.tracks = [this.defaultTrack];
                this.currentIndex = 0;
                this.el = new Audio();
                this.el.src = defaultUrl;
                this.el.loop = true;
                this.el.preload = 'auto';
                this.el.volume = defaultVolume;
                this.muted = false;
                this.started = false;

                this.el.addEventListener('ended', () => {
                    if (this.tracks.length > 1) {
                        this.next();
                    }
                });
                this.el.addEventListener('play', () => this.syncUI());
                this.el.addEventListener('pause', () => this.syncUI());
            }
            getCurrentTrack() {
                return this.tracks[this.currentIndex] || this.defaultTrack;
            }
            hasCustomTracks() {
                return this.tracks.some((t) => t.isCustom);
            }
            addFiles(fileList) {
                const files = Array.from(fileList || []).filter((f) =>
                    f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name)
                );
                if (files.length === 0) return 0;

                const hadCustom = this.hasCustomTracks();
                const newTracks = files.map((file) => ({
                    title: file.name.replace(/\.[^/.]+$/, ''),
                    url: URL.createObjectURL(file),
                    isCustom: true
                }));

                if (!hadCustom) {
                    this.tracks = newTracks;
                    this.currentIndex = 0;
                } else {
                    this.tracks.push(...newTracks);
                    this.currentIndex = this.tracks.length - newTracks.length;
                }

                this.loadTrack(this.currentIndex, true);
                return files.length;
            }
            loadTrack(index, autoplay = true) {
                if (this.tracks.length === 0) return;
                this.currentIndex = ((index % this.tracks.length) + this.tracks.length) % this.tracks.length;
                const track = this.getCurrentTrack();
                this.el.src = track.url;
                this.el.loop = this.tracks.length === 1;
                if (autoplay) {
                    this.muted = false;
                    this.el.muted = false;
                    this.start();
                }
                this.syncUI();
            }
            next() {
                if (this.tracks.length <= 1) return;
                this.loadTrack(this.currentIndex + 1, true);
            }
            prev() {
                if (this.tracks.length <= 1) return;
                this.loadTrack(this.currentIndex - 1, true);
            }
            start() {
                if (this.muted) return;
                const playPromise = this.el.play();
                if (playPromise && typeof playPromise.then === 'function') {
                    playPromise.then(() => {
                        this.started = true;
                        this.syncUI();
                    }).catch(() => {});
                } else {
                    this.started = true;
                    this.syncUI();
                }
            }
            setVolume(normVol) {
                const clamped = Math.max(0, Math.min(1, normVol));
                this.el.volume = clamped;
                if (clamped > 0 && this.muted) {
                    this.muted = false;
                    this.el.muted = false;
                }
                this.syncUI();
            }
            toggleMute() {
                this.muted = !this.muted;
                this.el.muted = this.muted;
                if (!this.muted && this.el.paused) {
                    this.start();
                }
                this.syncUI();
                return this.muted;
            }
            syncUI() {
                const track = this.getCurrentTrack();
                const isPlaying = !this.el.paused && !this.muted;
                const queueTag = this.tracks.length > 1 ? ` (${this.currentIndex + 1}/${this.tracks.length})` : '';

                const homeStatus = document.getElementById('home-music-status');
                const homeToggle = document.getElementById('btn-home-music-toggle');
                const hudPill = document.getElementById('hud-music-pill');
                const hudTitle = document.getElementById('hud-music-title');
                const hudToggle = document.getElementById('btn-hud-music-toggle');
                const ccLabel = document.getElementById('cc-music-label');
                const ccMute = document.getElementById('btn-cc-music-mute');

                if (homeStatus) {
                    homeStatus.textContent = this.hasCustomTracks()
                        ? `${isPlaying ? 'Playing' : 'Paused'}: ${track.title}${queueTag}`
                        : `Default OST: ${track.title} — Drop audio files or click Load Music`;
                }
                if (homeToggle) {
                    if (this.hasCustomTracks() || this.started) {
                        homeToggle.classList.remove('hidden');
                        homeToggle.textContent = isPlaying ? '⏸ Pause' : '▶ Play';
                    }
                }
                if (hudPill && this.hasCustomTracks()) {
                    hudPill.classList.remove('hidden');
                }
                if (hudTitle) {
                    hudTitle.textContent = `${track.title}${queueTag}`;
                }
                if (hudToggle) {
                    hudToggle.textContent = isPlaying ? '⏸' : '▶';
                }
                if (ccLabel) {
                    ccLabel.textContent = `🎵 ${this.hasCustomTracks() ? 'Walkman' : 'Soundtrack'}: ${track.title}${queueTag}`;
                }
                if (ccMute) {
                    ccMute.textContent = this.muted ? 'Unmute [M]' : 'Mute [M]';
                }
            }
        }
        export const soundtrack = new SoundtrackPlayer(
            CONFIG.soundtrack.url,
            CONFIG.soundtrack.title,
            CONFIG.soundtrack.defaultVolume
        );

        // =========================================================================
