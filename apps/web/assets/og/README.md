# Share image assets

`src/app/og.tsx` draws the share image (`/opengraph-image`, `/twitter-image`) with `next/og`, which reads neither variable fonts, WOFF2 nor WebP. So it uses these copies.

| File | Made from | How |
|---|---|---|
| `AnekLatin-SemiBold.ttf` | `apps/android/app/src/main/res/font/anek_latin.ttf` (google/fonts, `ofl/aneklatin/AnekLatin[wdth,wght].ttf`) | `hb-subset anek_latin.ttf --variations="wght=600 wdth=100" --unicodes="20-7E,A0-FF,2009,2013,2014,2018,2019,201C,201D,2022,2026,202F,20B9"` |
| `Geist-Regular.ttf` | `apps/android/app/src/main/res/font/geist.ttf` (google/fonts, `ofl/geist/Geist[wght].ttf`) | the same, with `--variations="wght=400"` |
| `hands.jpg` | `public/photos/hands-engraving-goa.jpg` ("Traditional goldsmith engraving a ring, Goa, India" by SerChevalerie, CC0, Wikimedia Commons) | cropped to the hands and resized to 440 x 630, the size it is drawn at (`sips`) |

Anek (Ek Type) and Geist are licensed under the SIL Open Font License 1.1 (`OFL-Anek.txt`, `OFL-Geist.txt`). Neither names a reserved font name, so these subsets are allowed. If the photo changes, make the crop again.
