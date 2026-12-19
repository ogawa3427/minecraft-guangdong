// 鎮飯屋・两菜11元パック: カスタムアイテム登録（startup）
// アイテムIDは kubejs:<id>、テクスチャは assets/kubejs/textures/item/<id>.png
StartupEvents.registry('item', event => {
  const menu = [
    // id, 表示名, hunger, saturation, バフ(effect, 秒, レベル, 確率)
    ['longjiang_zhujiao_fan', '隆江猪脚饭', 12, 1.2, null],
    ['shaoya_fan', '烧鸭饭', 11, 1.1, null],
    ['yanju_ji_fan', '盐焗鸡饭', 11, 1.1, null],
    ['shousi_ji_fan', '手撕鸡饭', 10, 1.0, null],
    ['niunan_fan', '牛腩饭', 12, 1.2, null],
    ['li_tang', '例汤', 4, 0.6, null],
    // 两菜11元套餐: 主菜2品+米饭+例汤。満腹度大回復+軽いバフ
    ['liangcai_11yuan_taocan', '两菜11元套餐', 16, 1.6, ['minecraft:speed', 120, 0, 1.0]]
  ]

  menu.forEach(([id, name, hunger, saturation, buff]) => {
    let builder = event.create(id)
      .displayName(name)
      .maxStackSize(16)
      .food(food => {
        food.hunger(hunger).saturation(saturation)
        if (buff) food.effect(buff[0], buff[1] * 20, buff[2], buff[3])
      })
  })
})
