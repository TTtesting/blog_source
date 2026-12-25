const { request } = require('../../utils/api');

Page({
  data: { results: [], remaining: 0, generationId: '' },
  async onLoad(query) {
    this.generationId = query.id;
    try {
      const data = await request(`/api/generations/${query.id}`);
      this.setData({
        generationId: query.id,
        remaining: data.remainingGenerations,
        results: data.resultUrl ? [{ url: data.resultUrl }] : [],
        styleId: data.styleId,
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },
  previewImage() {
    const urls = this.data.results.map((item) => item.url);
    wx.previewImage({ urls, current: urls[0] });
  },
  regenerate() {
    wx.navigateBack({ delta: 2 });
  },
  saveAlbum() {
    const url = this.data.results[0] && this.data.results[0].url;
    if (!url) return;
    wx.downloadFile({
      url,
      success: (res) => {
        wx.saveImageToPhotosAlbum({
          filePath: res.tempFilePath,
          success: () => wx.showToast({ title: '已保存' }),
          fail: () => wx.showToast({ title: '保存失败，请授权相册', icon: 'none' }),
        });
      },
    });
  },
  goCheckout() {
    wx.navigateTo({ url: `/pages/checkout/checkout?id=${this.generationId}` });
  },
});
