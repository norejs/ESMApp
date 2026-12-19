# @norejs/esmapp-contract

ESMApp 的 TypeScript 契约预览。可单独安装归档并用 `import type` 引用应用处理器、片段和激活接口。`ManifestV1` 由应用进程内部读取，`appVersion` 用于展示和诊断。

```ts
import type { AppHandler, BrowserEntryV1, FragmentV1 } from '@norejs/esmapp-contract'
```

这个版本用于仓库内核验和打包验收。来自文件、HTTP 或浏览器的数据仍需通过运行时校验。
