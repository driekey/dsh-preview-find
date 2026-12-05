/**
 * Copy for the find control and its panel.
 *
 * The locale service requires both baseline dictionaries (`zh` and `en`) for a
 * namespace; other languages fall back through the shared lookup chain.
 */

/** This plugin's locale namespace. */
export const NS = 'previewFind'

/** English copy, the key source for {@link PreviewFindKey}. */
const en = {
  'find.open': 'Find in file',
  'find.placeholder': 'Find',
  'find.matchCase': 'Match case',
  'find.wholeWord': 'Match whole word',
  'find.regex': 'Use regular expression',
  'find.previous': 'Previous match',
  'find.next': 'Next match',
  'find.close': 'Close find',
  'find.noResults': 'No results',
  'find.invalidRegex': 'Invalid pattern',
}

/** Chinese copy. */
const zh: Record<keyof typeof en, string> = {
  'find.open': '在文件中查找',
  'find.placeholder': '查找',
  'find.matchCase': '区分大小写',
  'find.wholeWord': '全字匹配',
  'find.regex': '使用正则表达式',
  'find.previous': '上一个匹配项',
  'find.next': '下一个匹配项',
  'find.close': '关闭查找',
  'find.noResults': '无结果',
  'find.invalidRegex': '正则表达式无效',
}

/** Keys this namespace defines. */
export type PreviewFindKey = keyof typeof en

export { en, zh }
