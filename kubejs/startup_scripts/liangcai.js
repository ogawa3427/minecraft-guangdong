// 自选快餐「2菜11元」隔離テスト: ブロック/アイテム登録（startup）
// 菜トレイは固定ブロックではない。調理結果を載せたトレイエンティティ
// （不可視アーマースタンド＋item_display）として server_scripts が生成する。
// ここでは空トレイ・調理済み料理・トレイ見た目アイテムだけ登録する。
// 在庫制（2026-12-30 本人「無限になっちゃう」）。
//   器の束: 段階つきブロック stock=0〜4（クラフトの4枚と同じ）。既存設置物は満杯扱い
//   米飯保温桶・屋台・冷蔵庫: 本物の収納（9枠）。壊すと中身が落ちる
//   湯の大桶: soup=0〜8杯
// rightClick の空処理は、クライアント側でもクリックを成立させるため。これが無いと
// サーバーが取り消しても、続けて手に持った器を食べ始めてしまう。
const LC_IntegerProperty = Java.loadClass('net.minecraft.world.level.block.state.properties.IntegerProperty')
const LC_STOCK = LC_IntegerProperty.create('stock', 0, 4)
const LC_SOUP = LC_IntegerProperty.create('soup', 0, 8)
function lcVesselStack(builder) {
  return builder.property(LC_STOCK).defaultState(state => { state.set(LC_STOCK, 4) }).rightClick(e => {})
}
function lcStorage(builder, tag) {
  return builder.blockEntity(be => { be.inventory(9, 1, '#' + tag); be.rightClickOpensInventory() })
}
StartupEvents.registry('block', event => {
  lcVesselStack(event.create('plate_stack').soundType('stone').hardness(0.4).box(2.5, 0, 2.5, 13.5, 10.2, 13.5))
  // 器3種の束: 四角いメラミン皿 / 丸いメラミン皿 / 木桶（木桶飯用）
  lcVesselStack(event.create('plate_stack_square').soundType('stone').hardness(0.4).box(2.5, 0, 2.5, 13.5, 10.2, 13.5))
  lcVesselStack(event.create('plate_stack_round').soundType('stone').hardness(0.4).box(2.5, 0, 2.5, 13.5, 10.2, 13.5))
  lcVesselStack(event.create('wooden_bucket_stack').soundType('wood').hardness(0.6).box(2, 0, 2, 14, 12, 14))
  // 正面/長軸のあるプロップはcardinal型（HORIZONTAL_FACING）で置く人の向きに
  // 合わせる（2026-12-29 本人「他のプロップも向き直して」。保温售饭台と同じ方式、
  // モデル正面は既存の見た目=facing=northが基準。既存設置物はそのまま残る）
  lcStorage(event.create('rice_warmer', 'cardinal').soundType('metal').hardness(1.2).box(2, 0, 2, 14, 13, 14)
    .tagBlock('minecraft:mineable/pickaxe'), 'kubejs:stock_rice')
  // 保温カウンターは湯煎台: 下に湯を張り（水面 y=10.8/16、半透明）、
  // トレイエンティティが湯に浮かぶ。湯気は server 側 tick で出す。
  // cardinal型 = HORIZONTAL_FACING付き。置いた人の向きで正面（ガラス側）が
  // 決まり、当たり判定も自動で回る（2026-12-29 本人「どの向き向いて置いても
  // 同じ方向になっちゃう」の修正。モデル正面は北向きが基準）
  event.create('warming_counter', 'cardinal').soundType('metal').hardness(1.2).box(0, 0, 1, 16, 11.6, 15)
    .tagBlock('minecraft:mineable/pickaxe').renderType('translucent').rightClick(e => {})
  event.create('soup_pot').soundType('metal').hardness(1.2).box(1.5, 0, 1.5, 14.5, 13.6, 14.5)
    .tagBlock('minecraft:mineable/pickaxe')
    .property(LC_SOUP).defaultState(state => { state.set(LC_SOUP, 0) }).rightClick(e => {})
  event.create('price_board', 'cardinal').soundType('wood').hardness(0.5).box(1, 2, 7.4, 15, 14, 8.6)
  // 卓上飾り（2026-12-22 本人「あとは卓上飾りかな 辣椒酱とか」）
  // 実物の快餐店の卓上/小料台: 辣椒酱の瓶・醋瓶・酱油瓶・蒜蓉の小鉢・
  // 牙签筒・纸巾盒・筷子筒・不锈钢の調味料トレイ。王老吉は赤缶の凉茶。
  event.create('chili_sauce_jar').soundType('glass').hardness(0.3).box(4.5, 0, 4.5, 11.5, 7.5, 11.5)
  event.create('vinegar_bottle').soundType('glass').hardness(0.3).box(5, 0, 5, 11, 11, 11)
  event.create('soy_sauce_bottle').soundType('glass').hardness(0.3).box(5, 0, 5, 11, 11, 11)
  event.create('garlic_bowl').soundType('stone').hardness(0.3).box(3.5, 0, 3.5, 12.5, 4.5, 12.5)
  event.create('toothpick_holder').soundType('bamboo').hardness(0.3).box(5, 0, 5, 11, 7, 11)
  event.create('tissue_box', 'cardinal').soundType('wood').hardness(0.4).box(1.5, 0, 4, 14.5, 6, 12)
  event.create('chopstick_holder').soundType('metal').hardness(0.4).box(4.5, 0, 4.5, 11.5, 10, 11.5)
    .tagBlock('minecraft:mineable/pickaxe')
  event.create('condiment_tray', 'cardinal').soundType('metal').hardness(0.4).box(1, 0, 3, 15, 3.5, 13)
    .tagBlock('minecraft:mineable/pickaxe')
  lcStorage(event.create('wanglaoji_case', 'cardinal').soundType('wood').hardness(0.6).box(1, 0, 2, 15, 8, 14), 'kubejs:stock_wanglaoji')
  lcStorage(event.create('drink_fridge', 'cardinal').soundType('metal').hardness(1.0).box(1, 0, 2, 15, 16, 14)
    .tagBlock('minecraft:mineable/pickaxe').renderType('translucent'), 'kubejs:stock_drinks')
  // 蜜雪冰城風の店構え（2026-12-23 本人「蜜雪冰城」）。白＋赤の配色で示唆し、
  // ロゴや雪王の絵は描き写さない。看板は白地に赤帯、カウンターは白い箱に赤い前帯
  event.create('mixue_sign', 'cardinal').soundType('wood').hardness(0.5).box(1, 3, 7.2, 15, 14, 8.8)
  event.create('mixue_counter', 'cardinal').soundType('wood').hardness(0.8).box(0, 0, 2, 16, 12, 14)
  // ハオい景観プロップ（2026-12-23 本人「そういうハオいものをたくさんいれたい」）
  // 大排档・街角・屋台・生活・祭りの定番。粗め・1部品1箱。ブランドロゴは描かない
  event.create('folding_table', 'cardinal').soundType('wood').hardness(0.6).box(0, 0, 1, 16, 12, 15)
  event.create('sun_umbrella').soundType('wood').hardness(0.5).box(0, 0, 0, 16, 16, 16)
  event.create('ac_outdoor_unit', 'cardinal').soundType('metal').hardness(0.8).box(1, 0, 3, 15, 13, 13)
    .tagBlock('minecraft:mineable/pickaxe')
  event.create('shared_bike_yellow', 'cardinal').soundType('metal').hardness(0.6).box(0, 0, 6, 16, 13, 10)
    .tagBlock('minecraft:mineable/pickaxe')
  event.create('shared_bike_blue', 'cardinal').soundType('metal').hardness(0.6).box(0, 0, 6, 16, 13, 10)
    .tagBlock('minecraft:mineable/pickaxe')
  event.create('delivery_locker', 'cardinal').soundType('metal').hardness(1.0).box(0, 0, 2, 16, 16, 14)
    .tagBlock('minecraft:mineable/pickaxe')
  event.create('trash_sorting_bins', 'cardinal').soundType('metal').hardness(0.6).box(0, 0, 3, 16, 11, 13)
    .tagBlock('minecraft:mineable/pickaxe')
  event.create('bus_stop_sign', 'cardinal').soundType('metal').hardness(0.6).box(3, 0, 7, 13, 16, 9)
    .tagBlock('minecraft:mineable/pickaxe')
  event.create('stone_bollard').soundType('stone').hardness(1.2).box(4, 0, 4, 12, 10, 12)
  event.create('fire_hydrant').soundType('metal').hardness(0.8).box(5, 0, 5, 11, 11, 11)
    .tagBlock('minecraft:mineable/pickaxe')
  lcStorage(event.create('sausage_grill', 'cardinal').soundType('metal').hardness(0.8).box(1, 0, 2, 15, 12, 14)
    .tagBlock('minecraft:mineable/pickaxe'), 'kubejs:stock_sausage')
  lcStorage(event.create('tea_egg_pot').soundType('metal').hardness(0.8).box(2, 0, 2, 14, 11, 14)
    .tagBlock('minecraft:mineable/pickaxe'), 'kubejs:stock_tea_egg')
  lcStorage(event.create('sweet_potato_barrel').soundType('metal').hardness(0.8).box(2, 0, 2, 14, 14, 14)
    .tagBlock('minecraft:mineable/pickaxe'), 'kubejs:stock_sweet_potato')
  event.create('red_lantern').soundType('wood').hardness(0.4).box(3, 1, 3, 13, 15, 13).lightLevel(12)
  event.create('red_plastic_basin').soundType('bamboo').hardness(0.4).box(1, 0, 1, 15, 6, 15)
  event.create('thermos_flask').soundType('metal').hardness(0.5).box(5, 0, 5, 11, 13, 11)
    .tagBlock('minecraft:mineable/pickaxe')
  event.create('couplet_pair', 'cardinal').soundType('wood').hardness(0.4).box(0, 0, 7, 16, 16, 9)
})

StartupEvents.registry('item', event => {
  // 器3種: 四角皿・丸皿・木桶飯。状態はNBT文字列 LiangcaiState（rice/dishes/meat）。
  // 旧 kubejs:plate は四角皿として互換維持。
  ;['plate', 'plate_square', 'plate_round', 'wooden_bucket'].forEach(id => {
    event.create(id).maxStackSize(1).useAnimation('eat')
      .food(food => { food.hunger(4).saturation(0.6).alwaysEdible() })
  })
  // 特別メニュー: 隆江猪脚饭（看板価格15元）。IDは鎮飯屋パックの既存アイテムと同一で、
  // 本編統合時は鎮飯屋側の登録・レシピをこちらに置き換える（二重登録しない）。
  event.create('longjiang_zhujiao_fan').maxStackSize(16).useAnimation('eat')
    .food(food => { food.hunger(12).saturation(1.2) })
  event.create('bowl').maxStackSize(16)
  event.create('soup_bowl').maxStackSize(1).useAnimation('eat')
    .food(food => { food.hunger(3).saturation(0.6).alwaysEdible() })
  event.create('serving_spatula').maxStackSize(1)
  // 王老吉（赤缶の凉茶。商標ロゴそのままではなく赤缶＋金文字のイメージ）
  event.create('wanglaoji_can').maxStackSize(16).useAnimation('drink')
    .food(food => { food.hunger(1).saturation(0.4).alwaysEdible() })
  event.create('empty_can').maxStackSize(16)  // 飲み終わった空き缶（缶飲料の容器にも使う）
  // 飲み物（2026-12-23追加。本人「飲み物増やしてリアル目のレシピに」）
  // 広東の自选快餐・凉茶铺の定番。既存MODにある豆浆（TofuCraft/Croptopia）・
  // 柠檬汁（Croptopia）・可乐/普洱/铁观音（Guangdong Delight）は重複させない。
  // 器で区別: 酸梅汤=瓶、菊花茶=紙コップ、冬瓜茶/椰汁=缶、
  // 柠檬茶=プラコップ＋ストロー、绿豆汤=小鉢。価格は server 側 DRINK_PRICES。
  ;['suanmeitang', 'juhua_cha', 'donggua_cha', 'ningmeng_cha', 'yezhi', 'ludou_tang'].forEach(id => {
    event.create(id).maxStackSize(16).useAnimation('drink')
      .food(food => { food.hunger(1).saturation(0.4).alwaysEdible() })
  })
  // 蜜雪冰城メニュー（2026-12-23）。白＋赤のプラコップ＋ストローで統一し、
  // 中身の色で区別する。甜筒だけ食べる。価格は server 側 DRINK_PRICES
  ;['mixue_ningmeng_shui', 'mixue_zhenzhu_naicha', 'mixue_bangda_xiancheng',
    'mixue_mitao_sijichun', 'mixue_caomei_naixi'].forEach(id => {
    event.create(id).maxStackSize(16).useAnimation('drink')
      .food(food => { food.hunger(1).saturation(0.4).alwaysEdible() })
  })
  event.create('mixue_tiantong').maxStackSize(16).useAnimation('eat')
    .food(food => { food.hunger(2).saturation(0.6).alwaysEdible() })
  // ハオい食べ物（2026-12-23）。価格は server 側 DRINK_PRICES（表示のみ）
  event.create('guilinggao').maxStackSize(16).useAnimation('eat')
    .food(food => { food.hunger(2).saturation(0.5).alwaysEdible() })
  event.create('doufuhua').maxStackSize(16).useAnimation('eat')
    .food(food => { food.hunger(3).saturation(0.6).alwaysEdible() })
  event.create('kao_chang').maxStackSize(16).useAnimation('eat')
    .food(food => { food.hunger(4).saturation(0.7).alwaysEdible() })
  event.create('ganzhe_zhi').maxStackSize(16).useAnimation('drink')
    .food(food => { food.hunger(1).saturation(0.4).alwaysEdible() })

  // 水饺セット（2026-12-27 本人「いろんな水饺たべたい」）
  // 生饺子（一盘分）→汤锅で茹でる→一皿。冷凍袋入りも同じく汤锅へ。
  // トレイ菜ではなく主食の一皿完結（隆江猪脚饭と同じ扱い）。価格は server 側。
  const shuijiao = ['xianrou_yumi_shuijiao', 'jiucai_jidan_shuijiao',
                    'qincai_zhurou_shuijiao', 'sanxian_shuijiao',
                    'xianggu_jirou_shuijiao', 'suancai_zhurou_shuijiao']
  shuijiao.forEach(id => {
    event.create(id).maxStackSize(16).useAnimation('eat')
      .food(food => { food.hunger(10).saturation(1.0) })
    event.create('raw_' + id).maxStackSize(16)
    event.create('frozen_' + id).maxStackSize(16)
  })

  // 空の菜トレイ2種: ステンレスの四角い盆と陶器の丸い鉢。
  // 調理結果と一緒にカウンターへ置くと、その器のトレイエンティティになる
  event.create('empty_tray_steel').maxStackSize(8)
  event.create('empty_tray_ceramic').maxStackSize(8)

  // 調理済み料理（炒鍋等の結果の受け皿。1個＝トレイ4人前ぶん）
  // Kaleidoscope/鎮飯屋の料理アイテムも server_scripts の対応表で同じ扱いになる
  const cooked = ['qingcai', 'tudousi', 'fanqie_chaodan', 'mapo_doufu', 'huiguo_rou',
                  'liangban_huanggua', 'hongshao_qiezi',
                  // 2026-12-22追加: 自选快餐の定番14種
                  'qingjiao_rousi', 'yuxiang_rousi', 'gongbao_jiding', 'muxu_rou',
                  'disanxian', 'shousi_baocai', 'ganguo_huacai', 'suanla_tudousi',
                  'ludan', 'liangban_haidai', 'suanrong_shengcai',
                  // 2026-12-23追加: Croptopia作物を使う菜5種
                  'suanrong_xilanhua', 'yuxiang_qiezi', 'bocai_chaodan',
                  'qincai_chaorou', 'ganbian_sijidou',
                  // 2026-12-23追加: 広東・大排档の菜7種
                  'niang_doufu', 'zheng_shuidan', 'jielan_chao_niurou',
                  'huadan_xiaren', 'xianyu_qiezi_bao', 'douchi_youmai', 'qingzheng_yu',
                  // 肉（+6元。姜葱鸡は骨付き鶏が主役で姜葱は薬味なので大肉）
                  'zhujiao', 'shaoya', 'lajiao_chaorou', 'hongshao_rou', 'meicai_kourou',
                  'jiangcong_ji',
                  // 2026-12-23追加: 大肉3種（白切鸡・豉汁蒸排骨・啫啫鸡煲）
                  'baiqie_ji', 'chizhi_zheng_paigu', 'zheze_jibao']
  cooked.forEach(id => {
    event.create('cooked_' + id).maxStackSize(16).useAnimation('eat')
      .food(food => { food.hunger(6).saturation(0.8) })
  })

  // トレイエンティティの見た目（item_display用）。器2種×残量レベル0〜3。
  // 菜は中央に寄せた山（ドーム段差）で、残量が減ると山が小さくなる
  ;['steel', 'ceramic'].forEach(kind => {
    event.create('tray_visual_' + kind + '_empty').maxStackSize(1)
    cooked.forEach(id => {
      for (let lvl = 1; lvl <= 3; lvl++) {
        event.create('tray_visual_' + kind + '_' + id + '_' + lvl).maxStackSize(1)
      }
    })
  })
})
