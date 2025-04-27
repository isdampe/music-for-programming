const Speaker = require('speaker');
const ffmpeg = require('fluent-ffmpeg');
const request = require('request');
const volume = require('pcm-volume')

class Player {
  constructor() {
    this.currentFFmpegProcess = null;
    this.currentSpeaker = null;
    this.isPaused = false;
    this.stream = null;
    this.volume = null;
  }

  streamUrl = null;
  pausedTime = 0;
  startTime = 0;

  play(streamUrl, seekTime = 0) {
    try {
      this.stop();

      this.streamUrl = streamUrl;
      this.stream = request(streamUrl);

      this.currentSpeaker = new Speaker({
        channels: 2,
        bitDepth: 16,
        sampleRate: 44100,
      });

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
          this.stop();
        });

      this.currentFFmpegProcess.pipe(this.currentSpeaker);

      this.isPaused = false; // Reset pause state
    } catch (error) {
      console.error('An error occurred:', error);
      this.stop();
    }
  }

  _playStream(stream, position) {
    this.currentFFmpegProcess = ffmpeg(this.stream)
      .format('s16le')
      .audioChannels(2)
      .audioFrequency(44100)
      .on('error', (err) => { })
      .on('warning', () => { })
      .on('end', () => {
        this.stop();
      })
      .on('progress', (progress) => {
        if (progress.percent) {
          this.position = progress.percent;
        }
      })
      .seek(position);

    this.currentFFmpegProcess.pipe(this.currentSpeaker = new Speaker({
      channels: 2,
      bitDepth: 16,
      sampleRate: 44100,
    }));
  }

  stop() {
    if (this.currentFFmpegProcess) {
      this.currentFFmpegProcess.kill('SIGTERM'); // Terminate FFmpeg
      this.currentFFmpegProcess = null;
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
    // if (this.currentFFmpegProcess && !this.isPaused) {
    //   this.currentFFmpegProcess.kill('SIGSTOP'); // Pause FFmpeg
    //   this.stream.pause();
    //   this.currentSpeaker.close();
    //   this.isPaused = true;
    // }
  }

  resume() {
    if (this.streamUrl) {
      this.play(this.streamUrl, this.pausedTime); // Resume from the paused time
      this.isPaused = false;
    }
    // if (this.currentFFmpegProcess && this.isPaused) {
    //   this.currentFFmpegProcess.kill('SIGCONT'); // Resume FFmpeg

    //   this.stream.resume();
    //   this.isPaused = false;
    // }
  }
}

module.exports = Player;