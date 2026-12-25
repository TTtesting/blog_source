Page({
  data: { user: {} },
  onShow() {
    this.setData({ user: wx.getStorageSync('user') || {} });
  },
  goOrders() {
    wx.navigateTo({ url: '/pages/orders/orders' });
  },
  goAddress() {
    wx.navigateTo({ url: '/pages/address/address' });
  },
  contact() {
    wx.setClipboardData({ data: 'pet-oil-care' });
  },
  goAgreement() {
    wx.navigateTo({ url: '/pages/agreement/agreement' });
  },
  goPrivacy() {
    wx.navigateTo({ url: '/pages/privacy/privacy' });
  },
});
