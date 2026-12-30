Component({
  properties: {
    title: { type: String, value: '这里还没有内容' },
    sub: { type: String, value: '' },
    actionText: { type: String, value: '' }
  },
  methods: {
    onAction() {
      this.triggerEvent('action');
    }
  }
});
