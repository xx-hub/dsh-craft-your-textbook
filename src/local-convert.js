/**
 * 本地材料转换（Node 侧）：把 EPUB 与 HTML／XHTML 转成 Markdown 转换稿。
 *
 * 为什么住在 Node 侧、且只 import Node 内建／`adm-zip`／`turndown`：
 *   · 转换在**工作台进程内**完成，不调 pandoc／calibre／MinerU／Python，也不联网抓包外资源
 *     （ADR-0077 决策 2）——调用方无需装任何外部程序；
 *   · 本模块不被 `src/material-formats.js` import，也不进前端 bundle：HTML→Markdown 依赖
 *     只该留在服务端，前端共享模块继续零依赖。
 *
 * 输出形状（ADR-0077 决策 4／5）：给定格式、字节与输出目录，成功时在该目录根部写 `full.md`；
 * epub 正文引用的包内图片抽到同一目录下的 `images/`，正文链接改写为相对 `full.md` 的路径。
 * 先完成全部解析与转换，再落盘；坏 zip／加密等失败因此在写盘前就抛出，不留半截输出。
 */
import { existsSync, mkdirSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path'
import AdmZip from 'adm-zip'
import TurndownService from 'turndown'
// 反斜杠归一取单一出处：`posixSlashes` 只住 domain-rules（`test-book-shape.mjs` 的单点判据）。
import { posixSlashes } from './domain-rules.js'

/**
 * 失败码：调用方按 `error.code` 区分处置方式。
 * 坏 zip 与加密是两件事（ADR-0077 决策 5）：前者是文件结构坏了，后者结构完好但工作台解不开。
 */
export const LOCAL_CONVERT_ERROR_CODES = Object.freeze({
  CORRUPT_ZIP: 'corrupt-zip',
  DRM_ENCRYPTED: 'drm-encrypted',
  MISSING_CONTAINER: 'missing-container',
  INVALID_CONTAINER: 'invalid-container',
  MISSING_OPF: 'missing-opf',
  INVALID_OPF: 'invalid-opf',
  MISSING_SPINE: 'missing-spine',
  MISSING_DOCUMENT: 'missing-document',
  INVALID_DOCUMENT: 'invalid-document',
  EMPTY_OUTPUT: 'empty-output',
  UNSUPPORTED_FORMAT: 'unsupported-format',
  INVALID_INPUT: 'invalid-input',
  OUTPUT_WRITE_FAILED: 'output-write-failed',
})

const CODES = LOCAL_CONVERT_ERROR_CODES

/** 带稳定 `code` 的本地转换失败；`cause` 保留原始异常便于排查。 */
export class LocalConvertError extends Error {
  constructor(code, message, { cause } = {}) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'LocalConvertError'
    this.code = code
  }
}

function fail(code, message, options) {
  throw new LocalConvertError(code, message, options)
}

function coerceBytes(bytes) {
  if (Buffer.isBuffer(bytes)) return bytes
  if (bytes instanceof Uint8Array) return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes instanceof ArrayBuffer) return Buffer.from(bytes)
  if (typeof bytes === 'string') return Buffer.from(bytes, 'utf8')
  return null
}

function decodeUtf8(bytes, code, label) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
  } catch (error) {
    fail(code, `${label} 不是有效的 UTF-8 文本`, { cause: error })
  }
}

function normalizeMarkdown(markdown) {
  const text = String(markdown ?? '')
    .replace(/\r\n?/g, '\n')
    .trim()
  return text === '' ? '' : `${text}\n`
}

/* ── XHTML／HTML → Markdown ────────────────────────────────────────────────── */

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decodeXmlEntities(text) {
  return String(text).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, body) => {
    if (body.startsWith('#')) {
      const code = body[1] === 'x' || body[1] === 'X'
        ? Number.parseInt(body.slice(2), 16)
        : Number.parseInt(body.slice(1), 10)
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code)
        } catch {
          return whole
        }
      }
      return whole
    }
    return XML_ENTITIES[body.toLowerCase()] ?? whole
  })
}

function parseXmlAttributes(attributeText) {
  const attributes = {}
  const pattern = /([A-Za-z_][A-Za-z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  for (const match of String(attributeText).matchAll(pattern)) {
    attributes[match[1].toLowerCase()] = decodeXmlEntities(match[2] ?? match[3] ?? '')
  }
  return attributes
}

function scanXmlTags(xml, localName) {
  const pattern = new RegExp(`<(?:[A-Za-z_][\\w.-]*:)?${localName}\\b([^>]*?)(\\/?)>`, 'gi')
  const tags = []
  for (const match of String(xml).matchAll(pattern)) {
    tags.push({ attributes: parseXmlAttributes(match[1]), selfClosing: match[2] === '/' })
  }
  return tags
}

function xmlBlockContent(xml, localName) {
  const openPattern = new RegExp(`<(?:[A-Za-z_][\\w.-]*:)?${localName}\\b([^>]*?)>`, 'i')
  const open = openPattern.exec(xml)
  if (open === null) return null
  if (open[1].trimEnd().endsWith('/')) return ''
  const rest = xml.slice(open.index + open[0].length)
  const closePattern = new RegExp(`</(?:[A-Za-z_][\\w.-]*:)?${localName}\\s*>`, 'i')
  const close = closePattern.exec(rest)
  return close === null ? rest : rest.slice(0, close.index)
}

function collectTableRows(table) {
  const rows = []
  const visit = (element) => {
    for (const child of Array.from(element.childNodes ?? [])) {
      if (child.nodeType !== 1) continue
      if (child.nodeName === 'TABLE') continue
      if (child.nodeName === 'TR') {
        rows.push(child)
        continue
      }
      visit(child)
    }
  }
  visit(table)
  return rows
}

function collectRowCells(row) {
  return Array.from(row.childNodes ?? []).filter(
    (child) => child.nodeType === 1 && (child.nodeName === 'TD' || child.nodeName === 'TH'),
  )
}

function escapeTableCell(text) {
  return text.replace(/\r?\n+/g, '<br>').replace(/\|/g, '\\|').trim()
}

function markdownImage(alt, src, title) {
  const safeAlt = alt.replace(/([[\]])/g, '\\$1')
  const titlePart = typeof title === 'string' && title !== ''
    ? ` "${title.replace(/"/g, '\\"')}"`
    : ''
  // 有空白的地址用尖括号包起来（CommonMark 允许），否则括号和空格会截断链接。
  const destination = /[\s<>]/.test(src)
    ? `<${src.replace(/</g, '%3C').replace(/>/g, '%3E')}>`
    : src.replace(/\)/g, '%29')
  return `![${safeAlt}](${destination}${titlePart})`
}

function createXhtmlConverter(resolveImage) {
  const service = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
  })
  // 样式／脚本不进正文；class、inline style、字体样式本来就不会被 Turndown 输出。
  service.remove(['script', 'style', 'noscript', 'template', 'head', 'title', 'link', 'meta'])

  // 注音只留基字：ADR-0077 决策 4 要的是正文可读，不是读音标注。
  service.addRule('local-ruby-reading', {
    filter: ['rt', 'rp'],
    replacement: () => '',
  })

  service.addRule('local-table', {
    filter: 'table',
    replacement: (_content, node) => {
      const rows = collectTableRows(node)
      if (rows.length === 0) return ''
      const matrix = rows.map((row) => collectRowCells(row).map((cell) => {
        // 单元格里复用同一个转换器，图片解析器与行内格式才能和正文保持一致。
        return escapeTableCell(service.turndown(cell.innerHTML ?? ''))
      }))
      const width = Math.max(1, ...matrix.map((row) => row.length))
      const pad = (row) => [...row, ...Array(Math.max(0, width - row.length)).fill('')]
      const line = (row) => `| ${pad(row).join(' | ')} |`
      const separator = `| ${Array(width).fill('---').join(' | ')} |`
      return `\n\n${line(matrix[0])}\n${separator}\n${matrix.slice(1).map(line).join('\n')}\n\n`
    },
  })

  service.addRule('local-image', {
    filter: 'img',
    replacement: (_content, node) => {
      const rawSrc = String(node.getAttribute('src') ?? '').trim()
      if (rawSrc === '') return ''
      const resolved = typeof resolveImage === 'function' ? resolveImage(rawSrc, node) : rawSrc
      const src = typeof resolved === 'string' && resolved !== '' ? resolved : rawSrc
      return markdownImage(
        String(node.getAttribute('alt') ?? ''),
        src,
        node.getAttribute('title') ?? undefined,
      )
    },
  })

  return service
}

/**
 * 单个 XHTML／HTML 文档 → Markdown 文本。
 * epub 的每个 spine 文档与 `.html`／`.htm`／`.xhtml` 输入都走这一个函数（不写第二套转换器）。
 * @param {string} xhtml
 * @param {{ resolveImage?: (rawSrc: string, node: unknown) => string | undefined }} [options]
 * @returns {string}
 */
export function xhtmlToMarkdown(xhtml, { resolveImage } = {}) {
  const converter = createXhtmlConverter(resolveImage)
  return normalizeMarkdown(converter.turndown(String(xhtml ?? '')))
}

/* ── zip 内路径与条目 ──────────────────────────────────────────────────────── */

function normalizeZipPath(path) {
  const parts = []
  for (const segment of posixSlashes(path).split('/')) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') {
      parts.pop()
      continue
    }
    parts.push(segment)
  }
  return parts.join('/')
}

function isExternalReference(reference) {
  return /^[A-Za-z][A-Za-z0-9+.-]*:/.test(reference) || reference.startsWith('//')
}

function resolveZipPath(baseDir, href) {
  const withoutSuffix = String(href ?? '').trim().replace(/[?#].*$/, '')
  if (withoutSuffix === '' || isExternalReference(withoutSuffix)) return null
  let decoded = withoutSuffix
  try {
    decoded = decodeURIComponent(withoutSuffix)
  } catch {
    // 坏的百分号编码按原样处理，交给条目查找决定找不找得到。
  }
  if (decoded.startsWith('/')) return normalizeZipPath(decoded)
  const joined = baseDir === '' || baseDir === '.' ? decoded : `${baseDir}/${decoded}`
  return normalizeZipPath(joined)
}

function mapZipEntries(zip) {
  const entries = new Map()
  const lower = new Map()
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue
    const name = normalizeZipPath(entry.entryName)
    if (!entries.has(name)) entries.set(name, { entry, name })
    const key = name.toLowerCase()
    if (!lower.has(key)) lower.set(key, name)
  }
  return { entries, lower }
}

function findZipEntry(index, path) {
  if (typeof path !== 'string' || path === '') return null
  const exact = index.entries.get(path)
  if (exact !== undefined) return exact
  // 现实里的 epub 偶尔 href 大小写与条目名不一致；精确找不到时再按小写兜一次。
  const lowered = index.lower.get(path.toLowerCase())
  return lowered === undefined ? null : index.entries.get(lowered)
}

function readZipEntryBytes(entryInfo) {
  try {
    return entryInfo.entry.getData()
  } catch (error) {
    fail(CODES.CORRUPT_ZIP, `epub 的 zip 条目读不出：${entryInfo.name}`, { cause: error })
  }
}

function openEpubZip(bytes) {
  let zip
  try {
    zip = new AdmZip(bytes)
    zip.getEntries()
  } catch (error) {
    fail(CODES.CORRUPT_ZIP, 'epub 不是可读的 zip 包（结构损坏或缺少中央目录）', { cause: error })
  }
  return zip
}

function uniqueImageName(entryPath, usedNames) {
  const raw = posix.basename(entryPath)
  let base = raw
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^\.+/, '')
  if (base === '') base = 'image'
  const dot = base.lastIndexOf('.')
  const stem = dot > 0 ? base.slice(0, dot) : base
  const extension = dot > 0 ? base.slice(dot) : ''
  let candidate = base
  let counter = 2
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${stem}-${counter}${extension}`
    counter += 1
  }
  usedNames.add(candidate.toLowerCase())
  return candidate
}

/* ── EPUB（OCF／OPF spine）────────────────────────────────────────────────── */

function parseContainerRootfile(containerXml) {
  const rootfiles = scanXmlTags(containerXml, 'rootfile')
  const withPath = rootfiles.filter((tag) => (tag.attributes['full-path'] ?? '') !== '')
  if (withPath.length === 0) return null
  const preferred = withPath.find(
    (tag) => (tag.attributes['media-type'] ?? '').toLowerCase() === 'application/oebps-package+xml',
  )
  return (preferred ?? withPath[0]).attributes['full-path']
}

function parseOpf(opfXml) {
  const xml = opfXml.replace(/<!--[\s\S]*?-->/g, '')
  if (!/<(?:[A-Za-z_][\w.-]*:)?package\b/i.test(xml)) {
    fail(CODES.INVALID_OPF, 'epub 的 OPF 不是有效的 package 文档')
  }
  const manifestBody = xmlBlockContent(xml, 'manifest')
  if (manifestBody === null) {
    fail(CODES.INVALID_OPF, 'epub 的 OPF 缺少 manifest')
  }
  const manifest = new Map()
  for (const tag of scanXmlTags(manifestBody, 'item')) {
    const id = tag.attributes.id
    const href = tag.attributes.href
    if (!id || !href || manifest.has(id)) continue
    manifest.set(id, {
      id,
      href,
      mediaType: tag.attributes['media-type'] ?? '',
      properties: tag.attributes.properties ?? '',
    })
  }
  const spineBody = xmlBlockContent(xml, 'spine')
  if (spineBody === null) {
    fail(CODES.MISSING_SPINE, 'epub 的 OPF 没有 spine')
  }
  const idrefs = scanXmlTags(spineBody, 'itemref')
    .map((tag) => tag.attributes.idref)
    .filter((idref) => typeof idref === 'string' && idref !== '')
  if (idrefs.length === 0) {
    fail(CODES.MISSING_SPINE, 'epub 的 spine 为空，没有可转换的正文文档')
  }
  const spine = idrefs.map((idref) => {
    const item = manifest.get(idref)
    if (item === undefined) {
      fail(CODES.MISSING_DOCUMENT, `epub 的 spine 引用了 manifest 里不存在的文档：${idref}`)
    }
    return item
  })
  return { manifest, spine }
}

function epubToConversion(bytes) {
  const zip = openEpubZip(bytes)
  const index = mapZipEntries(zip)

  // 加密在结构探完后就判：DRM／加密的 epub 结构可能完好，用户要做的是换版本，不是重新下载。
  // 识别粒度按「只要有 encryption.xml 就按加密拒」取 fail-closed——字体混淆也会进这里，
  // 但底线是正文读不出来时绝不静默产出空稿（ADR-0077 决策 5、spec §10）。
  if (findZipEntry(index, 'META-INF/encryption.xml') !== null) {
    fail(CODES.DRM_ENCRYPTED, '该 epub 带 DRM 加密，工作台解不开，请换一份可读的版本')
  }

  const containerEntry = findZipEntry(index, 'META-INF/container.xml')
  if (containerEntry === null) {
    fail(CODES.MISSING_CONTAINER, 'epub 缺少 META-INF/container.xml，读不到 OPF 路径')
  }
  const containerXml = decodeUtf8(
    readZipEntryBytes(containerEntry),
    CODES.INVALID_CONTAINER,
    'META-INF/container.xml',
  )
  const rootfile = parseContainerRootfile(containerXml)
  if (rootfile === null) {
    fail(CODES.INVALID_CONTAINER, 'epub 的 META-INF/container.xml 没有可用的 rootfile')
  }
  const opfPath = resolveZipPath('', rootfile)
  const opfEntry = opfPath === null ? null : findZipEntry(index, opfPath)
  if (opfEntry === null) {
    fail(CODES.MISSING_OPF, `epub 的 OPF 不在包里：${rootfile}`)
  }
  const opfXml = decodeUtf8(readZipEntryBytes(opfEntry), CODES.INVALID_OPF, opfPath)
  const { spine } = parseOpf(opfXml)

  const opfDir = posix.dirname(opfPath) === '.' ? '' : posix.dirname(opfPath)
  const images = new Map()
  const usedImageNames = new Set()
  const parts = []

  for (const item of spine) {
    const documentPath = resolveZipPath(opfDir, item.href)
    if (documentPath === null) {
      fail(CODES.MISSING_DOCUMENT, `epub 的 spine 文档路径不可解析：${item.href}`)
    }
    const documentEntry = findZipEntry(index, documentPath)
    if (documentEntry === null) {
      fail(CODES.MISSING_DOCUMENT, `epub 的 spine 文档不在包里：${documentPath}`)
    }
    const xhtml = decodeUtf8(
      readZipEntryBytes(documentEntry),
      CODES.INVALID_DOCUMENT,
      documentPath,
    )
    const documentDir = posix.dirname(documentPath) === '.' ? '' : posix.dirname(documentPath)
    const resolveImage = (rawSrc) => {
      const target = resolveZipPath(documentDir, rawSrc)
      if (target === null) return undefined
      const imageEntry = findZipEntry(index, target)
      if (imageEntry === null) return undefined
      const existing = images.get(imageEntry.name)
      if (existing !== undefined) return existing.relPath
      const relPath = `images/${uniqueImageName(imageEntry.name, usedImageNames)}`
      images.set(imageEntry.name, { relPath, data: readZipEntryBytes(imageEntry) })
      return relPath
    }
    const markdown = xhtmlToMarkdown(xhtml, { resolveImage })
    if (markdown !== '') parts.push(markdown.trim())
  }

  const markdown = normalizeMarkdown(parts.join('\n\n'))
  if (markdown === '') {
    fail(CODES.EMPTY_OUTPUT, 'epub 转换后没有可读的正文（零内容）')
  }
  return { markdown, images: [...images.values()] }
}

function htmlToConversion(bytes, label) {
  const text = decodeUtf8(bytes, CODES.INVALID_DOCUMENT, label)
  const markdown = xhtmlToMarkdown(text)
  if (markdown === '') {
    fail(CODES.EMPTY_OUTPUT, `${label} 转换后没有可读的正文`)
  }
  return { markdown, images: [] }
}

function normalizeFormat(format, fileName) {
  const raw = typeof format === 'string' && format.trim() !== '' ? format : fileName
  if (typeof raw !== 'string' || raw.trim() === '') return null
  const extension = raw.trim().toLowerCase().replace(/^.*[\\/]/, '').split('.').pop()
  if (extension === 'epub') return 'epub'
  if (extension === 'html' || extension === 'htm' || extension === 'xhtml') return 'html'
  return null
}

function writeConversionOutput(outDir, conversion) {
  const createdFiles = []
  const createdDirectories = []
  // 清理只许碰本次自己落下的东西：先过一遍相对路径复核，别让拼接错误把删除带到 outDir 外。
  const assertInsideOutputDirectory = (base, target) => {
    const relativePath = relative(resolve(base), resolve(target))
    if (relativePath === '' || relativePath === '..' || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
      throw new Error(`清理目标不在输出目录内：${target}`)
    }
  }
  try {
    mkdirSync(outDir, { recursive: true })
    for (const image of conversion.images) {
      if (!image.relPath.startsWith('images/') || image.relPath.includes('..')) {
        throw new Error(`图片落点越界：${image.relPath}`)
      }
      const target = join(outDir, ...image.relPath.split('/'))
      const directory = dirname(target)
      if (!existsSync(directory)) {
        mkdirSync(directory, { recursive: true })
        createdDirectories.push(directory)
      }
      writeFileSync(target, image.data)
      createdFiles.push(target)
    }
    const mdPath = join(outDir, 'full.md')
    writeFileSync(mdPath, conversion.markdown)
    createdFiles.push(mdPath)
  } catch (error) {
    for (const file of createdFiles) {
      try {
        assertInsideOutputDirectory(outDir, file)
        rmSync(file, { force: true })
      } catch {
        // 清理失败不覆盖原始写盘错误。
      }
    }
    for (const directory of createdDirectories.reverse()) {
      try {
        assertInsideOutputDirectory(outDir, directory)
        rmdirSync(directory)
      } catch {
        // 目录里还有别人的文件时留着，只删自己新建且已空的目录。
      }
    }
    fail(CODES.OUTPUT_WRITE_FAILED, `写入转换稿失败：${error?.message ?? error}`, { cause: error })
  }
}

/**
 * 把一个本地格式文件转成转换稿并写入 `outDir`。
 *
 * @param {{
 *   format?: string,
 *   fileName?: string,
 *   bytes: Buffer | Uint8Array | ArrayBuffer | string,
 *   outDir: string,
 * }} input
 *   `format` 认 `epub`／`html`／`htm`／`xhtml`（可带点，也可省略而从 `fileName` 取后缀）。
 * @returns {{ format: string, md: 'full.md', markdown: string, images: string[] }}
 *   `md` 相对 `outDir`；`images` 是相对 `outDir` 的落盘图片路径。失败时抛 `LocalConvertError`。
 */
export function convertLocalMaterial({ format, fileName, bytes, outDir } = {}) {
  const normalizedFormat = normalizeFormat(format, fileName)
  if (normalizedFormat === null) {
    const shown = typeof format === 'string' && format.trim() !== ''
      ? format
      : (typeof fileName === 'string' && fileName.trim() !== '' ? fileName : String(format ?? ''))
    fail(CODES.UNSUPPORTED_FORMAT, `不支持的本地转换格式：${shown}`)
  }
  if (typeof outDir !== 'string' || outDir.trim() === '') {
    fail(CODES.INVALID_INPUT, '缺少转换稿输出目录（outDir）')
  }
  const buffer = coerceBytes(bytes)
  if (buffer === null) {
    fail(CODES.INVALID_INPUT, '缺少要转换的文件字节（bytes）')
  }
  const label = typeof fileName === 'string' && fileName.trim() !== '' ? fileName : normalizedFormat
  const conversion = normalizedFormat === 'epub'
    ? epubToConversion(buffer)
    : htmlToConversion(buffer, label)
  writeConversionOutput(outDir, conversion)
  return {
    format: normalizedFormat,
    md: 'full.md',
    markdown: conversion.markdown,
    images: conversion.images.map((image) => image.relPath),
  }
}
