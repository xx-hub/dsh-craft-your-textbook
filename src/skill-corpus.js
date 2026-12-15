/**
 * 造书语料作为技能条目（ADR-0060）。
 *
 * 语料正文只有一份：`resources/references/**`。本模块只加一层「按名字取」的地址层——
 * `list()` 枚举盘上带 frontmatter 的 md，`get()` 现读同一份并剥掉头部。
 *
 * 入口正文也只有一份：`resources/SKILL.md`。本模块**同时**把它注册成一条入口条目
 * （`name`／`description`／`whenToUse`／`invocation` 逐字取自它自己的 frontmatter，正文就是它剥掉
 * frontmatter 后的正文）。⛔ 不复制正文、⛔ 不生成语料 SKILL.md 副本、⛔ 不另写第二份名单。
 *
 * **为什么入口条目也要落在这里**：一条正文只有一个家，这个家就是包内的 `resources/SKILL.md`。
 * 以前 dsh 读的是家仓安装视图里那份手工展开的副本，与这个家一分家就各自漂：用户读到过期正文，
 * 而改的人以为只改一处就够了。⛔ 不在这里摘录、转写或生成第二份——`get()` 读的就是这个家；
 * 谁要改入口正文，改的是同一份文件，dsh 下次取到的就是新的。
 *
 * 二期：`resources/references/subagent-prompts/` 的 12 份派单/子代理模板
 * 也在同一个枚举面里——它们是「机器每次拼」的那一批，定 B 档（目录隐藏、人可斜杠）；⛔ 不设 C。
 * 剥头规则只有一份（`src/frontmatter.js`）：条目 `get()` 与唯一机器读口 `content-lib.js` 的
 * `readResource()` 都过它；派单拼装只吃 `readResource()` 给的正文，⛔ 不另写一份剥法、也不留副本。
 * ⚠️ 枚举本身是递归的（一期起就覆盖 `forms/`／`patterns/` 这些子目录），二期只是**确认**这 12 份
 * 与别的语料同一张表、同一条读口；判据在 `test/test-skill-corpus.mjs`，⛔ 不靠这句注释。
 *
 * 注册点在 preset 层：`preset/textbook.patch.yml` 挂 `dsh-craft-your-textbook/skill-corpus`
 * （挂在 `textbook-workflow` 会落进 bundle 层＝全局层，见 ADR-0060 决策 3）。
 */
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { splitFrontmatter } from './frontmatter.js'

export const name = 'textbook-skill-corpus'

/**
 * 用到的宿主服务：`apply()` 里要 `ctx.skills.registerProvider()`。
 * 不声明这一行，挂载期取 `ctx.skills` 会抛 `cannot get property "skills" without inject`，
 * 整条造书模式随之被判 `broken`（2026-11-30 实测）。
 */
export const inject = ['skills']

/** 注册名：宿主里唯一，用来在日志与判据里点名这批条目。 */
export const PROVIDER = 'dsh-craft-your-textbook-corpus'

/** 语料根：包根下的 `resources/references/`。 */
export const CORPUS_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'resources', 'references')

/** 名字规则（ADR-0060 决策 2）：`cyt-` ＋ 文件名去 `.md`；`README.md` 用父目录补成 `<父目录>-readme`。 */
export function corpusSkillName(relPath) {
  const parts = relPath.split('/')
  const base = parts[parts.length - 1].replace(/\.md$/, '')
  const stem = base.toLowerCase() === 'readme' ? `${parts[parts.length - 2]}-readme` : base
  return `cyt-${stem.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`
}

/**
 * 递归列出语料根下的 `.md`（跳过点目录、`node_modules`、`__pycache__`）。
 *
 * ⚠️ 递归是**有意的**，不是顺带：二期要求 `subagent-prompts/` 12 份也在同一张条目表里，
 * 它们与根级语料走同一条枚举路径——`forms/`／`patterns/` 本来就在同一层递归里。
 * @param {string} [root]
 * @returns {Promise<string[]>} 绝对路径，按字典序
 */
export async function listCorpusFiles(root = CORPUS_ROOT) {
  /** @type {string[]} */
  const out = []
  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '__pycache__') continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) await walk(full)
      else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full)
    }
  }
  await walk(root)
  return out.sort()
}

/**
 * 入口正文的路径：与语料根同属一个 `resources/` 目录的 `SKILL.md`（包内共享正文的唯一的家）。
 * 从 `root` 派生而不是另立一个常量：测试给 `createCorpusProvider()` 换一棵假树时，
 * 语料与入口正文必须一起换——否则反证会悄悄读到真文件。
 * @param {string} root
 */
function entrySkillFile(root) {
  return join(dirname(root), 'SKILL.md')
}

/**
 * 盘上一份 md → 候选条目；`name`／`description` 是入选门槛，其余元数据原样带上。
 * 入口正文与语料走**同一条**路：剥头只有 `frontmatter.js` 的 `splitFrontmatter` 一处，
 * ⛔ 不给入口正文另写一份剥法、也不缓存第二份正文。
 * @param {string} file 绝对路径
 * @returns {Promise<object|null>} 头部缺 `name` 或 `description` 时回来 `null`
 */
async function readCandidate(file) {
  const text = await readFile(file, 'utf8')
  const { meta } = splitFrontmatter(text)
  const skillName = typeof meta.name === 'string' ? meta.name : ''
  const description = typeof meta.description === 'string' ? meta.description : ''
  if (skillName === '' || description === '') return null
  return {
    name: skillName,
    description,
    ...(typeof meta.whenToUse === 'string' && meta.whenToUse !== '' ? { whenToUse: meta.whenToUse } : {}),
    invocation: {
      modelInvocable: meta['disable-model-invocation'] !== true,
      userInvocable: meta['user-invocable'] !== false,
    },
    provider: PROVIDER,
    source: 'custom',
    rank: 350,
    locator: { path: file },
    /** @type {{kind: 'directory', path: string}} */
    resourceBase: { kind: 'directory', path: dirname(file).split(sep).join('/') },
  }
}

/**
 * 纯函数式的 provider：不碰 ctx，测试可直接用。
 * @param {string} [root] 语料根；入口正文取同一 `resources/` 目录下的 `SKILL.md`
 */
export function createCorpusProvider(root = CORPUS_ROOT) {
  return {
    name: PROVIDER,
    async list() {
      /** @type {object[]} */
      const candidates = []
      for (const file of await listCorpusFiles(root)) {
        const candidate = await readCandidate(file)
        if (candidate !== null) candidates.push(candidate)
      }
      // 入口条目排语料之后：原有语料条目的名字／描述／正文／相对次序一条都不动。
      const entry = await readCandidate(entrySkillFile(root))
      if (entry !== null) candidates.push(entry)
      return candidates
    },
    /**
     * @param {{locator: {path: string}}} candidate
     */
    async get(candidate) {
      const text = await readFile(candidate.locator.path, 'utf8')
      const { meta, body } = splitFrontmatter(text)
      if (typeof meta.name !== 'string' || meta.name === '') return undefined
      return {
        name: meta.name,
        description: typeof meta.description === 'string' ? meta.description : '',
        ...(typeof meta.whenToUse === 'string' && meta.whenToUse !== '' ? { whenToUse: meta.whenToUse } : {}),
        invocation: {
          modelInvocable: meta['disable-model-invocation'] !== true,
          userInvocable: meta['user-invocable'] !== false,
        },
        provider: PROVIDER,
        source: 'custom',
        content: body,
      }
    },
  }
}

/** 宿主插件入口：挂在 preset 层，注册落进该 preset 的 scope。 */
export function apply(ctx) {
  ctx.skills.registerProvider(() => createCorpusProvider())
}
