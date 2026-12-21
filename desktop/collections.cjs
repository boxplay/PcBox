// Implement catalogue metadata directly. Never load the Android JAR or evaluate its code.
const { web } = require('./sources.cjs')
const collections = [
  ['movie_hot_gaia', '热门电影'],
  ['tv_hot', '热播剧集'],
  ['tv_animation', '热门动漫'],
  ['tv_variety_show', '热播综艺'],
  ['tv_documentary', '纪录片'],
  ['movie_weekly_best', '电影周榜'],
  ['tv_chinese_best_weekly', '华语剧榜'],
]
const categories = collections.map(([id, name]) => ({ id, name }))
async function browseCollection(operation, args = {}, read) {
  const search = operation === 'search'
  const id = operation === 'home' ? categories[0].id : args.id
  if (!search && !categories.some((c) => c.id === id)) throw Error('没有这个片单分类')
  const page = Math.max(1, Number(args.page) || 1)
  const url = search
    ? 'https://movie.douban.com/j/subject_suggest?q=' + encodeURIComponent(args.keyword)
    : 'https://m.douban.com/rexxar/api/v2/subject_collection/' +
      id +
      '/items?start=' +
      (page - 1) * 20 +
      '&count=20'
  const { text } = await read(url, { referer: 'https://movie.douban.com/' })
  let payload
  try {
    payload = JSON.parse(text)
  } catch {}
  const entries = search ? payload : payload?.subject_collection_items
  if (!Array.isArray(entries)) throw Error('豆瓣片单暂时不可用，仍可直接搜索其他站点')
  const items = entries
    .filter((v) => v?.id && v.title && (!search || v.type === 'movie' || v.type === 'tv'))
    .map((v) => ({
      id: String(v.id),
      name: String(v.title),
      pic: web(v.cover?.url || v.pic?.large || v.pic?.normal || v.img),
      year: String(v.year || ''),
      remark: v.rating?.value ? '评分 ' + v.rating.value : v.episodes_info || '',
      lines: [],
    }))
  return {
    categories,
    items,
    pages: search ? 1 : Math.max(1, Math.ceil((Number(payload.total) || 0) / 20)),
  }
}
const kanCategories = ['热门电影', '热播剧集', '热门综艺', '热门动漫'].map((name, i) => ({
  id: String(i + 1),
  name,
}))
async function browseKan360(operation, args = {}, read) {
  const id = operation === 'home' ? '1' : args.id
  if (!['home', 'category'].includes(operation) || !kanCategories.some((c) => c.id === id))
    throw Error('没有这个片单分类')
  const page = Number.isSafeInteger(args.page) && args.page > 0 ? args.page : 1
  const url =
    'https://api.web.360kan.com/v1/filter/list?catid=' + id + '&rank=rankhot&pageno=' + page + '&size=20'
  const { text } = await read(url, { referer: 'https://www.360kan.com/' })
  let data
  try {
    data = JSON.parse(text)?.data
  } catch {}
  if (!Array.isArray(data?.movies)) throw Error('360 影视片单暂时不可用，仍可直接搜索其他站点')
  const items = data.movies
    .filter((v) => v?.id && v.title)
    .map((v) => ({
      id: String(v.id),
      name: String(v.title),
      pic: web(v.cdncover || v.cover, 'https://www.360kan.com/'),
      year: String(v.pubdate || '').slice(0, 4),
      remark: v.doubanscore ? '评分 ' + v.doubanscore : '',
      lines: [],
    }))
  return {
    categories: kanCategories,
    items,
    pages: Math.max(1, Math.ceil((Number(data.total) || 0) / 20)),
  }
}
module.exports = { browseCollection, browseKan360 }
