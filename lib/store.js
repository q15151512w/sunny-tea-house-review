// 店铺资料：AI 写「店里的事实」时唯一允许的信息来源。
// 作业原文只给了这些，任何价格 / 分量 / 排队 / 停车 / 营业时间都不在其中。

export const STORE = {
  name: 'Sunny Tea House',
  nameZh: '阳光茶屋',
  address: '123 Example Street, San Jose, CA 95112',
  cityZh: '圣何塞',
  drinks: [
    { id: 'brown_sugar', zh: '黑糖珍珠鲜奶', en: 'Brown Sugar Boba Milk', factsZh: '现煮黑糖珍珠，Q 弹' },
    { id: 'jasmine_latte', zh: '茉莉绿茶拿铁', en: 'Jasmine Green Tea Latte', factsZh: '茶味清香，不会太甜' },
    { id: 'mango_smoothie', zh: '芒果冰沙', en: 'Mango Smoothie', factsZh: '用新鲜芒果，口感细' },
  ],
  strengths: ['店面干净明亮', '出餐快', '可以自选甜度和冰量', '店员会推荐口味'],
  tags: [
    { id: 'tasty', zh: '好喝', en: 'Tasty' },
    { id: 'not_too_sweet', zh: '不太甜', en: 'Not too sweet' },
    { id: 'fast_serving', zh: '出餐快', en: 'Quick service' },
    { id: 'clean', zh: '环境干净', en: 'Clean space' },
    { id: 'photo_worthy', zh: '适合拍照', en: 'Photo-worthy' },
    { id: 'will_return', zh: '会再来', en: 'Will come back' },
  ],
};

export function findDrink(id) {
  return STORE.drinks.find((d) => d.id === id) || null;
}

export function findTag(id) {
  return STORE.tags.find((t) => t.id === id) || null;
}
