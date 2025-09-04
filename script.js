class AudioVisualizer {
    constructor() {
        // DOM Elements
        this.els = {
            headerInfo: document.getElementById('headerInfo'),
            fileNameHeader: document.getElementById('fileNameHeader'),
            fileSizeHeader: document.getElementById('fileSizeHeader'),
            removeFileHeader: document.getElementById('removeFileHeader'),
            sidebar: document.getElementById('sidebar'),
            fileUploadArea: document.getElementById('fileUploadArea'),
            audioFile: document.getElementById('audioFile'),
            playPauseBtn: document.getElementById('playPause'),
            currentTime: document.getElementById('currentTime'),
            duration: document.getElementById('duration'),
            volumeSlider: document.getElementById('volumeSlider'),
            modeBtns: document.querySelectorAll('.mode-btn'),
            colorModeSelect: document.getElementById('colorMode'),
            smoothingSlider: document.getElementById('smoothing'),
            smoothingValue: document.getElementById('smoothingValue'),
            welcomeScreen: document.getElementById('welcomeScreen'),
            showSidebarBtn: document.getElementById('showSidebarBtn'),
            visualizerArea: document.getElementById('visualizerArea'),
            currentModeTitle: document.getElementById('currentModeTitle'),
            fpsCounter: document.getElementById('fpsCounter'),
            canvas: document.getElementById('visualizerCanvas'),
            statusText: document.getElementById('statusText'),
            sidebarToggle: document.getElementById('sidebarToggle'),
            audioPlayer: document.getElementById('audioPlayer'),
        };

        this.ctx = this.els.canvas.getContext('2d');
        
        // Audio API State
        this.audioContext = null;
        this.analyser = null;
        this.source = null;
        this.dataArray = null;
        this.bufferLength = 0;
        
        // App State
        this.isPlaying = false;
        this.animationId = null;
        this.currentMode = 'frequency';
        this.smoothing = 0.8;
        this.colorMode = 'professional';
        
        // FPS Counter State
        this.lastTime = 0;
        this.frameCount = 0;

        this.init();
    }

    init() {
        this.addEventListeners();
        this.setupDragAndDrop();
        this.resizeCanvas(); // Initial resize
    }

    addEventListeners() {
        this.els.audioFile.addEventListener('change', e => this.handleFileSelect(e));
        this.els.fileUploadArea.addEventListener('click', () => {
            this.els.audioFile.click();
        });

        this.els.removeFileHeader.addEventListener('click', () => this.resetApp());
        this.els.playPauseBtn.addEventListener('click', () => this.togglePlayPause());
        
        this.els.volumeSlider.addEventListener('input', e => {
            this.els.audioPlayer.volume = e.target.value / 100;
        });

        this.els.modeBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                this.switchMode(btn.dataset.mode);
            });
        });

        this.els.colorModeSelect.addEventListener('change', e => {
            this.colorMode = e.target.value;
        });

        this.els.smoothingSlider.addEventListener('input', e => {
            this.smoothing = parseFloat(e.target.value);
            this.els.smoothingValue.textContent = this.smoothing.toFixed(2);
            if (this.analyser) {
                this.analyser.smoothingTimeConstant = this.smoothing;
            }
        });

        this.els.audioPlayer.addEventListener('timeupdate', () => this.updateTimestamps());
        this.els.audioPlayer.addEventListener('loadedmetadata', () => this.updateTimestamps());
        this.els.audioPlayer.addEventListener('ended', () => {
            this.isPlaying = false;
            this.updatePlayButton();
            this.stopVisualization();
        });

        this.els.showSidebarBtn.addEventListener('click', () => this.showSidebar());

        window.addEventListener('resize', () => this.resizeCanvas());
    }

    setupDragAndDrop() {
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            this.els.fileUploadArea.addEventListener(eventName, e => {
                e.preventDefault();
                e.stopPropagation();
            }, false);
        });
        
        ['dragenter', 'dragover'].forEach(eventName => {
            this.els.fileUploadArea.addEventListener(eventName, () => {
                this.els.fileUploadArea.classList.add('dragover');
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            this.els.fileUploadArea.addEventListener(eventName, () => {
                this.els.fileUploadArea.classList.remove('dragover');
            }, false);
        });

        this.els.fileUploadArea.addEventListener('drop', e => {
            const file = e.dataTransfer.files[0];
            if (file) {
                this.loadFile(file);
            }
        }, false);
    }
    
    loadFile(file) {
        if (!file || !file.type.startsWith('audio/')) {
            this.updateStatus('Invalid file type. Please select an audio file.');
            return;
        }

        this.els.audioPlayer.src = URL.createObjectURL(file);

        // Update UI
        this.els.fileNameHeader.textContent = file.name;
        this.els.fileSizeHeader.textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB`;
        this.els.headerInfo.classList.remove('hidden');
        this.els.welcomeScreen.classList.add('hidden');
        this.els.visualizerArea.classList.remove('hidden');
        this.showSidebar();
        
        this.updateStatus(`Loaded: ${file.name}`);
    }
    
    initAudioContext() {
        if (this.audioContext) return;
        
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        this.source = this.audioContext.createMediaElementSource(this.els.audioPlayer);
        this.analyser = this.audioContext.createAnalyser();
        
        this.analyser.smoothingTimeConstant = this.smoothing;
        this.analyser.fftSize = 2048;
        
        this.bufferLength = this.analyser.frequencyBinCount;
        this.dataArray = new Uint8Array(this.bufferLength);
        
        this.source.connect(this.analyser);
        this.analyser.connect(this.audioContext.destination);
    }

    handleFileSelect(event) {
        const file = event.target.files[0];
        if (file) {
            this.loadFile(file);
        }
    }

    resetApp() {
        this.stopVisualization();
        this.els.audioPlayer.src = "";
        this.els.audioFile.value = "";
        this.isPlaying = false;
        
        this.els.headerInfo.classList.add('hidden');
        this.els.sidebar.classList.add('hidden');
        this.els.visualizerArea.classList.add('hidden');
        this.els.welcomeScreen.classList.remove('hidden');

        this.updatePlayButton();
        this.updateTimestamps(true);
        this.updateStatus('Welcome! Please upload an audio file.');
    }

    showSidebar() {
        this.els.sidebar.classList.remove('hidden');
    }

    togglePlayPause() {
        if (!this.els.audioPlayer.src) {
            this.updateStatus('No audio file loaded.');
            return;
        }

        if (this.audioContext && this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
        
        this.isPlaying = !this.isPlaying;
        
        if (this.isPlaying) {
            this.initAudioContext();
            this.els.audioPlayer.play();
            this.startVisualization();
        } else {
            this.els.audioPlayer.pause();
            this.stopVisualization();
        }
        
        this.updatePlayButton();
    }

    updatePlayButton() {
        const icon = this.els.playPauseBtn.querySelector('i');
        if (this.isPlaying) {
            icon.className = 'fas fa-pause';
            this.els.playPauseBtn.classList.add('playing');
        } else {
            icon.className = 'fas fa-play';
            this.els.playPauseBtn.classList.remove('playing');
        }
    }

    switchMode(mode) {
        this.currentMode = mode;
        this.els.modeBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === mode);
        });
        const modeName = mode.charAt(0).toUpperCase() + mode.slice(1);
        this.els.currentModeTitle.textContent = `${modeName} Visualization`;
    }

    updateTimestamps(reset = false) {
        if (reset || isNaN(this.els.audioPlayer.duration)) {
            this.els.currentTime.textContent = "0:00";
            this.els.duration.textContent = "0:00";
            return;
        }
        this.els.currentTime.textContent = this.formatTime(this.els.audioPlayer.currentTime);
        this.els.duration.textContent = this.formatTime(this.els.audioPlayer.duration);
    }
    
    formatTime(seconds) {
        const minutes = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${minutes}:${secs.toString().padStart(2, '0')}`;
    }

    startVisualization() {
        if (this.animationId) return;
        const renderFrame = () => {
            this.analyser.getByteFrequencyData(this.dataArray);
            this.draw();
            
            // FPS Counter
            this.frameCount++;
            const currentTime = performance.now();
            if (currentTime - this.lastTime >= 1000) {
                this.els.fpsCounter.textContent = this.frameCount;
                this.frameCount = 0;
                this.lastTime = currentTime;
            }

            this.animationId = requestAnimationFrame(renderFrame);
        };
        renderFrame();
    }

    stopVisualization() {
        cancelAnimationFrame(this.animationId);
        this.animationId = null;
        // Clear canvas
        this.ctx.clearRect(0, 0, this.els.canvas.width, this.els.canvas.height);
    }

    draw() {
        const width = this.els.canvas.width;
        const height = this.els.canvas.height;
        this.ctx.clearRect(0, 0, width, height);

        switch (this.currentMode) {
            case 'waveform': this.drawWaveform(width, height); break;
            case 'frequency': this.drawFrequency(width, height); break;
            case 'circular': this.drawCircular(width, height); break;
            case 'spectrum': this.drawSpectrum(width, height); break;
        }
    }

    // Drawing Methods
    drawFrequency(width, height) {
        const barWidth = (width / this.bufferLength) * 2.5;
        let x = 0;
        for (let i = 0; i < this.bufferLength; i++) {
            const barHeight = this.dataArray[i];
            const color = this.getColor(i / this.bufferLength);
            this.ctx.fillStyle = color;
            this.ctx.fillRect(x, height - barHeight / 2, barWidth, barHeight / 2);
            x += barWidth + 1;
        }
    }

    drawWaveform(width, height) {
        this.analyser.getByteTimeDomainData(this.dataArray); // Use time domain data
        this.ctx.lineWidth = 2;
        this.ctx.strokeStyle = this.getColor(0.5);
        this.ctx.beginPath();
        const sliceWidth = width / this.bufferLength;
        let x = 0;
        for (let i = 0; i < this.bufferLength; i++) {
            const v = this.dataArray[i] / 128.0;
            const y = v * height / 2;
            if (i === 0) {
                this.ctx.moveTo(x, y);
            } else {
                this.ctx.lineTo(x, y);
            }
            x += sliceWidth;
        }
        this.ctx.lineTo(width, height / 2);
        this.ctx.stroke();
    }

    drawCircular(width, height) {
        const centerX = width / 2;
        const centerY = height / 2;
        const radius = Math.min(width, height) * 0.35;
        for (let i = 0; i < this.bufferLength; i++) {
            const barHeight = this.dataArray[i] * 0.5;
            const angle = (i / this.bufferLength) * Math.PI * 2;
            const x = centerX + Math.cos(angle) * radius;
            const y = centerY + Math.sin(angle) * radius;
            const xEnd = centerX + Math.cos(angle) * (radius + barHeight);
            const yEnd = centerY + Math.sin(angle) * (radius + barHeight);
            
            this.ctx.strokeStyle = this.getColor(i / this.bufferLength);
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(x, y);
            this.ctx.lineTo(xEnd, yEnd);
            this.ctx.stroke();
        }
    }
    
    drawSpectrum(width, height) {
        for (let i = 0; i < this.bufferLength; i++) {
            const barHeight = this.dataArray[i];
            const barWidth = width / this.bufferLength;
            const x = i * barWidth;
            const gradient = this.ctx.createLinearGradient(0, height, 0, height - barHeight);
            const color = this.getColor(i / this.bufferLength);
            gradient.addColorStop(0, color);
            gradient.addColorStop(1, '#ffffff'); // fade to white
            this.ctx.fillStyle = gradient;
            this.ctx.fillRect(x, height - barHeight, barWidth, barHeight);
        }
    }

    getColor(value) {
        const colors = {
            professional: [0, 122, 255], // R, G, B for --primary
            monochrome: [102, 102, 102],
            accent: [5, 150, 105],
            warning: [217, 119, 6]
        };
        const rgb = colors[this.colorMode] || colors.professional;
        const hue = value * 360; // For more dynamic colors in some modes
        return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${0.5 + value * 0.5})`;
    }

    updateStatus(text) {
        this.els.statusText.textContent = text;
    }

    resizeCanvas() {
        const container = this.els.visualizerContainer;
        if (!container) return;
        this.els.canvas.width = container.clientWidth;
        this.els.canvas.height = container.clientHeight;
    }
}

// Initialize the app
document.addEventListener('DOMContentLoaded', () => {
    new AudioVisualizer();
});