const Speaker = require('speaker');
const ffmpeg = require('fluent-ffmpeg');
const axios = require('axios');
const volume = require('pcm-volume');

class Player {
  constructor() {
    this.currentFFmpegProcess = null;
    this.currentSpeaker = null;
    this.isPaused = false;
    this.stream = null;
    this.volumeControl = null;
    this._volumeLevel = 1.0;
    this.onEndCallback = null;
  }

  streamUrl = null;
  pausedTime = 0;
  startTime = 0;

  async play(streamUrl, seekTime = 0) {
    try {
      this.stop();

      this.streamUrl = streamUrl;

      const response = await axios({
        method: 'get',
        url: streamUrl,
        responseType: 'stream'
      });

      this.stream = response.data;

      this.currentSpeaker = new Speaker({
        channels: 2,
        bitDepth: 16,
        sampleRate: 44100,
      });

      this.volumeControl = new volume();
      this.volumeControl.setVolume(this._volumeLevel);

      this.currentFFmpegProcess = ffmpeg(this.stream)
        .format('s16le')
        .audioChannels(2)
        .audioFrequency(44100)
        .seek(seekTime) // Seek to the specified time
        .on('start', () => {
          this.startTime = Date.now() - (seekTime * 1000);
        })
        .on('error', (err) => {
          if (err.message.includes('Output stream closed')) {
            return;
          }
          this.stop();
        })
        .on('end', () => {
          if (this.onEndCallback) {
            this.onEndCallback();
          } else {
            this.stop();
          }
        });

      // Connect the volume control between ffmpeg and speaker
      this.currentFFmpegProcess
        .pipe(this.volumeControl)
        .pipe(this.currentSpeaker);

      this.isPaused = false; // Reset pause state
    } catch (error) {
      console.error('An error occurred:', error);
      this.stop();
    }
  }

  stop() {
    if (this.currentFFmpegProcess) {
      this.currentFFmpegProcess.kill('SIGTERM'); // Terminate FFmpeg
      this.currentFFmpegProcess = null;
    }
    if (this.volumeControl) {
      try {
        this.volumeControl.end(false);
      } catch (e) { }
    }
    if (this.currentSpeaker) {
      this.currentSpeaker.close();
      this.currentSpeaker = null;
    }
    this.pausedTime = 0;
    this.startTime = 0;
    this.isPaused = false;
  }

  pause() {
    if (this.currentFFmpegProcess) {
      this.pausedTime = (Date.now() - this.startTime) / 1000;
      if (this.currentFFmpegProcess) {
        this.currentFFmpegProcess.kill('SIGSTOP'); // Terminate FFmpeg
        this.currentFFmpegProcess = null;
      }
      if (this.currentSpeaker) {
        setTimeout(() => {
          this.currentSpeaker.close();
          this.currentSpeaker = null;
        }, 501);
      }
      this.isPaused = true;
    }
  }

  resume() {
    if (this.streamUrl) {
      this.play(this.streamUrl, this.pausedTime); // Resume from the paused time
      this.isPaused = false;
    }
  }

  setVolume(level) {
    this._volumeLevel = Math.max(0, Math.min(1, level));
    if (this.volumeControl) {
      this.volumeControl.setVolume(this._volumeLevel);
    }
    return this._volumeLevel;
  }
}

module.exports = Player;