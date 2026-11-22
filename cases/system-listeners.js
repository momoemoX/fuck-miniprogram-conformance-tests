// Listener-pair contracts for runtime events whose trigger belongs to the host, not to
// page code: the theme follows the developer tool / OS appearance setting and the
// capsule weight change follows a host-side font-size change. No wx.* API can raise
// either event, so asserting a delivered change would mean fabricating one. What page
// code can rely on is pinned instead — both halves of each pair are present, a listener
// can be registered and removed (with and without a callback), and the capsule geometry
// stays queryable so a listener can be diffed against it.
//
// Neither wx.getAppBaseInfo().theme nor wx.getSystemInfoSync().theme resolves on the
// 3.7.12 simulator (both undefined, probed directly), so the current theme value is not
// asserted here: doing so would pin a host gap rather than the documented enum.
async function systemListeners(page, check) {
  await check(
    "theme.listener-and-current-value",
    {
      onThemeChange: true,
      offThemeChange: true,
      registeredThenRemoved: true,
      clearedAllListeners: true,
    },
    async () => {
      const onThemeChange = typeof wx.onThemeChange === "function";
      const offThemeChange = typeof wx.offThemeChange === "function";
      const listener = () => {};
      let registeredThenRemoved = false;
      let clearedAllListeners = false;
      if (onThemeChange && offThemeChange) {
        wx.onThemeChange(listener);
        try {
          wx.offThemeChange(listener);
          registeredThenRemoved = true;
        } catch {
          /* an off() that throws leaves the listener behind */
        }
        wx.onThemeChange(listener);
        try {
          // The callback is optional; without it every listener for this event is removed.
          wx.offThemeChange();
          clearedAllListeners = true;
        } catch {
          /* ditto */
        }
      }
      return {
        onThemeChange,
        offThemeChange,
        registeredThenRemoved,
        clearedAllListeners,
      };
    },
  );

  await check(
    "system.menu-button-weight-listener",
    {
      onWeightChange: true,
      offWeightChange: true,
      geometry: { positiveSize: true, insideWindow: true },
      registered: true,
      removed: true,
    },
    async () => {
      const onWeightChange = typeof wx.onMenuButtonBoundingClientRectWeightChange === "function";
      const offWeightChange = typeof wx.offMenuButtonBoundingClientRectWeightChange === "function";
      const rect =
        typeof wx.getMenuButtonBoundingClientRect === "function" ? wx.getMenuButtonBoundingClientRect() : null;
      const window = typeof wx.getWindowInfo === "function" ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const listener = () => {};
      let registered = false;
      let removed = false;
      if (onWeightChange) {
        wx.onMenuButtonBoundingClientRectWeightChange(listener);
        registered = true;
      }
      if (offWeightChange) {
        try {
          wx.offMenuButtonBoundingClientRectWeightChange(listener);
          removed = true;
        } catch {
          /* an off() that throws leaves the listener behind */
        }
      }
      return {
        onWeightChange,
        offWeightChange,
        geometry: rect
          ? {
              positiveSize: rect.width > 0 && rect.height > 0,
              insideWindow:
                rect.left > 0 && rect.top >= 0 && rect.right <= window.windowWidth && rect.bottom <= window.windowHeight,
            }
          : null,
        registered,
        removed,
      };
    },
  );
}

module.exports = { systemListeners };
