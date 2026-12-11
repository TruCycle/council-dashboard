// Rule R-23 (read only), the parsed part of the check. See check-r23.mjs.
//
// The line rules of check-r23.mjs read one line at a time. This file reads
// the syntax tree of each script file under web/src (TypeScript compiler
// API), so a name split over lines, built from strings or reached through an
// alias is still seen. The rules are an allow-list:
//
// - Globals. `window`, `document`, `navigator`, `location`, `globalThis`,
//   `self`, `top`, `parent`, `frames` and `opener` are used only as
//   `<global>.<name>`, with a fixed name, and only the paths of GLOBAL_PATHS.
//   No computed access, no alias, no other path. Only `document.title` may be
//   set.
// - Network. `fetch` is a direct call in a file of web/src/data/ only. The
//   address is a fixed same-origin `data/` path. The init object may hold
//   only `credentials: 'same-origin'`, `cache`, `headers` with `accept`, and
//   `signal`. The one exception is the upload POST of data/upload.ts. No
//   other request API (XMLHttpRequest, sendBeacon, WebSocket, EventSource,
//   workers, service workers, dynamic import, eval, `new Function`).
// - Upload exception. `sendUpload` is imported only by parts/UploadForm.tsx.
//   `UploadForm` is rendered only under a check of UPLOADS_ENABLED, imported
//   from flags.ts. Neither is exported again.
// - Elements. No form control (one file input in UploadForm.tsx), no
//   element that makes a request (img only with an imported local asset),
//   `a href` only to a fixed same-origin path, no request attribute, no
//   spread of props on an element (except parts/Button.tsx), no tag name
//   from a variable. `<button>` has `type="button"`.
// - Strings. A string built from parts (`'fo' + 'rm'`) is folded. A folded
//   name of a request API, a request attribute or a blocked tag fails. A
//   folded or literal outside address, or an `/upload` path outside the
//   upload module, fails. A CSS `url(...)` that is not a fixed string fails.
// - Calls. A member is called only by a fixed name: `form[k]()` fails.
// - Labels. The text of a control (button, link, role=button, aria-label,
//   title) may not hold an item action verb (CONTROL_VERB).
//
// Review 5 (SF-A) closes whole classes, not single patterns:
// - Computed keys. The key of `o[k]` is a string or number literal, a name
//   declared in the file (not an import, not a constant built from parts), a
//   member chain of such a name (`L[r.id]`), another such access, or number
//   arithmetic (`xs[i - 1]`). Nothing else. A computed property name
//   (`{ [k]: v }`, also in destructuring) must be a literal.
// - Members. FORBIDDEN_MEMBERS reach a window, a document, a constructor or a
//   prototype, or call a function with another `this` (`.call`, `.apply`,
//   `.bind`). They fail as `.name` and as `['name']`. `x.open()` fails.
// - Global paths match an entry of GLOBAL_PATHS exactly.
// - No getter or setter, no tagged template.
// - Element factories. `createElement`, `cloneElement`, `jsx` and similar may
//   not be imported, destructured or used other than as a direct call.
// - A write method name (`'post'`, `'PUT'`, ...) fails outside the upload module.
// - CSS. A string with url(), image-set(), image() or cross-fade() must be a
//   fixed relative address. Built at run time, it fails.
// - Folding reads `const` arrays (`parts.join('')`) and, when the whole web
//   folder is checked, exported constants of other modules (collectConstants).
// - A `to` route built at run time starts with `/` (not `//`) or `#`.
//
// Review 6 (SF-1): a property set through an object copy.
// - `Object.assign(el, { ping: u })` sets `el.ping`. Each source of
//   Object.assign is an object literal of fixed keys (no spread, no computed
//   key, no getter), and no key is a request property, a request attribute,
//   an HTML sink, `type` or an `on…` handler. Only a merge into a new object
//   literal (`Object.assign({}, a, b)`) may copy from a name.
// - Object.assign is used only as a direct call; the global `Object` only as
//   `Object.<name>`. `Object.defineProperty`, `Object.defineProperties` and
//   `Reflect` (so `Reflect.set`) fail by the member and name rules above.
//
// Review 7 (SF-1): a link address set in parts, or through an Attr node.
// - LINK_PARTS (`host`, `hostname`, `protocol`, `port`, `pathname`, `search`,
//   `hash`, `username`, `password`, `href`) are not set: not by `=`, a
//   compound or logical assignment, a destructuring target or a loop
//   variable, and not as a key of an Object.assign copy.
// - ATTR_MEMBERS (`attributes`, `getAttributeNode`, `getNamedItem`, ...)
//   reach an Attr node, whose `value` sets the attribute. They are not used.
//
// Review 8 (SF-1): markup from an HTML parser, and SVG animation of an address.
// - REQUEST_NAMES also holds the parsers and markup sinks (`DOMParser`,
//   `parseFromString`, `setHTMLUnsafe`, `parseHTMLUnsafe`, `setHTML`,
//   `createHTMLDocument`, `Range`, `execCommand`, ...) and `pushState` and
//   `replaceState`. A request name fails as a destructured key too.
// - ANIMATION_TAGS (`animate`, `set`, `animateMotion`, `animateTransform`,
//   ...) fail as elements. `attributeName` is a request attribute.
// - `setAttributeNS` is checked by the local name too: `x:href` is `href`.
//
// Review 9 (SF-1): an address that the URL parser turns into `//host`.
// - The fixed text of a link, route or data address has no C0 control
//   character, space, DEL or backslash (the parser drops tab, LF and CR), and
//   no `?` (a route may have a query). This holds for the text as parsed and
//   as written; a JSX attribute string has no `&` (an entity). No fixed text
//   holds `//`. `import.meta.env.BASE_URL` counts as `/`.
// - The fixed start, before the first part known only at run time, is `/` and
//   one more character that is not `/`, or `#`. So `/${x}/host` and
//   `${BASE_URL}/host` fail. In a link or a route, no text right after a
//   run-time part starts with `/`.
//
// Review 9 (SF-2): navigation in code.
// - `navigation` and `history` are GLOBALS with no allowed path. `navigate`
//   is a forbidden member name. From react-router-dom only ROUTER_NAMES may be
//   imported (no `useNavigate`, no namespace or default import, no `export *`).
//
// Review 9 (SF-3): Leaflet HTML string sinks.
// - From leaflet and react-leaflet only LEAFLET_NAMES and REACT_LEAFLET_NAMES
//   (those of parts/ZoneMap.tsx) may be imported. The global `L` is refused.
// - LEAFLET_SINKS (`divIcon`, `bindPopup`, `bindTooltip`, `setContent`,
//   `attribution`, ...) fail as a member, a destructured key, an object key
//   or a JSX attribute. Only `bindTooltip` of a `document.createElement` node
//   with fixed options passes (isNodeTooltip).
//
// Review 10 SF-1: a write or a call by a key that no rule can read.
// - `o[k] = v` (and `+=`, `??=`, `++`, a destructuring or loop target) needs a
//   number literal key. A string key goes through `o.name`, where the name rules see it.
// - A computed member (`o[k]`, key not a literal) is passed as an argument only
//   to a function of the app (isAppFunction). No call gives a `this` argument
//   (THIS_ARG_INDEX: `forEach(fn, obj)`, `Array.from(xs, fn, obj)`, Leaflet
//   `on(type, fn, obj)`), so `[html].forEach(layer[k], layer)` fails.
// Review 10 SF-2: `parentNode`, `parentElement`, `location`, `write` and
//   `writeln` are forbidden members, also as destructured keys (all of
//   FORBIDDEN_MEMBERS are). The global `location.*` paths stay allowed.
// Review 10 SF-3: `openPopup`, `openTooltip`, `zoomControl`, `zoomInText` and
//   `zoomOutText` are Leaflet sinks. A member `options` fails (Leaflet keeps
//   HTML options there); a write into it and Object.assign onto it fail too.
//   keyName reads a computed literal key (`{ ['attribution']: x }`).
// Review 10 SF-3, SF-4: a spread of props fails on every component (`<Link
//   {...p}>` hides `to`), not only on an element.
// Review 10 SF-5: `link.href = url` passes only in S10Exports.tsx, for
//   `URL.createObjectURL(new Blob([...], { type: 'text/csv…' }))`, with
//   `link.download` set in the same function (isCsvDownload).
//
// Review 11 F-1: a route value from a variable.
// - `Link` of react-router-dom is imported only by parts/AppLink.tsx, which
//   does not export it again. AppLink throws a render error unless `to` is a
//   same-origin path.
// - The `to` (or `…To`, like `definitionTo`) of a component, and the `to` key
//   of an object, is a route value (isRouteValue): a fixed same-origin path
//   (also a `const` of the file, or a template whose fixed start is `/x`), a
//   call of a route helper (ROUTE_HELPERS) imported from web/src/parts, a
//   route constant (ROUTE_CONSTANTS) imported from web/src/parts, a choice
//   (`c ? a : b`) of two route values, or, in a link part only, the forward
//   of its own prop (ROUTE_FORWARDS). A name or a member from props, the
//   environment (`import.meta.env.*`) or the data fails, and so does an object.
// - A route helper returns only fixed same-origin paths. A route constant is one.
import { posix } from 'node:path'
import ts from 'typescript'

// Review 9 SF-2: `navigation` (the Navigation API) and `history` navigate in code. No path of them is allowed.
const GLOBALS = new Set(['window', 'document', 'navigator', 'location', 'globalThis', 'self', 'top', 'parent', 'frames', 'opener', 'navigation', 'history'])
/** Names that are the global object itself. `window.document` is `document`. */
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self'])

/**
 * The global paths that app code may use. A path must be an entry exactly
 * (`document.activeElement.ownerDocument` fails). A path may go on after an
 * entry only when the entry ends in `.`.
 */
const GLOBAL_PATHS = new Set([
  'document.title',
  'document.getElementById',
  'document.querySelector',
  'document.createElement',
  'document.body.append',
  'document.activeElement',
  'document.addEventListener',
  'document.removeEventListener',
  'window.addEventListener',
  'window.removeEventListener',
  'window.matchMedia',
  'window.scrollTo',
  'window.scrollX',
  'window.scrollY',
  'window.innerWidth',
  'window.innerHeight',
  'window.setTimeout',
  'window.clearTimeout',
  'window.requestAnimationFrame',
  'window.cancelAnimationFrame',
  'window.getComputedStyle',
  'window.print',
  'location.pathname',
  'location.search',
  'location.hash',
  'location.origin',
  'navigator.clipboard.writeText',
  'navigator.language',
  'navigator.languages',
  'navigator.onLine',
])
/** The only global path that may be set. */
const GLOBAL_SETTABLE = new Set(['document.title'])

/** Names of request APIs. A use of one (name, property or folded string) fails. */
const REQUEST_NAMES = new Set([
  'XMLHttpRequest',
  'sendBeacon',
  'WebSocket',
  'EventSource',
  'WebTransport',
  'RTCPeerConnection',
  'Worker',
  'SharedWorker',
  'serviceWorker',
  'importScripts',
  'requestSubmit',
  'submit',
  'formAction',
  'formMethod',
  'innerHTML',
  'outerHTML',
  'insertAdjacentHTML',
  'createContextualFragment',
  'srcdoc',
  'srcDoc',
  'dangerouslySetInnerHTML',
  'contentEditable',
  'contenteditable',
  'eval',
  'Function',
  'Reflect',
  'Proxy',
  'fromCharCode',
  'fromCodePoint',
  'atob',
  'Image',
  'Audio',
  'Option',
  'Request',
  'FormData',
  'Navigator',
  'Document',
  'Window',
  'Location',
  'HTMLFormElement',
  'HTMLInputElement',
  'HTMLButtonElement',
  'HTMLAnchorElement',
  'HTMLIFrameElement',
  'HTMLImageElement',
  'HTMLScriptElement',
  'HTMLLinkElement',
  'HTMLObjectElement',
  'HTMLEmbedElement',
  'Element',
  'HTMLElement',
  'Node',
  'EventTarget',
  // Review 8 SF-1: HTML parsers and other ways to put markup in the page.
  'DOMParser',
  'parseFromString',
  'setHTMLUnsafe',
  'parseHTMLUnsafe',
  'setHTML',
  'createHTMLDocument',
  'createDocument',
  'implementation',
  'Range',
  'createRange',
  'execCommand',
  'XSLTProcessor',
  'importNode',
  'adoptNode',
  // A change of the address in code, like location.assign.
  'pushState',
  'replaceState',
])
/** Property names that make a request or put markup in the page when set. */
const REQUEST_PROPERTIES = new Set(['src', 'srcset', 'action', 'formAction', 'method', 'ping', 'poster', 'srcdoc', 'location', 'innerHTML', 'outerHTML', 'background'])
/** Attributes that make a request or a form. Lower case. */
const REQUEST_ATTRIBUTES = new Set([
  'src',
  'srcset',
  'href',
  'xlink:href',
  'xlinkhref',
  'action',
  'formaction',
  'method',
  'formmethod',
  'formtarget',
  'ping',
  'poster',
  'data',
  'srcdoc',
  'contenteditable',
  'background',
  'codebase',
  'manifest',
  'dangerouslysetinnerhtml',
  'form',
  // Review 8 SF-1: the attribute that an SVG animation changes.
  'attributename',
])
/**
 * The parts of a link address (review 7 SF-1). Setting one on a link
 * (`a.host = …`, `Object.assign(a, { search })`) changes where it goes, like
 * `href`. No code sets one, directly or through a copy.
 */
const LINK_PARTS = new Set(['host', 'hostname', 'protocol', 'port', 'pathname', 'search', 'hash', 'username', 'password', 'href'])
/**
 * Members that reach an Attr node (review 7 SF-1). Writing the `value`,
 * `nodeValue` or `textContent` of an Attr sets the attribute, so no code
 * reaches one: as a member, as `['name']` or by destructuring.
 */
const ATTR_MEMBERS = new Set([
  'attributes',
  'getAttributeNode',
  'getAttributeNodeNS',
  'getNamedItem',
  'getNamedItemNS',
  'setNamedItem',
  'setNamedItemNS',
  'removeNamedItem',
  'removeNamedItemNS',
  'removeAttributeNode',
  'ownerElement',
])
/**
 * SVG animation elements (review 8 SF-1). `<animate attributeName="href">`
 * or `<set attributeName="href">` changes the address of a link after the
 * render. The app uses none of them, so each fails, whatever it animates.
 */
const ANIMATION_TAGS = new Set(['animate', 'set', 'animatemotion', 'animatetransform', 'animatecolor', 'mpath', 'discard'])
/** Elements that are form controls. */
const FORM_TAGS = new Set(['form', 'input', 'textarea', 'select', 'option', 'optgroup', 'datalist', 'fieldset', 'output', 'keygen'])
/** Elements that make a request by themselves. */
const REQUEST_TAGS = new Set([
  'img',
  'image',
  'script',
  'iframe',
  'frame',
  'frameset',
  'link',
  'object',
  'embed',
  'applet',
  'audio',
  'video',
  'source',
  'track',
  'picture',
  'meta',
  'base',
  'portal',
  'style',
  'use',
  'feimage',
  'area',
])
/**
 * Member names that reach a window or a document, a constructor or a
 * prototype, change an object at run time, or call a function with another
 * `this`. App code uses none of them.
 */
const FORBIDDEN_MEMBERS = new Set([
  'view',
  'defaultView',
  'ownerDocument',
  'contentWindow',
  'contentDocument',
  'frameElement',
  'getRootNode',
  'opener',
  'parent',
  'top',
  'frames',
  'self',
  'window',
  'globalThis',
  'document',
  'constructor',
  'prototype',
  '__proto__',
  'call',
  'apply',
  'bind',
  'defineProperty',
  'defineProperties',
  'getOwnPropertyDescriptor',
  'getOwnPropertyDescriptors',
  'getPrototypeOf',
  'setPrototypeOf',
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
  // Review 9 SF-2: `navigation.navigate(url)` and any other navigate method.
  'navigate',
  // Review 10 SF-2: a node reaches its document by `parentNode`, and a
  // document reaches its Location or writes markup. The allowed global
  // `location.*` paths are checked as global paths, not as members.
  'parentNode',
  'parentElement',
  'location',
  'write',
  'writeln',
])
/** Functions that make React (or Leaflet `DomUtil`) elements. Only `document.createElement` is called, directly, with a fixed tag. */
const ELEMENT_FACTORIES = new Set(['createElement', 'createElementNS', 'cloneElement', 'createFactory', 'jsx', 'jsxs', 'jsxDEV', 'DomUtil'])
/** A request method that writes. */
const WRITE_METHOD = /^(?:post|put|patch|delete)$/i
/** A CSS function that loads an address. */
const CSS_LOAD = /(?:\burl|\bimage-set|\bimage|\bcross-fade|\belement|\bsrc)\s*\(|@import\b/i
/** A CSS function whose address is not a relative path (a scheme, `//` or `\`). */
const CSS_ABSOLUTE = /(?:\burl|\bimage-set|\bimage|\bcross-fade|\bsrc)\s*\(\s*['"]?\s*(?:[a-z][\w+.-]*:|\/\/|\\)/i
/** Operators of number arithmetic in a computed key (`xs[i - 1]`). `+` also joins strings, so it is not one. */
const KEY_ARITHMETIC = new Set([ts.SyntaxKind.MinusToken, ts.SyntaxKind.AsteriskToken, ts.SyntaxKind.SlashToken, ts.SyntaxKind.PercentToken])
/** Tags that `document.createElement` may make. */
const CREATE_TAGS = new Set(['a', 'span', 'div', 'p', 'strong', 'em'])
/**
 * The names of react-router-dom that app code may import (review 9 SF-2).
 * `useNavigate`, `redirect` and the rest navigate in code, where the `to`
 * rule does not see the address. A new name is reviewed first, then added.
 */
const ROUTER_NAMES = new Set(['BrowserRouter', 'Link', 'Route', 'Routes', 'useLocation', 'useSearchParams'])
/**
 * The names of leaflet and react-leaflet that app code may import (review 9
 * SF-3): those of parts/ZoneMap.tsx. Leaflet puts a string into the page as
 * HTML in `divIcon`, popups, tooltips, `attribution` and more, so the rest is
 * refused. A new name is reviewed first, then added.
 */
const LEAFLET_NAMES = new Set(['geoJSON'])
const REACT_LEAFLET_NAMES = new Set(['GeoJSON', 'MapContainer', 'ScaleControl', 'useMap'])
/**
 * Leaflet members that take an HTML string (review 9 SF-3). Each fails as a
 * member, as `['name']`, as a destructured key and (`attribution`) as an
 * object key or a JSX attribute. The one exception is the shape of
 * parts/ZoneMap.tsx: `layer.bindTooltip(label, { ...fixed options })`, where
 * `label` is a `const` made by `document.createElement` (a DOM node, not HTML).
 */
const LEAFLET_SINKS = new Set([
  'divIcon',
  'bindPopup',
  'bindTooltip',
  'setContent',
  'popup',
  'tooltip',
  'setTooltipContent',
  'setPopupContent',
  'addAttribution',
  'setPrefix',
  'attribution',
  // Review 10 SF-3: `map.openPopup(html, latlng)`, `map.openTooltip(html)`,
  // and the zoom control, whose button text is HTML.
  'openPopup',
  'openTooltip',
  'zoomControl',
  'zoomInText',
  'zoomOutText',
])
/** Leaflet option keys that hold HTML. Each fails as an object key or a JSX attribute too (review 10 SF-3). */
const LEAFLET_HTML_KEYS = new Set(['attribution', 'zoomInText', 'zoomOutText'])
/**
 * Methods that call a function with a `this` that the caller gives (review 10
 * SF-1): the index of that argument. `[html].forEach(layer[k], layer)` calls
 * `layer.bindPopup(html)`. Leaflet `on(type, fn, context)` does the same. No
 * code gives that argument. `addEventListener` may have an options literal.
 */
const THIS_ARG_INDEX = new Map([
  ['forEach', 1],
  ['map', 1],
  ['filter', 1],
  ['some', 1],
  ['every', 1],
  ['find', 1],
  ['findIndex', 1],
  ['findLast', 1],
  ['findLastIndex', 1],
  ['flatMap', 1],
  ['eachLayer', 1],
  ['whenReady', 1],
  ['from', 2],
  ['fromAsync', 2],
  ['on', 2],
  ['once', 2],
  ['off', 2],
  ['addEventListener', 2],
  ['removeEventListener', 2],
  ['addOneTimeEventListener', 2],
])
/** The keys of an addEventListener options literal. */
const LISTENER_OPTIONS = new Set(['capture', 'once', 'passive', 'signal'])
/** The one file that may set a link address in code: a CSV file saved from a blob (review 10 SF-5). */
const CSV_EXPORT_FILE = 'web/src/screens/S10Exports.tsx'

// Review 11 F-1: route values.
const APP_LINK = 'web/src/parts/AppLink.tsx'
const PARTS_FOLDER = 'web/src/parts'
/** Functions of web/src/parts that build a route from fixed text and an id. */
const ROUTE_HELPERS = new Set(['definitionPath'])
const ROUTE_HELPER_FILE = 'web/src/parts/DefinitionLink.tsx'
/** Exported route constants of web/src/parts. */
const ROUTE_CONSTANTS = new Set(['DATA_ISSUE_ROUTE'])
/** In each link part, the prop (or prop member) that it passes on as a route. Its callers are checked. */
const ROUTE_FORWARDS = new Map([
  [APP_LINK, ['to']],
  ['web/src/parts/LinkButton.tsx', ['to']],
  ['web/src/parts/StatTile.tsx', ['definitionTo']],
  // MenuLink: `entry` is an entry of COUNCIL_MENU or STAFF_MENU, whose `to` keys are checked in menu.ts.
  ['web/src/parts/CouncilShell.tsx', ['entry.to']],
])
const ROUTE_VALUE = 'route that is not a fixed path, a route helper or a route constant'
/** The options that bindTooltip may get: no `content`, no `pane`. */
const TOOLTIP_OPTIONS = new Set(['permanent', 'direction', 'className', 'opacity', 'interactive', 'offset', 'sticky'])
/** Package imports that app code may use. Everything else is a relative path. */
const PACKAGES = new Set(['react', 'react-dom/client', 'react-router-dom', 'leaflet', 'react-leaflet', '@council/contracts', '@fontsource-variable/inter'])

/**
 * A verb that names an item action. It fails in the text of a control:
 * a button, a link, an element with a control role, an aria-label or title.
 */
export const CONTROL_VERB =
  /\b(hand(?:ing)?\s*over|give\s*away|giveaway|hide|unhide|archive|unarchive|cancel|approve|reject|decline|accept|mark(?:\s+as)?\s+\w+|list|relist|re-list|unlist|delist|collect|claim|reserve|book|delete|remove|edit|amend|modify|change|update|withdraw|publish|unpublish|re-?publish|pick\s*up|take|request|assign|reassign|transfer|block|unblock|ban|suspend|restore|reopen|confirm|release|donate|swap|offer|sell|buy|rehome|post|submit|flag|moderate|hold|expire|renew)\b/i

const UPLOAD_MODULE = 'web/src/data/upload.ts'
const UPLOAD_FORM = 'web/src/parts/UploadForm.tsx'
const BUTTON_PART = 'web/src/parts/Button.tsx'
const FLAGS_MODULE = 'web/src/flags'
const OUTSIDE = /(?:https?:|wss?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}|^\s*(?:https?|wss?|ftp|data|javascript|blob|file):/i
const SCRIPT_EXTENSIONS = /\.(?:[cm]?[jt]sx?)$/

function norm(file) {
  const f = file.replaceAll('\\', '/')
  const i = f.lastIndexOf('web/src/')
  return i >= 0 ? f.slice(i) : f
}

/** True for a script file under web/src that the parsed check reads. */
export function isParsedFile(file) {
  const f = norm(file)
  return f.startsWith('web/src/') && SCRIPT_EXTENSIONS.test(f)
}

/** The node without brackets, `as`, `!`, `satisfies` and type assertions. */
function strip(node) {
  let n = node
  while (
    n &&
    (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression(n) || ts.isSatisfiesExpression(n))
  ) {
    n = n.expression
  }
  return n
}

/** The first node above `node` that is not a bracket, `as`, `!` or `satisfies`. */
function outer(node) {
  let n = node
  while (n.parent && strip(n.parent) === strip(node) && n.parent !== n) n = n.parent
  return n
}

function inType(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isTypeNode(n) || ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n) || ts.isHeritageClause(n)) return true
    if (ts.isExpression(n) && !ts.isExpressionWithTypeArguments(n)) return false
  }
  return false
}

/** True when `id` is a name in a value position (not a property name or a declaration name). */
function isValueIdentifier(id) {
  const p = id.parent
  if (!p) return false
  if ((ts.isPropertyAccessExpression(p) || ts.isQualifiedName(p)) && p.name === id) return false
  if ((ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p) || ts.isMethodDeclaration(p) || ts.isPropertySignature(p) || ts.isMethodSignature(p)) && p.name === id) {
    return false
  }
  if ((ts.isGetAccessorDeclaration(p) || ts.isSetAccessorDeclaration(p) || ts.isEnumMember(p)) && p.name === id) return false
  if (ts.isBindingElement(p) && p.propertyName === id) return false
  if ((ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isBindingElement(p) || ts.isFunctionDeclaration(p) || ts.isClassDeclaration(p) || ts.isFunctionExpression(p)) && p.name === id) {
    return false
  }
  if (ts.isImportSpecifier(p) || ts.isImportClause(p) || ts.isNamespaceImport(p) || ts.isExportSpecifier(p) || ts.isImportEqualsDeclaration(p)) return false
  if (ts.isJsxAttribute(p) || ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p)) return false
  if (ts.isJsxOpeningElement(p) || ts.isJsxSelfClosingElement(p) || ts.isJsxClosingElement(p)) return false
  if (ts.isTypeParameterDeclaration(p) || ts.isMetaProperty(p)) return false
  return !inType(id)
}

/** The names declared anywhere in the file (any scope). A global name declared here is not the global. */
function declaredNames(sf) {
  const names = new Map()
  const add = (name, node) => {
    if (ts.isIdentifier(name)) names.set(name.text, [...(names.get(name.text) ?? []), node])
    else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
      for (const el of name.elements) if (ts.isBindingElement(el)) add(el.name, el)
    }
  }
  const visit = (n) => {
    if (ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n) || ts.isFunctionExpression(n)) {
      if (n.name) add(n.name, n)
    }
    if (ts.isImportClause(n) && n.name) add(n.name, n)
    if (ts.isImportSpecifier(n) || ts.isNamespaceImport(n)) add(n.name, n)
    if (ts.isEnumDeclaration(n)) add(n.name, n)
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return names
}

/** The string value of an expression built only from strings (and file constants), or undefined. */
function fold(node, ctx, depth = 0) {
  const n = strip(node)
  if (!n || depth > 20) return undefined
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text
  if (ts.isNumericLiteral(n)) return n.text
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const a = fold(n.left, ctx, depth + 1)
    const b = fold(n.right, ctx, depth + 1)
    return a !== undefined && b !== undefined ? a + b : undefined
  }
  if (ts.isTemplateExpression(n)) {
    let out = n.head.text
    for (const span of n.templateSpans) {
      const v = fold(span.expression, ctx, depth + 1)
      if (v === undefined) return undefined
      out += v + span.literal.text
    }
    return out
  }
  if (ts.isIdentifier(n) || ts.isPropertyAccessExpression(n)) {
    const imported = importedValue(n, ctx)
    if (imported !== undefined) return typeof imported === 'string' ? imported : undefined
  }
  if (ts.isIdentifier(n)) {
    const init = constInitializer(n, ctx)
    return init ? fold(init, ctx, depth + 1) : undefined
  }
  if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
    const name = n.expression.name.text
    const target = strip(n.expression.expression)
    if (name === 'join') {
      const parts = foldArray(target, ctx, depth + 1)
      const sep = n.arguments.length ? fold(n.arguments[0], ctx, depth + 1) : ','
      return parts !== undefined && sep !== undefined ? parts.join(sep) : undefined
    }
    if (name === 'concat') {
      const parts = [target, ...n.arguments].map((e) => fold(e, ctx, depth + 1))
      return parts.every((p) => p !== undefined) ? parts.join('') : undefined
    }
  }
  return undefined
}

/** The initializer of a `const` declared once in the file, or undefined. */
function constInitializer(id, ctx) {
  const decls = ctx.declared.get(id.text) ?? []
  if (decls.length !== 1) return undefined
  const d = decls[0]
  if (ts.isVariableDeclaration(d) && d.initializer && ts.isVariableDeclarationList(d.parent) && d.parent.flags & ts.NodeFlags.Const) return d.initializer
  return undefined
}

/** The strings of an array built only from strings (a literal, a file constant or an imported constant), or undefined. */
function foldArray(node, ctx, depth = 0) {
  const n = strip(node)
  if (!n || depth > 20) return undefined
  if (ts.isArrayLiteralExpression(n)) {
    const parts = n.elements.map((e) => fold(e, ctx, depth + 1))
    return parts.every((p) => p !== undefined) ? parts : undefined
  }
  if (ts.isIdentifier(n) || ts.isPropertyAccessExpression(n)) {
    const imported = importedValue(n, ctx)
    if (imported !== undefined) return Array.isArray(imported) ? imported : undefined
  }
  if (ts.isIdentifier(n)) {
    const init = constInitializer(n, ctx)
    return init ? foldArray(init, ctx, depth + 1) : undefined
  }
  return undefined
}

/**
 * The value of an imported constant (`import { A } from './m'`, or `N.A` of
 * `import * as N`), from the constants of the other modules (collectConstants).
 * Undefined when the check reads one file alone.
 */
function importedValue(node, ctx) {
  if (!ctx.project) return undefined
  let module
  let name
  if (ts.isIdentifier(node)) {
    const link = ctx.imports.get(node.text)
    if (!link || link.name === '*' || (ctx.declared.get(node.text) ?? []).length !== 1) return undefined
    ;({ module, name } = link)
  } else if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(strip(node.expression))) {
    const link = ctx.imports.get(strip(node.expression).text)
    if (!link || link.name !== '*') return undefined
    module = link.module
    name = node.name.text
  } else return undefined
  const values = ctx.project.get(module) ?? ctx.project.get(`${module}/index`)
  return values?.get(name)
}

/** The named and namespace imports of a file: local name to `{ module, name }` (`*` for a namespace). */
function importLinks(sf, path) {
  const links = new Map()
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || st.importClause?.isTypeOnly) continue
    const module = resolveImport(path, st.moduleSpecifier.text)
    const named = st.importClause?.namedBindings
    if (named && ts.isNamespaceImport(named)) links.set(named.name.text, { module, name: '*' })
    if (named && ts.isNamedImports(named)) {
      for (const e of named.elements) if (!e.isTypeOnly) links.set(e.name.text, { module, name: (e.propertyName ?? e.name).text })
    }
  }
  return links
}

/**
 * The exported constants of the script files under web/src that fold to a
 * string or to an array of strings: module path (no extension) to name to
 * value. `files` is a list of `[file, text]`. Used to fold names and labels
 * across modules.
 */
export function collectConstants(files) {
  const parsed = files
    .map(([file, text]) => [norm(file), text])
    .filter(([path]) => isParsedFile(path))
    .map(([path, text]) => {
      const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, /x$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
      return { path, sf, declared: declaredNames(sf), imports: importLinks(sf, path) }
    })
  const project = new Map()
  // Three passes: a constant may be built from a constant of another module.
  for (let pass = 0; pass < 3; pass++) {
    for (const { path, sf, declared, imports } of parsed) {
      const ctx = { declared, imports, project }
      const values = new Map()
      for (const st of sf.statements) {
        if (!ts.isVariableStatement(st) || !(st.declarationList.flags & ts.NodeFlags.Const)) continue
        if (!st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue
        for (const d of st.declarationList.declarations) {
          if (!ts.isIdentifier(d.name) || !d.initializer) continue
          const value = fold(d.initializer, ctx) ?? foldArray(d.initializer, ctx)
          if (value !== undefined) values.set(d.name.text, value)
        }
      }
      project.set(path.replace(SCRIPT_EXTENSIONS, ''), values)
    }
  }
  return project
}

/** The text of the string literals of a built string (`'url(' + u + ')'` gives `url()`). */
function literalText(node) {
  const n = strip(node)
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text
  if (ts.isTemplateExpression(n)) return n.head.text + n.templateSpans.map((s) => s.literal.text).join('')
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) return literalText(n.left) + literalText(n.right)
  return ''
}

/** True when the expression is a string built from parts (not one plain literal). */
function isBuilt(node) {
  const n = strip(node)
  return (
    (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) ||
    ts.isTemplateExpression(n) ||
    (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ['join', 'concat'].includes(n.expression.name.text))
  )
}

/** The name of a member access: `a.b` gives `b`, `a['b']` gives `b`, `a[k]` gives undefined. */
function memberName(node, ctx) {
  if (ts.isPropertyAccessExpression(node)) return node.name.text
  if (ts.isElementAccessExpression(node)) return fold(node.argumentExpression, ctx)
  return undefined
}

/** True when `id` is declared in the file by an import. */
function isImported(id, ctx) {
  return (ctx.declared.get(id.text) ?? []).some((d) => ts.isImportSpecifier(d) || ts.isImportClause(d) || ts.isNamespaceImport(d) || ts.isImportEqualsDeclaration(d))
}

/**
 * Why the key of a computed member access (`o[k]`) is not allowed, or
 * undefined. Allowed: a string or number literal, a name declared in the
 * file that is not an import or a constant built from parts, a member chain of
 * such a name (`r.id`), an allowed access (`KEYS[k]`, KEYS not imported), or number arithmetic
 * (`i - 1`).
 */
function keyProblem(node, ctx, depth = 0) {
  const k = strip(node)
  if (!k || depth > 20) return 'computed member key that is not a name or a literal'
  if (ts.isStringLiteral(k) || ts.isNoSubstitutionTemplateLiteral(k) || ts.isNumericLiteral(k)) return undefined
  if (isBuilt(k)) return 'computed member key built from parts'
  if (ts.isIdentifier(k)) {
    if (!ctx.declared.has(k.text)) return 'computed member key that is not declared in the file'
    if (isImported(k, ctx)) return 'computed member key from another module'
    const init = constInitializer(k, ctx)
    if (init && (isBuilt(init) || (ts.isIdentifier(strip(init)) && isImported(strip(init), ctx)))) return keyProblem(init, ctx, depth + 1)
    return undefined
  }
  if (ts.isPropertyAccessExpression(k) || ts.isElementAccessExpression(k)) {
    if (ts.isElementAccessExpression(k)) {
      const inner = keyProblem(k.argumentExpression, ctx, depth + 1)
      if (inner) return inner
    }
    let root = strip(k.expression)
    while (isMember(root)) root = strip(root.expression)
    if (!ts.isIdentifier(root)) return 'computed member key that is not a name or a literal'
    if (!ctx.declared.has(root.text)) return 'computed member key that is not declared in the file'
    if (isImported(root, ctx)) return 'computed member key from another module'
    return undefined
  }
  if (ts.isBinaryExpression(k) && KEY_ARITHMETIC.has(k.operatorToken.kind)) {
    return keyProblem(k.left, ctx, depth + 1) ?? keyProblem(k.right, ctx, depth + 1)
  }
  return 'computed member key that is not a name or a literal'
}

function isMember(node) {
  return ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
}

/** True when `id` names the global (it is not declared in the file). */
function isGlobal(id, ctx) {
  return ts.isIdentifier(id) && GLOBALS.has(id.text) && !ctx.declared.has(id.text)
}

/**
 * For a member chain rooted at a global (`window.document.title`), the path
 * of names. `undefined` for a part that is not a fixed name.
 */
function globalPath(node, ctx) {
  const names = []
  let n = strip(node)
  while (isMember(n)) {
    names.unshift(memberName(n, ctx))
    n = strip(n.expression)
  }
  if (!isGlobal(n, ctx)) return null
  names.unshift(n.text)
  // window.document.x is document.x; window.window is window.
  while (names.length > 1 && GLOBAL_OBJECTS.has(names[0]) && (GLOBALS.has(names[1]) || names[1] === 'fetch')) names.shift()
  if (GLOBAL_OBJECTS.has(names[0])) names[0] = 'window'
  return names
}

function pathAllowed(names) {
  if (names.some((n) => n === undefined)) return false
  if (GLOBAL_PATHS.has(names.join('.'))) return true
  // Only an entry that ends in `.` may go on (there is none today).
  for (let i = names.length - 1; i >= 1; i--) {
    if (GLOBAL_PATHS.has(`${names.slice(0, i).join('.')}.`)) return true
  }
  return false
}

/** True when `node` is the target of `=`, `+=` and similar, or of `++`/`--`. */
function isAssigned(node) {
  const o = outer(node)
  const p = o.parent
  if (!p) return false
  if (ts.isBinaryExpression(p) && p.left === o && p.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && p.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
    return true
  }
  if ((ts.isPrefixUnaryExpression(p) || ts.isPostfixUnaryExpression(p)) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(p.operator)) return true
  // The variable of a loop: `for (a.host of hosts)` sets it each turn (review 7).
  if ((ts.isForOfStatement(p) || ts.isForInStatement(p)) && p.initializer === o) return true
  if (ts.isShorthandPropertyAssignment(p) || ts.isArrayLiteralExpression(p) || ts.isSpreadElement(p) || ts.isSpreadAssignment(p) || (ts.isPropertyAssignment(p) && p.initializer === o)) {
    // A destructuring target: `({ a: x.href } = v)`, `[x.href] = v`, also as
    // the variable of a loop (review 7). Climb the pattern to its root.
    let q = p
    let child = o
    while (q && (ts.isObjectLiteralExpression(q) || ts.isArrayLiteralExpression(q) || ts.isPropertyAssignment(q) || ts.isShorthandPropertyAssignment(q) || ts.isSpreadElement(q) || ts.isSpreadAssignment(q) || ts.isParenthesizedExpression(q))) {
      if (ts.isPropertyAssignment(q) && q.initializer !== child) return false
      child = q
      q = q.parent
    }
    if (q && ts.isBinaryExpression(q) && q.operatorToken.kind === ts.SyntaxKind.EqualsToken && q.left === child) return true
    if (q && (ts.isForOfStatement(q) || ts.isForInStatement(q)) && q.initializer === child) return true
  }
  return false
}

/**
 * A character that the check refuses in the fixed text of an address (review
 * 9 SF-1): a C0 control character or a space (the URL parser drops tab, LF
 * and CR, so `/\t/host` is `//host`), DEL, a backslash (read as `/`) and,
 * except in a route (`to`), `?`.
 */
function hasBadAddressChar(text, { query = false } = {}) {
  for (const ch of text) {
    const c = ch.codePointAt(0)
    if (c <= 0x20 || c === 0x7f || ch === '\\' || (ch === '?' && !query)) return true
  }
  return false
}

/**
 * The pieces of an address, in order: `{ text }` for fixed text and
 * `{ expr }` for a part known only at run time. A part that folds to a string
 * is text. `import.meta.env.BASE_URL` is text `/` (its value in this app).
 * Adjacent texts are joined. Undefined for a node that is not a string, a
 * template or (with `plus`) a chain of `+`.
 */
function addressPieces(node, ctx, { plus = false } = {}) {
  const n = strip(node)
  const raw = []
  const add = (e) => {
    const x = strip(e)
    if (isBaseUrl(x, ctx)) return raw.push({ text: '/' })
    const v = fold(x, ctx)
    if (v !== undefined) return raw.push({ text: v, raws: literalRaws(x) })
    if (plus && ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      add(x.left)
      add(x.right)
      return undefined
    }
    if (ts.isTemplateExpression(x)) {
      raw.push({ text: x.head.text ?? '', raws: [x.head.rawText ?? ''] })
      for (const s of x.templateSpans) {
        add(s.expression)
        raw.push({ text: s.literal.text ?? '', raws: [s.literal.rawText ?? ''] })
      }
      return undefined
    }
    return raw.push({ expr: x })
  }
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) add(n)
  else if (plus && ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) add(n)
  else return undefined
  const pieces = []
  for (const p of raw) {
    const last = pieces[pieces.length - 1]
    if (p.text !== undefined && last && last.text !== undefined) {
      last.text += p.text
      last.raws.push(...(p.raws ?? []))
    } else pieces.push(p.text !== undefined ? { text: p.text, raws: [...(p.raws ?? [])] } : p)
  }
  return pieces
}

/**
 * The source forms of a folded literal: a JSX attribute string as written
 * (React decodes its entities, so piecesAreLocal refuses any `&` in it), a
 * template part as written.
 */
function literalRaws(node) {
  const n = strip(node)
  if (ts.isStringLiteral(n) && n.parent && ts.isJsxAttribute(n.parent)) return [n.text]
  if (ts.isNoSubstitutionTemplateLiteral(n)) return [n.rawText ?? '']
  return []
}

/**
 * True when the pieces of an address make a fixed same-origin path (review 9
 * SF-1). Each fixed text has no bad character (hasBadAddressChar) and no
 * `//`, also as written in the source. A JSX attribute string has no `&`:
 * React decodes an entity (`&#9;`, `&Tab;`), so none is allowed. The fixed start, before the
 * first part known only at run time, is `/` and one more character that is
 * not `/` (`/${x}/host` and `${BASE_URL}/host` fail), or `#` when `hash`.
 * With `strict` (a link or a route), no text right after a run-time part
 * starts with `/`.
 */
function piecesAreLocal(pieces, { hash = false, prefix = '', strict = false, query = false } = {}) {
  if (!pieces || pieces.length === 0) return false
  for (const [i, p] of pieces.entries()) {
    if (p.text === undefined) continue
    for (const t of [p.text, ...p.raws]) {
      if (hasBadAddressChar(t, { query }) || t.includes('//')) return false
    }
    if (p.raws.some((t) => t.includes('&'))) return false
    if (strict && i > 0 && p.text.startsWith('/')) return false
  }
  const start = pieces[0].text ?? ''
  if (hash && start.startsWith('#')) return true
  return start.startsWith(`/${prefix}`) && /^\/[^/]/.test(start)
}

/** True when the address is a fixed same-origin path: `/x`, `#x` or `${BASE_URL}x`, with no query. */
function isLocalAddress(node, ctx, { hash = false, prefix = '', strict = false } = {}) {
  const n = strip(node)
  if (!(ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n))) return false
  if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && n.text.includes('#', hash ? 1 : 0)) return false
  return piecesAreLocal(addressPieces(n, ctx), { hash, prefix, strict })
}

/** `import.meta.env.BASE_URL`, or a constant set to it. */
function isBaseUrl(node, ctx) {
  const n = strip(node)
  if (ts.isPropertyAccessExpression(n) && n.name.text === 'BASE_URL') {
    const env = strip(n.expression)
    return ts.isPropertyAccessExpression(env) && env.name.text === 'env' && ts.isMetaProperty(strip(env.expression))
  }
  if (ts.isIdentifier(n)) {
    const d = ctx.declared.get(n.text) ?? []
    return d.length === 1 && ts.isVariableDeclaration(d[0]) && !!d[0].initializer && isBaseUrl(d[0].initializer, ctx)
  }
  return false
}

/** The address of a GET in the data module: a fixed `data/` path, or a call of a local function that returns one. */
function isDataAddress(node, ctx) {
  const n = strip(node)
  if (isLocalAddress(n, ctx, { prefix: 'data/' })) return true
  if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
    const d = ctx.declared.get(n.expression.text) ?? []
    if (d.length !== 1) return false
    let fn = d[0]
    if (ts.isVariableDeclaration(fn)) fn = fn.initializer && strip(fn.initializer)
    if (!fn || !(ts.isFunctionDeclaration(fn) || ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) || !fn.body) return false
    if (!ts.isBlock(fn.body)) return isLocalAddress(fn.body, ctx, { prefix: 'data/' })
    const returns = []
    const visit = (x) => {
      if (ts.isReturnStatement(x)) returns.push(x)
      if (!ts.isFunctionLike(x)) ts.forEachChild(x, visit)
    }
    ts.forEachChild(fn.body, visit)
    return returns.length > 0 && returns.every((r) => r.expression && isLocalAddress(r.expression, ctx, { prefix: 'data/' }))
  }
  return false
}

/** True when a route is fixed: a relative route, or a same-origin path whose fixed start is `/x` or `#` (review 9 SF-1). */
function isFixedRoute(node, ctx) {
  const n = strip(node)
  const v = fold(n, ctx)
  if (v !== undefined && /^\.{0,2}\/?[\w-]*$/.test(v)) return true
  const pieces = addressPieces(n, ctx, { plus: true }) ?? (v !== undefined ? [{ text: v, raws: literalRaws(n) }] : undefined)
  return !!pieces && piecesAreLocal(pieces, { hash: true, strict: true, query: true })
}

/** True when the module is in web/src/parts. */
function isPartsModule(module) {
  return module === PARTS_FOLDER || module.startsWith(`${PARTS_FOLDER}/`)
}

/** True when every declaration of the name is a parameter of a function (or a part of one). */
function isParameterName(id, ctx) {
  const decls = ctx.declared.get(id.text) ?? []
  if (decls.length === 0) return false
  return decls.every((d) => {
    let x = d
    while (x && ts.isBindingElement(x)) x = x.parent?.parent
    return !!x && ts.isParameter(x)
  })
}

/** `definitionPath(id)`: a route helper imported from web/src/parts, or the helper in its own file. */
function isRouteHelperCall(call, ctx) {
  const callee = strip(call.expression)
  if (!ts.isIdentifier(callee)) return false
  const decls = ctx.declared.get(callee.text) ?? []
  if (decls.length !== 1) return false
  const link = ctx.imports.get(callee.text)
  if (link) return ROUTE_HELPERS.has(link.name) && isPartsModule(link.module) && ts.isImportSpecifier(decls[0])
  return ctx.path === ROUTE_HELPER_FILE && ROUTE_HELPERS.has(callee.text) && ts.isFunctionDeclaration(decls[0])
}

/** A route constant imported from web/src/parts by its own name. */
function isRouteConstant(id, ctx) {
  const decls = ctx.declared.get(id.text) ?? []
  const link = ctx.imports.get(id.text)
  return decls.length === 1 && ts.isImportSpecifier(decls[0]) && !!link && ROUTE_CONSTANTS.has(link.name) && isPartsModule(link.module)
}

/** In a link part, its own route prop passed on (ROUTE_FORWARDS). */
function isRouteForward(node, ctx) {
  const allowed = ROUTE_FORWARDS.get(ctx.path) ?? []
  let root = node
  let text = ''
  if (ts.isIdentifier(node)) text = node.text
  else if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(strip(node.expression))) {
    root = strip(node.expression)
    text = `${root.text}.${node.name.text}`
  } else return false
  return allowed.includes(text) && isParameterName(root, ctx)
}

/**
 * True when the expression is a route value (review 11 F-1): a fixed
 * same-origin path, a route helper call, a route constant, a choice of two
 * route values, a `const` of the file set to one, or the forward of the prop
 * of a link part. Never an object, a prop, the environment or the data.
 */
function isRouteValue(node, ctx, depth = 0) {
  const n = strip(node)
  if (!n || depth > 10) return false
  if (ts.isObjectLiteralExpression(n) || ts.isArrayLiteralExpression(n)) return false
  if (isFixedRoute(n, ctx)) return true
  if (ts.isConditionalExpression(n)) return isRouteValue(n.whenTrue, ctx, depth + 1) && isRouteValue(n.whenFalse, ctx, depth + 1)
  if (ts.isCallExpression(n)) return isRouteHelperCall(n, ctx)
  if (ts.isPropertyAccessExpression(n)) return isRouteForward(n, ctx)
  if (ts.isIdentifier(n)) {
    if (isRouteConstant(n, ctx) || isRouteForward(n, ctx)) return true
    const init = constInitializer(n, ctx)
    return !!init && isRouteValue(init, ctx, depth + 1)
  }
  return false
}

/** True when every return of a route helper is a fixed same-origin path. */
function returnsFixedRoutes(fn, ctx) {
  if (!fn.body) return false
  if (!ts.isBlock(fn.body)) return isFixedRoute(fn.body, ctx)
  const returns = []
  const visit = (x) => {
    if (ts.isReturnStatement(x)) returns.push(x)
    if (!ts.isFunctionLike(x)) ts.forEachChild(x, visit)
  }
  ts.forEachChild(fn.body, visit)
  return returns.length > 0 && returns.every((r) => r.expression && isFixedRoute(r.expression, ctx))
}

function keyName(prop) {
  if (!prop.name) return undefined
  if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) || ts.isNoSubstitutionTemplateLiteral(prop.name)) return prop.name.text
  // Review 10 SF-3: `{ ['attribution']: html }` is the key `attribution`.
  if (ts.isComputedPropertyName(prop.name)) {
    const e = strip(prop.name.expression)
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isNumericLiteral(e)) return e.text
  }
  return undefined
}

/** `Object.assign` or `Object['assign']`, with the global `Object`. */
function isObjectAssign(node, ctx) {
  const n = strip(node)
  if (!isMember(n) || memberName(n, ctx) !== 'assign') return false
  const obj = strip(n.expression)
  return ts.isIdentifier(obj) && obj.text === 'Object' && !ctx.declared.has('Object')
}

/** A key that an object copy (`Object.assign`) may not set: the same names as the property, attribute and setAttribute rules. */
function isCopyKeyBlocked(key) {
  const lower = key.toLowerCase()
  return REQUEST_PROPERTIES.has(key) || REQUEST_NAMES.has(key) || REQUEST_ATTRIBUTES.has(lower) || LINK_PARTS.has(key) || LEAFLET_SINKS.has(key) || lower === 'type' || lower.startsWith('on')
}

/** The problems of the init object of a GET in the data module. */
function getInitProblems(init) {
  const n = strip(init)
  if (!ts.isObjectLiteralExpression(n)) return ['request init that is not an object literal']
  const problems = []
  for (const prop of n.properties) {
    const key = keyName(prop)
    if (ts.isSpreadAssignment(prop) || key === undefined) {
      problems.push('request init with a spread or a computed key')
      continue
    }
    if (key === 'signal' && (ts.isShorthandPropertyAssignment(prop) || (ts.isPropertyAssignment(prop) && ts.isIdentifier(strip(prop.initializer))))) continue
    if (!ts.isPropertyAssignment(prop)) {
      problems.push(`request init key not allowed: ${key}`)
      continue
    }
    const value = strip(prop.initializer)
    if (key === 'credentials' && ts.isStringLiteral(value) && value.text === 'same-origin') continue
    if (key === 'cache' && ts.isStringLiteral(value)) continue
    if (key === 'headers' && ts.isObjectLiteralExpression(value)) {
      for (const h of value.properties) {
        const hk = ts.isPropertyAssignment(h) ? keyName(h) : undefined
        if (!hk || hk.toLowerCase() !== 'accept' || !ts.isStringLiteral(strip(h.initializer))) problems.push(`request header not allowed: ${hk ?? '(computed)'}`)
      }
      continue
    }
    problems.push(`request init key not allowed: ${key}`)
  }
  return problems
}

/** True for the one upload POST: fetch(`/upload/${dataset}`, { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: csv, credentials: 'same-origin', signal }). */
function isUploadPost(call) {
  const [url, init, ...rest] = call.arguments
  if (rest.length || !url || !init) return false
  const u = strip(url)
  if (!ts.isTemplateExpression(u) || u.head.text !== '/upload/' || u.templateSpans.length !== 1) return false
  const span = u.templateSpans[0]
  if (!ts.isIdentifier(span.expression) || span.expression.text !== 'dataset' || span.literal.text !== '') return false
  const i = strip(init)
  if (!ts.isObjectLiteralExpression(i)) return false
  const keys = i.properties.map((p) => (ts.isSpreadAssignment(p) ? '...' : keyName(p)))
  if (keys.join(',') !== 'method,headers,body,credentials,signal') return false
  const [method, headers, body, credentials, signal] = i.properties
  const lit = (p, v) => ts.isPropertyAssignment(p) && ts.isStringLiteral(p.initializer) && p.initializer.text === v
  if (!lit(method, 'POST') || !lit(credentials, 'same-origin')) return false
  if (!ts.isPropertyAssignment(body) || !ts.isIdentifier(body.initializer) || body.initializer.text !== 'csv') return false
  if (!ts.isShorthandPropertyAssignment(signal)) return false
  if (!ts.isPropertyAssignment(headers) || !ts.isObjectLiteralExpression(headers.initializer)) return false
  const hs = headers.initializer.properties
  return hs.length === 1 && lit(hs[0], 'text/csv') && keyName(hs[0]) === 'Content-Type'
}

/** The module a relative import names, as a web/src path without extension. */
function resolveImport(file, spec) {
  if (!spec.startsWith('.')) return spec
  return posix.normalize(posix.join(posix.dirname(file), spec)).replace(/\.(?:[cm]?[jt]sx?)$/, '')
}

/** True when `node` is under a check of UPLOADS_ENABLED (its true branch). */
function isGatedByUploadFlag(node, ctx) {
  const isFlag = (e) => {
    const x = strip(e)
    return ts.isIdentifier(x) && x.text === 'UPLOADS_ENABLED' && ctx.flagImported
  }
  let child = node
  for (let p = node.parent; p; child = p, p = p.parent) {
    if (ts.isConditionalExpression(p) && p.whenTrue === child && isFlag(p.condition)) return true
    if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && p.right === child && isFlag(p.left)) return true
    if (ts.isIfStatement(p) && p.thenStatement === child && isFlag(p.expression)) return true
    if (ts.isFunctionLike(p) || ts.isSourceFile(p)) return false
  }
  return false
}

function jsxTagName(tag) {
  if (ts.isIdentifier(tag)) return tag.text
  if (ts.isJsxNamespacedName?.(tag)) return `${tag.namespace.text}:${tag.name.text}`
  if (tag.kind === ts.SyntaxKind.ThisKeyword) return 'this'
  return undefined
}

function attrName(attr) {
  const n = attr.name
  if (ts.isIdentifier(n)) return n.text
  if (ts.isJsxNamespacedName?.(n)) return `${n.namespace.text}:${n.name.text}`
  return ''
}

/** The text of JSX children: text, and string literals in braces. */
function jsxChildText(element, ctx) {
  let out = ''
  for (const child of element.children ?? []) {
    if (ts.isJsxText(child)) out += ` ${child.text}`
    else if (ts.isJsxExpression(child) && child.expression) {
      const v = fold(child.expression, ctx)
      if (v !== undefined) out += v
      else {
        // Conditional labels: both sides are read.
        const e = strip(child.expression)
        if (ts.isConditionalExpression(e)) out += ` ${fold(e.whenTrue, ctx) ?? ''} ${fold(e.whenFalse, ctx) ?? ''}`
      }
    } else if (ts.isJsxElement(child)) out += ` ${jsxChildText(child, ctx)}`
  }
  return out
}

/**
 * True when a child of a control is a string joined at run time
 * (`parts.join('')`, `a.concat(b)`) that the check cannot fold. The verb
 * check reads only folded text, so such a label could hide a verb.
 */
function hasBuiltLabel(element, ctx) {
  for (const child of element.children ?? []) {
    if (ts.isJsxElement(child) && hasBuiltLabel(child, ctx)) return true
    if (!ts.isJsxExpression(child) || !child.expression) continue
    const e = strip(child.expression)
    const sides = ts.isConditionalExpression(e) ? [e.whenTrue, e.whenFalse] : ts.isBinaryExpression(e) && e.operatorToken.kind !== ts.SyntaxKind.PlusToken ? [e.left, e.right] : [e]
    for (const side of sides) {
      const x = strip(side)
      if (ts.isCallExpression(x) && ts.isPropertyAccessExpression(x.expression) && ['join', 'concat'].includes(x.expression.name.text) && fold(x, ctx) === undefined) return true
    }
  }
  return false
}

/**
 * Letters of other scripts that look like Latin letters (review 9 m-1):
 * Cyrillic and Greek. `Сlaim` with a Cyrillic `С` reads as "Claim".
 */
const LOOK_ALIKES = new Map(
  Object.entries({
    А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', І: 'I', Ӏ: 'I', Ј: 'J', К: 'K', М: 'M', О: 'O', Р: 'P', Ѕ: 'S', Т: 'T', Х: 'X', У: 'Y', Ү: 'Y',
    а: 'a', с: 'c', ԁ: 'd', е: 'e', һ: 'h', і: 'i', ј: 'j', ӏ: 'l', о: 'o', р: 'p', ԛ: 'q', ѕ: 's', у: 'y', ԝ: 'w', х: 'x', к: 'k', в: 'b', м: 'm', т: 't', ү: 'y',
    Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X', Ϲ: 'C', Ϳ: 'J',
    α: 'a', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ϲ: 'c', ϳ: 'j',
    ı: 'i', ȷ: 'j',
  }),
)

/**
 * Text as a reader sees it, for the word checks (review 9 m-1): NFKC
 * (fullwidth and styled letters become plain letters), then Cyrillic and
 * Greek look-alikes become Latin letters.
 */
export function foldLookAlikes(text) {
  let out = ''
  for (const ch of text.normalize('NFKC')) out += LOOK_ALIKES.get(ch) ?? ch
  return out
}

/** Decodes HTML entities and JS escapes in JSX text. */
function decode(text) {
  return foldLookAlikes(text)
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&(amp|nbsp|shy);/gi, (_, n) => ({ amp: '&', nbsp: ' ', shy: '' })[n.toLowerCase()])
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/\s+/g, ' ')
}

const CONTROL_ROLES = new Set(['button', 'link', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'option', 'switch'])

/**
 * True for `x.bindTooltip(label)` or `x.bindTooltip(label, { ...options })`,
 * a direct call, where `label` is a `const` declared once and made by
 * `document.createElement` with a fixed tag of CREATE_TAGS, and the options
 * are an object literal of TOOLTIP_OPTIONS keys only (review 9 SF-3).
 */
function isNodeTooltip(member, ctx) {
  if (!ts.isPropertyAccessExpression(member)) return false
  const o = outer(member)
  const call = o.parent
  if (!call || !ts.isCallExpression(call) || call.expression !== o) return false
  const [label, options, ...rest] = call.arguments
  if (!label || rest.length) return false
  const id = strip(label)
  if (!ts.isIdentifier(id)) return false
  const decls = ctx.declared.get(id.text) ?? []
  if (decls.length !== 1) return false
  const init = constInitializer(id, ctx)
  const made = init && strip(init)
  if (!made || !ts.isCallExpression(made) || made.arguments.length !== 1) return false
  const callee = strip(made.expression)
  const tag = strip(made.arguments[0])
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'createElement' || !ts.isIdentifier(strip(callee.expression)) || strip(callee.expression).text !== 'document') return false
  if (ctx.declared.has('document') || !ts.isStringLiteral(tag) || !CREATE_TAGS.has(tag.text)) return false
  if (options === undefined) return true
  const opts = strip(options)
  if (!ts.isObjectLiteralExpression(opts)) return false
  return opts.properties.every((p) => ts.isPropertyAssignment(p) && TOOLTIP_OPTIONS.has(keyName(p) ?? ''))
}

/**
 * True when `callee` is a function of the app (review 10 SF-1): a name whose
 * every declaration in the file is a function (a declaration, an arrow or a
 * function expression), or a name imported from a relative module. These
 * functions are checked too, and none can give another `this`.
 */
function isAppFunction(callee, ctx) {
  const c = strip(callee)
  if (!ts.isIdentifier(c)) return false
  const decls = ctx.declared.get(c.text) ?? []
  return (
    decls.length > 0 &&
    decls.every((d) => {
      if (ts.isFunctionDeclaration(d)) return true
      if (ts.isVariableDeclaration(d) && d.initializer) {
        const i = strip(d.initializer)
        return ts.isArrowFunction(i) || ts.isFunctionExpression(i)
      }
      if (ts.isImportSpecifier(d) || ts.isImportClause(d)) {
        const decl = ts.isImportSpecifier(d) ? d.parent.parent.parent : d.parent
        return !d.isTypeOnly && ts.isStringLiteral(decl.moduleSpecifier) && decl.moduleSpecifier.text.startsWith('.')
      }
      return false
    })
  )
}

/** True when the key of `o[k]` is a string or number literal. */
function hasLiteralKey(access) {
  const k = strip(access.argumentExpression)
  return ts.isStringLiteral(k) || ts.isNoSubstitutionTemplateLiteral(k) || ts.isNumericLiteral(k)
}

/** True when a member chain (`z.options.a`, `z['options']`) holds the member `name`. */
function chainHas(node, name, ctx) {
  for (let n = strip(node); isMember(n); n = strip(n.expression)) if (memberName(n, ctx) === name) return true
  return false
}

/** The `this` argument that a call gives (THIS_ARG_INDEX), or undefined. */
function thisArgument(call, ctx) {
  const callee = strip(call.expression)
  const name = isMember(callee) ? memberName(callee, ctx) : undefined
  const index = name === undefined ? undefined : THIS_ARG_INDEX.get(name)
  const arg = index === undefined ? undefined : call.arguments[index]
  if (!arg) return undefined
  if (name === 'addEventListener' || name === 'removeEventListener') {
    // The DOM options: a boolean, or an object literal of the listener options.
    const a = strip(arg)
    if (a.kind === ts.SyntaxKind.TrueKeyword || a.kind === ts.SyntaxKind.FalseKeyword) return undefined
    if (ts.isObjectLiteralExpression(a) && a.properties.every((p) => (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && LISTENER_OPTIONS.has(keyName(p) ?? ''))) return undefined
  }
  return arg
}

/**
 * True for the one link address that code may set (review 10 SF-5): in
 * S10Exports.tsx, `link.href = url`, where `link` is a `const` made by
 * `document.createElement('a')`, `url` is a `const` made by
 * `URL.createObjectURL(new Blob([...], { type: 'text/csv…' }))`, and the same
 * function sets `link.download`. A blob of another type (an HTML page) fails.
 */
function isCsvDownload(node, path, ctx) {
  if (path !== CSV_EXPORT_FILE || !ts.isPropertyAccessExpression(node)) return false
  const o = outer(node)
  const assign = o.parent
  if (!assign || !ts.isBinaryExpression(assign) || assign.left !== o || assign.operatorToken.kind !== ts.SyntaxKind.EqualsToken) return false
  const link = strip(node.expression)
  const value = strip(assign.right)
  if (!ts.isIdentifier(link) || !ts.isIdentifier(value)) return false
  const isGlobalName = (e, text) => ts.isIdentifier(e) && e.text === text && !ctx.declared.has(text)
  // link: const link = document.createElement('a')
  const made = constInitializer(link, ctx) && strip(constInitializer(link, ctx))
  if (!made || !ts.isCallExpression(made) || made.arguments.length !== 1 || !ts.isPropertyAccessExpression(made.expression)) return false
  if (made.expression.name.text !== 'createElement' || !isGlobalName(strip(made.expression.expression), 'document')) return false
  const tag = strip(made.arguments[0])
  if (!ts.isStringLiteral(tag) || tag.text !== 'a') return false
  // url: const url = URL.createObjectURL(new Blob([...], { type: 'text/csv' }))
  const init = constInitializer(value, ctx) && strip(constInitializer(value, ctx))
  if (!init || !ts.isCallExpression(init) || init.arguments.length !== 1 || !ts.isPropertyAccessExpression(init.expression)) return false
  if (init.expression.name.text !== 'createObjectURL' || !isGlobalName(strip(init.expression.expression), 'URL')) return false
  const blob = strip(init.arguments[0])
  if (!ts.isNewExpression(blob) || !isGlobalName(strip(blob.expression), 'Blob') || blob.arguments?.length !== 2) return false
  const opts = strip(blob.arguments[1])
  if (!ts.isObjectLiteralExpression(opts) || opts.properties.length !== 1) return false
  const type = opts.properties[0]
  if (!ts.isPropertyAssignment(type) || keyName(type) !== 'type' || !ts.isStringLiteral(strip(type.initializer))) return false
  if (!/^text\/csv(?:;|$)/i.test(strip(type.initializer).text)) return false
  // The same function sets link.download.
  let fn = node.parent
  while (fn && !ts.isFunctionLike(fn)) fn = fn.parent
  if (!fn?.body) return false
  let download = false
  const visit = (x) => {
    if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const left = strip(x.left)
      if (ts.isPropertyAccessExpression(left) && left.name.text === 'download' && ts.isIdentifier(strip(left.expression)) && strip(left.expression).text === link.text) download = true
    }
    if (!download) ts.forEachChild(x, visit)
  }
  visit(fn.body)
  return download
}

/**
 * The names that an import or export of a package takes, other than those of
 * `allowed`: `* as N` for a namespace, the local name for a default import,
 * `*` for `export *`. Type-only names are not counted: they are not in the bundle.
 */
function packageImportProblems(node, allowed) {
  const bad = []
  if (ts.isImportDeclaration(node)) {
    const clause = node.importClause
    if (!clause || clause.isTypeOnly) return bad
    if (clause.name) bad.push(clause.name.text)
    const named = clause.namedBindings
    if (named && ts.isNamespaceImport(named)) bad.push(`* as ${named.name.text}`)
    if (named && ts.isNamedImports(named)) {
      for (const e of named.elements) if (!e.isTypeOnly && !allowed.has((e.propertyName ?? e.name).text)) bad.push((e.propertyName ?? e.name).text)
    }
  } else if (ts.isExportDeclaration(node) && !node.isTypeOnly) {
    const named = node.exportClause
    if (!named) bad.push('*')
    else if (ts.isNamespaceExport(named)) bad.push(`* as ${named.name.text}`)
    else for (const e of named.elements) if (!e.isTypeOnly && !allowed.has((e.propertyName ?? e.name).text)) bad.push((e.propertyName ?? e.name).text)
  }
  return bad
}

/**
 * The R-23 problems of one parsed script file. Each is `{ line, reason }`.
 * `project` (from collectConstants) lets the check fold constants that the
 * file imports. Without it, each file is read alone.
 */
export function findParsedProblems(file, text, project) {
  const path = norm(file)
  if (!isParsedFile(path)) return []
  const kind = /\.[cm]?[jt]sx$/.test(path) || /\.[cm]?js$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind)
  const testHelper = path.startsWith('web/src/test/')
  const dataModule = path.startsWith('web/src/data/')
  const isUploadModule = path === UPLOAD_MODULE
  const ctx = { declared: declaredNames(sf), imports: importLinks(sf, path), project, flagImported: false, path }
  const problems = []
  const add = (node, reason) => problems.push({ line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, reason })

  // Syntax errors: the file must parse, or the check cannot read it.
  for (const d of sf.parseDiagnostics ?? []) {
    problems.push({ line: sf.getLineAndCharacterOfPosition(d.start ?? 0).line + 1, reason: 'the file does not parse' })
    break
  }

  // UPLOADS_ENABLED must be the flag of flags.ts, not a local constant.
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue
    if (resolveImport(path, st.moduleSpecifier.text) !== FLAGS_MODULE) continue
    const named = st.importClause?.namedBindings
    if (named && ts.isNamedImports(named) && named.elements.some((e) => e.name.text === 'UPLOADS_ENABLED' && !e.propertyName)) ctx.flagImported = true
  }
  if ((ctx.declared.get('UPLOADS_ENABLED') ?? []).some((d) => !ts.isImportSpecifier(d)) && path !== 'web/src/flags.ts') {
    ctx.flagImported = false
  }

  let uploadPosts = 0
  const visit = (node) => {
    // --- Imports and exports ------------------------------------------------
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text
      const target = resolveImport(path, spec)
      if (!testHelper && !spec.startsWith('./') && !spec.startsWith('../') && !PACKAGES.has(spec)) add(node, `import of a package that is not on the R-23 list: ${spec}`)
      const clause = ts.isImportDeclaration(node) ? node.importClause : undefined
      const named = ts.isImportDeclaration(node) ? clause?.namedBindings : node.exportClause
      const names = named && (ts.isNamedImports(named) || ts.isNamedExports(named)) ? named.elements.map((e) => (e.propertyName ?? e.name).text) : []
      const whole = (named && (ts.isNamespaceImport(named) || ts.isNamespaceExport(named))) || (ts.isExportDeclaration(node) && !node.exportClause) || !!clause?.name
      if (target === 'web/src/data/upload' && path !== UPLOAD_FORM && !node.isTypeOnly && (whole || names.includes('sendUpload'))) {
        add(node, 'sendUpload used outside parts/UploadForm.tsx')
      }
      if (target === 'web/src/parts/UploadForm' && (ts.isExportDeclaration(node) || whole)) add(node, 'UploadForm exported again or imported as a whole')
      for (const n of names) if (ELEMENT_FACTORIES.has(n)) add(node, `element factory imported: ${n}`)
      if (spec === 'leaflet' && !testHelper) {
        for (const bad of packageImportProblems(node, LEAFLET_NAMES)) add(node, `leaflet import not on the R-23 list: ${bad}`)
      }
      if (spec === 'react-leaflet' && !testHelper) {
        for (const bad of packageImportProblems(node, REACT_LEAFLET_NAMES)) add(node, `react-leaflet import not on the R-23 list: ${bad}`)
      }
      if (spec === 'react-router-dom' && !testHelper) {
        for (const bad of packageImportProblems(node, ROUTER_NAMES)) add(node, `react-router-dom import not on the R-23 list: ${bad}`)
        // Review 11 F-1: only parts/AppLink.tsx links to a route, and it checks the route.
        if (!(ts.isImportDeclaration(node) ? clause?.isTypeOnly : node.isTypeOnly)) {
          const values = named && (ts.isNamedImports(named) || ts.isNamedExports(named)) ? named.elements.filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).text) : []
          if (values.includes('Link') && (path !== APP_LINK || ts.isExportDeclaration(node))) add(node, path === APP_LINK ? 'Link exported again' : 'Link imported outside parts/AppLink.tsx')
        }
      }
    }
    // A factory taken from an object: `const { createElement: h } = React`.
    if (ts.isBindingElement(node)) {
      const key = node.propertyName ?? node.name
      const k = ts.isIdentifier(key) || ts.isStringLiteral(key) ? key.text : undefined
      if (k !== undefined && ELEMENT_FACTORIES.has(k)) add(node, `element factory imported: ${k}`)
      if (k !== undefined && ATTR_MEMBERS.has(k) && !testHelper) add(node, `attribute node used: ${k}`)
      // `const { createContextualFragment: c } = range` (review 8 SF-1).
      if (k !== undefined && REQUEST_NAMES.has(k) && !testHelper) add(node, `request API or hidden code: ${k}`)
      if (k !== undefined && LEAFLET_SINKS.has(k) && ts.isObjectBindingPattern(node.parent) && !testHelper) add(node, `Leaflet HTML sink: ${k}`)
      // `const { location: where } = doc` (review 10 SF-2).
      if (k !== undefined && FORBIDDEN_MEMBERS.has(k) && ts.isObjectBindingPattern(node.parent) && !testHelper) add(node, `member not allowed: ${k}`)
      // `const { assign } = Object` (review 6 SF-1).
      const decl = node.parent?.parent
      const from = decl && ts.isVariableDeclaration(decl) && decl.initializer ? strip(decl.initializer) : undefined
      if (k === 'assign' && from && ts.isIdentifier(from) && from.text === 'Object' && !ctx.declared.has('Object')) add(node, 'Object.assign used other than as a direct call')
    }

    // --- Shapes that hide a name or a call (review 5) ------------------------
    // Test helpers (web/src/test/) are not bundled: app code may not import them.
    if (ts.isComputedPropertyName(node) && !inType(node) && !testHelper) {
      const e = strip(node.expression)
      if (!(ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isNumericLiteral(e))) add(node, 'computed property name')
    }
    if ((ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node)) && !testHelper) add(node, 'getter or setter')
    // Leaflet `attribution` option: an HTML string (review 9 SF-3).
    // Review 10 SF-3: also a computed literal key, and the zoom control texts.
    if ((ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && LEAFLET_HTML_KEYS.has(keyName(node) ?? '') && !testHelper) add(node, `Leaflet HTML sink: ${keyName(node)}`)
    if (ts.isTaggedTemplateExpression(node) && !testHelper) add(node, 'tagged template')
    // Review 11 F-1: AppLink does not give `Link` to another file.
    if (path === APP_LINK && ts.isExportSpecifier(node) && !node.parent.parent.moduleSpecifier && (node.propertyName ?? node.name).text === 'Link') add(node, 'Link exported again')
    if (path === APP_LINK && ts.isExportAssignment(node) && ts.isIdentifier(strip(node.expression)) && strip(node.expression).text === 'Link') add(node, 'Link exported again')
    // Review 11 F-1: a route helper returns fixed paths; a route constant is one; a `to` key holds a route value.
    if (!testHelper && (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) && node.name && ts.isIdentifier(node.name)) {
      const fn = ts.isFunctionDeclaration(node) ? node : node.initializer && strip(node.initializer)
      if (ROUTE_HELPERS.has(node.name.text) && fn && (ts.isFunctionDeclaration(fn) || ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) && !returnsFixedRoutes(fn, ctx)) {
        add(node, 'route helper that does not return a fixed path')
      }
      if (ROUTE_CONSTANTS.has(node.name.text) && ts.isVariableDeclaration(node) && !(node.initializer && isFixedRoute(node.initializer, ctx))) add(node, 'route constant that is not a fixed path')
    }
    if (!testHelper && !inType(node) && ts.isPropertyAssignment(node) && keyName(node) === 'to' && ts.isObjectLiteralExpression(node.parent) && !isRouteValue(node.initializer, ctx)) add(node, ROUTE_VALUE)
    if (!testHelper && !inType(node) && ts.isShorthandPropertyAssignment(node) && node.name.text === 'to' && !isRouteValue(node.name, ctx)) add(node, ROUTE_VALUE)
    if (ts.isExportSpecifier(node) && !node.parent.parent.moduleSpecifier) {
      const name = (node.propertyName ?? node.name).text
      if ((name === 'sendUpload' && !isUploadModule) || (name === 'UploadForm' && path !== UPLOAD_FORM)) add(node, `${name} exported again`)
    }
    if (ts.isExportAssignment(node) && ts.isIdentifier(strip(node.expression)) && ['sendUpload', 'UploadForm'].includes(strip(node.expression).text)) {
      add(node, 'upload part exported again')
    }

    // --- Dynamic import, eval-like calls -------------------------------------
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) add(node, 'dynamic import')
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const callee = strip(node.expression)
      if (ts.isIdentifier(callee) && ['setTimeout', 'setInterval'].includes(callee.text) && node.arguments?.length && fold(node.arguments[0], ctx) !== undefined) {
        add(node, 'code in a string (setTimeout)')
      }
    }

    // --- Identifiers ---------------------------------------------------------
    if (ts.isIdentifier(node) && isValueIdentifier(node) && !testHelper) {
      const name = node.text
      if (isGlobal(node, ctx)) {
        const o = outer(node)
        const p = o.parent
        const asObject = p && isMember(p) && p.expression === o
        const typeOf = p && ts.isTypeOfExpression(p)
        if (!asObject && !typeOf) add(node, `global object used as a value: ${name}`)
      } else if (REQUEST_NAMES.has(name) && !ctx.declared.has(name)) {
        const o = outer(node)
        const p = o.parent
        const instanceOfRight = p && ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword && p.right === o
        if (!instanceOfRight) add(node, `request API or hidden code: ${name}`)
      } else if (name === 'fetch' && !ctx.declared.has('fetch')) {
        const o = outer(node)
        const p = o.parent
        const direct = p && ts.isCallExpression(p) && p.expression === o
        if (!dataModule) add(node, 'network call (fetch) outside web/src/data')
        else if (!direct) add(node, 'fetch used other than as a direct call')
        else if (isUploadModule) {
          if (!isUploadPost(p)) add(node, 'request in the upload module other than the one POST')
          else uploadPosts += 1
        } else {
          const [url, init, ...rest] = p.arguments
          if (rest.length || !url) add(node, 'fetch with other arguments')
          if (url && !isDataAddress(url, ctx)) add(url, 'fetch address that is not a fixed data/ path')
          if (init) for (const reason of getInitProblems(init)) add(init, reason)
        }
      } else if (name === 'Object' && !ctx.declared.has('Object')) {
        // Only `Object.<name>`: an alias of Object hides Object.assign (review 6 SF-1).
        const o = outer(node)
        const p = o.parent
        const asObject = p && isMember(p) && p.expression === o
        const instanceOfRight = p && ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword && p.right === o
        if (!asObject && !instanceOfRight) add(node, 'global Object used as a value')
      } else if (name === 'L' && !ctx.declared.has('L')) {
        // The global of the Leaflet script build (review 9 SF-3).
        add(node, 'global L of Leaflet used')
      } else if (name === 'open' && !ctx.declared.has('open')) {
        add(node, 'global open()')
      } else if (name === 'UploadForm' && path !== UPLOAD_FORM) {
        add(node, 'UploadForm used as a value')
      }
    }

    // --- Member access -------------------------------------------------------
    if (isMember(node) && !testHelper) {
      const name = memberName(node, ctx)
      const o = outer(node)
      const isTop = !(o.parent && isMember(o.parent) && o.parent.expression === o)
      const path2 = globalPath(node, ctx)
      if (path2 && ts.isElementAccessExpression(node)) add(node, 'computed access to a global object')
      if (path2 && isTop) {
        const joined = path2.map((n) => n ?? '[?]').join('.')
        if (!pathAllowed(path2)) add(node, `global path not on the R-23 list: ${joined}`)
        else if (isAssigned(node) && !GLOBAL_SETTABLE.has(joined)) add(node, `global path set: ${joined}`)
      }
      if (name !== undefined && REQUEST_NAMES.has(name)) add(node, `request API or hidden code: ${name}`)
      if (name === 'fetch' && !path2) add(node, 'network call (fetch) as a property')
      if (name !== undefined && REQUEST_PROPERTIES.has(name) && isAssigned(node)) add(node, `request property set: ${name}`)
      // Review 7 SF-1: a part of a link address. `href` has its own rule below.
      if (name !== undefined && name !== 'href' && LINK_PARTS.has(name) && !path2 && isAssigned(node)) add(node, `link address part set: ${name}`)
      if (name !== undefined && ATTR_MEMBERS.has(name)) add(node, `attribute node used: ${name}`)
      if (name !== undefined && LEAFLET_SINKS.has(name) && !(name === 'bindTooltip' && isNodeTooltip(node, ctx))) add(node, `Leaflet HTML sink: ${name}`)
      // Only the CSV blob download of S10 Exports (review 10 SF-5).
      if (name === 'href' && isAssigned(node) && !isCsvDownload(node, path, ctx)) add(node, 'link address set in code')
      // Review 10 SF-1: `a[k] = v` with any key but a number literal. A
      // computed write hides the name from every rule above.
      if (ts.isElementAccessExpression(node) && isAssigned(node) && !ts.isNumericLiteral(strip(node.argumentExpression))) add(node, 'member set by a key that is not a number')
      // Review 10 SF-1: `[html].forEach(layer[k], layer)`. A computed member
      // goes only into a function of the app, which cannot give it a `this`.
      if (ts.isElementAccessExpression(node) && !hasLiteralKey(node)) {
        const p = o.parent && ts.isSpreadElement(o.parent) ? o.parent : o
        const call = p.parent
        if (call && (ts.isCallExpression(call) || ts.isNewExpression(call)) && call.arguments?.includes(p) && !isAppFunction(call.expression, ctx)) {
          add(node, 'computed member passed to code outside the app')
        }
      }
      // Review 10 SF-3: Leaflet keeps HTML in `options` (zoomInText, attribution, ...).
      if (name === 'options' && !isAssigned(node)) add(node, 'Leaflet options used')
      if (isAssigned(node) && chainHas(node, 'options', ctx)) add(node, 'Leaflet options set')
      if (ts.isElementAccessExpression(node) && isBuilt(node.argumentExpression) && name !== undefined) add(node, 'computed access by a built name')
      if (ts.isElementAccessExpression(node) && !path2) {
        const why = keyProblem(node.argumentExpression, ctx)
        if (why) add(node, why)
      }
      // `window.document` is the global `document`: a global path is checked above.
      if (name !== undefined && FORBIDDEN_MEMBERS.has(name) && !(path2 && path2.length === 1)) add(node, `member not allowed: ${name}`)
      if (name !== undefined && ELEMENT_FACTORIES.has(name)) {
        const p = o.parent
        if (!(p && ts.isCallExpression(p) && p.expression === o)) add(node, `element factory used other than as a direct call: ${name}`)
      }
      if (isObjectAssign(node, ctx)) {
        const p = o.parent
        if (!(p && ts.isCallExpression(p) && p.expression === o)) add(node, 'Object.assign used other than as a direct call')
      }
      if (name === 'open') {
        const p = o.parent
        if (p && ts.isCallExpression(p) && p.expression === o) add(node, 'open() call')
      }
      // A member called by a name that is not fixed: `form[k]()`.
      if (ts.isElementAccessExpression(node) && name === undefined) {
        const p = o.parent
        if (p && (ts.isCallExpression(p) || ts.isTaggedTemplateExpression(p)) && strip(p.expression ?? p.tag) === node) add(node, 'member called by a name that is not fixed')
      }
    }

    // --- Calls that make elements or set attributes --------------------------
    if (ts.isCallExpression(node)) {
      const callee = strip(node.expression)
      const name = ts.isIdentifier(callee) ? callee.text : isMember(callee) ? memberName(callee, ctx) : undefined
      if (name === 'createElement' || name === 'createElementNS' || name === 'jsx' || name === 'jsxs' || name === 'jsxDEV' || name === 'cloneElement') {
        const arg = node.arguments[name === 'createElementNS' ? 1 : 0]
        const tag = arg && (ts.isStringLiteral(strip(arg)) || ts.isNoSubstitutionTemplateLiteral(strip(arg))) ? strip(arg).text.toLowerCase() : undefined
        if (!tag || !CREATE_TAGS.has(tag)) add(node, `element made in code: ${tag ?? '(not a fixed tag)'}`)
      }
      if (name === 'setAttribute' || name === 'setAttributeNS' || name === 'toggleAttribute' || name === 'setAttributeNode') {
        const arg = node.arguments[name === 'setAttributeNS' ? 1 : 0]
        const attr = arg && (ts.isStringLiteral(strip(arg)) || ts.isNoSubstitutionTemplateLiteral(strip(arg))) ? strip(arg).text.toLowerCase() : undefined
        // With a namespace, the prefix is free: `x:href` in the xlink namespace is `xlink:href` (review 8 SF-1).
        const local = attr?.includes(':') ? attr.slice(attr.lastIndexOf(':') + 1) : attr
        const blocked = (a) => REQUEST_ATTRIBUTES.has(a) || a === 'type' || a.startsWith('on')
        if (!attr || blocked(attr) || blocked(local)) add(node, `attribute set in code: ${attr ?? '(not a fixed name)'}`)
      }
      if (isObjectAssign(callee, ctx) && !testHelper) {
        // Review 6 SF-1: `Object.assign(el, { ping: u })` sets `el.ping`. Each
        // source is an object literal of fixed keys, and no key is a request
        // property, a request attribute, an HTML sink, `type` or a handler.
        // Only a merge into a new object literal (`Object.assign({}, a, b)`)
        // may copy from a name: it changes no element.
        const [target, ...sources] = node.arguments
        const fresh = !!target && !ts.isSpreadElement(target) && ts.isObjectLiteralExpression(strip(target))
        if (!target || ts.isSpreadElement(target)) add(node, 'property copy from an object that is not a literal')
        // Review 10 SF-3: `Object.assign(control.options, { zoomInText })`.
        if (target && !ts.isSpreadElement(target) && chainHas(target, 'options', ctx)) add(node, 'Leaflet options set')
        for (const s of sources) {
          const src = ts.isSpreadElement(s) ? undefined : strip(s)
          if (!src || !ts.isObjectLiteralExpression(src)) {
            if (!fresh) add(s, 'property copy from an object that is not a literal')
            continue
          }
          for (const prop of src.properties) {
            if (ts.isSpreadAssignment(prop)) {
              add(prop, 'property copy with a spread')
              continue
            }
            const key = ts.isGetAccessorDeclaration(prop) || ts.isSetAccessorDeclaration(prop) ? undefined : keyName(prop)
            if (key === undefined) add(prop, 'property copy with a key that is not a literal')
            else if (isCopyKeyBlocked(key)) add(prop, `property set by a copy: ${key}`)
          }
        }
      }
      // Review 10 SF-1: no call gives a function another `this` (forEach(fn, obj), on(type, fn, obj)).
      if (thisArgument(node, ctx) && !testHelper) add(node, 'function called with a this argument')
      if ((name === 'assign' || name === 'replace' || name === 'reload') && isMember(callee)) {
        const target = strip(callee.expression)
        if ((ts.isIdentifier(target) && target.text === 'location') || (isMember(target) && memberName(target, ctx) === 'location')) add(node, 'navigation in code')
      }
    }

    // --- Strings -------------------------------------------------------------
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node) || ts.isBinaryExpression(node) || (ts.isCallExpression(node) && isBuilt(node))) && !testHelper) {
      const parentBuilt = node.parent && (isBuilt(node.parent) || ts.isTemplateSpan(node.parent))
      if (!parentBuilt && !ts.isImportDeclaration(node.parent) && !ts.isExportDeclaration(node.parent) && !ts.isLiteralTypeNode(node.parent)) {
        const value = fold(node, ctx)
        if (value !== undefined) {
          if (isBuilt(node)) {
            const v = value.trim()
            if (REQUEST_NAMES.has(v) || REQUEST_PROPERTIES.has(v) || REQUEST_ATTRIBUTES.has(v.toLowerCase()) || FORM_TAGS.has(v.toLowerCase()) || REQUEST_TAGS.has(v.toLowerCase()) || ANIMATION_TAGS.has(v.toLowerCase()) || GLOBALS.has(v) || v === 'fetch' || v === 'POST') {
              add(node, `name built from strings: ${v}`)
            }
            if (OUTSIDE.test(value)) add(node, 'outside address built from strings')
          }
          if (/\/upload\b/i.test(value) && !isUploadModule) add(node, 'upload path outside the upload module')
          if (WRITE_METHOD.test(value.trim()) && !isUploadModule) add(node, 'write method name')
          if (CSS_ABSOLUTE.test(value)) add(node, 'CSS address that is not a relative path')
        } else if (CSS_LOAD.test(literalText(node))) {
          // A CSS address that is made at run time can name any host.
          add(node, 'CSS url() built at run time')
        }
      }
    }

    // --- JSX -----------------------------------------------------------------
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) jsxProblems(node)

    ts.forEachChild(node, visit)
  }

  /** A file constant `{ key: Component, ... }` whose values are all capitalised names. */
  const isComponentMap = (node) => {
    if (!ts.isIdentifier(node)) return false
    const d = ctx.declared.get(node.text) ?? []
    if (d.length !== 1 || !ts.isVariableDeclaration(d[0]) || !d[0].initializer) return false
    const obj = strip(d[0].initializer)
    return (
      ts.isObjectLiteralExpression(obj) &&
      obj.properties.every((p) => ts.isPropertyAssignment(p) && ts.isIdentifier(strip(p.initializer)) && /^[A-Z]/.test(strip(p.initializer).text))
    )
  }

  const jsxProblems = (el) => {
    const tagNode = el.tagName
    const tag = jsxTagName(tagNode)
    const attrs = el.attributes.properties
    const byName = new Map()
    for (const a of attrs) if (ts.isJsxAttribute(a)) byName.set(attrName(a).toLowerCase(), a)
    const literal = (a) => {
      if (!a?.initializer) return undefined
      if (ts.isStringLiteral(a.initializer)) return a.initializer.text
      if (ts.isJsxExpression(a.initializer) && a.initializer.expression) return fold(a.initializer.expression, ctx)
      return undefined
    }
    const valueOf = (a) => (a?.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : a?.initializer)
    const intrinsic = tag !== undefined && /^[a-z]/.test(tag)

    if (tag === 'UploadForm' && path !== UPLOAD_FORM && !isGatedByUploadFlag(el.parent && ts.isJsxElement(el.parent) ? el.parent : el, ctx)) {
      add(el, 'UploadForm rendered without a check of UPLOADS_ENABLED')
    }
    if (tag !== undefined && !intrinsic && ts.isIdentifier(tagNode)) {
      // A tag from a variable: only a function, a class, an import or a call result (memo, forwardRef).
      const d = ctx.declared.get(tag) ?? []
      const ok =
        d.length > 0 &&
        d.every((x) => {
          if (ts.isFunctionDeclaration(x) || ts.isClassDeclaration(x) || ts.isImportSpecifier(x) || ts.isImportClause(x)) return true
          if (ts.isVariableDeclaration(x) && x.initializer) {
            const i = strip(x.initializer)
            if (ts.isArrowFunction(i) || ts.isFunctionExpression(i)) return true
            if (ts.isCallExpression(i) && ts.isIdentifier(strip(i.expression)) && ['memo', 'forwardRef'].includes(strip(i.expression).text)) return true
            // A component from a local map of components: `const Built = BUILT[entry.to]`.
            return ts.isElementAccessExpression(i) && isComponentMap(strip(i.expression))
          }
          return false
        })
      if (!ok && d.length > 0) add(el, `tag name from a variable: ${tag}`)
    }

    for (const a of attrs) {
      if (ts.isJsxSpreadAttribute(a)) {
        if (intrinsic && path !== BUTTON_PART) add(a, 'spread of props on an element')
        // Review 10 SF-3, SF-4: `<Link {...p}>` hides `to`; `<GeoJSON {...o}>` hides `attribution`.
        if (!intrinsic) add(a, 'spread of props on a component')
        continue
      }
      const name = attrName(a).toLowerCase()
      for (const key of LEAFLET_HTML_KEYS) if (name === key.toLowerCase()) add(a, `Leaflet HTML sink: ${key}`)
      // Review 11 F-1: the route of a component is a route value, never a prop, the environment or the data.
      if (!intrinsic && (name === 'to' || /[a-z]To$/.test(attrName(a))) && !(valueOf(a) && isRouteValue(valueOf(a), ctx))) add(a, ROUTE_VALUE)
      if (name === 'to') {
        const v = literal(a)
        const value = valueOf(a) && strip(valueOf(a))
        // A relative route (`definitions`, `../x`) or a fixed same-origin path (review 9 SF-1: no control character, no `//` after `${…}`).
        const relative = v !== undefined && /^\.{0,2}\/?[\w-]*$/.test(v)
        if (v !== undefined && !relative && !piecesAreLocal(addressPieces(value, ctx, { plus: true }) ?? [{ text: v, raws: [] }], { hash: true, strict: true, query: true })) {
          add(a, 'route to an address that is not a fixed path')
        }
        // A route built at run time starts with a fixed `/x` or `#`.
        if (v === undefined && value && isBuilt(value) && !piecesAreLocal(addressPieces(value, ctx, { plus: true }), { hash: true, strict: true, query: true })) {
          add(a, 'route to an address that is not a fixed path')
        }
      }
      if (!intrinsic) continue
      if (name === 'type') {
        const v = literal(a)
        if (tag === 'button' && path === BUTTON_PART && !(a.initializer && ts.isJsxExpression(a.initializer) && ts.isIdentifier(strip(a.initializer.expression)))) {
          add(a, 'button type in parts/Button.tsx')
        } else if (tag === 'button' && path !== BUTTON_PART && v !== 'button') add(a, 'button that is not type="button"')
      }
      if (name.startsWith('on') && literal(a) !== undefined) add(a, 'event handler in a string')
      if (name === 'href' && tag === 'a') {
        const value = valueOf(a)
        if (!value || !isLocalAddress(value, ctx, { hash: true, strict: true })) add(a, 'link to an address that is not a fixed same-origin path')
        continue
      }
      if (name === 'src' && tag === 'img') continue
      if (REQUEST_ATTRIBUTES.has(name)) add(a, `request attribute on an element: ${name}`)
    }

    if (!intrinsic) return
    const lower = tag.toLowerCase()
    if (FORM_TAGS.has(lower)) {
      const isTheFileInput =
        path === UPLOAD_FORM && lower === 'input' && literal(byName.get('type')) === 'file' && !attrs.some((a) => ts.isJsxSpreadAttribute(a)) && byName.get('type')?.initializer && ts.isStringLiteral(byName.get('type').initializer)
      if (isTheFileInput) ctx.fileInputs = (ctx.fileInputs ?? 0) + 1
      if (!isTheFileInput || ctx.fileInputs > 1) add(el, `form control: ${lower}`)
    }
    if (lower === 'button' && !byName.has('type')) add(el, 'button with no type="button"')
    if (ANIMATION_TAGS.has(lower)) add(el, `SVG animation element: ${lower}`)
    if (REQUEST_TAGS.has(lower)) {
      if (lower === 'img') {
        // Only a local asset, imported by name: <img src={logoSrc} />.
        const value = strip(valueOf(byName.get('src')) ?? el)
        const d = ts.isIdentifier(value) ? (ctx.declared.get(value.text) ?? []) : []
        const asset =
          d.length === 1 &&
          ts.isImportClause(d[0]) &&
          /^\.\.?\/[\w./-]+\.(svg|png|jpe?g|webp|gif|avif)$/.test(d[0].parent.moduleSpecifier.text)
        if (!asset || byName.has('srcset')) add(el, 'image that is not a local asset')
      } else if (lower !== 'use' || byName.has('href') || byName.has('xlink:href') || byName.has('xlinkhref')) {
        add(el, `element that makes a request: ${lower}`)
      }
    }

    // Labels of controls.
    const role = literal(byName.get('role'))
    const control = ['button', 'a', 'summary'].includes(lower) || (role !== undefined && CONTROL_ROLES.has(role))
    for (const key of ['aria-label', 'title', 'label', 'value', 'alt']) {
      const v = literal(byName.get(key))
      if (v !== undefined && CONTROL_VERB.test(decode(v)) && (control || key === 'aria-label')) add(el, `item action word in a label: ${decode(v).trim()}`)
    }
    if (control && ts.isJsxOpeningElement(el)) {
      if (hasBuiltLabel(el.parent, ctx)) add(el, 'control label built at run time')
      const t = decode(jsxChildText(el.parent, ctx))
      if (CONTROL_VERB.test(t)) add(el, `item action word in a control: ${t.trim()}`)
    }
  }

  // Components named as controls: <Button>, <LinkButton>, <Link>, <NavLink>.
  const componentLabels = (node) => {
    if (ts.isJsxElement(node)) {
      const tag = jsxTagName(node.openingElement.tagName)
      if (tag && /^[A-Z]/.test(tag) && /(Button|Link)$/.test(tag)) {
        if (hasBuiltLabel(node, ctx)) add(node, 'control label built at run time')
        const t = decode(jsxChildText(node, ctx))
        if (CONTROL_VERB.test(t)) add(node, `item action word in a control: ${t.trim()}`)
      }
    }
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && /^[A-Z]/.test(jsxTagName(node.tagName) ?? '')) {
      for (const a of node.attributes.properties) {
        if (!ts.isJsxAttribute(a)) continue
        const key = attrName(a).toLowerCase()
        if (!['aria-label', 'label', 'title', 'actionlabel', 'buttonlabel', 'linklabel', 'cta'].includes(key)) continue
        const v = a.initializer && (ts.isStringLiteral(a.initializer) ? a.initializer.text : ts.isJsxExpression(a.initializer) && a.initializer.expression ? fold(a.initializer.expression, ctx) : undefined)
        if (v !== undefined && /(Button|Link)$/.test(jsxTagName(node.tagName)) && CONTROL_VERB.test(decode(v))) add(node, `item action word in a label: ${decode(v).trim()}`)
      }
    }
    ts.forEachChild(node, componentLabels)
  }

  visit(sf)
  componentLabels(sf)
  if (isUploadModule && uploadPosts > 1) problems.push({ line: 1, reason: 'more than one POST in the upload module' })
  const seen = new Set()
  return problems.filter((p) => {
    const k = `${p.line} ${p.reason}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}
