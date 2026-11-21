// Input constants for the wx.createAnimation contract cases. Cases consume
// these so mutations have a repo-side surface.
module.exports = {
  // animation.transform-chain — the documented transform methods used together;
  // transform order within one step is implementation-defined and read off 3.7.12.
  transformPlan: { translateX: 10, translateY: 20, rotate: 30, scaleX: 1.5, scaleY: 0.5 },

  // animation.opacity-color — documented set methods (opacity, backgroundColor) with
  // the exported step applied via the page's animation attribute.
  stylePlan: { opacity: 0.3, backgroundColor: "#ff0000" },

  // animation.step-options — documented step() options: duration, timingFunction
  // (linear|ease|ease-in|ease-in-out|ease-out), delay. The end state must be reached
  // regardless of the timing function; the recorded option echo is measured.
  stepOptions: { duration: 40, timingFunction: "ease-in", delay: 0 },
  stepPlanX: 18,
};
