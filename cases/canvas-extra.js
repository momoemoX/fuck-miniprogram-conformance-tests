const { update, waitUntil } = require("./support");
const net = require("../fixtures/batch3-fixtures");

// the canvas 2D long-tail — pattern fill, shadow state, line dash and ImageData
// boundaries — over a type="2d" canvas node mounted by the cases.
//
// Documented (official WeChat API docs;
// CanvasRenderingContext2D pages; sources in fixtures/spec-matrix.json RENDER-05):
//   - createPattern(image, repetition) returns a pattern usable as fillStyle;
//   - shadowBlur/shadowColor/shadowOffsetX apply to subsequent fills;
//   - setLineDash/lineDashOffset configure the dash list (getLineDash mirrors it);
//   - getImageData(x, y, w, h) reads pixels; putImageData writes them back, and out-of-
//     bounds rectangles clamp or throw per contract.
// Pixel assertions use the fill colour channels (deterministic), never whole buffers.
async function canvasLongtail(page, check) {
  await check("canvas.pattern-shadow-dash", { patternOk: true, shadowEcho: { blur: 6, color: "#204080", offsetX: 3 }, dashEcho: [8, 4], fillColour: { r: 32, g: 64, b: 128, a: 255 }, outOfBounds: "resolved" }, async () => {
    try {
    await update(page, { canvasExtraMounted: true });
    const canvasNode = await new Promise((resolve) =>
      page.createSelectorQuery().select("#canvas-extra").fields({ node: true, size: true }, resolve).exec(),
    );
    const canvas = canvasNode.node;
    const ctx = canvas.getContext("2d");
    canvas.width = 120;
    canvas.height = 60;

    // Pattern fill from a small offscreen canvas tile.
    const tile = wx.createOffscreenCanvas({ type: "2d", width: 8, height: 8 });
    const tileCtx = tile.getContext("2d");
    tileCtx.fillStyle = net.canvasFill;
    tileCtx.fillRect(0, 0, 8, 8);
    let patternOk = false;
    try {
      const pattern = ctx.createPattern(tile, "repeat");
      ctx.fillStyle = pattern || net.canvasFill;
      ctx.fillRect(0, 0, 120, 60);
      patternOk = Boolean(pattern);
    } catch {
      ctx.fillStyle = net.canvasFill;
      ctx.fillRect(0, 0, 120, 60);
    }

    // Shadow state: getters mirror the documented properties after assignment.
    ctx.shadowBlur = 6;
    ctx.shadowColor = net.canvasFill;
    ctx.shadowOffsetX = 3;
    const shadowEcho = {
      blur: ctx.shadowBlur,
      color: ctx.shadowColor,
      offsetX: ctx.shadowOffsetX,
    };

    // Dash list round-trip.
    ctx.setLineDash([8, 4]);
    ctx.lineDashOffset = 2;
    const dashEcho = ctx.getLineDash();

    // Colour read-back through getImageData at a filled point.
    const px = ctx.getImageData(60, 30, 1, 1).data;
    const r = px[0], g = px[1], b = px[2], a = px[3];

    // ImageData boundary: a fully out-of-bounds rect — document what 3.7.12 does.
    let outOfBounds = "resolved";
    try {
      ctx.getImageData(200, 100, 10, 10);
    } catch (error) {
      outOfBounds = "threw: " + String((error && error.message) || error).slice(0, 80);
    }

    return {
      patternOk,
      shadowEcho,
      dashEcho,
      fillColour: { r, g, b, a },
      outOfBounds,
    };
    } finally {
      await update(page, { canvasExtraMounted: false });
    }
  });
}

module.exports = { canvasLongtail };
