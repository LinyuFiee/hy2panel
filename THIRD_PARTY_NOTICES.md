# Third-party notices

## sing-box

Project: https://github.com/SagerNet/sing-box

Versions selected by the installer: the exact releases in
`packaging/sing-box-versions.json`

License: GNU General Public License v3.0 or later

License text: https://github.com/SagerNet/sing-box/blob/master/LICENSE

Copyright (C) 2022 by nekohasekai <contact-sagernet@sekai.icu>

The upstream license also states that derived projects may not use the
application's name or imply association without prior consent.

The installer downloads an allowlisted official Linux binary and verifies its
asset name, size, and SHA-256. The binary is not repackaged in hy2panel's
Release bundle.

## Hairline

Project: https://github.com/lucasmarkes/hairline

Package: `@lucasmarkes/hairline` 0.5.1

License: MIT

Copyright (c) 2026 Lucas Marques

hy2panel retains a source component that uses Hairline's DOM API and the
package dependency. No current page mounts the figure.
The data-driven chart in `IsometricTrafficChart.vue` is project-owned and is
not part of Hairline. The full MIT notice also ships with the web assets at
`web/public/licenses/Hairline-MIT.txt`.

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

## Ark Pixel Font

Project: https://github.com/TakWolf/ark-pixel-font

Face: Ark Pixel 12px Monospaced, Simplified Chinese (`zh_hans`)

License: SIL Open Font License 1.1

The unmodified WOFF2 font is hosted locally in `web/public/fonts/`.
The complete copyright and license text ships beside it as
`web/public/fonts/OFL-ArkPixel.txt`.

## shadcn-vue generated component sources

Project: https://github.com/unovue/shadcn-vue

License: MIT

The frontend includes project-owned component source generated from and adapted
from shadcn-vue. The source remains vendored in this repository rather than
loaded from a CDN.

## Reka UI

Project: https://github.com/unovue/reka-ui

Package: `reka-ui`

License: MIT

## Tailwind CSS

Project: https://github.com/tailwindlabs/tailwindcss

Packages: `tailwindcss`, `@tailwindcss/vite`

License: MIT

## VueUse

Project: https://github.com/vueuse/vueuse

Package: `@vueuse/core`

License: MIT

## Vue Sonner

Project: https://github.com/xiaoluoboding/vue-sonner

Package: `vue-sonner`

License: MIT

## Class utilities

Projects: https://github.com/joe-bell/cva, https://github.com/lukeed/clsx,
https://github.com/dcastil/tailwind-merge

Packages: `class-variance-authority`, `clsx`, `tailwind-merge`

Licenses: Apache-2.0 (CVA), MIT (clsx and tailwind-merge)

## LibreSpeed CLI

Project: https://github.com/librespeed/speedtest-cli

Version used by the installer: 1.0.14

License: GNU Lesser General Public License v3.0

License text: https://github.com/librespeed/speedtest-cli/blob/master/LICENSE

The installer downloads the official Linux binary and verifies it against the
project's official `checksums.txt`. The binary is not repackaged in hy2panel's
Release bundle.

## Lucide

Project: https://github.com/lucide-icons/lucide

Package: `@lucide/vue`

License: ISC

License text: https://github.com/lucide-icons/lucide/blob/main/LICENSE

## Vue

Project: https://github.com/vuejs/core

License: MIT

## QRCode for Node.js

Project: https://github.com/soldair/node-qrcode

License: MIT
