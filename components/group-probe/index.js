Component({
  data: { value: 0 },
  methods: {
    onSeen(value) {
      (this.seen = this.seen || []).push(value);
    },
    takeSeen() {
      const seen = this.seen || [];
      this.seen = [];
      return seen;
    },
    separate(first, second) {
      this.setData({ value: first });
      this.setData({ value: second });
    },
    grouped(first, second) {
      this.groupSetData(() => {
        this.setData({ value: first });
        this.setData({ value: second });
      });
    },
    separateSlow(first, second, spinMs) {
      this.setData({ value: first });
      const end = Date.now() + (spinMs || 500);
      while (Date.now() < end) {}
      this.setData({ value: second });
    },
    groupedSlow(first, second, spinMs) {
      this.groupSetData(() => {
        this.setData({ value: first });
        const end = Date.now() + (spinMs || 500);
        while (Date.now() < end) {}
        this.setData({ value: second });
      });
    },
  },
});
