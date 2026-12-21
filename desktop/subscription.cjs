const { web, parseConfig } = require('./sources.cjs')
async function subscription(value, read) {
  let text = value.replace(/^[\s\u200b]+|[\s\u200b]+$/gu, ''),
    url = ''
  // Only treat a single domain (optionally with path and query) as a shorthand URL.
  if (/^(?:[\p{L}\p{N}][\p{L}\p{N}-]*\.)+\p{L}{2,}(?::\d+)?(?:[/?#]\S*)?$/u.test(text))
    text = 'https://' + text
  if (web(text) && !/[\r\n]/.test(text)) {
    const github = text.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/(.+)$/)
    if (github) text = 'https://raw.githubusercontent.com/' + github[1] + '/' + github[2]
    url = web(text)
    // Some TVBox servers serve HTML to a browser and JSON to an OkHttp client.
    let result = await read(url)
    if (/^\s*</.test(result.text)) {
      result = await read(url, {
        'user-agent': 'okhttp/3.12.13',
        accept: 'application/json, text/plain, */*',
      })
      if (/^\s*</.test(result.text))
        throw Error(
          '该地址在浏览器和 TVBox 请求下均返回网页，未发现可读取的配置。请核对域名或更换订阅。',
        )
    }
    return { ...parseConfig(result.text, result.url || url), url }
  }
  return { ...parseConfig(text), url }
}
module.exports = { subscription }
