Component({
  properties: {
    list: { type: Array, value: [] },
    canDelete: { type: Boolean, value: false }
  },
  methods: {
    onDel: function (e) {
      this.triggerEvent('del', { id: e.currentTarget.dataset.id });
    }
  }
});
