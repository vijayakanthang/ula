#!/usr/bin/env bash
set -eu
export CHROMIUM_PATH="${CHROMIUM_PATH:-/usr/bin/chromium}"
for suite in session backend navigation browser workflows account offline community livechat; do
  echo "Running $suite"
  node "tests/$suite.mjs"
done
