/**
 * 全局背景音乐（跨页面单例）
 * 页面切 tab 音乐不中断，App 切后台自动暂停、回前台恢复。
 */
const WEDDING = require('../config');

let ctx = null;
let state = 'idle'; // idle | playing | paused | error
let wantPlay = false;
const subs = [];

function emit() {
  subs.forEach((fn) => {
    try {
      fn(state);
    } catch (e) {}
  });
}

function ensure() {
  if (ctx) return ctx;
  ctx = wx.createInnerAudioContext();
  ctx.src = WEDDING.bgm;
  ctx.loop = true;
  ctx.volume = 0.55;
  ctx.onPlay(() => {
    state = 'playing';
    emit();
  });
  ctx.onPause(() => {
    state = 'paused';
    emit();
  });
  ctx.onStop(() => {
    state = 'paused';
    emit();
  });
  ctx.onError((err) => {
    console.warn('[audio] error', err);
    state = 'error';
    emit();
  });
  return ctx;
}

function play() {
  ensure();
  wantPlay = true;
  try {
    ctx.play();
  } catch (e) {}
}

function pause(opts) {
  const o = opts || {};
  if (!o.silent) wantPlay = false;
  if (!ctx) return;
  try {
    ctx.pause();
  } catch (e) {}
}

function toggle() {
  if (state === 'playing') {
    pause();
    return false;
  }
  play();
  return true;
}

function isPlaying() {
  return state === 'playing';
}

function wasPlaying() {
  return wantPlay;
}

function subscribe(fn) {
  subs.push(fn);
  return function () {
    const i = subs.indexOf(fn);
    if (i > -1) subs.splice(i, 1);
  };
}

module.exports = {
  play,
  pause,
  toggle,
  isPlaying,
  wasPlaying,
  subscribe
};
