# 第三方代码声明

本项目部分源代码移植/参考了以下 MIT 许可项目：

## lanyeeee/jmcomic-downloader

- 项目：https://github.com/lanyeeee/jmcomic-downloader
- 用途：18comic（禁漫天堂）来源适配器的移动端 API 协议、请求签名（token/tokenparam）、
  AES-256-ECB 响应解密、图片分段还原算法（`calculate_block_num` / `stitch_img`）
- 参考文件（上游）：
  - `src-tauri/src/jm_client.rs`
  - `src-tauri/src/downloader/download_img_task.rs`
- 对应本项目文件：`src/19-jmcomic.js`

```
MIT License

Copyright (c) lanyeeee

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

## hect0x7/JMComic-Crawler-Python

- 项目：https://github.com/hect0x7/JMComic-Crawler-Python
- 用途：18comic 动态 API 域名自愈——官方域名服务器列表、`newsvr-2025.txt` 响应格式，
  以及 AES-256-ECB 解密方式（`key = md5(API_DOMAIN_SERVER_SECRET)`）的参考实现。
- 参考文件（上游）：
  - `src/jmcomic/jm_config.py`（`DOMAIN_API_LIST`、`API_URL_DOMAIN_SERVER_LIST`、
    `API_DOMAIN_SERVER_SECRET`、`DOMAIN_IMAGE_LIST`）
  - `src/jmcomic/jm_client_impl.py`
- 对应本项目文件：`src/19-jmcomic.js`

```
MIT License

Copyright (c) 2023 hect0x7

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
