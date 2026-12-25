const { request } = require('../../utils/api');

const STATUS_TEXT = {
  pending: '已进入画室队列',
  running: '正在渲染油画质感',
  succeeded: '绘制完成',
  failed: '生成失败',
};

Page({
  data: { eta: 15, statusText: '准备画布' },
  onLoad(query) {
    this.generationId = query.id;
    this.setData({ eta: Number(query.eta || 15) });
    this.poll();
  },
  onUnload() {
    clearTimeout(this.timer);
  },
  async poll() {
    try {
      const data = await request(`/api/generations/${this.generationId}`);
      this.setData({ statusText: STATUS_TEXT[data.status] || data.status });
      if (data.status === 'succeeded') {
        wx.redirectTo({ url: `/pages/preview/preview?id=${this.generationId}` });
        return;
      }
      if (data.status === 'failed') {
        wx.showModal({
          title: '生成失败',
          content: data.error || '请稍后重试',
          showCancel: false,
          success: () => wx.navigateBack(),
        });
        return;
      }
      this.timer = setTimeout(() => this.poll(), 1200);
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
      this.timer = setTimeout(() => this.poll(), 2000);
    }
  },
});
