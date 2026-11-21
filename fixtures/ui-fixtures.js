// Input fixtures for the UI-feedback (toast/loading family) cases.
//
// The cases consume these argument objects so mutations have a repo-side surface to
// target: changing a fixture argument changes the behaviour under
// test exactly like changing a WXML fixture attribute, without touching case assertions.
module.exports = {
  // ui.toast-promise-contract — promise form (no callbacks), short duration so the toast
  // never lingers into later cases.
  promiseToast: { title: "suite-toast", icon: "none", duration: 300 },

  // ui.toast-loading-mutual-exclusion — showLoading first, then a toast replaces it
  // (documented: at most one of toast/loading is visible at a time), then paired hides.
  // noConflict stays unset: the documented default is that toast and loading APIs may be
  // used interchangeably ("相互混用").
  exclusionLoading: { title: "suite-loading", mask: false },
  exclusionToast: { title: "suite-exclusion", icon: "none", duration: 300 },

  // ui.toast-invalid-icon — "bogus" is not one of the documented icon values
  // (success/error/loading/none); the failure behaviour itself is not documented and is
  // taken from the 3.7.12 measurement recorded in the case.
  invalidIconToast: { title: "suite-icon", icon: "bogus", duration: 300 },

  // ui.toast-hide-when-idle — hide with nothing active. Runs after the exclusion case has
  // hidden everything, so no fixed delay is needed to reach the idle state.
  idleHideToast: {},
  idleHideLoading: {},

  // ui.navigation-invalid-params — documented parameter requirements:
  // setNavigationBarTitle requires title; setNavigationBarColor takes backgroundColor and frontColor
  // (both "HexColor"). Invalid values are outside the documented types; the failure
  // behaviour (errMsg) is not documented and comes from the 3.7.12 measurement.
  navInvalidTitle: {},
  navInvalidColor: { backgroundColor: "bogus-not-a-color", frontColor: "#ffffff" },
  navValidColor: { backgroundColor: "#1f2d3d", frontColor: "#ffffff" },

  // page.scroll-to-selector / page.scroll-to-offset-top — wx.pageScrollTo
  // selector form (documented since 2.7.3; offsetTop needs the selector and shifts the
  // rest position, 2.23.1+). #run is the suite page's button right below the 2000px
  // spacer, so scrolling to it lands near the bottom of the spacer.
  scrollToSelectorArgs: { selector: "#run", duration: 0 },
  scrollToOffsetArgs: { selector: "#run", offsetTop: 800, duration: 0 },
  scrollToAnimated: { scrollTop: 900, duration: 300 },
};
