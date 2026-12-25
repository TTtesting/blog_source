const { request } = require('../../utils/api');

const STATUS = {
  pending_pay: '待支付',
  making: '制作中',
  shipped: '已发货',
  completed: '已完成',
  cancelled: '已取消',
};

Page({
  data: {
    status: '',
    tabs: [
      { id: '', name: '全部' },
      { id: 'pending_pay', name: '待支付' },
      { id: 'making', name: '制作中' },
      { id: 'shipped', name: '已发货' },
      { id: 'completed', name: '已完成' },
    ],
    orders: [],
  },
  onShow() {
    this.load();
  },
  switchTab(e) {
    this.setData({ status: e.currentTarget.dataset.id }, () => this.load());
  },
  async load() {
    try {
      const query = this.data.status ? `?status=${this.data.status}` : '';
      const data = await request(`/api/orders${query}`);
      this.setData({
        orders: data.orders.map((item) => ({ ...item, statusText: STATUS[item.status] || item.status })),
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },
  openDetail(e) {
    wx.navigateTo({ url: `/pages/order-detail/order-detail?id=${e.currentTarget.dataset.id}` });
  },
});
