const { request } = require('../../utils/api');

Page({
  data: {
    addresses: [],
    form: { name: '', phone: '', region: '', detail: '' },
    fromCheckout: false,
  },
  onLoad(query) {
    this.setData({ fromCheckout: query.from === 'checkout' });
  },
  onShow() {
    this.load();
  },
  async load() {
    try {
      const data = await request('/api/addresses');
      this.setData({ addresses: data.addresses });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },
  onInput(e) {
    this.setData({ [`form.${e.currentTarget.dataset.key}`]: e.detail.value });
  },
  pick(e) {
    if (!this.data.fromCheckout) return;
    const item = e.currentTarget.dataset.item;
    wx.setStorageSync('checkoutAddress', {
      name: item.name,
      phone: item.phone,
      region: item.region,
      detail: item.detail,
    });
    wx.navigateBack();
  },
  async save() {
    try {
      await request('/api/addresses', { method: 'POST', data: this.data.form });
      if (this.data.fromCheckout) {
        wx.setStorageSync('checkoutAddress', this.data.form);
        wx.navigateBack();
        return;
      }
      this.setData({ form: { name: '', phone: '', region: '', detail: '' } });
      this.load();
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },
  fromWechat() {
    wx.chooseAddress({
      success: (res) => {
        const form = {
          name: res.userName,
          phone: res.telNumber,
          region: `${res.provinceName}${res.cityName}${res.countyName}`,
          detail: res.detailInfo,
        };
        this.setData({ form });
      },
    });
  },
});
