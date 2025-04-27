const Speaker = require('speaker');
const axios = require('axios');
const { Decoder } = require('@flat/lame');
const volume = require('pcm-volume');

class Player {
  constructor() {
    this.currentDecoder = null;
    this.currentSpeaker = null;
    this.volumeControl = null;
    this.isPaused = false;
    this.abortController = null;
    this.positionUpdateInterval = null;
    this._volumeLevel = 1.0;
    
    this.trackInfo = {
      url: null,
      size: 0,
      duration: 0,
      position: 0,
      bitrate: 192
    };
  }

  async play(streamUrl, seekTime = 0) {
    try {
      this.stop();
      
      this.trackInfo.url = streamUrl;
      this.abortController = new AbortController();
      
      // Get file info from headers
      const headResponse = await axios.head(streamUrl);
      this.trackInfo.size = parseInt(headResponse.headers['content-length'] || 0);
      
      // Try to get duration from headers, or estimate from file size and bitrate
      if (headResponse.headers['x-duration']) {
        this.trackInfo.duration = parseFloat(headResponse.headers['x-duration']);
      } else if (this.trackInfo.size) {
        this.trackInfo.duration = this.trackInfo.size / (this.trackInfo.bitrate * 125);
      }
      
      // Calculate byte position for seeking
      let rangeStart = 0;
      if (seekTime > 0 && this.trackInfo.size > 0 && this.trackInfo.duration > 0) {
        const seekRatio = Math.min(seekTime / this.trackInfo.duration, 0.99);
        rangeStart = Math.floor(seekRatio * this.trackInfo.size);
      }
      
      // Fetch audio with range request if needed
      const options = {
        method: 'get',
        url: streamUrl,
        responseType: 'stream',
        signal: this.abortController.signal
      };
      
      if (rangeStart > 0) {
        options.headers = { 'Range': `bytes=${rangeStart}-` };
      }
      
      const response = await axios(options);
      const inputStream = response.data;
      
      // Create volume control
      this.volumeControl = new volume();
      this.volumeControl.setVolume(this._volumeLevel);
      
      this.currentDecoder = new Decoder({
        // Set default options for decoder
        sfreq: 44.1,
        bitwidth: 16,
        // signed: true,
        // big_endian: false,
        outSampleRate: 44100,
      });
      
      // Create speaker
      this.currentSpeaker = new Speaker({
        channels: 2,
        bitDepth: 16,
        sampleRate: 44100
      });
      
      // Set up audio pipeline
      inputStream
        .pipe(this.currentDecoder)
        .pipe(this.volumeControl)
        .pipe(this.currentSpeaker);
      
      // Track position
      this.trackInfo.position = seekTime;
      const startTime = Date.now() - (seekTime * 1000);
      
      // Update position every second
      this.positionUpdateInterval = setInterval(() => {
        if (!this.isPaused) {
          this.trackInfo.position = (Date.now() - startTime) / 1000;
        }
      }, 1000);
      
      this.isPaused = false;
      
      return true;
    } catch (error) {
      console.error('Playback error:', error.message);
      this.stop();
      return false;
    }
  }
  
  stop() {
    if (this.abortController) {
      this.currentSpeaker.close(false);
      this.abortController.abort();
      this.abortController = null;
    }
      
    if (this.currentSpeaker) {
      try {
        this.currentSpeaker.close();
      } catch (e) {}
      this.currentSpeaker = null;
    }

    if (this.currentDecoder) {
      try {
        this.currentDecoder.end();
      } catch (e) {}
      this.currentDecoder = null;
    }
    
    if (this.volumeControl) {
      try {
        this.volumeControl.end();
      } catch (e) {}
      this.volumeControl = null;
    }

    
    if (this.positionUpdateInterval) {
      clearInterval(this.positionUpdateInterval);
      this.positionUpdateInterval = null;
    }
    
    this.isPaused = false;
  }
  
  pause() {
    if (!this.isPaused) {
      // Store current position
      this.trackInfo.position = Math.max(0, this.trackInfo.position);
      
      // Clean up current playback
      if (this.abortController) {
        this.abortController.abort();
        this.abortController = null;
      }
      
      if (this.currentSpeaker) {
        this.currentSpeaker.close(false);
        this.currentSpeaker = null;
      }
      
      this.isPaused = true;
      return true;
    }
    return false;
  }
  
  resume() {
    if (this.isPaused && this.trackInfo.url) {
      // Resume by calling play with the current position
      return this.play(this.trackInfo.url, this.trackInfo.position);
    }
    return false;
  }
  
  setVolume(level) {
    this._volumeLevel = Math.max(0, Math.min(1, level));
    if (this.volumeControl) {
      this.volumeControl.setVolume(this._volumeLevel);
    }
    return this._volumeLevel;
  }
  
  getPosition() {
    return {
      current: this.trackInfo.position,
      duration: this.trackInfo.duration,
      percent: this.trackInfo.duration > 0 ? 
        (this.trackInfo.position / this.trackInfo.duration) * 100 : 0
    };
  }
}

module.exports = Player;