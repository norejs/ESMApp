# @norejs/esm-app-contract

ESM App 的 TypeScript 契约预览。可单独安装归档并用 `import type` 引用 Manifest、片段、构建标识与激活接口。宿主和构建运行时以独立包交付。

```ts
import type { BrowserEntryV1, FragmentV1, ManifestV1 } from '@norejs/esm-app-contract'
```

这个版本用于仓库内核验和打包验收。来自文件、HTTP 或浏览器的数据仍需通过运行时校验。
