const { API_BASE } = require('./config');

function getToken() {
  return wx.getStorageSync('token') || '';
}

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${API_BASE}${path}`,
      method: options.method || 'GET',
      data: options.data,
      header: {
        'Content-Type': 'application/json',
        Authorization: getToken() ? `Bearer ${getToken()}` : '',
        ...(options.header || {}),
      },
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
        } else {
          reject(new Error((res.data && res.data.error) || '请求失败'));
        }
      },
      fail(err) {
        reject(new Error(err.errMsg || '网络错误'));
      },
    });
  });
}

function uploadPhotos(filePaths) {
  return new Promise((resolve, reject) => {
    const uploadOne = (index, collected) => {
      if (index >= filePaths.length) {
        resolve({ uploads: collected });
        return;
      }
      wx.uploadFile({
        url: `${API_BASE}/api/upload`,
        filePath: filePaths[index],
        name: 'photos',
        header: { Authorization: getToken() ? `Bearer ${getToken()}` : '' },
        success(res) {
          try {
            const data = JSON.parse(res.data);
            if (res.statusCode >= 200 && res.statusCode < 300) {
              uploadOne(index + 1, collected.concat(data.uploads || []));
            } else {
              reject(new Error(data.error || '上传失败'));
            }
          } catch (error) {
            reject(error);
          }
        },
        fail(err) {
          reject(new Error(err.errMsg || '上传失败'));
        },
      });
    };
    uploadOne(0, []);
  });
}

function ensureLogin() {
  const token = getToken();
  if (token) return Promise.resolve(token);
  return new Promise((resolve, reject) => {
    wx.login({
      success: async (loginRes) => {
        try {
          const data = await request('/api/auth/wechat', {
            method: 'POST',
            data: { code: loginRes.code || `dev_${Date.now()}` },
          });
          wx.setStorageSync('token', data.token);
          wx.setStorageSync('user', data.user);
          resolve(data.token);
        } catch (error) {
          reject(error);
        }
      },
      fail: reject,
    });
  });
}

module.exports = {
  API_BASE,
  request,
  uploadPhotos,
  ensureLogin,
};
