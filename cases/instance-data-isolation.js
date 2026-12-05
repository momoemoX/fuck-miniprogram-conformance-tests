const { update, waitUntil } = require("./support");
const { isolatedNavigation } = require("./route-harness");

const INSTANCE_DATA_ROUTE = "pages/instance/index";

// Page data defaults are deep-cloned per page instance: navigating to the same route
// twice must produce two independent `nested` objects, so a setData on one instance is
// never visible on the other. pages/instance/index.js seeds nested.value with "seed".
async function instanceDataIsolation(check) {
  // PLACEHOLDER expected ["mutated", "seed", "mutated", "second"]: pending 3.7.12 recording.
  await isolatedNavigation(
    check,
    "page.instance-data-isolation",
    ["mutated", "seed", "mutated", "second"],
    async (harness) => {
      const depth = getCurrentPages().length;
      await harness.navigate("navigateTo", { url: "/" + INSTANCE_DATA_ROUTE }, INSTANCE_DATA_ROUTE);
      if (!(await waitUntil(() => getCurrentPages().length === depth + 1, { timeout: 5000 }))) {
        throw new Error("First /" + INSTANCE_DATA_ROUTE + " did not reach the page stack");
      }
      await harness.navigate("navigateTo", { url: "/" + INSTANCE_DATA_ROUTE }, INSTANCE_DATA_ROUTE);
      if (!(await waitUntil(() => getCurrentPages().length === depth + 2, { timeout: 5000 }))) {
        throw new Error("Second /" + INSTANCE_DATA_ROUTE + " did not reach the page stack");
      }
      const stack = getCurrentPages();
      const first = stack[stack.length - 2];
      const second = stack[stack.length - 1];
      if (!first || first.route !== INSTANCE_DATA_ROUTE || !second || second.route !== INSTANCE_DATA_ROUTE) {
        throw new Error("Expected two " + INSTANCE_DATA_ROUTE + " instances on top of the stack");
      }
      await update(first, { "nested.value": "mutated" });
      const firstAfterFirstMutation = first.data.nested.value;
      const secondInitial = second.data.nested.value;
      await update(second, { "nested.value": "second" });
      return [
        firstAfterFirstMutation,
        secondInitial,
        first.data.nested.value,
        second.data.nested.value,
      ];
    },
  );
}

module.exports = { instanceDataIsolation };
