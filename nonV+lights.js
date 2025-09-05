const five = require("johnny-five");
// const board = new five.Board();
const easymidi = require("easymidi");
const output = new easymidi.Output("Radio");
let analogVal = 1024;
var boards = new five.Boards(["A", "B"]);

boards.on("ready", function () {
  this.each(function (board) {
    // Set up LED on board B
    if (board.io.firmware.name == "node_pixel_firmata.ino") {
      console.log("LED Board is ready");
      const button3 = new Button({
        pin: 3,
        isPullup: true,
      });
      // Button on digital pin 4
      const button4 = new Button({
        pin: 4,
        isPullup: true,
      });

      // Button on digital pin 5
      const button5 = new Button({
        pin: 5,
        isPullup: true,
      });

      // Button on digital pin 7
      const button7 = new Button({
        pin: 7,
        isPullup: true,
      });

      // Button on digital pin 8
      const button8 = new Button({
        pin: 8,
        isPullup: true,
      });
      button3.on("down", () => {
        output.send("noteon", {
          note: 65,
          velocity: 100, // Fixed velocity for simplicity
          channel:3,
        });
          
        output.send("cc", {
          controller: 3 + 50,
          channel: 3,
          value: 3,
        });
      });
      button3.on("up", () => { output.send("noteoff", {
        note: 65,
        velocity: 100,
        channel:3,
      });});
      strip = new pixel.Strip({
        board: this,
        controller: "FIRMATA",
        strips: [{ pin: 2, length: totalPixels }],
        gamma: 2.8,
      });

      strip.on("ready", function () {
        console.log("LED strip is ready");
        // Initialize with first color
        updateStripColor();
      });
    } else {
      const encoders = Array.from([2, 5, 8, 11], (index, i) => ({
        upButton: new five.Button(index),
        downButton: new five.Button(index + 1),
        pressButton:
          index === 11 ? new five.Pin("A0") : new five.Button(index + 2),
        counter: new Proxy(
          { val: 0 },
          {
            set(obj, prop, value) {
              console.log("proxy", i, prop);
              if (i < 2) {
                regimes[encoders[i].regimeIndex](encoders[i].counter.val, i);
                board.analogWrite(15, 1000);
              } else {
                sendFilterNote(encoders[i].counter.val, i);
              }
              console.log(obj, prop, value);
              obj[prop] = value;
              return true;
            },
          }
        ),
        pressVal: 0,
        valA: 0,
        valB: 0,
        regimeIndex: 0,
      }));

      const onPressIn = (index) => {
        encoders[index].regimeIndex =
          (encoders[index].regimeIndex + 1) % regimes.length;
        console.log("press in", index);
      };
      const onPressOut = (index) => {
        const { counter } = encoders[index];
        output.send("cc", {
          controller: index + 10,
          channel: index + 4,
          value: encoders[index].pressVal,
        });
        console.log("press out", encoders[index].pressVal);
      };

      encoders.forEach((encoder, index) => {
        const { upButton, downButton, pressButton } = encoder;
        upButton.on("up", () => {
          if (encoder.valA === 0) {
            encoder.counter.val =
              encoder.valA === encoder.valB
                ? mod(encoder.counter.val - 1, 127)
                : mod(encoder.counter.val + 1, 127);
          }
          encoder.valA = 1;
          console.log(encoder.counter);
        });
        upButton.on("down", () => {
          if (encoder.valA === 1) {
            encoder.counter.val =
              encoder.valA === encoder.valB
                ? mod(encoder.counter.val - 1, 127)
                : mod(encoder.counter.val + 1, 127);
          }
          encoder.valA = 0;
          console.log(encoder.counter);
        });
        downButton.on("up", () => {
          encoder.valB = 1;
        });
        downButton.on("down", () => {
          encoder.valB = 0;
        });

        index === 3
          ? pressButton.read((error, value) => {
              if (value !== analogVal && value === 0) {
                onPressOut(index);
                encoder.pressVal = encoder.pressVal === 0 ? 127 : 0;
              }
              analogVal = value;
            })
          : index === 2
          ? pressButton.on("up", () => {
              encoder.pressVal = encoder.pressVal === 0 ? 127 : 0;
              onPressOut(index);
            })
          : pressButton.on("up", () => {
              onPressIn(index);
            });
      });
    }
  });
});

const regimes = [];
function mod(n, m) {
  return ((n % m) + m) % m;
}
const byRandom = (counter, channel) => {
  if (Math.random() < 0.1) {
    console.log("by random", counter, channel);
    output.send("noteon", {
      note: counter,
      velocity: 100, // Fixed velocity for simplicity
      channel,
    });
    // Update LED strip color when a note is played
    if (strip) updateStripColor();
  }
};
const byRange = (counter, channel) => {
  if (counter % 5 === 0) {
    console.log("by range", counter, channel);
    output.send("noteon", {
      note: counter,
      velocity: 100, // Fixed velocity for simplicity
      channel,
    });
    // Update LED strip color when a note is played
    if (strip) updateStripColor();
  }
};

const sendFilterNote = (counter, index) => {
  console.log("filter send", counter, index);
  output.send("cc", {
    controller: index + 20,
    channel: index, // Fixed velocity for simplicity
    value: counter,
  });
};

regimes.push(byRandom);
regimes.push(byRange);

// LED Strip setup
let strip = null;
const totalPixels = 40;
let currentHue = 0;

// Function to update LED strip color
function updateStripColor() {
  if (!strip) return;

  // Convert HSL to RGB (hue ranges 0-360, saturation and lightness 0-100)
  const hue = currentHue % 360;
  const saturation = 100;
  const lightness = 50;

  const c = ((1 - Math.abs((2 * lightness) / 100 - 1)) * saturation) / 100;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness / 100 - c / 2;

  let r, g, b;
  if (hue < 60) {
    [r, g, b] = [c, x, 0];
  } else if (hue < 120) {
    [r, g, b] = [x, c, 0];
  } else if (hue < 180) {
    [r, g, b] = [0, c, x];
  } else if (hue < 240) {
    [r, g, b] = [0, x, c];
  } else if (hue < 300) {
    [r, g, b] = [x, 0, c];
  } else {
    [r, g, b] = [c, 0, x];
  }

  // Scale to 0-255 and add m
  r = Math.round((r + m) * 255);
  g = Math.round((g + m) * 255);
  b = Math.round((b + m) * 255);

  // Convert to hex
  const hex = ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);

  // Update strip color
  strip.color(`#${hex}`);
  strip.show();

  // Update hue for next color change
  currentHue += 30; // Change hue by 30 degrees for next note
}
