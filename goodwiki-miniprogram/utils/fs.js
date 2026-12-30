/**
 * 本地媒体文件：把用户选的图片 / 视频从临时路径搬到 USER_DATA_PATH，
 * 否则退出页面后就失效了。不依赖任何服务器。
 */

const FS = wx.getFileSystemManager ? wx.getFileSystemManager() : null;
const ROOT = (wx.env && wx.env.USER_DATA_PATH) || '';

function extOf(p) {
  const m = /\.([a-zA-Z0-9]{2,5})(\?.*)?$/.exec(String(p || ''));
  return m ? m[1].toLowerCase() : 'bin';
}

function isLocal(p) {
  const s = String(p || '');
  const usr = 'http' + '://usr';
  return s.indexOf('wxfile://') === 0 || s.indexOf(usr) === 0 || (ROOT && s.indexOf(ROOT) === 0);
}

/** 把临时文件永久保存，失败时返回空串（上层退回临时路径，当次仍可看） */
function save(tempFilePath, kind) {
  return new Promise(function (resolve) {
    if (!FS || !tempFilePath) return resolve('');
    const name = 'jw_' + (kind || 'm') + '_' + Date.now() +
      '_' + Math.floor(Math.random() * 9000 + 1000) + '.' + extOf(tempFilePath);
    const dest = ROOT + '/' + name;
    try {
      FS.saveFile({
        tempFilePath: tempFilePath,
        filePath: dest,
        success: function () { resolve(dest); },
        fail: function () { resolve(''); }
      });
    } catch (e) {
      resolve('');
    }
  });
}

function exists(p) {
  if (!p) return false;
  if (!isLocal(p)) return true;          // 包内路径一律视为存在
  if (!FS) return true;
  try {
    FS.accessSync(p);
    return true;
  } catch (e) {
    return false;
  }
}

function remove(p) {
  if (!p || !isLocal(p) || !FS) return;
  try { FS.unlink({ filePath: p, fail: function () {} }); } catch (e) {}
}

function removeMany(list) {
  (list || []).forEach(remove);
}

function sizeOf(p) {
  if (!p || !FS) return 0;
  try { return (FS.statSync(p) || {}).size || 0; } catch (e) { return 0; }
}

/** 把一条 media 里的地址全部清掉 */
function dropMedia(m) {
  if (!m) return;
  remove(m.src);
  if (m.poster && m.poster !== m.src) remove(m.poster);
}

module.exports = { save: save, exists: exists, remove: remove, removeMany: removeMany, sizeOf: sizeOf, dropMedia: dropMedia, isLocal: isLocal };
