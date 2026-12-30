/**
 * common/fs.js · 本地文件
 * 用户选的照片 / 视频先落在临时路径，退出页面就可能被清理，
 * 所以这里统一转存到 USER_DATA_PATH，并负责判存与清理。
 */
var FS = (typeof wx !== 'undefined' && wx.getFileSystemManager) ? wx.getFileSystemManager() : null;
var ROOT = (wx.env && wx.env.USER_DATA_PATH) || '';

function extOf(p) {
  var m = /\.([a-zA-Z0-9]+)$/.exec(p || '');
  return m ? m[1].toLowerCase() : 'jpg';
}

function save(tempFilePath, kind) {
  if (!FS || !tempFilePath || !ROOT) return tempFilePath;
  var name = 'yb_' + (kind || 'img') + '_' + Date.now() + '_' + Math.floor(Math.random() * 900 + 100) + '.' + extOf(tempFilePath);
  var target = ROOT + '/' + name;
  try {
    FS.saveFileSync(tempFilePath, target);
  } catch (e) {
    // 高版本基础库用 copyFile 更稳
    try {
      FS.copyFileSync(tempFilePath, target);
    } catch (e2) {
      console.error('[fs] 保存失败', e2);
      return tempFilePath;
    }
  }
  return target;
}

/** 是否为沙箱内的本地文件（不是网络地址） */
function isLocal(p) {
  var s = p || '';
  var usr = 'http' + '://usr';
  return s.indexOf('wxfile://') === 0 || s.indexOf(usr) === 0 || (ROOT && s.indexOf(ROOT) === 0);
}

function exists(p) {
  if (!p) return false;
  if (!isLocal(p)) return true; // 包内 /images 路径 视为存在
  try {
    FS.accessSync(p);
    return true;
  } catch (e) {
    return false;
  }
}

function remove(p) {
  if (!p || !isLocal(p)) return;
  try {
    FS.unlinkSync(p);
  } catch (e) {
    // 文件已不存在时忽略
  }
}

function sizeOf(p) {
  try {
    var st = FS.statSync(p);
    return st.size || 0;
  } catch (e) {
    return 0;
  }
}

module.exports = {
  save: save,
  isLocal: isLocal,
  exists: exists,
  remove: remove,
  sizeOf: sizeOf,
  ROOT: ROOT
};
