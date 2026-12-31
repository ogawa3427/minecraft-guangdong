// 自选快餐「2菜11元」最小ループ（server）
// 菜トレイは固定ブロックではなく、調理の結果として生まれるエンティティ。
//   調理済み料理＋空トレイ（ステンレス四角盆 / 陶器丸鉢）を持って保温カウンターを右クリック
//     → その器のトレイエンティティ（不可視アーマースタンド＋item_display）が湯に浮かんで置かれる
// 保温カウンターは湯煎台（下に湯、水面 y=10.8/16）。トレイは底が少し沈む高さに浮かび、
// 湯気パーティクルが立つ（ServerEvents.tick）。菜は中央の山で、残量で小さくなる。
//   ヘラ＋皿でトレイを右クリック → 1人前盛れて残りが減る（見た目も低くなる）
//   （器メイン＋ヘラオフハンドでも可。トレイの見た目は判定スタンドより広いため、
//   見た目の端を押して判定を外しても、湯煎台クリック／食べ始めの救済で盛れる。
//   2026-12-30 本人「ヘラオフハンド、米入り、それでも載せられない」）
//   ヘラだけ持った店員がトレイを右クリック → 近くで器を持つ客の器へ盛る
//     （客はトレイから4ブロック以内。店員の視線方向を優先し、次にトレイへの近さ）
//   スニーク＋素手でトレイを回収（残量があっても可。湯煎台自体をクリックしても
//   上のトレイを回収できるので、旧版で湯煎台に埋まってクリック判定に届かない
//   トレイや、見た目（item_display）だけ残ったトレイも撤去できる。
//   湯煎台なしで単独設置された旧トレイも、近くのブロック（半径2.6以内で
//   一番近いトレイ）をスニーク＋素手で右/左クリックすれば回収でき、
//   判定スタンドは定期走査で見た目まで浮かせ直される）。
//   料理を持って右クリックで補充もできる
// 流れ: 器の束（四角皿/丸皿/木桶）→米→ヘラで菜→湯（無料）→食べて空の器。
// 木桶は木桶飯として米入り（大盛り）で渡す。価格 1菜8/2菜11/3菜14/肉+6。
// bot（Joushi）も同じ右クリックの集合で、調理→トレイを置く→盛る、ができる。

const DISH_NAMES = {
  qingcai: '炒青菜', tudousi: '土豆丝', fanqie_chaodan: '番茄炒蛋',
  mapo_doufu: '麻婆豆腐', huiguo_rou: '回锅肉',
  liangban_huanggua: '凉拌黄瓜', hongshao_qiezi: '红烧茄子',
  // 2026-12-22追加（荤菜も菜として数える。肉+6は大肉のみ）
  qingjiao_rousi: '青椒肉丝', yuxiang_rousi: '鱼香肉丝', gongbao_jiding: '宫保鸡丁',
  muxu_rou: '木须肉', disanxian: '地三鲜', shousi_baocai: '手撕包菜',
  ganguo_huacai: '干锅花菜', suanla_tudousi: '酸辣土豆丝', ludan: '卤蛋',
  liangban_haidai: '凉拌海带', suanrong_shengcai: '蒜蓉生菜',
  // 2026-12-23追加: Croptopia作物（西兰花・茄子・菠菜・芹菜・四季豆）を使う菜
  suanrong_xilanhua: '蒜蓉西兰花', yuxiang_qiezi: '鱼香茄子',
  bocai_chaodan: '菠菜炒蛋', qincai_chaorou: '芹菜炒肉', ganbian_sijidou: '干煸四季豆',
  // 2026-12-23追加: 広東・大排档の菜7種（荤菜も菜として数える）
  niang_doufu: '酿豆腐', zheng_shuidan: '蒸水蛋', jielan_chao_niurou: '芥兰炒牛肉',
  huadan_xiaren: '滑蛋虾仁', xianyu_qiezi_bao: '咸鱼茄子煲',
  douchi_youmai: '豆豉鲮鱼油麦菜', qingzheng_yu: '清蒸鱼'
}
const MEAT_NAMES = {
  zhujiao: '猪脚', shaoya: '烧鸭',
  lajiao_chaorou: '辣椒炒肉', hongshao_rou: '红烧肉', meicai_kourou: '梅菜扣肉',
  // 姜葱鸡は骨付き鶏そのものが主役で、姜葱は薬味。辣椒炒肉と同じく大肉+6
  jiangcong_ji: '姜葱鸡',
  // 2026-12-23追加: 骨付き鶏・排骨・鸡煲が主役なので大肉+6
  baiqie_ji: '白切鸡', chizhi_zheng_paigu: '豉汁蒸排骨', zheze_jibao: '啫啫鸡煲'
}
const MEAT_PRICE = 6
// Kaleidoscope の料理のうち、ご飯に載せるおかず（2026-12-31 本人報告「トレイで取ろうとすると
// 木のボウルを使えと出る料理がある」）。鍋からトレイでも碗でも取れ、そのまま湯煎台に置ける。
// 麺・飯・粥・スープ・点心は対象外（碗のまま）。look は見た目と皿の色を借りる既存の菜。
// 新しいアイテムを足さないので、server_scripts だけで完結する（クライアント更新不要）。
const NATIVE_DISHES = {
  // 菜として数える
  xiaochao_huangniurou: { item: 'kaleidoscope_chinesefood:stir_fried_yellow_beef', name: '小炒黄牛肉', look: 'qingjiao_rousi' },
  huadan_niurou:    { item: 'kaleidoscope_chinesefood:beef_with_scrambled_eggs', name: '滑蛋牛肉', look: 'huadan_xiaren' },
  ganguo_tudoupian: { item: 'kaleidoscope_chinesefood:dry_pot_potatoes', name: '干锅土豆片', look: 'tudousi' },
  qiezi_niangrou:   { item: 'kaleidoscope_chinesefood:stuffed_eggplant', name: '茄子酿肉', look: 'hongshao_qiezi' },
  hupi_qingjiao:    { item: 'kaleidoscope_cookery:stuffed_tiger_skin_pepper', name: '虎皮青椒酿肉', look: 'qingjiao_rousi' },
  youpo_yu:         { item: 'kaleidoscope_cookery:oil_splashed_fish', name: '油泼鱼', look: 'qingzheng_yu' },
  shuizhu_yu:       { item: 'kaleidoscope_chinesefood:sichuan_boiled_fish', name: '水煮鱼', look: 'qingzheng_yu' },
  tudou_dun_niurou: { item: 'kaleidoscope_cookery:braised_beef_with_potatoes', name: '土豆炖牛肉', look: 'gongbao_jiding' },
  // 大肉（+6元）
  tangcu_liji:      { item: 'kaleidoscope_cookery:sweet_and_sour_pork', name: '糖醋里脊', look: 'hongshao_rou', meat: true },
  laziji:           { item: 'kaleidoscope_cookery:spicy_chicken', name: '辣子鸡', look: 'lajiao_chaorou', meat: true },
  hongshao_niurou:  { item: 'kaleidoscope_cookery:braised_beef', name: '红烧牛肉', look: 'hongshao_rou', meat: true },
  hongshao_paigu:   { item: 'kaleidoscope_cookery:braised_pork_ribs', name: '红烧排骨', look: 'chizhi_zheng_paigu', meat: true },
  dongpo_rou:       { item: 'kaleidoscope_cookery:dongpo_pork', name: '东坡肉', look: 'hongshao_rou', meat: true },
  dapanji:          { item: 'kaleidoscope_chinesefood:big_plate_chicken', name: '大盘鸡', look: 'zheze_jibao', meat: true },
  ganguo_ji:        { item: 'kaleidoscope_chinesefood:dry_pot_chicken', name: '干锅鸡', look: 'zheze_jibao', meat: true },
  ganguo_paigu:     { item: 'kaleidoscope_chinesefood:dry_pot_spare_ribs', name: '干锅排骨', look: 'chizhi_zheng_paigu', meat: true },
  jiaoma_ji:        { item: 'kaleidoscope_cookery:numbing_spicy_chicken', name: '椒麻鸡', look: 'baiqie_ji', meat: true }
}
Object.keys(NATIVE_DISHES).forEach(id => {
  (NATIVE_DISHES[id].meat ? MEAT_NAMES : DISH_NAMES)[id] = NATIVE_DISHES[id].name
})
// 卓上調味料: 器を持って瓶/小鉢を右クリックすると皿にかかる（値段は変わらない）
const CONDIMENT_NAMES = {
  chili_sauce: '辣椒酱', vinegar: '醋', soy_sauce: '酱油', garlic: '蒜蓉'
}
const LONGJIANG_PRICE = 15  // 特別メニュー看板価格（2菜11+肉6=17元の套餐割引、鎮飯屋の取引価格15元と同一）
const SERVINGS_PER_COOK = 4   // 調理1回（料理アイテム1個）＝4人前
const MAX_SERVINGS = 8        // トレイ満杯（2回ぶん）
// 空トレイ2種: ステンレスの四角い盆 / 青花の楕円浅皿。器の種類はエンティティに保持し、
// 回収すると同じ器が戻る。floatY は item_display エンティティのY（ブロック基準）。
// item_display はモデル中心（0.5,0.5,0.5）を原点に描くため、モデルの底（y=0）は
// エンティティY - 0.5*scale(0.95) ≒ -0.475 に来る。底を湯面（0.675）より少し下
// （0.625）に浮かべるには floatY ≒ 1.10 が要る。旧値0.52では底が0.045まで沈み、
// トレイ全体が湯煎台の中に埋まっていた（2026-12-28 本人報告で発覚）。
const TRAY_KINDS = {
  'kubejs:empty_tray_steel':   { kind: 'steel',   name: 'ステンレス盆', floatY: 1.10 },
  'kubejs:empty_tray_ceramic': { kind: 'ceramic', name: '青花皿',       floatY: 1.08 }
}
const TRAY_KIND_BY_ID = { steel: TRAY_KINDS['kubejs:empty_tray_steel'],
                          ceramic: TRAY_KINDS['kubejs:empty_tray_ceramic'] }

// 器3種: 四角いメラミン皿 / 丸いメラミン皿 / 木桶飯（湖南・江西の木桶飯。
// 杉木の小桶で蒸した米に菜をのせる。束から米入り大盛りで渡す）。
// 旧 kubejs:plate は四角皿として扱う。盛り付け・価格・食べる仕組みは共通。
const VESSELS = {
  'kubejs:plate':         { kind: 'square', name: '四角皿', emptyName: '四角皿（空）' },
  'kubejs:plate_square':  { kind: 'square', name: '四角皿', emptyName: '四角皿（空）' },
  'kubejs:plate_round':   { kind: 'round',  name: '丸皿',   emptyName: '丸皿（空）' },
  'kubejs:wooden_bucket': { kind: 'bucket', name: '木桶飯', emptyName: '木桶（空）' }
}
function vesselOf(item) { return item && VESSELS[item.id] ? item.id : null }

// 調理結果アイテム → トレイの中身。Kaleidoscope/鎮飯屋の料理もここで受ける。
// ※ Kaleidoscope側のIDは実機で要確認（無ければこの行は無害に無視される）
const COOKED_SOURCES = {}
Object.keys(DISH_NAMES).concat(Object.keys(MEAT_NAMES)).forEach(id => {
  COOKED_SOURCES['kubejs:cooked_' + id] = id
})
// 隆江猪脚饭は一皿完結の特別メニューなのでトレイ源にはしない（下の組み立てレシピ）
COOKED_SOURCES['kubejs:shaoya_fan'] = 'shaoya'
COOKED_SOURCES['kaleidoscope_cookery:cooked_pork_belly'] = 'zhujiao'
COOKED_SOURCES['tofucraft:mabodofu'] = 'mapo_doufu'  // TofuCraftReload 豆腐鍋の麻婆豆腐
// 既存MOD料理の接続（jarのlangで実在確認済み 2026-12-22）
COOKED_SOURCES['kaleidoscope_cookery:stir_fried_pork_with_peppers'] = 'qingjiao_rousi'  // 青椒炒肉
COOKED_SOURCES['kaleidoscope_cookery:fish_flavored_shredded_pork'] = 'yuxiang_rousi'    // 鱼香肉丝
COOKED_SOURCES['kaleidoscope_chinesefood:stir_fried_three_fresh_vegetables'] = 'disanxian'  // 地三鲜
// 2026-12-22 レシピ整備で追加（jarのlangで実在確認済み）
COOKED_SOURCES['kaleidoscope_cookery:scramble_egg_with_tomatoes'] = 'fanqie_chaodan'  // 番茄炒蛋
COOKED_SOURCES['kaleidoscope_chinesefood:twice_cooked_pork'] = 'huiguo_rou'           // 回锅肉

Object.keys(NATIVE_DISHES).forEach(id => { COOKED_SOURCES[NATIVE_DISHES[id].item] = id })

// 皿の見た目: CustomModelDataで切り替える。菜は色カテゴリ6種に分け、
// 皿の3区画（盛った順）にカテゴリ色、左下に肉、左に米（大小）が出る。
// build_assets.py の PLATE_FAMILIES / DISH_FAMILY / plate_visual_code と対応必須。
const PLATE_FAMILIES = ['green', 'red', 'yellow', 'brown', 'pale', 'dark']
const DISH_FAMILY = {
  qingcai: 'green', tudousi: 'yellow', fanqie_chaodan: 'red',
  mapo_doufu: 'red', huiguo_rou: 'brown', liangban_huanggua: 'green',
  hongshao_qiezi: 'dark', qingjiao_rousi: 'green', yuxiang_rousi: 'red',
  gongbao_jiding: 'brown', muxu_rou: 'yellow', disanxian: 'brown',
  shousi_baocai: 'pale', ganguo_huacai: 'pale', suanla_tudousi: 'yellow',
  ludan: 'brown', liangban_haidai: 'dark', suanrong_shengcai: 'green',
  suanrong_xilanhua: 'green', yuxiang_qiezi: 'dark', bocai_chaodan: 'green',
  qincai_chaorou: 'green', ganbian_sijidou: 'green',
  niang_doufu: 'pale', zheng_shuidan: 'yellow', jielan_chao_niurou: 'green',
  huadan_xiaren: 'yellow', xianyu_qiezi_bao: 'dark', douchi_youmai: 'green',
  qingzheng_yu: 'pale'
}
Object.keys(NATIVE_DISHES).forEach(id => {
  if (!NATIVE_DISHES[id].meat) DISH_FAMILY[id] = DISH_FAMILY[NATIVE_DISHES[id].look]
})
function plateVisualCode(state) {
  const meat = state.meat ? 1 : 0
  if (!state.rice && state.dishes.length === 0 && !meat) return 0        // 空皿
  if (state.dishes.length === 0 && !meat) return state.rice >= 2 ? 2 : 1 // 米のみ
  const riceIdx = state.rice >= 2 ? 2 : 1
  const digits = [0, 0, 0]
  state.dishes.slice(0, 3).forEach((d, i) => {
    digits[i] = PLATE_FAMILIES.indexOf(DISH_FAMILY[d]) + 1
  })
  if (state.dishes.length > 3) digits[2] = 7  // 4菜以上は3区画目が混ぜ色
  const fam = digits[0] + digits[1] * 8 + digits[2] * 64
  return 10 + ((riceIdx * 2 + meat) * 512 + fam)
}

function dishName(id) { return DISH_NAMES[id] || MEAT_NAMES[id] || id }
function isMeat(id) { return !!MEAT_NAMES[id] }

function priceOf(state) {
  if (!state.rice && state.dishes.length === 0 && !state.meat) return 0
  let p
  if (state.dishes.length === 0) p = 5
  else if (state.dishes.length === 1) p = 8
  else p = 11 + (state.dishes.length - 2) * 3
  if (state.meat) p += MEAT_PRICE
  return p
}

function readState(item) {
  const state = { rice: 0, dishes: [], meat: '', condiments: [] }
  if (!vesselOf(item)) return state
  let s = ''
  try {
    if (item.nbt) s = item.nbt.getString ? item.nbt.getString('LiangcaiState') : (item.nbt.LiangcaiState || '')
  } catch (e) { s = '' }
  String(s).split(';').forEach(part => {
    const kv = part.split('=')
    if (kv[0] === 'rice') state.rice = parseInt(kv[1]) || 0
    if (kv[0] === 'dishes' && kv[1]) state.dishes = kv[1].split(',').filter(x => x)
    if (kv[0] === 'meat') state.meat = kv[1] || ''
    if (kv[0] === 'condiments' && kv[1]) state.condiments = kv[1].split(',').filter(x => x)
  })
  return state
}

function makePlate(state, vesselId) {
  const vessel = VESSELS[vesselId] || VESSELS['kubejs:plate_square']
  const condiments = state.condiments || []
  const encoded = 'rice=' + state.rice + ';dishes=' + state.dishes.join(',') + ';meat=' + state.meat
    + (condiments.length ? ';condiments=' + condiments.join(',') : '')
  const parts = []
  if (state.rice) parts.push(state.rice >= 2 ? '米饭（大盛り）' : '米饭（少なめ）')
  state.dishes.forEach(d => parts.push(DISH_NAMES[d] || d))
  if (state.meat) parts.push((MEAT_NAMES[state.meat] || state.meat) + '（肉）')
  condiments.forEach(c => parts.push(CONDIMENT_NAMES[c] || c))
  const price = priceOf(state)
  const name = parts.length ? vessel.name + '：' + parts.join('＋') : vessel.emptyName
  const lore = parts.length
    ? ['2菜11元 / 3菜14元 / 肉+6元 / 例汤無料', 'お会計 ' + price + '元（支払いは次段階）']
    : ['束から取った空の器', '米飯保温桶で米を盛ろう']
  return Item.of(vesselId && VESSELS[vesselId] ? vesselId : 'kubejs:plate_square',
    { LiangcaiState: encoded, CustomModelData: plateVisualCode(state) })
    .withName(name).withLore(lore)
}

function findPlate(player) {
  if (vesselOf(player.mainHandItem)) return { hand: 'main', item: player.mainHandItem }
  if (vesselOf(player.offHandItem)) return { hand: 'off', item: player.offHandItem }
  return null
}
function setPlate(player, found, state) {
  const plate = makePlate(state, found.item.id)
  if (found.hand === 'main') player.setMainHandItem(plate)
  else player.setOffHandItem(plate)
}
function consumeOne(player, hand) {
  const item = hand === 'main' ? player.mainHandItem : player.offHandItem
  if (item.count > 1) item.count = item.count - 1
  else if (hand === 'main') player.setMainHandItem(Item.of('minecraft:air'))
  else player.setOffHandItem(Item.of('minecraft:air'))
}
function findHeld(player, predicate) {
  if (predicate(player.mainHandItem)) return { hand: 'main', item: player.mainHandItem }
  if (predicate(player.offHandItem)) return { hand: 'off', item: player.offHandItem }
  return null
}

// ---- 店員と客で分担する盛り付け ----
// 店員（ヘラ持ち）が自分の器を持っていない場合、トレイの近くで器を持つ
// 別のプレイヤーを客として選び、その器へ盛る。bot（Joushi）も通常の
// プレイヤーとして同じ経路に入る（店員役・客役のどちらも可）。
const CUSTOMER_RANGE = 4  // トレイから客までの距離（ブロック）。カウンター越しを想定
function entityPos(entity) {
  if (!entity) return null
  // Rhinoでは関数内const/アロー関数の再宣言で例外になるため var と通常関数で書く
  // （2026-12-23 クラウド実機確認で発覚: 客検索が全滅していた）
  try {
    var x = Number(entity.x)
    var y = Number(entity.y)
    var z = Number(entity.z)
    if (!isNaN(x) && !isNaN(z)) return { x: x, y: isNaN(y) ? 0 : y, z: z }
  } catch (e) {}
  try {
    if (entity.pos && entity.pos.length >= 3) {
      return { x: Number(entity.pos[0]), y: Number(entity.pos[1]), z: Number(entity.pos[2]) }
    }
  } catch (e) {}
  try {
    var p = entity.getPosition ? entity.getPosition() : null
    if (p) return { x: Number(p.x), y: Number(p.y), z: Number(p.z) }
  } catch (e) {}
  return null
}
function horizontalDistance(a, b) {
  if (!a || !b) return Infinity
  const dx = a.x - b.x, dz = a.z - b.z
  return Math.sqrt(dx * dx + dz * dz)
}
function playerDisplayName(player) {
  try {
    if (player.username) return String(player.username)
    if (typeof player.name === 'string' && player.name) return player.name
    const n = player.getName && player.getName()
    if (n) return String(n.getString ? n.getString() : n)
  } catch (e) {}
  return '客'
}
function samePlayer(a, b) {
  if (a === b) return true
  try {
    const ua = a.uuid || (a.getUuid && a.getUuid())
    const ub = b.uuid || (b.getUuid && b.getUuid())
    if (ua && ub) return String(ua) === String(ub)
  } catch (e) {}
  return playerDisplayName(a) === playerDisplayName(b)
}
function levelPlayers(player) {
  const out = []
  const seen = []
  const sources = []
  try { if (player.level && player.level.players) sources.push(player.level.players) } catch (e) {}
  try { if (player.server && player.server.players) sources.push(player.server.players) } catch (e) {}
  sources.forEach(src => {
    const add = p => {
      if (p && seen.indexOf(p) < 0) { seen.push(p); out.push(p) }
    }
    try {
      // 実機ではJava List（size()/get(i)）で返る。JS配列前提だと客が見つからない
      // （2026-12-23 クラウド実機確認で発覚）
      let list = src
      try { if (list && list.getPlayers) list = list.getPlayers() } catch (e) {}
      if (Array.isArray(list)) list.forEach(add)
      else if (list && typeof list.size === 'function' && typeof list.get === 'function') {
        for (let i = 0; i < list.size(); i++) add(list.get(i))
      } else if (list && list.forEach) list.forEach(add)
      else if (list && typeof list.length === 'number') for (let i = 0; i < list.length; i++) add(list[i])
    } catch (e) {}
  })
  return out
}
function lookDirection(player) {
  // yaw（度）から水平方向を求める。以前は Math.PI が undefined のため
  // {x: NaN, z: NaN} が返り、視線判定が常に通っていた（2026-12-31 隔離サーバー実測）
  var yawDeg = Number(player.yaw)
  if (isNaN(yawDeg)) return null
  var yawRad = yawDeg * 0.017453292519943295  // π/180。KubeJSでは Math.PI が使えない
  var lookX = -Math.sin(yawRad), lookZ = Math.cos(yawRad)
  if (isNaN(lookX) || isNaN(lookZ)) return null
  return { x: lookX, z: lookZ }
}
// 客候補: トレイから CUSTOMER_RANGE 以内で器を持つ別プレイヤー。
// 店員の視線方向にいる人を優先し（カウンター越しの客はトレイの向こう側にいる）、
// 同条件ではトレイに近い順。視線が取れない環境ではトレイへの近さだけで選ぶ。
function findCustomer(server, tray) {
  // var のみで書く。視線が取れるようになると const dx の分岐で Rhino が
  // 「redeclaration of var dx」を投げた（2026-12-30 隔離サーバー実測）
  var trayPos = entityPos(tray)
  var serverPos = entityPos(server)
  var look = lookDirection(server)
  var candidates = []
  levelPlayers(server).forEach(function (p) {
    if (samePlayer(p, server)) return
    try { if (p.isSpectator && p.isSpectator()) return } catch (e) {}
    var found = findPlate(p)
    if (!found) return
    var pos = entityPos(p)
    var distTray = horizontalDistance(pos, trayPos)
    if (distTray > CUSTOMER_RANGE) return
    var facing = -1
    if (look && pos && serverPos) {
      var dx = pos.x - serverPos.x, dz = pos.z - serverPos.z
      var len = Math.sqrt(dx * dx + dz * dz)
      if (len > 0.01) facing = (dx / len) * look.x + (dz / len) * look.z
    }
    candidates.push({ player: p, found: found, distTray: distTray, facing: facing })
  })
  candidates.sort(function (a, b) {
    var aFront = a.facing > 0.2 ? 0 : 1
    var bFront = b.facing > 0.2 ? 0 : 1
    if (aFront !== bFront) return aFront - bFront
    if (aFront === 0 && Math.abs(a.facing - b.facing) > 0.05) return b.facing - a.facing
    return a.distTray - b.distTray
  })
  return candidates.length ? candidates[0] : null
}

// ---- トレイエンティティ ----
// 実体: 不可視アーマースタンド（クリック判定＋persistentDataに菜/残量）
//       ＋ item_display（見た目。残量レベルで菜の盛りの高さが変わる）
// KubeJS単体ではカスタムエンティティ型を登録できないためこの組で代用する。
const TRAY_DISPLAYS = {}  // armor stand uuid -> item_display entity（再起動で消える。見た目更新のみ影響）

function trayData(entity) {
  const pd = entity.persistentData
  const get = (k) => {
    try { return pd.getString ? pd.getString(k) : (pd[k] || '') } catch (e) { return '' }
  }
  const kind = get('LiangcaiTrayKind')
  return { dish: get('LiangcaiDish'), servings: parseInt(get('LiangcaiServings')) || 0,
           kind: TRAY_KIND_BY_ID[kind] ? kind : 'steel' }  // 旧トレイはステンレス扱い
}
function setTrayData(entity, dish, servings, kind) {
  const pd = entity.persistentData
  const k = kind || trayData(entity).kind
  try {
    if (pd.putString) {
      pd.putString('LiangcaiDish', dish); pd.putString('LiangcaiServings', String(servings))
      pd.putString('LiangcaiTrayKind', k)
    } else { pd.LiangcaiDish = dish; pd.LiangcaiServings = String(servings); pd.LiangcaiTrayKind = k }
  } catch (e) { pd.LiangcaiDish = dish; pd.LiangcaiServings = String(servings); pd.LiangcaiTrayKind = k }
}
function visualLevel(servings) {
  // 調理1回=4人前が「満杯の見た目」。旧閾値では置いた直後（4人前）が
  // レベル2で、もう2人前食われたように見えた（2026-12-28 本人報告）。
  if (servings <= 0) return 0
  if (servings <= 1) return 1
  if (servings <= 3) return 2
  return 3
}
function visualItemId(kind, dish, servings) {
  const lvl = visualLevel(servings)
  if (NATIVE_DISHES[dish]) dish = NATIVE_DISHES[dish].look  // 見た目は既存の菜を借りる
  return lvl === 0 ? 'kubejs:tray_visual_' + kind + '_empty'
                   : 'kubejs:tray_visual_' + kind + '_' + dish + '_' + lvl
}
function entityKey(entity) {
  try { return String(entity.uuid || (entity.getUuid && entity.getUuid()) || entity.id) }
  catch (e) { return String(entity.id) }
}
function updateTrayVisual(stand) {
  const data = trayData(stand)
  const label = data.servings > 0
    ? dishName(data.dish) + '（' + TRAY_KIND_BY_ID[data.kind].name + '・残り' + data.servings + '人前）'
    : '空の' + TRAY_KIND_BY_ID[data.kind].name + '（' + dishName(data.dish) + '）'
  try {
    stand.mergeNbt({ CustomName: JSON.stringify({ text: label }), CustomNameVisible: 0 })
  } catch (e) {}
  const display = TRAY_DISPLAYS[entityKey(stand)]
  if (display) {
    try { display.mergeNbt({ item: { id: visualItemId(data.kind, data.dish, data.servings), Count: 1 } }) } catch (e) {}
  }
}
// クリック判定のアーマースタンド（小: 幅0.25×高さ約0.99）の置き場所。
// 表示Y-1.0だと判定の上端が湯煎台上面をわずかに超えるだけで、トレイの
// 見た目をクリックしても湯煎台ブロックに当たってトレイに届かなかった
// （2026-12-30 本人報告「直す前に設置したステンレス盆が撤去できない」）。
// 表示Y-0.6なら判定が湯面〜トレイ上面に重なり、見た目クリックで届く。
const TRAY_STAND_DROP = 0.6
function spawnTray(level, x, y, z, dish, servings, kind) {
  const stand = level.createEntity('minecraft:armor_stand')
  // y は item_display のY。クリック判定は見た目に重ねる（TRAY_STAND_DROP）。
  stand.setPosition(x, y - TRAY_STAND_DROP, z)
  try {
    stand.mergeNbt({ Invisible: 1, Small: 1, Marker: 1, NoGravity: 1, Invulnerable: 1, CustomNameVisible: 0 })
  } catch (e) {}
  setTrayData(stand, dish, servings, kind)
  stand.spawn()
  const display = level.createEntity('minecraft:item_display')
  display.setPosition(x, y, z)
  try {
    display.mergeNbt({
      item: { id: visualItemId(kind, dish, servings), Count: 1 },
      billboard: 'fixed',
      transformation: {
        translation: [0, 0, 0], left_rotation: [0, 0, 0, 1],
        scale: [0.95, 0.95, 0.95], right_rotation: [0, 0, 0, 1]
      }
    })
  } catch (e) {}
  display.spawn()
  TRAY_DISPLAYS[entityKey(stand)] = display
  updateTrayVisual(stand)
  return stand
}
// レベル内の全エンティティ（Java List / EntityArrayList / 配列のどれでも受ける）。
// getEntitiesWithin は AABB 必須で (entity, radius) 形式は無い（jar実読 2026-12-30。
// 旧 repairTrayHeight の呼び出しは常に失敗して best effort で握り潰されていた）。
function levelEntities(level) {
  var out = []
  try {
    var list = level && level.getEntities ? level.getEntities() : null
    if (!list) return out
    if (Array.isArray(list)) list.forEach(function (e) { out.push(e) })
    else if (typeof list.size === 'function' && typeof list.get === 'function') {
      for (var i = 0; i < list.size(); i++) out.push(list.get(i))
    } else if (list.forEach) list.forEach(function (e) { out.push(e) })
    else if (typeof list.length === 'number') for (var j = 0; j < list.length; j++) out.push(list[j])
  } catch (e) {}
  return out
}
// item_display が表示しているアイテムID（実機は CompoundTag、モックは素のオブジェクト）
function displayItemId(entity) {
  try {
    var nbt = entity.nbt
    if (!nbt) return ''
    if (nbt.getCompound) return String(nbt.getCompound('item').getString('id') || '')
    if (nbt.item && nbt.item.id) return String(nbt.item.id)
  } catch (e) {}
  return ''
}
function isTrayDisplay(entity) {
  return !!entity && entity.type === 'minecraft:item_display'
    && displayItemId(entity).indexOf('kubejs:tray_visual_') === 0
}
// 中心 (cx,cz) から水平 radius 以内・Y が [yMin,yMax] のトレイ判定スタンドを近い順に。
// 湯煎台クリックからの回収用（スロットは中心±0.34、隣の湯煎台の最寄りスロットは
// 中心から0.66離れるので radius=0.55 なら隣のトレイを掴まない）。
function trayStandsNear(level, cx, cz, yMin, yMax, radius) {
  var found = []
  levelEntities(level).forEach(function (e) {
    if (!e || e.type !== 'minecraft:armor_stand') return
    if (!trayData(e).dish) return
    var p = entityPos(e)
    if (!p || p.y < yMin || p.y > yMax) return
    var d = horizontalDistance(p, { x: cx, z: cz })
    if (d <= radius) found.push({ stand: e, dist: d })
  })
  found.sort(function (a, b) { return a.dist - b.dist })
  return found
}
// 判定スタンドが消えて見た目だけ残った item_display（再起動で対応表が消えた後に
// スタンドだけ消えた等）。中心近くで一番近いものを返す。
function orphanTrayDisplayNear(level, cx, cz, yMin, yMax, radius) {
  var best = null
  levelEntities(level).forEach(function (e) {
    if (!isTrayDisplay(e)) return
    var p = entityPos(e)
    if (!p || p.y < yMin || p.y > yMax) return
    var d = horizontalDistance(p, { x: cx, z: cz })
    if (d <= radius && (!best || d < best.dist)) best = { display: e, dist: d }
  })
  return best
}
// 旧版で湯煎台の中に埋まったトレイ（表示Yが低すぎる／判定が湯煎台の中）を、
// クリック時に直下の湯煎台へ合わせて浮かせ直す。再起動で対応表が消えた表示も、
// 近くの item_display を探して拾い直す（見つからなければ見た目だけ旧位置）。
// 注意: この関数は var のみで書く。const/let と var が同じ関数に混ざると
// 実機Rhinoが「redeclaration of var pos」を投げ、try/catchに握り潰されて
// 修復が一切効かなかった（2026-12-30 隔離サーバー実測。モックでは再現しない）。
function repairTrayHeight(player, stand) {
  try {
    var pos = entityPos(stand)
    if (!pos) return
    var bx = Math.floor(pos.x), bz = Math.floor(pos.z)
    var counterY = null
    for (var dy = 1; dy >= -2; dy--) {
      var b = player.level.getBlock(bx, Math.floor(pos.y) + dy, bz)
      if (b && b.id === 'kubejs:warming_counter') { counterY = Math.floor(pos.y) + dy; break }
    }
    if (counterY === null) {
      // 湯煎台なしで単独設置された旧トレイ（2026-12-30 本人報告）。
      // 判定スタンドが床ブロックの中に埋まってクリックが届かないので、
      // 見た目（item_display）の高さに合わせて判定を浮かせ直す。
      var solo = TRAY_DISPLAYS[entityKey(stand)]
      if (!solo) {
        var nearDisplay = orphanTrayDisplayNear(player.level, pos.x, pos.z,
          pos.y - 1.0, pos.y + 1.6, 0.25)
        if (nearDisplay) { solo = nearDisplay.display; TRAY_DISPLAYS[entityKey(stand)] = solo }
      }
      if (solo) {
        var soloPos = entityPos(solo)
        if (soloPos && Math.abs(pos.y - (soloPos.y - TRAY_STAND_DROP)) > 0.01) {
          stand.setPosition(pos.x, soloPos.y - TRAY_STAND_DROP, pos.z)
        }
      }
      return
    }
    var kind = trayData(stand).kind
    var displayY = counterY + TRAY_KIND_BY_ID[kind].floatY
    var standY = displayY - TRAY_STAND_DROP
    if (Math.abs(pos.y - standY) > 0.01) stand.setPosition(pos.x, standY, pos.z)
    var display = TRAY_DISPLAYS[entityKey(stand)]
    if (!display) {
      // 対応表が消えている（再起動後）。真上近くのトレイ表示を拾い直す。
      // スロット間隔0.34より狭い0.2で探すので隣のトレイの表示は掴まない。
      var orphan = orphanTrayDisplayNear(player.level, pos.x, pos.z,
        counterY - 0.5, counterY + 1.6, 0.2)
      if (orphan) { display = orphan.display; TRAY_DISPLAYS[entityKey(stand)] = display }
    }
    if (display) {
      var dp = entityPos(display)
      if (!dp || Math.abs(dp.y - displayY) > 0.01) display.setPosition(pos.x, displayY, pos.z)
      updateTrayVisual(stand)
    }
  } catch (e) { /* 修復は best effort。本編を止めない */ }
}
function removeTray(level, stand) {
  const display = TRAY_DISPLAYS[entityKey(stand)]
  if (display) { try { display.kill() } catch (e) {} delete TRAY_DISPLAYS[entityKey(stand)] }
  // 対応表に無い表示（再起動後）も一緒に消す。残すと見た目だけ浮いて撤去できない。
  try {
    const pos = entityPos(stand)
    if (pos && level) {
      const orphan = orphanTrayDisplayNear(level, pos.x, pos.z, pos.y - 1.0, pos.y + 1.6, 0.2)
      if (orphan && orphan.display !== display) orphan.display.kill()
    }
  } catch (e) {}
  try { stand.kill() } catch (e) {}
}
// 中心 (cx,cz) から radius 以内で一番近いトレイを回収して器を返す。回収できたら true。
// 判定スタンドが無い／データが読めない旧トレイは見た目（item_display）から回収し、
// 近くに残った不可視スタンドも一緒に消す（見た目だけ消えて判定が残るのを防ぐ）。
// var のみで書く（repairTrayHeight の Rhino 再宣言エラー参照）。
function hasCounterBelow(level, x, y, z) {
  var bx = Math.floor(x), bz = Math.floor(z)
  for (var dy = 1; dy >= -2; dy--) {
    var b = level.getBlock(bx, Math.floor(y) + dy, bz)
    if (b && b.id === 'kubejs:warming_counter') return true
  }
  return false
}
// soloOnly: 湯煎台の上に載っているトレイは対象外（広い半径で隣の湯煎台の
// トレイを掴まないため。単独で浮いた旧トレイだけを拾う）
function recoverTrayNear(player, cx, cz, yMin, yMax, radius, soloOnly) {
  var near = trayStandsNear(player.level, cx, cz, yMin, yMax, radius)
  if (soloOnly) {
    near = near.filter(function (t) {
      var p = entityPos(t.stand)
      return p && !hasCounterBelow(player.level, p.x, p.y, p.z)
    })
  }
  if (near.length) {
    var data = trayData(near[0].stand)
    removeTray(player.level, near[0].stand)
    player.give(Item.of('kubejs:empty_tray_' + data.kind))
    player.tell((data.servings > 0
      ? dishName(data.dish) + '（残り' + data.servings + '人前）ごと'
      : '空の') + TRAY_KIND_BY_ID[data.kind].name + 'を回収した')
    return true
  }
  var orphan = orphanTrayDisplayNear(player.level, cx, cz, yMin, yMax, radius)
  if (orphan && soloOnly) {
    var op0 = entityPos(orphan.display)
    if (op0 && hasCounterBelow(player.level, op0.x, op0.y, op0.z)) orphan = null
  }
  if (orphan) {
    var kind = displayItemId(orphan.display).indexOf('kubejs:tray_visual_ceramic') === 0
      ? 'ceramic' : 'steel'
    var opos = entityPos(orphan.display)
    try { orphan.display.kill() } catch (e) {}
    // データの読めない判定スタンドが表示の近くに残っていたら一緒に消す
    if (opos) {
      levelEntities(player.level).forEach(function (e) {
        if (!e || e.type !== 'minecraft:armor_stand') return
        var p = entityPos(e)
        if (p && Math.abs(p.y - opos.y) <= 1.6
            && horizontalDistance(p, opos) <= 0.35) {
          try { e.kill() } catch (err) {}
        }
      })
    }
    player.give(Item.of('kubejs:empty_tray_' + kind))
    player.tell('見た目だけ残っていた' + TRAY_KIND_BY_ID[kind].name + 'を回収した')
    return true
  }
  return false
}

// ---- 在庫（2026-12-30 本人「無限になっちゃう」） ----
// 段階つきブロックの数値プロパティ
function blockLevel(block, key) {
  var v = parseInt(String(block.properties[key]))
  return isNaN(v) ? 0 : v
}
function setBlockLevel(block, key, value) {
  var props = {}
  var old = block.properties
  Object.keys(old).forEach(function (k) { props[k] = String(old[k]) })
  props[key] = String(value)
  block.set(block.id, props)
}
// 収納ブロック（米飯保温桶・屋台・冷蔵庫）の中身
function stockOf(block) {
  var be = block.entity
  return be && be.inventory ? be.inventory : null
}
function stockCount(inv) {
  var n = 0
  for (var i = 0; i < inv.slots; i++) n += inv.getStackInSlot(i).count
  return n
}
// 1個取り出す。空なら null
function stockTake(inv) {
  for (var i = 0; i < inv.slots; i++) {
    if (!inv.getStackInSlot(i).isEmpty()) return inv.extractItem(i, 1, false)
  }
  return null
}
// メインハンドの品を入るだけ入れる。入れた個数を返す
function stockInsertHeld(player, inv) {
  var held = player.mainHandItem
  var before = held.count
  var rest = inv.insertItem(held.copy(), false)
  player.setMainHandItem(rest)
  return before - rest.count
}

// 1. 器の束（四角皿 / 丸皿 / 木桶）。1束4つで、取るたびに山が低くなり、
// 空になったら敷板だけ残る。スニーク＋空の器で束に戻せる（4つまで）。
// 途中で壊すと残っている数だけ器が落ちる（下の loot_tables）。
const VESSEL_STACKS = {
  'kubejs:plate_stack_square': 'kubejs:plate_square',
  'kubejs:plate_stack_round': 'kubejs:plate_round',
  'kubejs:wooden_bucket_stack': 'kubejs:wooden_bucket',
  'kubejs:plate_stack': 'kubejs:plate_square'  // 旧皿束は四角皿
}
const VESSEL_STACK_MAX = 4
function registerVesselStack(blockId, vesselId) {
  BlockEvents.rightClicked(blockId, event => {
    const { player, hand, block } = event
    if (hand !== 'main_hand') { event.cancel(); return }
    const found = findPlate(player)
    const stock = blockLevel(block, 'stock')
    if (player.isCrouching() && found && VESSELS[found.item.id].kind === VESSELS[vesselId].kind) {
      let st = readState(found.item)
      if (!st.rice && st.dishes.length === 0 && !st.meat) {
        if (stock >= VESSEL_STACK_MAX) {
          player.tell('束はいっぱい（' + VESSEL_STACK_MAX + 'つ）')
          event.cancel(); return
        }
        if (found.hand === 'main') player.setMainHandItem(Item.of('minecraft:air'))
        else player.setOffHandItem(Item.of('minecraft:air'))
        setBlockLevel(block, 'stock', stock + 1)
        player.tell(VESSELS[vesselId].name + 'を束に戻した（残り' + (stock + 1) + '）')
        event.cancel(); return
      }
    }
    if (found) { player.tell('もう器を持ってるよ'); event.cancel(); return }
    if (stock <= 0) {
      player.tell(VESSELS[vesselId].name + 'がもう無い。空の器を持ってスニーク＋右クリックで戻せる')
      event.cancel(); return
    }
    setBlockLevel(block, 'stock', stock - 1)
    player.give(makePlate({ rice: 0, dishes: [], meat: '', condiments: [] }, vesselId))
    player.tell(VESSELS[vesselId].name + 'を1つ取った（残り' + (stock - 1) + '）。次は米飯保温桶へ')
    event.cancel()
  })
}
Object.keys(VESSEL_STACKS).forEach(blockId => { registerVesselStack(blockId, VESSEL_STACKS[blockId]) })
ServerEvents.highPriorityData(event => {
  Object.keys(VESSEL_STACKS).forEach(blockId => {
    // 残り枚数ごとに1プール。器は重ねられないので set_count ではなく rolls で数を出す
    let pools = []
    for (let n = 1; n <= VESSEL_STACK_MAX; n++) {
      let full = n === VESSEL_STACK_MAX
      pools.push({
        rolls: full ? 1 : n,
        entries: [{ type: 'minecraft:item', name: full ? blockId : VESSEL_STACKS[blockId] }],
        conditions: [
          { condition: 'minecraft:block_state_property', block: blockId, properties: { stock: String(n) } },
          { condition: 'minecraft:survives_explosion' }
        ]
      })
    }
    event.addJson(blockId.replace(':', ':loot_tables/blocks/'), { type: 'minecraft:block', pools: pools })
  })
})

// 2. 米飯保温桶。中に入れた米饭1個＝1膳。米饭を持って右クリックで補充、
// 素手で右クリックすると中身の画面が開く。
const RICE_TAG = 'kubejs:stock_rice'
BlockEvents.rightClicked('kubejs:rice_warmer', event => {
  const { player, hand, block } = event
  if (hand !== 'main_hand') { event.cancel(); return }
  const inv = stockOf(block)
  if (!inv) { event.cancel(); return }
  if (player.mainHandItem.hasTag(RICE_TAG)) {
    let added = stockInsertHeld(player, inv)
    player.tell(added > 0 ? '米饭を' + added + '個入れた（桶に' + stockCount(inv) + '膳）' : '桶がいっぱい')
    event.cancel(); return
  }
  const found = findPlate(player)
  if (!found) {
    if (player.mainHandItem.id === 'minecraft:air') return  // 中身の画面を開く
    player.tell('器を持ってきて（桶に' + stockCount(inv) + '膳）。米饭を持って右クリックで補充')
    event.cancel(); return
  }
  const state = readState(found.item)
  if (state.rice) { player.tell('もう米は盛ってある'); event.cancel(); return }
  const scooped = stockTake(inv)
  if (!scooped) { player.tell('桶が空っぽ。米饭を持って右クリックで補充して'); event.cancel(); return }
  state.rice = player.isCrouching() ? 1 : 2
  setPlate(player, found, state)
  player.tell((state.rice >= 2 ? '米饭、大盛り！' : '米饭、少なめ') + '（桶に残り' + stockCount(inv) + '膳）')
  event.cancel()
})

// 3. 保温カウンター: 調理結果＋空トレイでトレイエンティティを置く。それ以外はメニュー表示
BlockEvents.rightClicked('kubejs:warming_counter', event => {
  const { player, hand, block } = event
  if (hand !== 'main_hand') return
  const cooked = findHeld(player, item => !!COOKED_SOURCES[item.id])
  if (cooked) {
    // 炒鍋・湯鍋の盛り付け容器（carrier）はステンレス盆・青花皿のどちらでもよい
    // （タグ kubejs:liangcai_tray_carrier。2026-12-27、青花皿で取れなかった不具合の修正。
    // 既存接続の番茄炒蛋等は本体レシピのcarrierが碗で盆では取れなかったため、
    // 盆carrierのレシピを自前で足した）。
    // どちらの器で取ったかは料理アイテムに残らないため、湯煎台に置く時に選ぶ:
    // 空トレイを持っていればその器（消費）、持っていなければ通常クリックで
    // ステンレス盆、スニーク＋クリックで青花皿。回収すると置いた器が戻る。
    // Rhinoではブロック内constの再宣言エラーになるためletを使う（実機確認 2026-12-23）
    let tray = findHeld(player, item => !!TRAY_KINDS[item.id])
    let dish = COOKED_SOURCES[cooked.item.id]
    // クリック位置でカウンター上のスロット（左/中/右）を決める。取れなければ中央
    let slot = 0
    try {
      const loc = event.hitResult && event.hitResult.location
      if (loc) slot = Math.max(-1, Math.min(1, Math.floor((loc.x - block.x) * 3) - 1))
    } catch (e) {}
    let trayKind = tray ? TRAY_KINDS[tray.item.id]
      : TRAY_KINDS[player.isCrouching() ? 'kubejs:empty_tray_ceramic' : 'kubejs:empty_tray_steel']
    let x = block.x + 0.5 + slot * 0.34
    let y = block.y + trayKind.floatY  // 湯面（10.8/16）に浮かぶ高さ（底が少し沈む）
    let z = block.z + 0.5
    // 同じ場所に既にトレイがあれば重ねて置かず、補充として扱う
    let existing = counterTrayAt(player.level, block, x, z, 0.2)
    if (existing) { useTray(event, player, existing); return }
    spawnTray(player.level, x, y, z, dish, SERVINGS_PER_COOK, trayKind.kind)
    consumeOne(player, cooked.hand)
    if (tray) consumeOne(player, tray.hand)
    player.tell(dishName(dish) + 'の' + trayKind.name + 'を湯に浮かべた（' + SERVINGS_PER_COOK + '人前）')
    event.cancel(); return
  }
  // 回収: スニーク＋素手で湯煎台をクリックすると、上のトレイを1つ回収する。
  // 旧版で湯煎台に埋まったトレイは判定がブロックの中にあり、トレイ自体を
  // クリックできないため、湯煎台経由でも撤去できるようにする（2026-12-30）。
  // 判定スタンドが消えて見た目だけ残った表示もここで撤去できる。
  if (player.isCrouching() && player.mainHandItem.id === 'minecraft:air') {
    // まず自分の上のトレイ（半径0.55、隣の湯煎台のトレイを掴まない）。
    // 無ければ隣の床に単独で浮いた旧トレイも拾う（半径2.6。2026-12-30 本人写真:
    // 湯煎台の横の床にトレイが浮いていて、湯煎台クリックでも取れなかった）。
    if (recoverTrayNear(player, block.x + 0.5, block.z + 0.5,
        block.y - 0.5, block.y + 1.6, 0.55)
        || recoverTrayNear(player, block.x + 0.5, block.z + 0.5,
        block.y - 2.6, block.y + 2.6, 2.6, true)) {
      event.cancel(); return
    }
  }
  // 盛る: ヘラを持って湯煎台をクリックすると、その上のトレイから盛る。
  // 人間のクリックはトレイ（Marker）を通り抜けてここに来る。
  if (hasSpatula(player)) {
    let serveFrom = pickServingTray(player, block)
    if (serveFrom) { useTray(event, player, serveFrom); return }
    player.tell('この湯煎台に菜トレイが無いよ。調理した料理を持ってクリックすると浮かべられる')
    event.cancel(); return
  }
  // 通常クリックでは、上の旧トレイの判定・表示の高さを直しておく
  // （次からトレイ自体をクリックできるようになる）。
  trayStandsNear(player.level, block.x + 0.5, block.z + 0.5,
    block.y - 0.5, block.y + 1.6, 0.55).forEach(function (t) { repairTrayHeight(player, t.stand) })
  player.tell('自选快餐：1菜8元 / 2菜11元 / 3菜14元 / 肉+6元 / 例汤無料')
  player.tell('特別メニュー：隆江猪脚饭 ' + LONGJIANG_PRICE + '元（卤猪脚＋米饭＋酸菜＋卤蛋＋青菜）')
  player.tell('調理した料理＋空の菜盆/菜鉢で湯煎台に菜を浮かべる。皿→米→ヘラで菜→湯')
  event.cancel()
})

// 3b. 湯煎台なしで単独設置されたトレイの回収（2026-12-30 本人報告）。
// 旧版の単独トレイは判定スタンドが床に埋まってトレイ自体をクリックできない
// ことがあるため、近くのブロックをスニーク＋素手で右/左クリックしても回収できる。
// 半径は2.6（クリックしたブロック中心から一番近いトレイ）。旧半径0.85では
// トレイ中心から1ブロック離れた床を押すと届かず「とれねえ」になった（本人写真）。
// 湯煎台は上の専用処理があるので除く。通常クリック・アイテム持ちでは何もしない。
function recoverTrayByBlockClick(event) {
  var player = event.player, hand = event.hand, block = event.block
  // 左クリックイベントは hand が undefined（実機確認 2026-12-30）
  if ((hand && hand !== 'main_hand') || !block || block.id === 'kubejs:warming_counter') return
  if (!player.isCrouching() || player.mainHandItem.id !== 'minecraft:air') return
  if (recoverTrayNear(player, block.x + 0.5, block.z + 0.5,
      block.y - 2.6, block.y + 2.6, 2.6, true)) {
    event.cancel()
  }
}
BlockEvents.rightClicked(event => { recoverTrayByBlockClick(event) })
BlockEvents.leftClicked(event => { recoverTrayByBlockClick(event) })

// ヘラを持っているか（どちらの手でもよい。器メイン＋ヘラオフハンドも可）
function hasSpatula(player) {
  return player.mainHandItem.id === 'kubejs:serving_spatula'
    || player.offHandItem.id === 'kubejs:serving_spatula'
}
// 視線の先・近くにあるトレイ（判定を外して食べ始めそうな時の救済用）。
// var のみで書く（同上）。
function trayInFront(player) {
  var ppos = entityPos(player)
  var look = lookDirection(player)
  if (!ppos || !look) return null
  var best = null
  levelEntities(player.level).forEach(function (e) {
    if (!e || e.type !== 'minecraft:armor_stand' || !trayData(e).dish) return
    var pos = entityPos(e)
    if (!pos || Math.abs(pos.y - ppos.y) > 2.5) return
    var dist = horizontalDistance(pos, ppos)
    if (dist > 4.5 || dist < 0.01) return
    var facing = ((pos.x - ppos.x) / dist) * look.x + ((pos.z - ppos.z) / dist) * look.z
    if (!(facing >= 0.5)) return  // NaN もここで弾く
    if (!best || dist < best.dist) best = { stand: e, dist: dist }
  })
  return best ? best.stand : null
}
// 盛る: ヘラ＋皿（両手）で自分の器へ。ヘラだけなら店員として、
// 近くで器を持つ客の器へ盛る（ヘラ持つ人と皿持つ人が別でもいける）。
// トレイ自体のクリック・湯煎台クリック・食べ始め救済の共通処理。
function serveFromTray(player, target) {
  var data = trayData(target)
  if (!data.dish) return
  if (!hasSpatula(player)) { player.tell('ヘラを持ってすくって'); return }
  var owner = player
  var found = findPlate(player)
  var customer = null
  if (!found) {
    customer = findCustomer(player, target)
    if (!customer) {
      player.tell('近くで器を持ってる客がいない（トレイから' + CUSTOMER_RANGE
        + 'ブロック以内で器を持ってもらって。自分の器ならヘラと両手で）')
      return
    }
    owner = customer.player
    found = customer.found
  }
  var tellBoth = function (msg) {
    player.tell(msg)
    if (customer) owner.tell(msg)
  }
  if (data.servings <= 0) {
    tellBoth(dishName(data.dish) + 'は売り切れ。空トレイはスニーク＋素手で回収できる')
    return
  }
  var state = readState(found.item)
  if (!state.rice) { tellBoth('先に米を盛って'); return }
  if (isMeat(data.dish)) {
    if (state.meat) { tellBoth('肉はもう乗ってる（' + dishName(state.meat) + '）'); return }
    state.meat = data.dish
  } else {
    if (state.dishes.indexOf(data.dish) >= 0) { tellBoth('その菜はもう盛ってある'); return }
    state.dishes.push(data.dish)
  }
  setTrayData(target, data.dish, data.servings - 1)
  updateTrayVisual(target)
  setPlate(owner, found, state)
  if (customer) {
    player.tell(playerDisplayName(owner) + 'の器に' + dishName(data.dish)
      + 'を盛った（トレイ残り' + (data.servings - 1) + '人前）合計 ' + priceOf(state) + '元')
    owner.tell(playerDisplayName(player) + 'が' + dishName(data.dish)
      + 'を盛ってくれた。合計 ' + priceOf(state) + '元')
  } else {
    player.tell(dishName(data.dish) + 'を盛った（トレイ残り' + (data.servings - 1) + '人前）合計 ' + priceOf(state) + '元')
  }
}

// 4. トレイエンティティへの右クリック: 盛る / 補充 / 空トレイ回収
// 重要: 人間のクライアントはアーマースタンドへの右クリックを INTERACT_AT だけ送って
// 終える（ArmorStand.interactAt がクライアント側で CONSUME を返す）ため、
// entityInteracted は人間のクリックでは発火しない（bot は INTERACT も送るので動く）。
// 人間の操作は湯煎台ブロックの右クリックから useTray を呼ぶ（2026-12-30）。
ItemEvents.entityInteracted(event => {
  if (!event.target || event.target.type !== 'minecraft:armor_stand') return
  if (event.hand !== 'main_hand') return
  if (!trayData(event.target).dish) return
  useTray(event, event.player, event.target)
})
function useTray(event, player, target) {
  repairTrayHeight(player, target)
  const data = trayData(target)

  // 補充: 調理結果を持って右クリック（空なら別の菜にも入れ替え可）
  const cooked = findHeld(player, item => !!COOKED_SOURCES[item.id])
  if (cooked) {
    // 変数名は呼び出し元の湯煎台処理（dish）と重ねない。Rhinoが再宣言エラーを投げる（実測）
    let refillDish = COOKED_SOURCES[cooked.item.id]
    if (data.servings > 0 && refillDish !== data.dish) {
      player.tell('このトレイは' + dishName(data.dish) + '用。空になってから入れ替えて')
      event.cancel(); return
    }
    if (data.servings >= MAX_SERVINGS) {
      player.tell('トレイは満杯（' + MAX_SERVINGS + '人前）')
      event.cancel(); return
    }
    let refillNext = Math.min(MAX_SERVINGS, data.servings + SERVINGS_PER_COOK)
    setTrayData(target, refillDish, refillNext)
    updateTrayVisual(target)
    consumeOne(player, cooked.hand)
    player.tell(dishName(refillDish) + 'を補充した（残り' + refillNext + '人前）')
    event.cancel(); return
  }

  // 回収: スニーク＋素手で取る。残量があっても撤去できる
  // （空でないと取れず、置き直し・片付けができなかった。2026-12-30）。
  if (player.isCrouching() && player.mainHandItem.id === 'minecraft:air') {
    removeTray(player.level, target)
    player.give(Item.of('kubejs:empty_tray_' + data.kind))
    player.tell((data.servings > 0
      ? dishName(data.dish) + '（残り' + data.servings + '人前）ごと'
      : '空の') + TRAY_KIND_BY_ID[data.kind].name + 'を回収した')
    event.cancel(); return
  }

  serveFromTray(player, target)
  event.cancel()
}
// 湯煎台の上で、(x,z) に一番近いトレイの判定スタンド。無ければ null
function counterTrayAt(level, block, x, z, maxDist) {
  var best = null
  trayStandsNear(level, block.x + 0.5, block.z + 0.5,
    block.y - 0.5, block.y + 1.6, 0.55).forEach(function (t) {
    var p = entityPos(t.stand)
    if (!p) return
    var d = horizontalDistance(p, { x: x, z: z })
    if (d <= maxDist && (!best || d < best.dist)) best = { stand: t.stand, dist: d }
  })
  return best ? best.stand : null
}
// 盛る対象のトレイ。旧版では同じ湯煎台の中央に複数のトレイが重なって置かれている
// ことがあるので、残りがあってまだ器に載っていない菜を優先する。無ければ一番近いもの
function pickServingTray(player, block) {
  var near = trayStandsNear(player.level, block.x + 0.5, block.z + 0.5,
    block.y - 0.5, block.y + 1.6, 0.55)
  if (!near.length) return null
  var held = findPlate(player)
  var plateState = held ? readState(held.item) : null
  for (var i = 0; i < near.length; i++) {
    var td = trayData(near[i].stand)
    if (td.servings <= 0) continue
    if (plateState && (isMeat(td.dish) ? plateState.meat : plateState.dishes.indexOf(td.dish) >= 0)) continue
    return near[i].stand
  }
  return near[0].stand
}
// 判定スタンドを Marker（当たり判定なし）にして、人間のクリックを下の湯煎台へ通す。
// スタンドに当たると INTERACT_AT で終わり、何も起きないため（上の注意参照）。
const TRAY_MARKED = {}
function markTray(stand) {
  var key = entityKey(stand)
  if (TRAY_MARKED[key]) return
  try { stand.mergeNbt({ Marker: 1 }); TRAY_MARKED[key] = true } catch (e) {}
}

// 5b. 卓上飾り: 調味料を皿にかける / 王老吉を取る / その他は一言
const TABLETOP_CONDIMENTS = {
  'kubejs:chili_sauce_jar': 'chili_sauce',
  'kubejs:vinegar_bottle': 'vinegar',
  'kubejs:soy_sauce_bottle': 'soy_sauce',
  'kubejs:garlic_bowl': 'garlic'
}
Object.keys(TABLETOP_CONDIMENTS).forEach(blockId => {
  BlockEvents.rightClicked(blockId, event => {
    const { player, hand } = event
    if (hand !== 'main_hand') return
    const condiment = TABLETOP_CONDIMENTS[blockId]
    const found = findPlate(player)
    if (!found) {
      player.tell(CONDIMENT_NAMES[condiment] + '。器を持って右クリックすると皿にかけられる')
      event.cancel(); return
    }
    const state = readState(found.item)
    if (!state.rice && state.dishes.length === 0 && !state.meat) {
      player.tell('空の器にはかけられない。まず盛って')
      event.cancel(); return
    }
    state.condiments = state.condiments || []
    if (state.condiments.indexOf(condiment) >= 0) {
      player.tell(CONDIMENT_NAMES[condiment] + 'はもうかかってる')
      event.cancel(); return
    }
    state.condiments.push(condiment)
    setPlate(player, found, state)
    player.tell(CONDIMENT_NAMES[condiment] + 'をかけた'
      + (condiment === 'chili_sauce' ? '（辛い！）' : '') + '。合計 ' + priceOf(state) + '元')
    event.cancel()
  })
})
const TABLETOP_MESSAGES = {
  'kubejs:toothpick_holder': '牙签筒。食後にどうぞ',
  'kubejs:tissue_box': '纸巾盒。テーブルの上は信用しないで、自分で拭こう',
  'kubejs:chopstick_holder': '筷子筒。割り箸とプラ箸が入ってる',
  'kubejs:condiment_tray': '調味料トレイ（辣椒酱・醋・蒜蓉）。瓶や小鉢を置くと皿にかけられる',
  'kubejs:mixue_sign': '蜜雪冰城。あなたが好き、私が好き（看板は白＋赤）',
  'kubejs:mixue_counter': '蜜雪冰城メニュー：冰鲜柠檬水4元 / 冰淇淋甜筒2元 / 珍珠奶茶6元 / 棒打鲜橙6元 / 蜜桃四季春7元 / 草莓摇摇奶昔6元'
}
Object.keys(TABLETOP_MESSAGES).forEach(blockId => {
  BlockEvents.rightClicked(blockId, event => {
    if (event.hand !== 'main_hand') return
    event.player.tell(TABLETOP_MESSAGES[blockId])
    event.cancel()
  })
})
// ハオい景観プロップ（2026-12-23）。右クリックで一言、屋台は食べ物を渡す（価格表示のみ）
const HAO_MESSAGES = {
  'kubejs:folding_table': '折叠桌。省凳と並べれば大排档の完成',
  'kubejs:sun_umbrella': '遮阳伞。赤い傘の下はだいたい何か売ってる',
  'kubejs:ac_outdoor_unit': '空调外机。ぶーん、と熱風。広東の夏の音',
  'kubejs:shared_bike_yellow': '共享单车（黄色）。扫码解锁、乗るのはまだ',
  'kubejs:shared_bike_blue': '共享单车（青色）。扫码解锁、乗るのはまだ',
  'kubejs:delivery_locker': '快递柜。取件码はスマホを見て',
  'kubejs:trash_sorting_bins': '垃圾分类桶。可回收は青、厨余は緑、有害は赤、その他は灰',
  'kubejs:bus_stop_sign': '公交站牌。次のバスはあと3站',
  'kubejs:stone_bollard': '石墩子。座るのにちょうどいい高さ',
  'kubejs:fire_hydrant': '消防栓。赤いやつ',
  'kubejs:red_lantern': '红灯笼。夜に灯ると一気に祭り',
  'kubejs:red_plastic_basin': '红色塑料盆。洗濯にも野菜洗いにも',
  'kubejs:thermos_flask': '热水瓶（暖水壶）。お湯はここから',
  'kubejs:couplet_pair': '对联。福は倒して貼ると福が来る'
}
Object.keys(HAO_MESSAGES).forEach(blockId => {
  BlockEvents.rightClicked(blockId, event => {
    if (event.hand !== 'main_hand') return
    event.player.tell(HAO_MESSAGES[blockId])
    event.cancel()
  })
})
const HAO_STALLS = {
  'kubejs:sausage_grill': ['kubejs:kao_chang', '烤肠を1本取った（3元）'],
  'kubejs:tea_egg_pot': ['kaleidoscope_cookery:tea_egg', '茶叶蛋を1個取った（2元）'],
  'kubejs:sweet_potato_barrel': ['croptopia:sweet_potato_fries', '烤红薯を1個取った（5元）']
}
// 屋台・冷蔵庫は入れた分だけ取れる（2026-12-30。以前は無限に取れた）。
// 売り物を持って右クリック=補充、それ以外=1つ取る、スニーク＋素手=中身の画面
function registerStockBlock(blockId, tag, emptyName, takenMessage) {
  BlockEvents.rightClicked(blockId, event => {
    const { player, hand, block } = event
    if (hand !== 'main_hand') { event.cancel(); return }
    const inv = stockOf(block)
    if (!inv) { event.cancel(); return }
    if (player.mainHandItem.hasTag(tag)) {
      let added = stockInsertHeld(player, inv)
      player.tell(added > 0 ? added + '個入れた（在庫' + stockCount(inv) + '）' : 'いっぱいで入らない')
      event.cancel(); return
    }
    if (player.isCrouching() && player.mainHandItem.id === 'minecraft:air') return  // 中身の画面を開く
    const taken = stockTake(inv)
    if (!taken) { player.tell(emptyName + 'は売り切れ。持って右クリックで補充して'); event.cancel(); return }
    player.give(taken)
    player.tell(takenMessage(taken) + '（残り' + stockCount(inv) + '）')
    event.cancel()
  })
}
const STALL_TAGS = {
  'kubejs:sausage_grill': ['kubejs:stock_sausage', '烤肠'],
  'kubejs:tea_egg_pot': ['kubejs:stock_tea_egg', '茶叶蛋'],
  'kubejs:sweet_potato_barrel': ['kubejs:stock_sweet_potato', '烤红薯']
}
Object.keys(HAO_STALLS).forEach(blockId => {
  registerStockBlock(blockId, STALL_TAGS[blockId][0], STALL_TAGS[blockId][1], taken => HAO_STALLS[blockId][1])
})
// 飲み物の価格表示（支払い処理はなし。2026-12-23追加）
const DRINK_PRICES = {
  'kubejs:wanglaoji_can': 4, 'kubejs:suanmeitang': 3, 'kubejs:juhua_cha': 3,
  'kubejs:donggua_cha': 3, 'kubejs:ningmeng_cha': 5, 'kubejs:yezhi': 4,
  'kubejs:ludou_tang': 3,
  // 蜜雪冰城（実物の価格に寄せる。柠檬水4元・甜筒2元が看板価格）
  'kubejs:mixue_ningmeng_shui': 4, 'kubejs:mixue_tiantong': 2,
  'kubejs:mixue_zhenzhu_naicha': 6, 'kubejs:mixue_bangda_xiancheng': 6,
  'kubejs:mixue_mitao_sijichun': 7, 'kubejs:mixue_caomei_naixi': 6,
  // ハオい食べ物（屋台・凉茶铺価格）
  'kubejs:guilinggao': 5, 'kubejs:doufuhua': 4, 'kubejs:kao_chang': 3,
  'kubejs:ganzhe_zhi': 5
}
const DRINK_NAMES = {
  'kubejs:suanmeitang': '酸梅汤', 'kubejs:juhua_cha': '菊花茶',
  'kubejs:donggua_cha': '冬瓜茶', 'kubejs:ningmeng_cha': '柠檬茶',
  'kubejs:yezhi': '椰汁', 'kubejs:ludou_tang': '绿豆汤',
  'kubejs:mixue_ningmeng_shui': '冰鲜柠檬水', 'kubejs:mixue_tiantong': '冰淇淋甜筒',
  'kubejs:mixue_zhenzhu_naicha': '珍珠奶茶', 'kubejs:mixue_bangda_xiancheng': '棒打鲜橙',
  'kubejs:mixue_mitao_sijichun': '蜜桃四季春', 'kubejs:mixue_caomei_naixi': '草莓摇摇奶昔',
  'kubejs:guilinggao': '龟苓膏', 'kubejs:doufuhua': '豆腐花',
  'kubejs:kao_chang': '烤肠', 'kubejs:ganzhe_zhi': '甘蔗汁'
}
const DRINK_MESSAGES = {
  'kubejs:suanmeitang': '酸梅汤、甘酸っぱくて燻した梅の味',
  'kubejs:juhua_cha': '菊花茶、ほんのり甘い花の香り',
  'kubejs:donggua_cha': '冬瓜茶、黒糖の焦げた甘さ',
  'kubejs:ningmeng_cha': '柠檬茶、紅茶が濃くてレモンが効いてる',
  'kubejs:yezhi': '椰汁、濃いココナッツミルク',
  'kubejs:ludou_tang': '绿豆汤、ほくほく甘い。暑い日に効く',
  'kubejs:mixue_ningmeng_shui': '冰鲜柠檬水、4元でこの量は反則',
  'kubejs:mixue_tiantong': '冰淇淋甜筒、2元。ミルクが濃い',
  'kubejs:mixue_zhenzhu_naicha': '珍珠奶茶、珍珠がもちもち',
  'kubejs:mixue_bangda_xiancheng': '棒打鲜橙、橙を叩いた香りが立つ',
  'kubejs:mixue_mitao_sijichun': '蜜桃四季春、桃と烏龍の香り',
  'kubejs:mixue_caomei_naixi': '草莓摇摇奶昔、振ってから飲む',
  'kubejs:guilinggao': '龟苓膏、ほろ苦くて炼乳が甘い。火照りに効く',
  'kubejs:doufuhua': '豆腐花、姜と红糖のシロップでつるんと',
  'kubejs:kao_chang': '烤肠、皮がパリッと弾けた',
  'kubejs:ganzhe_zhi': '甘蔗汁、搾りたては青く甘い'
}
// 飲み終わりの容器: 缶は空き缶、瓶はガラス瓶が残る（紙/プラコップ・小鉢は残らない）
const DRINK_RETURNS = {
  'kubejs:donggua_cha': 'kubejs:empty_can', 'kubejs:yezhi': 'kubejs:empty_can',
  'kubejs:suanmeitang': 'minecraft:glass_bottle'
}
Object.keys(DRINK_NAMES).forEach(drinkId => {
  ItemEvents.foodEaten(drinkId, event => {
    let ret = DRINK_RETURNS[drinkId]
    if (ret) event.player.give(Item.of(ret))
    event.player.tell(DRINK_MESSAGES[drinkId] + '（' + DRINK_PRICES[drinkId] + '元）')
  })
})
// 王老吉ケースと冷蔵庫。冷蔵庫には飲み物なら何でも入る
function drinkTaken(taken) {
  return (DRINK_NAMES[taken.id] || '王老吉（凉茶・赤缶）') + 'を1つ取った（' + DRINK_PRICES[taken.id] + '元）'
}
registerStockBlock('kubejs:drink_fridge', 'kubejs:stock_drinks', '飲み物', drinkTaken)
registerStockBlock('kubejs:wanglaoji_case', 'kubejs:stock_wanglaoji', '王老吉', drinkTaken)
ItemEvents.foodEaten('kubejs:wanglaoji_can', event => {
  // 涼茶らしく火照りを下げる: 火耐性30秒＋再生5秒（控えめ）
  try {
    event.player.potionEffects.add('minecraft:fire_resistance', 600, 0, false, false)
    event.player.potionEffects.add('minecraft:regeneration', 100, 0, false, false)
  } catch (e) { /* 効果は演出。API差異で止めない */ }
  event.player.give(Item.of('kubejs:empty_can'))
  event.player.tell('王老吉、甘くて草の味。火照りが引いた。空き缶が残った（' + DRINK_PRICES['kubejs:wanglaoji_can'] + '元）')
})

// 水饺セット（2026-12-27追加）。主食の一皿完結で、菜トレイにはならない。
// 生饺子（一盘分）を汤锅で茹でて碗に盛る。冷凍袋入りもそのまま汤锅へ。
// 価格は表示のみ（支払い処理なし）。一盘12個想定の街の饺子馆価格。
const SHUIJIAO = {
  'kubejs:xianrou_yumi_shuijiao':   { name: '鲜肉玉米水饺', price: 12, msg: '鲜肉玉米水饺、玉米が甘くて肉汁がじゅわっと' },
  'kubejs:jiucai_jidan_shuijiao':   { name: '韭菜鸡蛋水饺', price: 10, msg: '韭菜鸡蛋水饺、韭菜の香りと卵の甘さ' },
  'kubejs:qincai_zhurou_shuijiao':  { name: '芹菜猪肉水饺', price: 12, msg: '芹菜猪肉水饺、芹菜がしゃきっと爽やか' },
  'kubejs:sanxian_shuijiao':        { name: '三鲜水饺',     price: 15, msg: '三鲜水饺、虾仁がぷりっと贅沢' },
  'kubejs:xianggu_jirou_shuijiao':  { name: '香菇鸡肉水饺', price: 13, msg: '香菇鸡肉水饺、香菇の旨みと鶏のあっさり' },
  'kubejs:suancai_zhurou_shuijiao': { name: '酸菜猪肉水饺', price: 12, msg: '酸菜猪肉水饺、酸菜の酸味で肉が進む' }
}
Object.keys(SHUIJIAO).forEach(id => {
  ItemEvents.foodEaten(id, event => {
    event.player.give(Item.of('minecraft:bowl'))
    event.player.tell(SHUIJIAO[id].msg + '（' + SHUIJIAO[id].price + '元）')
  })
})

// 5. 湯の大桶。水バケツ＋骨1つ（両手に持って右クリック）で例汤8杯を仕込む。
// 飲む人には無料だが、仕込んだ分だけ（2026-12-30。以前は無限）
const SOUP_MAX = 8
BlockEvents.rightClicked('kubejs:soup_pot', event => {
  const { player, hand, block } = event
  if (hand !== 'main_hand') { event.cancel(); return }
  const soup = blockLevel(block, 'soup')
  const water = findHeld(player, item => item.id === 'minecraft:water_bucket')
  if (water) {
    let bone = findHeld(player, item => item.id === 'minecraft:bone')
    if (soup > 0) player.tell('まだ例汤が' + soup + '杯ある')
    else if (!bone) player.tell('もう片方の手に骨を持って。水バケツ＋骨で例汤' + SOUP_MAX + '杯')
    else {
      consumeOne(player, bone.hand)
      if (water.hand === 'main') player.setMainHandItem(Item.of('minecraft:bucket'))
      else player.setOffHandItem(Item.of('minecraft:bucket'))
      setBlockLevel(block, 'soup', SOUP_MAX)
      player.tell('例汤を仕込んだ（' + SOUP_MAX + '杯）')
    }
    event.cancel(); return
  }
  const bowl = findHeld(player, item => item.id === 'kubejs:bowl')
  if (!bowl) player.tell('湯椀を持ってきて（残り' + soup + '杯）。水バケツ＋骨で仕込める')
  else if (soup <= 0) player.tell('例汤は空っぽ。水バケツと骨を両手に持って右クリックで仕込んで')
  else {
    setBlockLevel(block, 'soup', soup - 1)
    // 湯椀は重ねて持てるので1つだけ減らす（以前は束ごと1杯に化けていた）
    consumeOne(player, bowl.hand)
    player.give(Item.of('kubejs:soup_bowl'))
    player.tell('例汤を盛った（無料、残り' + (soup - 1) + '杯）')
  }
  event.cancel()
})

BlockEvents.rightClicked('kubejs:price_board', event => {
  if (event.hand !== 'main_hand') return
  event.player.tell('自选快餐：1菜8元 / 2菜11元 / 3菜14元 / 肉+6元 / 例汤無料')
  event.player.tell('特別メニュー：隆江猪脚饭 ' + LONGJIANG_PRICE + '元（卤猪脚＋米饭＋酸菜＋卤蛋＋青菜）')
  event.player.tell('飲み物：王老吉4元 / 酸梅汤3元 / 菊花茶3元 / 冬瓜茶3元 / 柠檬茶5元 / 椰汁4元 / 绿豆汤3元')
  event.player.tell('蜜雪冰城：冰鲜柠檬水4元 / 冰淇淋甜筒2元 / 珍珠奶茶6元 / 棒打鲜橙6元 / 蜜桃四季春7元 / 草莓摇摇奶昔6元')
  event.player.tell('水饺：韭菜鸡蛋10元 / 鲜肉玉米・芹菜猪肉・酸菜猪肉12元 / 香菇鸡肉13元 / 三鲜15元（一盘）')
  event.player.tell('器を取る（四角皿/丸皿/木桶飯）→ 米を盛る → ヘラで菜をすくう → 湯を盛る')
  event.player.tell('店員がヘラ、客が器を持てば、店員がトレイを右クリックして客の器に盛れる')
  event.cancel()
})

// 6. 食べる（器3種共通。食べ終わると同じ器の空が残る）
Object.keys(VESSELS).forEach(vesselId => {
  ItemEvents.rightClicked(vesselId, event => {
    // 盛る救済: ヘラを持ってトレイの見た目の端を押すと判定を外し、
    // 器を食べ始めそうになる。視線の先にトレイがあれば食べずに盛る
    // （2026-12-30 本人報告）。食べたい時はヘラをしまうかトレイから離れる。
    if (hasSpatula(event.player)) {
      var rescueTray = trayInFront(event.player)
      if (rescueTray) {
        repairTrayHeight(event.player, rescueTray)
        serveFromTray(event.player, rescueTray)
        event.cancel(); return
      }
    }
    const state = readState(event.item)
    if (!state.rice && state.dishes.length === 0 && !state.meat) {
      event.player.tell('空の器は食べられない。まず盛って')
      event.cancel()
    }
  })
  ItemEvents.foodEaten(vesselId, event => {
    const { player, item } = event
    const state = readState(item)
    const target = (state.rice >= 2 ? 6 : state.rice ? 4 : 0) + state.dishes.length * 3 + (state.meat ? 4 : 0)
    const extra = target - 4
    if (extra >= 2) {
      player.potionEffects.add('minecraft:saturation', 1, Math.floor(extra / 2) - 1, false, false)
    }
    player.give(makePlate({ rice: 0, dishes: [], meat: '', condiments: [] }, vesselId))
    player.tell('ごちそうさま。お会計 ' + priceOf(state) + '元（支払いは次段階）空の'
      + VESSELS[vesselId].name.replace('木桶飯', '木桶') + 'が残った')
  })
})
// ヘラをメインに持って判定を外した時も同じ救済（器はオフハンド）。
ItemEvents.rightClicked('kubejs:serving_spatula', event => {
  if (!findPlate(event.player)) return
  var rescueTray = trayInFront(event.player)
  if (rescueTray) {
    repairTrayHeight(event.player, rescueTray)
    serveFromTray(event.player, rescueTray)
    event.cancel()
  }
})
ItemEvents.foodEaten('kubejs:soup_bowl', event => {
  event.player.give(Item.of('kubejs:bowl'))
})

// 湯気: 保温カウンター（湯煎台）の水面から蒸気を立てる。
// プレイヤー近傍のカウンターだけを0.5秒ごとに探す（テスト用の軽い走査）。
let steamTick = 0
ServerEvents.tick(event => {
  steamTick++
  // 旧トレイの判定浮かせ直し: 5秒ごとにプレイヤー近くのトレイだけ直す。
  // 湯煎台なしの単独トレイでも、近づけば判定が見た目に重なって
  // スニーク＋素手クリックで回収できるようになる（2026-12-30 本人報告）。
  if (steamTick % 100 === 0) {
    try {
      event.server.players.forEach(player => {
        var ppos = entityPos(player)
        if (!ppos) return
        levelEntities(player.level).forEach(function (e) {
          if (!e || e.type !== 'minecraft:armor_stand') return
          var epos = entityPos(e)
          if (!epos || Math.abs(epos.y - ppos.y) > 8) return
          if (horizontalDistance(epos, ppos) > 24) return
          // データの読めるトレイ、またはトレイ表示の真近くにあるスタンドだけ直す
          // （飾りのアーマースタンドを勝手に動かさない）
          if (trayData(e).dish
              || orphanTrayDisplayNear(player.level, epos.x, epos.z,
                   epos.y - 1.0, epos.y + 1.6, 0.35)) {
            repairTrayHeight(player, e)
            if (trayData(e).dish) markTray(e)
          }
        })
      })
    } catch (e) { /* 修復は best effort。本編を止めない */ }
  }
  if (steamTick % 10 !== 0) return
  try {
    event.server.players.forEach(player => {
      const level = player.level
      const px = Math.floor(player.x), py = Math.floor(player.y), pz = Math.floor(player.z)
      for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) for (let dy = -2; dy <= 1; dy++) {
        const bx = px + dx, by = py + dy, bz = pz + dz
        const block = level.getBlock(bx, by, bz)
        if (block && block.id === 'kubejs:warming_counter') {
          level.spawnParticles('minecraft:cloud', false,
            bx + 0.5, by + 0.85, bz + 0.5, 0.35, 0.08, 0.35, 3, 0.01)
        }
      }
    })
  } catch (e) { /* 湯気は演出。API差異で本編を止めない */ }
})

// レシピ（テスト用簡易。cooked_* は炒鍋等の調理結果の仮置きで、
// 本来は Kaleidoscope の調理で作る。対応表 COOKED_SOURCES で直接受けてもよい）
ServerEvents.recipes(event => {
  event.shapeless('kubejs:plate_square', ['minecraft:white_concrete'])
  event.shapeless('kubejs:plate_round', ['minecraft:white_terracotta'])
  event.shapeless('kubejs:plate_stack_square', ['4x kubejs:plate_square'])
  event.shapeless('kubejs:plate_stack_round', ['4x kubejs:plate_round'])
  // 木桶: 板を束ねて竹の箍で締める
  event.shaped('kubejs:wooden_bucket', ['P P', 'PBP', 'PPP'],
    { P: 'minecraft:oak_planks', B: 'minecraft:bamboo' })
  event.shapeless('kubejs:wooden_bucket_stack', ['4x kubejs:wooden_bucket'])
  event.shaped('kubejs:serving_spatula', ['PP', ' S', ' S'], { P: 'industrialforegoing:plastic', S: 'minecraft:stick' })  // 塑料菜勺。鉄+棒斜めはCroptopiaの刀と競合 (2026-12-27)
  event.shapeless('kubejs:bowl', ['minecraft:clay_ball'])
  event.shaped('kubejs:empty_tray_steel', ['I I', 'INI'],
    { I: 'minecraft:iron_ingot', N: 'minecraft:iron_nugget' })  // 中央ナゲットで矿车と差別化 (2026-12-27)
  event.shaped('kubejs:empty_tray_ceramic', ['C C', 'CCC'], { C: 'minecraft:clay_ball' })
  event.shaped('kubejs:warming_counter', ['III', 'P P'], { I: 'minecraft:iron_ingot', P: 'industrialforegoing:plastic' })  // 天板ステンレス+塑料筐体 (2026-12-27)
  event.shaped('kubejs:rice_warmer', ['PPP', 'PWP', 'PIP'], { P: 'industrialforegoing:plastic', I: 'minecraft:iron_ingot', W: 'minecraft:wheat' })  // 塑料外壳+加热盘 (2026-12-27)
  event.shaped('kubejs:soup_pot', ['I I', ' C '], { I: 'minecraft:iron_ingot', C: 'minecraft:cauldron' })  // 锅体は炼药锅、縁だけ鉄 (2026-12-27)
  event.shaped('kubejs:price_board', ['PPP', ' S '], { P: 'minecraft:oak_planks', S: 'minecraft:stick' })
  // 卓上飾り（2026-12-22）。材料は既存アイテムで組める形
  event.shapeless('kubejs:chili_sauce_jar', ['minecraft:glass_bottle', 'tofucraft:chili', 'tofucraft:chili'])
  event.shapeless('kubejs:vinegar_bottle', ['minecraft:glass_bottle', 'minecraft:wheat'])
  event.shapeless('kubejs:soy_sauce_bottle', ['minecraft:glass_bottle', 'teahousedelight:soy_sauce'])
  event.shapeless('kubejs:garlic_bowl', ['kubejs:bowl', 'croptopia:garlic'])  // 蒜はCroptopia（2026-12-23追加）
  event.shaped('kubejs:toothpick_holder', ['B', 'P'], { B: 'minecraft:bamboo', P: 'minecraft:oak_planks' })
  event.shaped('kubejs:tissue_box', ['PPP', 'PWP'], { P: 'minecraft:paper', W: 'industrialforegoing:plastic' })  // 塑料片の箱 (2026-12-27)
  event.shaped('kubejs:chopstick_holder', ['B B', 'P P', 'PPP'],
    { B: 'minecraft:bamboo', P: 'industrialforegoing:plastic' })  // 塑料筷筒 (2026-12-27)
  event.shaped('kubejs:condiment_tray', ['CCC', 'PPP'],
    { C: 'kubejs:bowl', P: 'industrialforegoing:plastic' })  // 塑料托盘 (2026-12-27)
  // 飲み物（2026-12-23追加。レシピは実物の材料構成に寄せる。
  // 材料は全てjarのlangで実在確認済み。無い材料は代用を明記する）
  // 空き缶: 铁粒4個を圧延して4缶。鉄インゴット単体不定形はバニラの
  // 铁粒レシピと競合するため定形2x2 (2026-12-27)。潰すと铁粒1個に戻る
  event.shaped('4x kubejs:empty_can', ['NN', 'NN'], { N: 'minecraft:iron_nugget' })
  // 王老吉: 実物は仙草・鸡蛋花・布渣叶・菊花・金银花・夏枯草・甘草を煮出して
  // 砂糖で甘くした凉茶。菊花→フランスギク、金银花→ヒナソウ、
  // 夏枯草/鸡蛋花→タンポポで代用し、仙草・布渣叶・甘草は省略。容器は空き缶
  event.shapeless('kubejs:wanglaoji_can',
    ['kubejs:empty_can', 'minecraft:oxeye_daisy', 'minecraft:azure_bluet',
     'minecraft:dandelion', 'minecraft:sugar']).id('kubejs:liangcai_drink_wanglaoji_can')
  // 酸梅汤: 乌梅＋山楂＋甘草＋冰糖を煮出す。乌梅→李子（Croptopia）、
  // 山楂→蔓越莓、冰糖→红糖（Guangdong Delight）で代用、甘草は省略。水は水瓶
  event.shapeless('kubejs:suanmeitang',
    ['croptopia:plum', 'croptopia:plum', 'croptopia:cranberry',
     'teahousedelight:brown_sugar', 'croptopia:water_bottle']).id('kubejs:liangcai_drink_suanmeitang')
  // 菊花茶: 菊花を湯で淹れて冰糖。菊花→フランスギク、冰糖→砂糖で代用
  event.shapeless('kubejs:juhua_cha',
    ['minecraft:oxeye_daisy', 'minecraft:oxeye_daisy', 'minecraft:sugar',
     'croptopia:water_bottle']).id('kubejs:liangcai_drink_juhua_cha')
  // 冬瓜茶: 冬瓜に黒糖をまぶして煮詰める。冬瓜が無いので同じ瓜科の
  // 西葫芦（Croptopia）で代用。黒糖は红糖（Guangdong Delight）。容器は空き缶
  event.shapeless('kubejs:donggua_cha',
    ['kubejs:empty_can', 'croptopia:zucchini', 'croptopia:zucchini',
     'teahousedelight:brown_sugar', 'teahousedelight:brown_sugar']).id('kubejs:liangcai_drink_donggua_cha')
  // 柠檬茶（港式）: 濃い紅茶＋レモン＋砂糖＋氷。紅茶は滇红茶包
  // （Kaleidoscope Chinese Food）、レモンはCroptopia
  event.shapeless('kubejs:ningmeng_cha',
    ['kaleidoscope_chinesefood:dianhong_tea_bag', 'croptopia:lemon',
     'minecraft:sugar', 'minecraft:ice', 'croptopia:water_bottle']).id('kubejs:liangcai_drink_ningmeng_cha')
  // 椰汁: ココナッツミルク＋砂糖＋水。椰子・炼乳（Guangdong Delight）で
  // 濃さを出す。容器は空き缶
  event.shapeless('kubejs:yezhi',
    ['kubejs:empty_can', 'croptopia:coconut', 'teahousedelight:condensed_milk',
     'minecraft:sugar']).id('kubejs:liangcai_drink_yezhi')
  // 绿豆汤: 绿豆＋砂糖＋陈皮を煮る。绿豆はCroptopia、陈皮→金橘で代用
  event.shapeless('kubejs:ludou_tang',
    ['croptopia:greenbean', 'croptopia:greenbean', 'minecraft:sugar',
     'croptopia:kumquat', 'croptopia:water_bottle']).id('kubejs:liangcai_drink_ludou_tang')
  // 蜜雪冰城メニュー（2026-12-23）。材料はjarのlangで実在確認済み。
  // 冰鲜柠檬水: レモンスライスを叩いて砂糖水＋氷（看板価格4元）
  event.shapeless('kubejs:mixue_ningmeng_shui',
    ['croptopia:lemon', 'minecraft:sugar', 'minecraft:ice',
     'croptopia:water_bottle']).id('kubejs:liangcai_drink_mixue_ningmeng_shui')
  // 冰淇淋甜筒: ソフトクリーム（ミルク＋砂糖＋バニラ）を小麦粉のコーンに（2元）
  event.shapeless('kubejs:mixue_tiantong',
    ['farmersdelight:milk_bottle', 'minecraft:sugar', 'croptopia:flour',
     'croptopia:vanilla']).id('kubejs:liangcai_drink_mixue_tiantong')
  // 珍珠奶茶: 紅茶＋ミルク＋黒糖の珍珠。珍珠は木薯粉が無いので
  // 米粉（Guangdong Delight）＋红糖の団子で代用
  event.shapeless('kubejs:mixue_zhenzhu_naicha',
    ['kaleidoscope_chinesefood:dianhong_tea_bag', 'farmersdelight:milk_bottle',
     'teahousedelight:brown_sugar', 'teahousedelight:rice_flour']).id('kubejs:liangcai_drink_mixue_zhenzhu_naicha')
  // 棒打鲜橙: 橙を叩いて緑茶＋氷。茉莉緑茶が無いので碧螺春茶包で代用
  event.shapeless('kubejs:mixue_bangda_xiancheng',
    ['croptopia:orange', 'croptopia:orange',
     'kaleidoscope_cookery:biluochun_tea_bag', 'minecraft:sugar',
     'minecraft:ice']).id('kubejs:liangcai_drink_mixue_bangda_xiancheng')
  // 蜜桃四季春: 桃＋四季春（烏龍茶の一種なので乌龙茶包）＋砂糖＋氷
  event.shapeless('kubejs:mixue_mitao_sijichun',
    ['croptopia:peach', 'kaleidoscope_cookery:oolong_tea_bag',
     'minecraft:sugar', 'minecraft:ice',
     'croptopia:water_bottle']).id('kubejs:liangcai_drink_mixue_mitao_sijichun')
  // 草莓摇摇奶昔: 苺＋ミルク＋砂糖＋氷を振る
  event.shapeless('kubejs:mixue_caomei_naixi',
    ['croptopia:strawberry', 'farmersdelight:milk_bottle',
     'minecraft:sugar', 'minecraft:ice']).id('kubejs:liangcai_drink_mixue_caomei_naixi')
  // 店構え: 看板は白い板＋赤い帯、カウンターは白い箱＋赤い前帯
  event.shaped('kubejs:mixue_sign', ['WWW', 'WRW', ' S '],
    { W: 'minecraft:white_concrete', R: 'minecraft:red_dye', S: 'minecraft:stick' })
  event.shaped('kubejs:mixue_counter', ['WWW', 'WRW', 'WWW'],
    { W: 'minecraft:white_concrete', R: 'minecraft:red_wool' })
  // ハオい景観プロップと食べ物（2026-12-23）。材料は実在確認済み、代用はwiki明記
  event.shaped('kubejs:folding_table', ['PPP', 'I I'],
    { P: 'industrialforegoing:plastic', I: 'minecraft:iron_ingot' })  // 塑料桌面+铁腿 (2026-12-27)
  event.shaped('kubejs:sun_umbrella', ['RRR', ' S ', ' S '],
    { R: 'minecraft:red_wool', S: 'minecraft:stick' })
  event.shaped('kubejs:ac_outdoor_unit', ['PPP', 'PIR', 'PPP'],
    { P: 'industrialforegoing:plastic', I: 'minecraft:iron_ingot', R: 'minecraft:redstone' })  // 塑料外壳+风扇电机 (2026-12-27)
  event.shaped('kubejs:shared_bike_yellow', ['I I', 'YPY', 'B B'],
    { I: 'minecraft:iron_ingot', P: 'industrialforegoing:plastic', Y: 'minecraft:yellow_dye', B: 'minecraft:black_wool' })  // 车架铁+塑料件 (2026-12-27)
  event.shaped('kubejs:shared_bike_blue', ['I I', 'LPL', 'B B'],
    { I: 'minecraft:iron_ingot', P: 'industrialforegoing:plastic', L: 'minecraft:light_blue_dye', B: 'minecraft:black_wool' })
  event.shaped('kubejs:delivery_locker', ['PPP', 'PIR', 'PPP'],
    { P: 'industrialforegoing:plastic', I: 'minecraft:iron_ingot', R: 'minecraft:redstone_block' })  // 塑料柜体+铁锁框 (2026-12-27)
  event.shaped('kubejs:trash_sorting_bins', ['BGR', 'POP', 'PPP'],
    { B: 'minecraft:blue_wool', G: 'minecraft:green_wool', R: 'minecraft:red_wool',
      O: 'minecraft:gray_wool', P: 'industrialforegoing:plastic' })  // 塑料垃圾桶 (2026-12-27)
  event.shaped('kubejs:bus_stop_sign', ['GGG', ' I ', ' I '],
    { G: 'minecraft:green_concrete', I: 'minecraft:iron_ingot' })
  event.shaped('kubejs:stone_bollard', ['S S', 'SSS'], { S: 'minecraft:stone' })  // 2x2石は石砖と競合するため (2026-12-27)
  event.shaped('kubejs:fire_hydrant', [' R ', 'RIR', ' I '],
    { R: 'minecraft:red_concrete', I: 'minecraft:iron_ingot' })
  event.shaped('kubejs:sausage_grill', ['GGG', 'IRI'],
    { G: 'minecraft:glass', I: 'minecraft:iron_ingot', R: 'minecraft:red_concrete' })  // 烤盘ステンレス最小限 (2026-12-27)
  event.shaped('kubejs:tea_egg_pot', ['I I', 'IEI'],
    { I: 'minecraft:iron_ingot', E: 'minecraft:egg' })
  event.shaped('kubejs:sweet_potato_barrel', ['I I', 'ICI'],
    { I: 'minecraft:iron_ingot', C: 'minecraft:campfire' })
  event.shaped('kubejs:red_lantern', [' G ', 'RPR', ' G '],
    { G: 'minecraft:gold_ingot', R: 'minecraft:red_wool', P: 'minecraft:paper' })
  event.shaped('kubejs:red_plastic_basin', ['P P', 'PRP'], { P: 'industrialforegoing:plastic', R: 'minecraft:red_dye' })  // 名実ともに塑料 (2026-12-27)
  event.shaped('kubejs:thermos_flask', [' P ', 'PWP', 'PIP'],
    { P: 'industrialforegoing:plastic', I: 'minecraft:iron_ingot', W: 'minecraft:water_bucket' })  // 塑料外壳+不锈钢内胆 (2026-12-27)
  event.shaped('kubejs:couplet_pair', ['R R', 'P P', 'R R'], { R: 'minecraft:red_wool', P: 'minecraft:paper' })
  // 龟苓膏: 仙草・龟板・薬草を煮て固め炼乳をかける。仙草→昆布、薬草→タンポポで代用
  event.shapeless('kubejs:guilinggao',
    ['kubejs:bowl', 'minecraft:kelp', 'minecraft:dandelion',
     'teahousedelight:condensed_milk', 'minecraft:sugar']).id('kubejs:liangcai_hao_guilinggao')
  // 豆腐花: 豆乳を石膏で固め、姜＋红糖シロップ。絹豆腐（TofuCraft）で代用
  event.shapeless('kubejs:doufuhua',
    ['kubejs:bowl', 'tofucraft:tofukinu', 'croptopia:ginger',
     'teahousedelight:brown_sugar']).id('kubejs:liangcai_hao_doufuhua')
  // 烤肠: 香肠（Croptopia）を串に刺して焼く。辣椒粉は辣椒で
  event.shapeless('kubejs:kao_chang',
    ['croptopia:sausage', 'minecraft:stick', 'tofucraft:chili']).id('kubejs:liangcai_hao_kao_chang')
  // 甘蔗汁: 甘蔗を搾って氷。サトウキビそのまま
  event.shapeless('kubejs:ganzhe_zhi',
    ['minecraft:sugar_cane', 'minecraft:sugar_cane', 'minecraft:sugar_cane',
     'minecraft:ice', 'croptopia:water_bottle']).id('kubejs:liangcai_hao_ganzhe_zhi')
  event.shapeless('kubejs:wanglaoji_case', ['kubejs:wanglaoji_can', '2x minecraft:oak_planks'])  // 中身は別に入れる (2026-12-30)
  event.shapeless('minecraft:iron_nugget', ['kubejs:empty_can'])  // 空き缶は鉄ナゲットに潰せる
  event.shaped('kubejs:drink_fridge', ['PGP', 'PCP', 'PIP'],
    { P: 'industrialforegoing:plastic', I: 'minecraft:iron_ingot', G: 'minecraft:glass', C: 'kubejs:wanglaoji_can' })  // 塑料柜体+压缩机 (2026-12-27)
  // 調理レシピ（2026-12-22 本人承認の分け方。設計書 cooking-design.md）
  // 炒鍋21品目 = 自前15 + 既存接続6（番茄炒蛋・青椒肉丝・鱼香肉丝・地三鲜・
  // 回锅肉はKaleidoscope炒鍋、麻婆豆腐はTofuCraft。そのままトレイに載せられる）
  // 湯鍋5品目（猪脚・红烧肉・梅菜扣肉・卤蛋・姜葱鸡）/ 凉拌2品目は火なし作業台 /
  // 烧鸭は焚き火焼き（Guangdong Delightの叉烧方式）。
  // 登録はKubeJSのevent.customで、jar内の既存レシピJSONと同形式
  // （type: kaleidoscope_cookery:pot / stockpot）。スキーマ経由の引数順が
  // 実機未確認のため、確実なJSON形式を使う。盛り付け容器（carrier）は
  // ステンレス盆・青花皿どちらでもよいタグ（kubejs:liangcai_tray_carrier。
  // 2026-12-27隔離テストで、carrier違いの重複レシピは持った器で選ばれず
  // 先勝ちになること、タグcarrierなら両方で取れることを実測）。
  // 炒鍋から直接トレイへ盛って湯煎台へ浮かべる。器の種類は湯煎台に
  // 置く時に選ぶ（通常=ステンレス盆、スニーク=青花皿、空トレイ持ちはその器）。
  // 材料量は既存炒鍋レシピ並み（合計6個前後）で、調理1回＝4人前。
  // 油は炒鍋の手順（油を入れてから材料）で別途必要。供給源は下のタグ追加で
  // 豆油瓶（大豆＋ガラス瓶＋濾過布）も使えるようにした（豚の油脂・石臼の種油も従来通り）。
  const potRecipes = {
    qingcai:        [['kaleidoscope_cookery:lettuce', 6]],
    tudousi:        [['minecraft:potato', 4], ['kaleidoscope_cookery:green_chili', 2]],
    suanla_tudousi: [['minecraft:potato', 4], ['tofucraft:chili', 2]],
    shousi_baocai:  [['farmersdelight:cabbage', 4], ['tofucraft:chili', 2]],
    ganguo_huacai:  [['croptopia:cauliflower', 3], ['kaleidoscope_cookery:red_chili', 2],
                     ['croptopia:garlic', 1]],  // 花菜・蒜はCroptopia（2026-12-23追加）
    suanrong_shengcai: [['kaleidoscope_cookery:lettuce', 4], ['croptopia:garlic', 2]],  // 蒜はCroptopia
    hongshao_qiezi: [['kaleidoscope_chinesefood:eggplant', 4], ['teahousedelight:soy_sauce', 2]],
    gongbao_jiding: [['farmersdelight:chicken_cuts', 3], ['tofucraft:chili', 2], ['minecraft:carrot', 1]],
    muxu_rou:       [['minecraft:porkchop', 2], ['minecraft:egg', 2], ['minecraft:brown_mushroom', 2]],
    lajiao_chaorou: [['kaleidoscope_cookery:green_chili', 3], ['minecraft:porkchop', 2],
                     ['tofucraft:chili', 1]],
    // 2026-12-23追加: Croptopia作物（jarのlang/テクスチャで実在確認済み）
    suanrong_xilanhua: [['croptopia:broccoli', 4], ['croptopia:garlic', 2]],
    yuxiang_qiezi:  [['croptopia:eggplant', 4], ['croptopia:garlic', 1],
                     ['teahousedelight:soy_sauce', 1]],
    bocai_chaodan:  [['croptopia:spinach', 4], ['minecraft:egg', 2]],
    qincai_chaorou: [['croptopia:celery', 4], ['minecraft:porkchop', 2]],
    ganbian_sijidou: [['croptopia:greenbean', 4], ['tofucraft:chili', 1],
                     ['croptopia:garlic', 1]],
    // 2026-12-23追加: 広東・大排档（材料はjarのlangで実在確認済み）
    jielan_chao_niurou: [['croptopia:kale', 4], ['minecraft:beef', 2]],  // 芥兰はケールで代用
    huadan_xiaren: [['minecraft:egg', 3], ['croptopia:shrimp', 2],
                    ['croptopia:greenonion', 1]],
    douchi_youmai: [['kaleidoscope_cookery:lettuce', 4], ['minecraft:cod', 1],
                    ['teahousedelight:soy_sauce', 1]],  // 鲮鱼→鱈、豆豉→酱油、油麦菜→生菜
    zheze_jibao:   [['farmersdelight:chicken_cuts', 3], ['croptopia:ginger', 1],
                    ['croptopia:greenonion', 1], ['teahousedelight:soy_sauce', 1]]
  }
  const stockpotRecipes = {
    zhujiao:       [['minecraft:porkchop', 3], ['teahousedelight:soy_sauce', 2], ['minecraft:sugar', 1]],
    hongshao_rou:  [['minecraft:porkchop', 4], ['teahousedelight:soy_sauce', 1], ['minecraft:sugar', 1]],
    meicai_kourou: [['minecraft:porkchop', 3], ['farmersdelight:cabbage_leaf', 2],
                    ['teahousedelight:soy_sauce', 1]],  // 梅菜が無いので卷心菜叶で代用
    ludan:         [['minecraft:egg', 4], ['teahousedelight:soy_sauce', 1], ['tofucraft:salt', 1]],
    // 姜葱鸡: 鶏を湯で煮て姜葱をのせる形なので湯鍋（大肉+6）
    jiangcong_ji:  [['minecraft:chicken', 2], ['croptopia:ginger', 2],
                    ['croptopia:greenonion', 2]],
    // 2026-12-23追加: 蒸し物・煲は湯鍋（蓋をして蒸す/煮る）で
    niang_doufu:   [['tofucraft:tofumomen', 3], ['minecraft:porkchop', 2],
                    ['croptopia:greenonion', 1]],
    zheng_shuidan: [['minecraft:egg', 4], ['teahousedelight:soy_sauce', 1],
                    ['croptopia:greenonion', 1]],
    xianyu_qiezi_bao: [['croptopia:eggplant', 3], ['minecraft:cod', 1],
                    ['minecraft:porkchop', 1], ['croptopia:garlic', 1]],  // 咸鱼は鱈で代用
    qingzheng_yu:  [['kaleidoscope_chinesefood:yellow_croaker', 2],
                    ['croptopia:ginger', 2], ['croptopia:greenonion', 2]],
    baiqie_ji:     [['minecraft:chicken', 2], ['croptopia:ginger', 2],
                    ['croptopia:greenonion', 1], ['tofucraft:salt', 1]],
    chizhi_zheng_paigu: [['minecraft:porkchop', 3], ['teahousedelight:soy_sauce', 1],
                    ['croptopia:garlic', 1], ['croptopia:ginger', 1]]  // 排骨→豚肉、豆豉→酱油
  }
  function expandIngredients(list) {
    const out = []
    list.forEach(pair => { for (let i = 0; i < pair[1]; i++) out.push({ item: pair[0] }) })
    return out
  }
  Object.keys(potRecipes).forEach(id => {
    event.custom({
      type: 'kaleidoscope_cookery:pot',
      carrier: { tag: 'kubejs:liangcai_tray_carrier' },
      ingredients: expandIngredients(potRecipes[id]),
      result: { item: 'kubejs:cooked_' + id },
      stir_fry_count: 3,
      time: 200
    }).id('kubejs:liangcai_pot_' + id)
  })
  Object.keys(stockpotRecipes).forEach(id => {
    event.custom({
      type: 'kaleidoscope_cookery:stockpot',
      carrier: { tag: 'kubejs:liangcai_tray_carrier' },
      soup_base: 'minecraft:water',
      ingredients: expandIngredients(stockpotRecipes[id]),
      result: { item: 'kubejs:cooked_' + id },
      time: 300
    }).id('kubejs:liangcai_stockpot_' + id)
  })
  // 既存接続5品の盆carrier版（2026-12-27不具合修正）。
  // Kaleidoscope本体の炒鍋レシピはcarrierが碗（minecraft:bowl）で、
  // ステンレス盆でも青花皿でも炒鍋から取れなかった（本人が番茄炒蛋で遭遇）。
  // 材料はjar内レシピJSONの実読そのまま、結果は自前のcooked_*（トレイ4人前）。
  // 本体レシピよりこちらが優先されることを隔離テストで実測済み。
  // 碗で取りたい場合は本体のflex_potレシピ（少量版）が従来通り使える。
  const nativePotRecipes = {
    fanqie_chaodan: [{ tag: 'forge:eggs' }, { tag: 'forge:eggs' }, { tag: 'forge:eggs' },
                     { tag: 'forge:crops/tomato' }, { tag: 'forge:crops/tomato' },
                     { tag: 'forge:crops/tomato' }],
    qingjiao_rousi: [{ item: 'kaleidoscope_cookery:green_chili' },
                     { item: 'kaleidoscope_cookery:green_chili' },
                     { item: 'kaleidoscope_cookery:green_chili' },
                     { tag: 'forge:raw_pork' }, { tag: 'forge:raw_pork' },
                     { tag: 'forge:raw_pork' }],
    yuxiang_rousi: [{ tag: 'forge:mushrooms' }, { tag: 'forge:mushrooms' },
                    { tag: 'forge:raw_pork' }, { tag: 'forge:raw_pork' },
                    { tag: 'forge:crops/chilipepper' }, { tag: 'forge:crops/chilipepper' }],
    disanxian: [{ item: 'minecraft:potato' }, { item: 'minecraft:potato' },
                { item: 'kaleidoscope_cookery:green_chili' },
                { item: 'kaleidoscope_cookery:green_chili' },
                { tag: 'forge:crops/eggplant' }, { tag: 'forge:crops/eggplant' }],
    huiguo_rou: [{ tag: 'forge:cooked_pork' }, { tag: 'forge:cooked_pork' },
                 { tag: 'forge:cooked_pork' },
                 { tag: 'forge:crops/chilipepper' }, { tag: 'forge:crops/chilipepper' }]
  }
  Object.keys(nativePotRecipes).forEach(id => {
    event.custom({
      type: 'kaleidoscope_cookery:pot',
      carrier: { tag: 'kubejs:liangcai_tray_carrier' },
      ingredients: nativePotRecipes[id],
      result: { item: 'kubejs:cooked_' + id },
      stir_fry_count: 3,
      time: 200
    }).id('kubejs:liangcai_pot_' + id)
  })
  // Kaleidoscope 本体の鍋レシピ（分量固定の pot/stockpot と、分量自由の flex_*）のうち、
  // 湯煎台に置ける料理は碗でもトレイでも取れるようにする（2026-12-31）。
  // 分量が上の自前レシピと違うと flex 側に落ち、番茄炒蛋でも碗を要求されていた。
  ;['pot', 'flex_pot', 'stockpot', 'flex_stockpot'].forEach(kind => {
    event.forEachRecipe({ type: 'kaleidoscope_cookery:' + kind }, recipe => {
      var rj = JSON.parse(recipe.json.toString())
      if (!rj.carrier || rj.carrier.item !== 'minecraft:bowl') return
      if (!rj.result || !COOKED_SOURCES[rj.result.item]) return
      var rid = String(recipe.getId())
      rj.carrier = { tag: 'kubejs:liangcai_bowl_or_tray' }
      event.remove({ id: rid })
      event.custom(rj).id('kubejs:liangcai_native/' + rid.replace(':', '/'))
    })
  })
  // 烧鸭: 焚き火焼き200tick（鴨が無いので鶏で代用。下味の工程は次段階）
  event.custom({
    type: 'minecraft:campfire_cooking',
    ingredient: { item: 'minecraft:chicken' },
    result: 'kubejs:cooked_shaoya',
    experience: 0.1,
    cookingtime: 200
  }).id('kubejs:liangcai_campfire_shaoya')
  // 特別メニュー 隆江猪脚饭（15元）: 湯鍋で卤した猪脚をスライスして米飯にのせ、
  // 酸菜・卤蛋・青菜を添える一皿完結の組み立て（作業台・不定形）。
  // 材料は鎮飯屋パックの既存レシピ（熟五花肉＋米饭＋酸菜＋茶叶蛋）に青菜（生菜）を足した形。
  // 実物は卤汁を一勺かけて出す。満腹度12・隠し満腹度1.2（鎮飯屋版と同一）。
  event.shapeless('kubejs:longjiang_zhujiao_fan', [
    'kaleidoscope_cookery:cooked_pork_belly',       // 卤猪脚（熟五花肉で代用）
    'kaleidoscope_cookery:cooked_rice',             // 米饭
    'kaleidoscope_chinesefood:chinese_sauerkraut',  // 酸菜（咸菜）
    'kaleidoscope_cookery:tea_egg',                 // 卤蛋（茶叶蛋で代用）
    'kaleidoscope_cookery:lettuce'                  // 青菜（生菜）
  ])
  // 凉拌2品目だけ作業台（火を使わないのが正しい）
  event.shapeless('kubejs:cooked_liangban_huanggua',
    ['croptopia:cucumber', 'tofucraft:chili'])  // 黄瓜はCroptopia（2026-12-23追加）
  event.shapeless('kubejs:cooked_liangban_haidai',
    ['minecraft:kelp', 'tofucraft:chili'])
  // 水饺セット（2026-12-27）。生饺子は作業台で包む（一盘分）。
  // 皮は面团（Farmer's Delight）、肉餡は猪肉糜（Croptopia）。
  // 代用: 韭菜→韭葱（Croptopia:leek）、香菇→茶色いキノコ。
  // 茹でるのは汤锅（stockpot、水＋蓋300tick）で、碗に盛って一皿。
  // 冷凍袋入り（生饺子＋紙袋）もそのまま汤锅に入れられる。
  const shuijiaoRecipes = {
    xianrou_yumi_shuijiao:   ['croptopia:ground_pork', 'croptopia:corn', 'croptopia:corn',
                              'croptopia:greenonion'],
    jiucai_jidan_shuijiao:   ['croptopia:leek', 'croptopia:leek', 'minecraft:egg', 'minecraft:egg'],
    qincai_zhurou_shuijiao:  ['croptopia:celery', 'croptopia:celery', 'croptopia:ground_pork'],
    sanxian_shuijiao:        ['croptopia:shrimp', 'croptopia:shrimp', 'croptopia:ground_pork',
                              'croptopia:leek'],
    xianggu_jirou_shuijiao:  ['minecraft:brown_mushroom', 'minecraft:brown_mushroom',
                              'farmersdelight:chicken_cuts', 'farmersdelight:chicken_cuts'],
    suancai_zhurou_shuijiao: ['kaleidoscope_chinesefood:chinese_sauerkraut',
                              'kaleidoscope_chinesefood:chinese_sauerkraut',
                              'croptopia:ground_pork']
  }
  Object.keys(shuijiaoRecipes).forEach(id => {
    event.shapeless('kubejs:raw_' + id,
      ['farmersdelight:wheat_dough', 'farmersdelight:wheat_dough'].concat(shuijiaoRecipes[id]))
      .id('kubejs:liangcai_shuijiao_raw_' + id)
    event.shapeless('kubejs:frozen_' + id, ['kubejs:raw_' + id, 'minecraft:paper'])
      .id('kubejs:liangcai_shuijiao_frozen_' + id)
    ;['raw_', 'frozen_'].forEach(prefix => {
      event.custom({
        type: 'kaleidoscope_cookery:stockpot',
        carrier: { item: 'minecraft:bowl' },
        soup_base: 'minecraft:water',
        ingredients: [{ item: 'kubejs:' + prefix + id }],
        result: { item: 'kubejs:' + id },
        time: 300
      }).id('kubejs:liangcai_shuijiao_boil_' + prefix + id)
    })
  })
})

// 油の供給源（2026-12-22 jar実読で確定）:
// 炒鍋の油判定はタグ kaleidoscope_cookery:oil（中身は油脂1種のみ）。
// TofuCraftの豆油瓶 tofucraft:bottle_soyoil（大豆＋ガラス瓶＋濾過布、
// 濾過布は羊毛3個で32枚）をこのタグに足すと、大豆栽培→豆油→炒鍋が回り、
// 鶏中心の畜産ラインと噛み合う。豚を菜刀で倒す油脂、石臼で種（forge:seeds、
// 野生稲・大豆の種含む）を挽く油も従来通り使える。実機で豆油瓶が炒鍋に
// 入るか（瓶が返るか含め）は隔離テストで要確認。
ServerEvents.tags('item', event => {
  event.add('kaleidoscope_cookery:oil', 'tofucraft:bottle_soyoil')
  // 炒鍋・湯鍋の盛り付け容器: ステンレス盆・青花皿どちらでも取れる
  event.add('kubejs:liangcai_tray_carrier', 'kubejs:empty_tray_steel')
  // 碗でもトレイでも取れる料理用（先頭の碗が「〜で取り出す」の案内に出る）
  event.add('kubejs:liangcai_bowl_or_tray', ['minecraft:bowl', 'kubejs:empty_tray_steel', 'kubejs:empty_tray_ceramic'])
  // 収納ブロックに入れられる品（startup の lcStorage が参照）
  event.add('kubejs:stock_rice', '#forge:cooked_rice')
  event.add('kubejs:stock_sausage', 'kubejs:kao_chang')
  event.add('kubejs:stock_tea_egg', 'kaleidoscope_cookery:tea_egg')
  event.add('kubejs:stock_sweet_potato', 'croptopia:sweet_potato_fries')
  event.add('kubejs:stock_wanglaoji', 'kubejs:wanglaoji_can')
  Object.keys(DRINK_PRICES).forEach(id => {
    if (['kubejs:kao_chang', 'kubejs:guilinggao', 'kubejs:doufuhua'].indexOf(id) < 0) event.add('kubejs:stock_drinks', id)
  })
  event.add('kubejs:liangcai_tray_carrier', 'kubejs:empty_tray_ceramic')
})

