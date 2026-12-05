# dsh-preview-find

DeepSeek Harness 的文件预览"查找"插件：在预览工具栏加一个搜索按钮，点开后像编辑器的查找小窗一样，在预览显示的文本里搜索、高亮全部命中、并逐个跳转。

## 安装

安装 release 里打包好的 tgz，里面已经带着构建好的浏览器半，本机不需要编译：

```sh
dsh plugin --profile web add \
  https://github.com/driekey/dsh-preview-find/releases/download/v0.1.0/dsh-preview-find-0.1.0.tgz
```

这条命令把安装转发给该 profile 里的 pnpm，随后因为 `package.json` 声明了 `dsh.bundle.patch`，
它会自动把这个包登记为该 profile 的一层 bundle——不需要手动改 `dsh.profile.bundles`。刷新页面后，
凡是会渲染文本的预览都会出现搜索按钮；插件也会出现在 Plugins 页面，可以随时关掉。

裸 git spec（`github:driekey/dsh-preview-find`）只有在你想跟分支最新代码时才用：仓库不跟踪构建产物，
而 pnpm 默认禁止执行 git 包的 `prepare` 脚本（需要 allowlist），所以那种写法不是受支持的安装方式。

### 备选：npm

```sh
dsh plugin --profile web add dsh-preview-find
```

`npm publish` 通过 `prepack` 跑同一条构建，发布的 tarball 里同样带着 `lib/`。

### 从本地目录安装

```sh
pnpm install
pnpm run build      # lib/index.js（宿主半）+ lib/client.js（浏览器半）
dsh plugin --profile web add /absolute/path/to/dsh-preview-find
```

改完源码要重新 `pnpm run build`：浏览器产物按 revision 做不可变缓存，刷新页面就会拿到新的那份。

## 使用

搜索按钮在预览顶部那行里，位于预览自己的控件与"重新读取"之间：

```
路径 …  [解析类型] [换行] [搜索] [重新读取] [外部动作] [文档树]
```

Markdown 预览没有"换行"控件，所以搜索按钮正好在"重新读取"左边；代码预览会多一个"换行"在它左边。

| 控件 | 行为 |
| --- | --- |
| 搜索按钮 | 打开/关闭小窗 |
| 输入框 | 边输入边搜（停 120 ms 后执行） |
| `Enter` / `Shift+Enter` | 下一个 / 上一个命中 |
| `Esc` | 关闭小窗 |
| `Aa` | 区分大小写 |
| `ab\|` | 只匹配完整单词（全字匹配） |
| `.*` | 把输入当正则表达式 |

小窗显示命中位置与总数（`3/17`）、"无结果"，或正则写错时的提示。全部命中一种底色，当前命中另一种底色，并自动滚动到可见处。

## 搜索范围

搜的是预览真正渲染出来的文本——Markdown、代码、纯文本。文本按版面切成"块"，所以一个词可以跨过段落里的行内标记，但不会跨两段匹配。全字匹配把任何文字的字母、数字、下划线都算作词字符，所以 `搜索` 不会命中 `搜索引擎` 里的那一段，而段落自身的两端算作词边界。

- 分页加载的文件只搜已加载的部分；往下滚动时预览会继续读取更多页。
- 控件只在"预览会把文本铺进文档"的情况下出现：分页文本类（Markdown、代码、纯文本），以及 PDF
  （它的预览保留了真正的文本层）。图片、Office、Excel、HTML 是画像素或在 frame 里渲染的，完全不给控件，
  打开它们什么都不会加载。
- 同一个文件改用纯文本方式打开（例如 SVG）时控件会回来，因为那种方式真的渲染了文本。
- 高亮依赖 CSS Custom Highlight API（Chromium 105+、Safari 17.2+、Firefox 140+）。老浏览器上小窗照常计数和跳转，只是不画高亮。

## 接入方式

插件只有浏览器半（`dsh.client.platform: web`），只使用对外发布的接口：

- 用 `documentPreviews`（文档预览注册表）列出当前所有渲染器实现，只挑"会把文本铺进文档"的那些（分页文本类 + PDF 的文本层），按实现 id 往 `sidebar.right.tab.document.action` 这个工具栏扩展位各注册一个控件，之后新增或移除的实现也会跟上。
- 小窗直接搜索预览正文渲染出的文本，用 `CSS.highlights` 画高亮，完全不去改 React 渲染出的 DOM。
- 文案走 `previewFind` 这个 locale 命名空间（英文 + 中文，其它语言走共享回退链）。

## 开发

```sh
pnpm run build      # 产出 lib/index.js 与 lib/client.js
pnpm test           # 先构建，再跑单元测试与打包产物测试
pnpm run typecheck
```

`tests/bundle.spec.ts` 会按 web shell 的同一套 `window.__ModuleLoader__` 约定加载构建出来的 `lib/client.js`，配一张替身模块表，并真正渲染、点击控件。打包形状或模块请求写错，在进浏览器之前就会在这里报出来。
