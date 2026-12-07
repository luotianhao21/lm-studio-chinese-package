# 第三方来源与许可

本汉化包包含的翻译数据与工具代码由本项目编写；以下第三方内容仅作为参考底稿或已按其许可使用。

## 1. LM Studio 官方本地化资源

- 项目：https://github.com/lmstudio-ai/localization
- 用途：zh-CN 翻译对照与英文键参考。
- 说明：本包不重新分发 LM Studio 安装包或二进制；仅对本机安装中的 `resources\app\.webpack\renderer\*.js` 做静态文案替换。
- LM Studio 名称与相关商标归其权利人所有。

## 2. HeLeiawa/lmstudio_chinese

- 项目：https://github.com/HeLeiawa/lmstudio_chinese
- 用途：0.4.26 硬编码界面文案与缺失 i18n 键的**候选翻译记忆**；全部条目经本项目术语表审校后使用，未直接采用其补丁逻辑。
- 许可：MIT License

```
MIT License

Copyright (c) 2026 HeLei_awa

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 3. Venshell/lmstudio-zh-cn

- 项目：https://github.com/Venshell/lmstudio-zh-cn
- 用途：仅作硬编码覆盖范围的交叉参考；其译文标注为 AI 生成，本项目未直接采用。
- 许可：MIT License（见其仓库）。

## 4. 本项目

- 补丁脚本、术语表、译文合并与验证工具：随包提供，按 MIT License 使用。
- 免责声明：非 LM Studio 官方产物；升级、重装或校验失败时请先用 `卸载汉化.bat` 回滚。使用风险由使用者自行承担。