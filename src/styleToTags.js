// Rich text editors and chats (Slack, Google Docs, Notion) mark emphasis with inline styles
// instead of tags, so it has to become a tag before `style` is dropped with the other noise

const isBold = (weight) => weight === 'bold' || weight === 'bolder' || Number(weight) >= 600

const decorations = (style) => `${style.textDecorationLine} ${style.textDecoration}`

// `implied` lists where the emphasis is already there (a heading is bold, a link is underlined),
// and `undone` catches tags whose style cancels them, like Google Docs wrapping the whole
// selection in `<b style="font-weight:normal">`
const EMPHASES = [
  {
    tag: 'strong',
    tags: ['b', 'strong'],
    implied: 'b, strong, h1, h2, h3, h4, h5, h6, th',
    applied: (style) => isBold(style.fontWeight),
    undone: (style) => style.fontWeight !== '' && !isBold(style.fontWeight),
  },
  {
    tag: 'em',
    tags: ['i', 'em'],
    implied: 'i, em',
    applied: (style) => /italic|oblique/.test(style.fontStyle),
    undone: (style) => style.fontStyle === 'normal',
  },
  {
    tag: 'u',
    tags: ['u', 'ins'],
    implied: 'u, ins, a',
    applied: (style) => decorations(style).includes('underline'),
    undone: (style) => decorations(style).includes('none'),
  },
  {
    tag: 's',
    tags: ['s', 'del', 'strike'],
    implied: 's, del, strike',
    applied: (style) => decorations(style).includes('line-through'),
    undone: (style) => decorations(style).includes('none'),
  },
]

const wrapChildren = (element, tag) => {
  const wrapper = element.ownerDocument.createElement(tag)
  wrapper.append(...element.childNodes)
  element.append(wrapper)
}

// Document order, so an outer bold is already a tag when a bold child asks whether it is implied
export const styleToTags = (root) => {
  for (const element of root.querySelectorAll('[style]')) {
    const { style } = element
    const undone = EMPHASES.find(({ tags, undone }) => tags.includes(element.localName) && undone(style))
    if (undone) {
      element.replaceWith(...element.childNodes)
      continue
    }
    if (!element.hasChildNodes()) continue
    for (const { tag, implied, applied } of EMPHASES)
      if (applied(style) && !element.closest(implied)) wrapChildren(element, tag)
  }
}
