const { request } = require('../../utils/api');

function calcPrice(sizes, sizeId, frameId) {
  const size = sizes.find((item) => item.id === sizeId);
  if (!size) return '0.00';
  return frameId === 'none' ? size.canvasPriceYuan : size.framedPriceYuan;
}

Page({
  data: {
    generationId: '',
    previewUrl: '',
    sizes: [],
    frames: [],
    sizeId: '30x40',
    frameId: 'black',
    priceYuan: '0.00',
    address: {},
    remark: '',
    paying: false,
    payMode: 'mock',
  },
  async onLoad(query) {
    this.setData({ generationId: query.id });
    try {
      const [catalog, generation] = await Promise.all([
        request('/api/catalog'),
        request(`/api/generations/${query.id}`),
      ]);
      this.setData({
        sizes: catalog.sizes,
        frames: catalog.frames,
        previewUrl: generation.resultUrl,
        payMode: catalog.payMode,
        priceYuan: calcPrice(catalog.sizes, '30x40', 'black'),
      });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },
  selectSize(e) {
    const sizeId = e.currentTarget.dataset.id;
    this.setData({ sizeId, priceYuan: calcPrice(this.data.sizes, sizeId, this.data.frameId) });
  },
  selectFrame(e) {
    const frameId = e.currentTarget.dataset.id;
    this.setData({ frameId, priceYuan: calcPrice(this.data.sizes, this.data.sizeId, frameId) });
  },
  chooseAddress() {
    wx.chooseAddress({
      success: (res) => {
        this.setData({
          address: {
            name: res.userName,
            phone: res.telNumber,
            region: `${res.provinceName}${res.cityName}${res.countyName}`,
            detail: res.detailInfo,
          },
        });
      },
      fail: () => {
        wx.navigateTo({ url: '/pages/address/address?from=checkout' });
      },
    });
  },
  onShow() {
    const picked = wx.getStorageSync('checkoutAddress');
    if (picked) {
      this.setData({ address: picked });
      wx.removeStorageSync('checkoutAddress');
    }
  },
  onRemark(e) {
    this.setData({ remark: e.detail.value });
  },
  async pay() {
    if (!this.data.address.name) {
      wx.showToast({ title: '请选择收货地址', icon: 'none' });
      return;
    }
    this.setData({ paying: true });
    try {
      const created = await request('/api/orders', {
        method: 'POST',
        data: {
          generationId: this.data.generationId,
          sizeId: this.data.sizeId,
          frameId: this.data.frameId,
          remark: this.data.remark,
          address: this.data.address,
        },
      });
      const payRes = await request(`/api/orders/${created.order.id}/pay`, { method: 'POST' });
      if (payRes.pay.mock) {
        const confirm = await new Promise((resolve) => {
          wx.showModal({
            title: '演示支付',
            content: payRes.pay.message,
            success: (res) => resolve(res.confirm),
          });
        });
        if (!confirm) {
          wx.redirectTo({ url: `/pages/order-detail/order-detail?id=${created.order.id}` });
          return;
        }
        await request(`/api/orders/${created.order.id}/mock-pay`, { method: 'POST' });
      } else {
        await new Promise((resolve, reject) => {
          wx.requestPayment({
            ...payRes.pay,
            success: resolve,
            fail: reject,
          });
        });
      }
      wx.redirectTo({ url: `/pages/order-detail/order-detail?id=${created.order.id}` });
    } catch (error) {
      wx.showToast({ title: error.message || '支付未完成，可在订单中重新支付', icon: 'none' });
    } finally {
      this.setData({ paying: false });
    }
  },
});
