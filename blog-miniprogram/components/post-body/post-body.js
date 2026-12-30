Component({
  properties: {
    blocks: { type: Array, value: [] },
    dropcap: { type: Boolean, value: false }
  },
  data: {
    nodes: []
  },
  observers: {
    'blocks, dropcap': function (blocks, dropcap) {
      var list = blocks || [];
      var nodes = [];
      var capped = false;
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (b.t === 'p' && dropcap && !capped && b.x && b.x.length > 12) {
          nodes.push({ t: 'p', cap: b.x.charAt(0), x: b.x.slice(1), index: i });
          capped = true;
          continue;
        }
        nodes.push({
          t: b.t,
          x: b.x,
          lang: b.lang,
          by: b.by,
          items: b.items,
          src: b.src,
          cap: b.cap,
          code: b.t === 'code' ? b.x : '',
          index: i
        });
      }
      this.setData({ nodes: nodes });
    }
  }
});
