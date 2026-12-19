// 鎮飯屋・两菜11元パック: 日本語tooltip
ItemEvents.tooltip(event => {
  const tips = {
    'kubejs:longjiang_zhujiao_fan': '隆江猪脚饭（豚足の卤煮ごはん・咸菜と卤蛋付き）',
    'kubejs:shaoya_fan': '烧鸭饭（焼きアヒルごはん ※材料は鶏で代替）',
    'kubejs:yanju_ji_fan': '盐焗鸡饭（塩焗き鶏ごはん）',
    'kubejs:shousi_ji_fan': '手撕鸡饭（手撕き鶏ごはん）',
    'kubejs:niunan_fan': '牛腩饭（牛バラ煮込みごはん）',
    'kubejs:li_tang': '例汤（本日のスープ）',
    'kubejs:liangcai_11yuan_taocan': '两菜11元套餐（おかず2品+ごはん+例汤、11元。饭任装！）'
  }
  Object.keys(tips).forEach(id => {
    event.add(id, Text.gray(tips[id]))
  })
})
