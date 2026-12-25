const { ensureLogin, request, uploadPhotos } = require('../../utils/api');

Page({
  data: {
    photos: [],
    styles: [],
    styleId: 'classical',
    remaining: 3,
    aiMode: '',
    submitting: false,
  },
  async onShow() {
    try {
      await ensureLogin();
      const [catalog, me] = await Promise.all([request('/api/catalog'), request('/api/me')]);
      this.setData({
        styles: catalog.styles,
        remaining: me.remainingGenerations,
        aiMode: catalog.aiMode,
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },
  choosePhotos() {
    wx.chooseMedia({
      count: 3 - this.data.photos.length,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const next = res.tempFiles.map((file) => ({ path: file.tempFilePath }));
        this.setData({ photos: this.data.photos.concat(next).slice(0, 3) });
      },
    });
  },
  removePhoto(e) {
    const photos = this.data.photos.slice();
    photos.splice(e.currentTarget.dataset.index, 1);
    this.setData({ photos });
  },
  selectStyle(e) {
    this.setData({ styleId: e.currentTarget.dataset.id });
  },
  async submit() {
    if (!this.data.photos.length) {
      wx.showToast({ title: '请先上传照片', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    try {
      await ensureLogin();
      const uploaded = await uploadPhotos(this.data.photos.map((item) => item.path));
      const generation = await request('/api/generations', {
        method: 'POST',
        data: { uploadId: uploaded.uploads[0].id, styleId: this.data.styleId },
      });
      wx.setStorageSync('currentGenerationId', generation.id);
      wx.navigateTo({
        url: `/pages/generating/generating?id=${generation.id}&eta=${generation.estimatedSeconds}`,
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    } finally {
      this.setData({ submitting: false });
    }
  },
});
