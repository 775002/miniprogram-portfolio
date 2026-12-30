/* ECharts 图表封装：深色科技视觉 + 高对比投影模式 */
const echarts = window.echarts;

const isPresentation = () => typeof document !== 'undefined' && document.body.classList.contains('presentation');
const isContrast = () => typeof document !== 'undefined' && document.body.classList.contains('contrast');
const fs = (normal, large) => (isPresentation() ? large : normal);

/**
 * 主题色板：默认深绿科技风；高对比模式使用高亮度纯色 + 白色网格，适合教室后排观看与录屏。
 */
function theme() {
  if (isContrast()) {
    return {
      text: '#eef4f0',
      dim: '#c6d2cb',
      grid: 'rgba(255, 255, 255, 0.22)',
      axis: 'rgba(255, 255, 255, 0.32)',
      tooltip: {
        backgroundColor: '#000000',
        borderColor: 'rgba(255, 255, 255, 0.5)',
        borderWidth: 1,
        padding: [8, 11],
        textStyle: { color: '#ffffff', fontSize: 12, fontFamily: 'Inter, PingFang SC, Microsoft YaHei, sans-serif' },
        extraCssText: 'border-radius:8px;box-shadow:0 14px 34px rgba(0,0,0,.9);'
      },
      temp: '#b8ffd0',
      tempAreaTop: 'rgba(184, 255, 208, 0.24)',
      tempAreaBottom: 'rgba(184, 255, 208, 0.02)',
      tempWidth: 3,
      humidity: '#c8ecff',
      humidityWidth: 2.4,
      soil: '#e6dcff',
      soilWidth: 2.2,
      forecast: '#ffe08a',
      forecastWidth: 2.2,
      light: '#ffe08a',
      lightTop: 'rgba(255, 224, 138, 0.98)',
      lightBottom: 'rgba(255, 224, 138, 0.22)',
      marker: 'rgba(255, 224, 138, 0.95)',
      markerLine: 'rgba(255, 224, 138, 0.7)',
      gaugeTrack: [
        [0.3, 'rgba(255, 123, 134, 0.75)'],
        [0.4, 'rgba(255, 216, 77, 0.75)'],
        [0.8, 'rgba(184, 255, 208, 0.7)'],
        [1, 'rgba(143, 220, 255, 0.7)']
      ],
      gaugeText: '#ffffff'
    };
  }
  return {
    text: '#5f7a6b',
    dim: '#6b8577',
    grid: 'rgba(22, 101, 52, 0.09)',
    axis: 'rgba(22, 101, 52, 0.22)',
    tooltip: {
      backgroundColor: 'rgba(255, 255, 255, 0.98)',
      borderColor: 'rgba(22, 163, 74, 0.28)',
      borderWidth: 1,
      padding: [8, 11],
      textStyle: { color: '#16352a', fontSize: 11, fontFamily: 'Inter, PingFang SC, Microsoft YaHei, sans-serif' },
      extraCssText: 'border-radius:10px;box-shadow:0 12px 30px rgba(21,78,51,.16);'
    },
    temp: '#16a34a',
    tempAreaTop: 'rgba(22, 163, 74, 0.2)',
    tempAreaBottom: 'rgba(22, 163, 74, 0.01)',
    tempWidth: 2,
    humidity: '#0284c7',
    humidityWidth: 1.8,
    soil: '#7c3aed',
    soilWidth: 1.4,
    forecast: '#d97706',
    forecastWidth: 1.6,
    light: '#f59e0b',
    lightTop: 'rgba(245, 158, 11, 0.95)',
    lightBottom: 'rgba(245, 158, 11, 0.18)',
    marker: 'rgba(180, 83, 9, 0.85)',
    markerLine: 'rgba(217, 119, 6, 0.45)',
    gaugeTrack: [
      [0.3, 'rgba(220, 38, 38, 0.5)'],
      [0.4, 'rgba(217, 119, 6, 0.5)'],
      [0.8, 'rgba(22, 163, 74, 0.45)'],
      [1, 'rgba(2, 132, 199, 0.45)']
    ],
    gaugeText: '#16352a'
  };
}

export function createTrendChart(el) {
  const t = theme();
  const chart = echarts.init(el, null, { renderer: 'canvas' });
  chart.setOption({
    animationDuration: 350,
    animationDurationUpdate: 320,
    grid: { left: 42, right: 44, top: 20, bottom: 26 },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: t.axis, width: 1 } }
    },
    xAxis: {
      type: 'time',
      boundaryGap: false,
      axisLine: { lineStyle: { color: t.axis } },
      axisTick: { show: false },
      axisLabel: {
        color: t.dim,
        fontSize: fs(10, 13),
        hideOverlap: true,
        margin: 10,
        formatter: (value) => {
          const date = new Date(value);
          return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
        }
      },
      splitLine: { show: false }
    },
    yAxis: [
      {
        type: 'value',
        name: '°C',
        min: 10,
        max: 45,
        interval: 7,
        nameTextStyle: { color: t.dim, fontSize: fs(10, 13), padding: [0, 0, 0, -24] },
        axisLabel: { color: t.dim, fontSize: fs(10, 13) },
        splitLine: { lineStyle: { color: t.grid } }
      },
      {
        type: 'value',
        name: '%',
        min: 0,
        max: 100,
        interval: 25,
        nameTextStyle: { color: t.dim, fontSize: fs(10, 13), padding: [0, -20, 0, 0] },
        axisLabel: { color: t.dim, fontSize: fs(10, 13) },
        splitLine: { show: false }
      }
    ],
    series: [
      {
        name: '温度',
        type: 'line',
        smooth: 0.35,
        symbol: 'none',
        data: [],
        lineStyle: { width: t.tempWidth, color: t.temp, shadowColor: isContrast() ? 'rgba(62,224,143,0.45)' : 'rgba(22,163,74,0.28)', shadowBlur: isContrast() ? 0 : 10 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: t.tempAreaTop },
            { offset: 1, color: t.tempAreaBottom }
          ])
        },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { color: t.marker, fontSize: fs(9, 12), formatter: '{b}' },
          lineStyle: { color: t.markerLine, type: 'dashed', width: 1 },
          data: [{ name: '上限', yAxis: 35 }, { name: '下限', yAxis: 20 }]
        }
      },
      {
        name: '空气湿度',
        type: 'line',
        yAxisIndex: 1,
        smooth: 0.35,
        symbol: 'none',
        data: [],
        lineStyle: { width: t.humidityWidth, color: t.humidity }
      },
      {
        name: '土壤墒情',
        type: 'line',
        yAxisIndex: 1,
        smooth: 0.35,
        symbol: 'none',
        data: [],
        lineStyle: { width: t.soilWidth, color: t.soil, type: 'dashed', opacity: 0.9 }
      },
      {
        name: '温度预测',
        type: 'line',
        smooth: 0.3,
        symbol: 'none',
        data: [],
        lineStyle: { width: t.forecastWidth, color: t.forecast, type: 'dashed', opacity: 0.85 },
        itemStyle: { color: t.forecast }
      }
    ]
  });
  return chart;
}

export function updateTrendChart(chart, points, thresholds, forecast = []) {
  if (!chart) return;
  const t = theme();
  const toPair = (value) => points.map((p) => [new Date(p.t).getTime(), value(p)]);
  const historyTimes = points.map((p) => new Date(p.t).getTime());
  const forecastTimes = (forecast || []).map((p) => new Date(p.t).getTime());
  const axisMin = historyTimes.length ? historyTimes[0] : undefined;
  const axisMax = (forecastTimes.length ? forecastTimes : historyTimes).slice(-1)[0];
  chart.setOption({
    xAxis: { min: axisMin, max: axisMax },
    series: [
      {
        data: toPair((p) => p.temp),
        markLine: {
          silent: true,
          symbol: 'none',
          label: { color: t.marker, fontSize: fs(9, 12), formatter: '{b}' },
          lineStyle: { color: t.markerLine, type: 'dashed', width: 1 },
          data: [{ name: '上限', yAxis: thresholds.tempMax }, { name: '下限', yAxis: thresholds.tempMin }]
        }
      },
      { data: toPair((p) => p.humidity) },
      { data: toPair((p) => p.soilMoisture) },
      { data: (forecast || []).map((p) => [new Date(p.t).getTime(), p.temp]) }
    ]
  });
}

export function createGaugeChart(el) {
  const t = theme();
  const chart = echarts.init(el, null, { renderer: 'canvas' });
  chart.setOption({
    series: [
      {
        type: 'gauge',
        startAngle: 215,
        endAngle: -35,
        min: 0,
        max: 100,
        radius: '96%',
        center: ['50%', '56%'],
        progress: { show: true, width: 9, roundCap: true, itemStyle: { color: t.temp } },
        axisLine: {
          lineStyle: {
            width: 9,
            color: t.gaugeTrack
          }
        },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        title: { offsetCenter: [0, '46%'], color: t.dim, fontSize: fs(10, 13) },
        detail: {
          offsetCenter: [0, '6%'],
          valueAnimation: true,
          formatter: '{value}%',
          color: t.gaugeText,
          fontSize: fs(24, 30),
          fontWeight: 700,
          fontFamily: 'Inter, PingFang SC, sans-serif'
        },
        data: [{ value: 0, name: '土壤含水率' }]
      }
    ]
  });
  return chart;
}

export function updateGaugeChart(chart, value, threshold) {
  if (!chart) return;
  const safe = Math.max(0, Math.min(100, Number(value) || 0));
  const color = isContrast()
    ? (safe < threshold ? '#ff7b86' : safe < threshold + 10 ? '#ffd84d' : '#b8ffd0')
    : (safe < threshold ? '#dc2626' : safe < threshold + 10 ? '#d97706' : '#16a34a');
  chart.setOption({
    series: [{ data: [{ value: Number(safe.toFixed(1)), name: '土壤含水率' }], progress: { itemStyle: { color } } }]
  });
}

export function createLightChart(el) {
  const t = theme();
  const chart = echarts.init(el, null, { renderer: 'canvas' });
  chart.setOption({
    animationDuration: 350,
    grid: { left: 8, right: 8, top: 16, bottom: 18 },
    tooltip: { ...t.tooltip, trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: isContrast() ? 'rgba(255,255,255,0.06)' : 'rgba(22,163,74,0.08)' } } },
    xAxis: {
      type: 'category',
      data: [],
      axisLine: { lineStyle: { color: t.axis } },
      axisTick: { show: false },
      axisLabel: { show: false }
    },
    yAxis: { type: 'value', show: false, max: (value) => Math.max(8000, value.max * 1.25) },
    series: [
      {
        type: 'bar',
        data: [],
        barWidth: '52%',
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: t.lightTop },
            { offset: 1, color: t.lightBottom }
          ])
        },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { show: false },
          lineStyle: { color: isContrast() ? 'rgba(255, 123, 134, 0.8)' : 'rgba(220, 38, 38, 0.45)', type: 'dashed' },
          data: [{ yAxis: 800 }]
        }
      }
    ]
  });
  return chart;
}

export function updateLightChart(chart, points) {
  if (!chart) return;
  const t = theme();
  const last = points.slice(-14);
  chart.setOption({
    xAxis: {
      data: last.map((p) => {
        const date = new Date(p.t);
        return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
      })
    },
    series: [
      {
        data: last.map((p) => p.light),
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: t.lightTop },
            { offset: 1, color: t.lightBottom }
          ])
        }
      }
    ]
  });
}
