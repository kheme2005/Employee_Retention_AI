#!/bin/sh
# Vercel cancels the build on exit 0. Keep the legacy employee-retention-ai deployment intact.
if [ "${VERCEL_PROJECT_ID:-}" = "prj_i1cB5dOtmN9vy9zaOMPwuFYHLWfm" ]; then
  exit 0
fi

# Other projects build normally unless a marked commit changes only these guides or this rule.
git log -1 --format=%s | grep -Fq '[skip vercel]' || exit 1
git diff --quiet HEAD^ HEAD -- \
  ':(top,exclude)README.md' ':(top,exclude)PROJECT_HISTORY.md' \
  ':(top,exclude)ROADMAP.md' ':(top,exclude)AGENTS.md' \
  ':(top,exclude)V1_1_PROGRESS.md' ':(top,exclude)frontend/vercel.json' \
  ':(top,exclude)frontend/ignore-build.sh' || exit 1
exit 0
