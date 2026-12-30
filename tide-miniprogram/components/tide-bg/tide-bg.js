var store = require('../../common/store.js');

Component({
  data: { calm: false },
  lifetimes: {
    attached: function () { this.refresh(); }
  },
  pageLifetimes: {
    show: function () { this.refresh(); }
  },
  methods: {
    refresh: function () {
      var calm = false;
      try { calm = !!store.get().settings.calm; } catch (e) { calm = false; }
      if (calm !== this.data.calm) this.setData({ calm: calm });
    }
  }
});
