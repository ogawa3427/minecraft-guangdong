// 鎮飯屋・两菜11元パック: レシピ（飯工場の最終製品ライン）
// 材料は既存MODの実在IDを確認済み:
//   kaleidoscope_cookery:cooked_rice / cooked_pork_belly / braised_beef / tea_egg(卤蛋代替)
//   kaleidoscope_chinesefood:chinese_sauerkraut(咸菜) / salt
//   farmersdelight:cooked_chicken_cuts / roast_chicken
// 烧鸭はアヒル食材が無いため鶏（cooked_chicken_cuts）で代替。塩焗鸡は塩を材料に。
ServerEvents.recipes(event => {
  const shapeless = (output, inputs) => event.shapeless(output, inputs)

  // 隆江猪脚饭: 卤猪脚(豚バラ)+米饭+咸菜+卤蛋(茶叶蛋)
  shapeless('kubejs:longjiang_zhujiao_fan', [
    'kaleidoscope_cookery:cooked_pork_belly',
    'kaleidoscope_cookery:cooked_rice',
    'kaleidoscope_chinesefood:chinese_sauerkraut',
    'kaleidoscope_cookery:tea_egg'
  ])
  // 烧鸭饭: 焼き鶏で代替+米饭
  shapeless('kubejs:shaoya_fan', [
    'farmersdelight:cooked_chicken_cuts',
    'farmersdelight:cooked_chicken_cuts',
    'kaleidoscope_cookery:cooked_rice'
  ])
  // 盐焗鸡饭: 鶏+塩+米饭
  shapeless('kubejs:yanju_ji_fan', [
    'farmersdelight:cooked_chicken_cuts',
    'kaleidoscope_chinesefood:salt',
    'kaleidoscope_cookery:cooked_rice'
  ])
  // 手撕鸡饭: 丸鶏ロースト+米饭
  shapeless('kubejs:shousi_ji_fan', [
    'farmersdelight:roast_chicken',
    'kaleidoscope_cookery:cooked_rice'
  ])
  // 牛腩饭: 卤牛肉+米饭
  shapeless('kubejs:niunan_fan', [
    'kaleidoscope_cookery:braised_beef',
    'kaleidoscope_cookery:cooked_rice'
  ])
  // 例汤: 骨スープ+器代わりのボウル
  shapeless('kubejs:li_tang', [
    'kaleidoscope_cookery:pork_bone_soup',
    'minecraft:bowl'
  ])
  // 两菜11元套餐: 主菜2品(猪脚饭+烧鸭饭)+例汤。米饭は各飯に含む
  shapeless('kubejs:liangcai_11yuan_taocan', [
    'kubejs:longjiang_zhujiao_fan',
    'kubejs:shaoya_fan',
    'kubejs:li_tang'
  ])
})

// 村人取引（MoreJS）: 鉄インゴット1個=1元。農民(farmer)を飯屋の店主役に。
// 套餐11元、猪脚饭15元、その他単品12元、例汤3元。
MoreJSEvents.villagerTrades(event => {
  const sell = (level, price, item) => {
    event.addTrade('minecraft:farmer', level,
      [Item.of('minecraft:iron_ingot', price)], item)
      .maxUses(16)
      .villagerExperience(2)
  }
  sell(1, 3, 'kubejs:li_tang')
  sell(1, 11, 'kubejs:liangcai_11yuan_taocan')
  sell(2, 15, 'kubejs:longjiang_zhujiao_fan')
  sell(2, 12, 'kubejs:shaoya_fan')
  sell(2, 12, 'kubejs:yanju_ji_fan')
  sell(3, 12, 'kubejs:shousi_ji_fan')
  sell(3, 12, 'kubejs:niunan_fan')
})
