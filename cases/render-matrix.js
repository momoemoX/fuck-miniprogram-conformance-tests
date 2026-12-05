const { update, waitUntil } = require("./support");

// fixtures/style-matrix.wxml renders every native control variant in one off-screen
// absolute row. This case pins the resolved geometry and computed styles the 3.7.12
// view layer reports through SelectorQuery fields() — the style contract, not pixels
// (pixel references live in fixtures/visual).
const STYLE_MATRIX_VARIANTS = [
  "button-default",
  "button-primary",
  "button-warn",
  "button-plain",
  "button-disabled",
  "button-mini",
  "switch-on",
  "switch-off",
  "checkbox-checked",
  "checkbox-unchecked",
  "radio-checked",
  "radio-unchecked",
  "slider-50",
];

// width/height also appear in computedStyle on purpose: the case pins what wins when
// size:true and computedStyle request the same key, normalising both with parseFloat.
const STYLE_MATRIX_FIELDS = {
  size: true,
  computedStyle: [
    "width",
    "height",
    "display",
    "color",
    "background-color",
    "border-top-width",
    "border-top-color",
    "border-top-left-radius",
    "padding-left",
    "font-size",
    "line-height",
  ],
};

const STYLE_MATRIX_EXPECTED = {
  "button-default": {
    "width": 184,
    "height": 40,
    "display": "block",
    "color": "rgb(0, 0, 0)",
    "backgroundColor": "rgb(248, 248, 248)",
    "borderTopWidth": "0px",
    "radius": "4px",
    "fontSize": "17px"
  },
  "button-primary": {
    "width": 184,
    "height": 40,
    "display": "block",
    "color": "rgb(255, 255, 255)",
    "backgroundColor": "rgb(7, 193, 96)",
    "borderTopWidth": "0px",
    "radius": "4px",
    "fontSize": "17px"
  },
  "button-warn": {
    "width": 184,
    "height": 40,
    "display": "block",
    "color": "rgb(250, 81, 81)",
    "backgroundColor": "rgb(242, 242, 242)",
    "borderTopWidth": "0px",
    "radius": "4px",
    "fontSize": "17px"
  },
  "button-plain": {
    "width": 184,
    "height": 42,
    "display": "block",
    "color": "rgb(53, 53, 53)",
    "backgroundColor": "rgba(0, 0, 0, 0)",
    "borderTopWidth": "1px",
    "radius": "4px",
    "fontSize": "17px"
  },
  "button-disabled": {
    "width": 184,
    "height": 40,
    "display": "block",
    "color": "rgba(0, 0, 0, 0.18)",
    "backgroundColor": "rgb(250, 250, 250)",
    "borderTopWidth": "0px",
    "radius": "4px",
    "fontSize": "17px"
  },
  "button-mini": {
    "width": 38,
    "height": 32,
    "display": "inline-block",
    "color": "rgb(0, 0, 0)",
    "backgroundColor": "rgb(248, 248, 248)",
    "borderTopWidth": "0px",
    "radius": "4px",
    "fontSize": "16px"
  },
  "switch-on": {
    "width": 57,
    "height": 32,
    "display": "inline-block",
    "color": "rgb(0, 0, 0)",
    "backgroundColor": "rgba(0, 0, 0, 0)",
    "borderTopWidth": "0px",
    "radius": "0px",
    "fontSize": "16px"
  },
  "switch-off": {
    "width": 57,
    "height": 32,
    "display": "inline-block",
    "color": "rgb(0, 0, 0)",
    "backgroundColor": "rgba(0, 0, 0, 0)",
    "borderTopWidth": "0px",
    "radius": "0px",
    "fontSize": "16px"
  },
  "checkbox-checked": {
    "width": 29,
    "height": 25,
    "display": "inline-block",
    "color": "rgb(0, 0, 0)",
    "backgroundColor": "rgba(0, 0, 0, 0)",
    "borderTopWidth": "0px",
    "radius": "0px",
    "fontSize": "16px"
  },
  "checkbox-unchecked": {
    "width": 29,
    "height": 25,
    "display": "inline-block",
    "color": "rgb(0, 0, 0)",
    "backgroundColor": "rgba(0, 0, 0, 0)",
    "borderTopWidth": "0px",
    "radius": "0px",
    "fontSize": "16px"
  },
  "radio-checked": {
    "width": 29,
    "height": 25,
    "display": "inline-block",
    "color": "rgb(0, 0, 0)",
    "backgroundColor": "rgba(0, 0, 0, 0)",
    "borderTopWidth": "0px",
    "radius": "0px",
    "fontSize": "16px"
  },
  "radio-unchecked": {
    "width": 29,
    "height": 25,
    "display": "inline-block",
    "color": "rgb(0, 0, 0)",
    "backgroundColor": "rgba(0, 0, 0, 0)",
    "borderTopWidth": "0px",
    "radius": "0px",
    "fontSize": "16px"
  },
  "slider-50": {
    "width": 339,
    "height": 18,
    "display": "block",
    "color": "rgb(0, 0, 0)",
    "backgroundColor": "rgba(0, 0, 0, 0)",
    "borderTopWidth": "0px",
    "radius": "0px",
    "fontSize": "16px"
  }
};

function styleMatrixExec(page) {
  return new Promise((resolve) => {
    const batch = page.createSelectorQuery();
    for (const variant of STYLE_MATRIX_VARIANTS) batch.select("#m-" + variant).fields(STYLE_MATRIX_FIELDS);
    batch.exec(resolve);
  });
}

function styleMatrixPx(value) {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

// computedStyle results are keyed by the requested property name on 3.7.12; accepting
// the camelCase spelling as a fallback keeps the recorded matrix meaningful on hosts
// that normalise the name instead of echoing it.
function styleMatrixStyle(row, name) {
  if (!row) return null;
  if (row[name] !== undefined) return row[name];
  const camel = name.replace(/-([a-z])/g, (_, char) => char.toUpperCase());
  return row[camel] !== undefined ? row[camel] : null;
}

async function renderMatrix(page, check) {
  await check("render.style-matrix", STYLE_MATRIX_EXPECTED, async () => {
    try {
      await update(page, { styleMatrixMounted: true });
      const rows = await waitUntil(
        async () => {
          const result = await styleMatrixExec(page);
          const ready =
            result.length === STYLE_MATRIX_VARIANTS.length &&
            result.every((row) => row && row.display !== undefined);
          return ready ? result : null;
        },
        { timeout: 3000 },
      );
      if (!rows) throw new Error("Style matrix did not render within 3000ms");
      const matrix = {};
      STYLE_MATRIX_VARIANTS.forEach((variant, index) => {
        const row = rows[index] || {};
        matrix[variant] = {
          width: styleMatrixPx(row.width),
          height: styleMatrixPx(row.height),
          display: styleMatrixStyle(row, "display"),
          color: styleMatrixStyle(row, "color"),
          backgroundColor: styleMatrixStyle(row, "background-color"),
          borderTopWidth: styleMatrixStyle(row, "border-top-width"),
          radius: styleMatrixStyle(row, "border-top-left-radius"),
          fontSize: styleMatrixStyle(row, "font-size"),
        };
      });
      return matrix;
    } finally {
      await update(page, { styleMatrixMounted: false });
    }
  });
}

module.exports = { renderMatrix };
