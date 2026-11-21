worker.onMessage((input) => {
  if (input.buffer) {
    worker.postMessage({ byteLength: input.buffer.byteLength });
    return;
  }
  if (input.shapes) {
    worker.postMessage({ shapes: input.shapes });
    return;
  }
  worker.postMessage([input.numbers.reduce((sum, value) => sum + value, 0), input.label]);
});
