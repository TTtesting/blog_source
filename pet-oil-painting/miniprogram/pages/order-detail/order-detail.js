const { request } = require('../../utils/api');

const STATUS = {
  pending_pay: '待支付',
  making: '制作中',
  shipped: '已发货',
  completed: '已完成',
  cancelled: '已取消',
};

Page({
  data: { order: null },
  onLoad(query) {
    this.orderId = query.id;
  },
  onShow() {
    this.load();
  },
  async load() {
    try {
      const data = await request(`/api/orders/${this.orderId}`);
      this.setData({ order: { ...data.order, statusText: STATUS[data.order.status] } });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },
  async repay() {
    try {
      const payRes = await request(`/api/orders/${this.orderId}/pay`, { method: 'POST' });
      if (payRes.pay.mock) {
        await request(`/api/orders/${this.orderId}/mock-pay`, { method: 'POST' });
      } else {
        await new Promise((resolve, reject) => wx.requestPayment({ ...payRes.pay, success: resolve, fail: reject }));
      }
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message || '支付失败', icon: 'none' });
    }
  },
  async cancel() {
    try {
      await request(`/api/orders/${this.orderId}/cancel`, { method: 'POST' });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },
});
