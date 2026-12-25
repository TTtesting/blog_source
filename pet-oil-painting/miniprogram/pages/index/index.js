Page({
  data: {
    banners: [
      { id: 'b1', after: '/assets/cases/corgi-after.jpg', title: '古典油画 · 柯基' },
      { id: 'b2', after: '/assets/cases/british-after.jpg', title: '文艺复兴 · 英短' },
      { id: 'b3', after: '/assets/cases/golden-after.jpg', title: '简约肖像 · 金毛' },
    ],
    cases: [
      { id: 'corgi', name: '柯基', before: '/assets/cases/corgi-before.jpg', after: '/assets/cases/corgi-after.jpg' },
      { id: 'british', name: '英短', before: '/assets/cases/british-before.jpg', after: '/assets/cases/british-after.jpg' },
      { id: 'golden', name: '金毛', before: '/assets/cases/golden-before.jpg', after: '/assets/cases/golden-after.jpg' },
      { id: 'ragdoll', name: '布偶', before: '/assets/cases/ragdoll-before.jpg', after: '/assets/cases/ragdoll-after.jpg' },
    ],
  },
  goCreate() {
    wx.navigateTo({ url: '/pages/create/create' });
  },
});
