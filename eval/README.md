# Scale-reading accuracy

The claim we test: **two independent readings (the phone's and a cloud model's) must agree, and a wrong weight is never accepted.**

## Data
Photos are never committed (`eval/data/` is ignored). Three sources, reported separately:

| Source | What | Licence |
|---|---|---|
| `public:<dataset>` | Real photos of digital scale displays from open datasets (Roboflow Universe) | Only sets whose licence allows reuse; each credited in `results/sources.md` |
| `own` | Our photos of a pocket jewellery scale at home: different light, angles, glare, some blurred on purpose | Ours |
| `workshop` | Real weighings from the workshop, with weights confirmed by both sides | Ours, with consent |

AI-generated images are used only as a separately labelled stress test, never counted as accuracy.

## Run
1. Put photos in `eval/data/` and list them in `eval/data/labels.csv` (columns in `run.mjs`).
2. Start the API with `VISION_DRIVER=openai`.
3. `OTTO_TOKEN=$(curl -s -X POST localhost:4000/v1/demo/session | jq -r .accessToken) node eval/run.mjs`

## What is reported (`results/latest.json`)
Per source: photos, cloud reading right, phone reading right, both agree, **wrong weights accepted** (must be 0), blocked for a retake.
