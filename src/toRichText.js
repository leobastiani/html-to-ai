import { BLOCK_ELEMENTS, INLINE_MARKERS, KEPT_AS_HTML, link, outerHtml, splitSpaces, table } from './toMarkdown.js'

// Markdown markers, but line breaks follow what the reader saw: a `div` is a line, a `<br>` is
// a line break and empty lines stay. Chats and editors (Slack, Google Docs) build messages with
// a `div` per line, which Markdown would turn into a paragraph per line.

// Elements with a vertical margin by default, which reads as an empty line around them
const PARAGRAPHS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'blockquote', 'hr', 'table', 'ul', 'ol'])

const createWriter = () => {
  let text = ''
  const trimLineEnd = () => {
    text = text.replace(/[ \t]+$/, '')
  }
  return {
    get length() {
      return text.length
    },
    get text() {
      return text
    },
    // Markup written as is (prefixes, fences, tables)
    write(chunk) {
      text += chunk
    },
    // Text from the page: whitespace collapses like the browser does when rendering
    words(chunk) {
      const collapsed = chunk.replace(/\s+/g, ' ')
      text += text === '' || /\s$/.test(text) ? collapsed.trimStart() : collapsed
    },
    newline() {
      trimLineEnd()
      text += '\n'
    },
    // Ensures `count` line breaks before what comes next, counting the ones already there,
    // so nested blocks don't stack empty lines
    breakLines(count) {
      trimLineEnd()
      if (!text) return
      const missing = count - text.match(/\n*$/)[0].length
      if (missing > 0) text += '\n'.repeat(missing)
    },
    // Removes and returns what was written since `start`, to be wrapped by the caller
    take(start) {
      const taken = text.slice(start)
      text = text.slice(0, start)
      return taken
    },
  }
}

const renderChildren = (node, out, depth) => node.childNodes.forEach((child) => render(child, out, depth))

const capture = (node, out, depth) => {
  const start = out.length
  renderChildren(node, out, depth)
  return out.take(start)
}

const renderList = (list, out, depth) => {
  const gap = list.parentElement?.closest('li') ? 1 : 2
  out.breakLines(gap)
  let index = 0
  for (const child of list.childNodes) {
    if (child.nodeType === Node.ELEMENT_NODE && child.localName === 'li') {
      index += 1
      out.breakLines(1)
      out.write(`${'  '.repeat(depth)}${list.localName === 'ol' ? `${index}. ` : '- '}`)
      renderChildren(child, out, depth + 1)
    } else render(child, out, depth)
  }
  out.breakLines(gap)
}

// Links and emphasis wrap only their content, leaving the spaces around it outside
const renderWrapped = (element, out, depth, wrap) => {
  const [lead, content, trail] = splitSpaces(capture(element, out, depth))
  const text = content || element.getAttribute('aria-label')
  if (text) out.write(`${lead}${wrap(text)}${trail}`)
  else out.write(lead + trail)
}

const render = (node, out, depth = 0) => {
  if (node.nodeType === Node.TEXT_NODE) return out.words(node.textContent)
  if (node.nodeType === Node.COMMENT_NODE) {
    out.breakLines(1)
    out.write(`<!--${node.textContent}-->`)
    return out.breakLines(1)
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return

  const tag = node.localName
  if (tag === 'br') return out.newline()
  if (tag === 'img') return out.words(`![${node.getAttribute('alt') ?? ''}](${node.getAttribute('src') ?? ''})`)
  if (KEPT_AS_HTML.has(tag)) return out.words(outerHtml(node))
  if (tag === 'ul' || tag === 'ol') return renderList(node, out, depth)
  if (tag === 'a' && node.hasAttribute('href'))
    return renderWrapped(node, out, depth, (content) => link(node.getAttribute('href'), content))
  if (INLINE_MARKERS[tag]) {
    const [open, close] = INLINE_MARKERS[tag]
    return renderWrapped(node, out, depth, (content) => `${open}${content}${close}`)
  }

  const gap = PARAGRAPHS.has(tag) ? 2 : 1
  const block = gap === 2 || BLOCK_ELEMENTS.has(tag)
  if (block) out.breakLines(gap)
  if (/^h[1-6]$/.test(tag)) out.write(`${'#'.repeat(Number(tag[1]))} `)

  if (tag === 'pre') out.write(`\`\`\`\n${node.textContent.replace(/\n$/, '')}\n\`\`\``)
  else if (tag === 'hr') out.write('---')
  else if (tag === 'table') out.write(table(node))
  else if (tag === 'blockquote') {
    const quoted = capture(node, out, depth).trim()
    out.write(quoted.split('\n').map((line) => `> ${line}`.trimEnd()).join('\n'))
  } else {
    const start = out.length
    renderChildren(node, out, depth)
    if (out.length === start && node.hasAttribute('aria-label')) out.words(node.getAttribute('aria-label'))
  }

  if (block) out.breakLines(gap)
}

export const toRichText = (root) => {
  const out = createWriter()
  renderChildren(root, out, 0)
  return out.text.trim()
}
