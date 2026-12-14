# dsh-preview-find

在文件预览里查找。预览工具栏会多一个搜索按钮，点开像编辑器的查找小窗：在预览显示的文本里搜索、高亮全部命中、逐个跳转。

## 安装

需要 DSH `>=0.2.2-rc.5 <=0.3.0`。

```sh
dsh plugin --profile web add \
  https://github.com/driekey/dsh-preview-find/releases/download/v0.1.1/dsh-preview-find-0.1.1.tgz
```

从本地目录安装的话先构建（`pnpm install && pnpm run build`），然后把目录路径而不是包名装进去。

刷新页面，凡是会渲染文本的预览都会出现搜索按钮。

## 使用

| 控件 | 行为 |
| --- | --- |
| 搜索按钮 | 打开/关闭小窗 |
| 输入框 | 边输入边搜 |
| `Enter` / `Shift+Enter` | 下一个 / 上一个命中 |
| `Esc` | 关闭小窗 |
| `Aa` | 区分大小写 |
| `ab\|` | 只匹配完整单词 |
| `.*` | 把输入当正则表达式 |

小窗显示命中位置与总数（`3/17`）、"无结果"，或正则写错时的提示。全部命中一种底色、当前命中另一种，并自动滚到可见处。

搜的是预览真正渲染出来的文本：Markdown、代码、纯文本，以及 PDF 的文本层。图片、Office、Excel、HTML 没有按钮。分页加载的文件只搜已加载的部分。

高亮依赖 CSS Custom Highlight API（Chromium 105+、Safari 17.2+、Firefox 140+），老浏览器上照常计数和跳转，只是不画高亮。
