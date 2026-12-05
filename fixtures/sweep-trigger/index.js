// Fires component-defined event names on demand so cases/event-binding-sweep.js can observe
// how the framework delivers them to the page bindings `bindclick`, `bindclose` and
// `bindtouchcancel`. The names are arbitrary (a component owns its event names); the
// delivery contract is the documented triggerEvent/bind pair.
Component({
  methods: {
    fire(name, detail, options) {
      this.triggerEvent(name, detail, options);
    },
  },
});
