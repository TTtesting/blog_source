const { ensureLogin } = require('./utils/api');

App({
  globalData: {
    user: null,
  },
  onLaunch() {
    ensureLogin()
      .then(() => {
        this.globalData.user = wx.getStorageSync('user') || null;
      })
      .catch((error) => {
        console.warn('login failed', error);
      });
  },
});
