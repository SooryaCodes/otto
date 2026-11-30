# 0004. Two independent readings, decided by plain code

Date: 2026-11-30. Status: accepted.

## Context
A misread weight that reaches a signature is the one failure the product cannot afford. Seven-segment displays are easy to misread (6 and 8, 1 and 7), and glare hides digits.

## Decision
The phone reads the display on the device; a cloud vision model reads the same photo. `checkWeighing` in `packages/domain` accepts the weight only when both parse with the scale's exact number of decimals and agree to the last digit. It also blocks reused or stale photos, impossible weights and impossible steps. No model can override it. A single reading is allowed only where a source has no phone reading, with a warning shown to the person confirming.

## Consequences
Some good photos are sent back for a retake. We report both rates (accepted right, and wrong accepted, which must be zero).
