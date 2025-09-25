pixel = require("node-pixel");
five = require("johnny-five");

var board = new five.Board("A");
var strip = null;
const totalPixels = 40;

const b = board.on("ready", function () {
  // Define our hardware.
  console.log("name", b.io.firmware.name);
  // It's a 12px ring connected to pin 6.
  strip = new pixel.Strip({
    board: this,
    controller: "FIRMATA",
    strips: [{ pin: 2, length: totalPixels }],
    gamma: 2.8,
  });

  // Just like DOM-ready for web developers.
  strip.on("ready", function () {
    // Set the entire strip to pink.
    strip.color("#903");
    // Send instructions to NeoPixel.
    strip.show();
  });

  // Initialize microphone and FFT
  let Mic = require("node-microphone");
  let mic = new Mic();
  let micStream = mic.startRecording();
  const fft = require("fft-js").fft;
  const fftUtil = require("fft-js").util;
  let buffer = [];

  // Throttle function
  function throttle(func, limit) {
    let inThrottle;
    return function executedFunction(...args) {
      if (!inThrottle) {
        func(...args);
        inThrottle = true;
        setTimeout(() => (inThrottle = false), limit);
      }
    };
  }

  // Create throttled update function
  const updateStrip = throttle((intensity) => {
    // console.log("Updating strip with intensity:", intensity);
    strip.color(
      `rgb( ${intensity + Math.round((255 - intensity) * 0.2)},  0, 0`
    );
    strip.show();
  }, 100); // 200ms throttle

  // Visualization function
  let visualizeAudio = () => {
    // Initialize current intensity
    let currentIntensity = 0;

    setInterval(() => {
      if (currentIntensity > 0) {
        //reduce by 5 percent
        currentIntensity = Math.max(0, Math.ceil(currentIntensity * 0.95));
        strip.color(
          `rgb(${currentIntensity}, ${currentIntensity}, ${currentIntensity})`
        );
        strip.show();
      }
    }, 100);

    // Handle microphone data
    micStream.on("data", (data) => {
      // Convert raw buffer to Int16 samples
      const samples = new Int16Array(
        data.buffer,
        data.byteOffset,
        data.length / 2
      );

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

        // Calculate new intensity
        const newIntensity = Math.min(255, Math.floor(avgAmplitude * 255));
        console.log("newIntensity", newIntensity);
        // Only update intensity if it's higher than current
        if (newIntensity > currentIntensity) {
          currentIntensity = newIntensity;
          strip.color(
            `rgb(${currentIntensity}, ${currentIntensity}, ${currentIntensity})`
          );
          strip.show();
        }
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
  };

  // Allows for command-line experimentation!
  this.repl.inject({
    strip: strip,
    visualizeAudio: visualizeAudio,
    fadeAway: function (color, duration = 2000) {
      // Convert hex color to RGB
      const hex = color.replace(/^#/, "");
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);

      // Set initial color
      strip.color(color);
      strip.show();

      // Calculate steps and delay
      const steps = 100;
      const delay = duration / steps;

      // Fade animation
      for (let i = steps; i >= 0; i--) {
        const brightness = i / steps;
        const newR = Math.round(r * brightness);
        const newG = Math.round(g * brightness);
        const newB = Math.round(b * brightness);

        // Set color
        strip.color(`rgb(${newR},${newG},${newB})`);
        strip.show();

        // Wait for next step
        setTimeout(() => {
          if (i > 0) {
            fadeAway(color, duration);
          }
        }, delay);
      }
    },
    strobe: function (color, speed = 100) {
      let isOn = true;

      const animate = () => {
        // Set all pixels to either the color or black
        strip.color(isOn ? color : "#000");

        // Show the changes
        strip.show();

        // Toggle state
        isOn = !isOn;

        // Schedule next animation frame
        setTimeout(animate, speed);
      };

      // Start the animation
      animate();
    },
    rainbowShift: function (speed = 100) {
      let offset = 0;
      const totalPixels = 40;

      // Helper function to get HSV to RGB conversion
      const hsvToRgb = (h, s, v) => {
        s = s / 100;
        v = v / 100;
        const i = Math.floor(h * 6);
        const f = h * 6 - i;
        const p = v * (1 - s);
        const q = v * (1 - f * s);
        const t = v * (1 - (1 - f) * s);

        switch (i % 6) {
          case 0:
            return [v, t, p];
          case 1:
            return [q, v, p];
          case 2:
            return [p, v, t];
          case 3:
            return [p, q, v];
          case 4:
            return [t, p, v];
          case 5:
            return [v, p, q];
        }
      };

      const animate = () => {
        // Clear strip
        strip.color("#000");

        // Calculate color for each pixel
        for (let i = 0; i < totalPixels; i++) {
          // Calculate hue based on position and offset
          const hue = (i + offset) / totalPixels;
          const [r, g, b] = hsvToRgb(hue, 100, 100);

          // Set pixel color using the correct format
          strip
            .pixel(i)
            .color([
              Math.round(r * 255),
              Math.round(g * 255),
              Math.round(b * 255),
            ]);
        }

        // Show changes
        strip.show();

        // Increment offset and wrap around
        offset = (offset + 1) % totalPixels;

        // Schedule next frame
        setTimeout(animate, speed);
      };

      // Start animation
      animate();
    },
    runPixel: function (color = "#903", speed = 100) {
      let currentPixel = 0;
      const totalPixels = 40; // Based on the strip length defined above

      const animate = () => {
        // Clear all pixels
        strip.color("#000");

        // Set the current pixel
        strip.pixel(currentPixel).color(color);

        // Show the changes
        strip.show();

        // Move to next pixel
        currentPixel = (currentPixel + 1) % totalPixels;

        // Schedule next animation frame
        setTimeout(animate, speed);
      };

      // Start the animation
      animate();
    },
  });
});
