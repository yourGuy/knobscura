let Mic = require("node-microphone");
let mic = new Mic();
let micStream = mic.startRecording();
const fft = require("fft-js").fft;
const fftUtil = require("fft-js").util;
// Log the audio data as it comes in

let buffer = [];
micStream.on("data", (data) => {
  // console.log("Received audio data:", data);
  // Convert raw buffer to Int16 samples
  const samples = new Int16Array(data.buffer, data.byteOffset, data.length / 2);

  // Accumulate samples in buffer
  buffer.push(...samples);

  const FFT_SIZE = 1024;

  while (buffer.length >= FFT_SIZE) {
    const segment = buffer.slice(0, FFT_SIZE);
    buffer = buffer.slice(FFT_SIZE);

    // Normalize samples (-1 to 1)
    const normSamples = segment.map((s) => s / 32768.0);

    // Perform FFT
    const phasors = fft(normSamples);

    // Get magnitudes
    const magnitudes = fftUtil.fftMag(phasors);

    // Compute average amplitude
    const avgAmplitude =
      magnitudes.reduce((sum, val) => sum + val, 0) / magnitudes.length;

    console.log("Average Amplitude:", avgAmplitude.toFixed(4));
  }
});

// Log info events
mic.on("info", (info) => {
  console.log("Microphone info:", info);
});

// Log errors
mic.on("error", (error) => {
  console.error("Microphone error:", error);
});

// Stop recording after 3 seconds
setTimeout(() => {
  console.log("Stopping recording...");
  mic.stopRecording();
}, 10000);
