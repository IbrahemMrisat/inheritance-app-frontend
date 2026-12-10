#!/bin/sh
# Builds inheritance-lambda.zip: handler + engine only.
# The AI provider code (src/ai/aiService.js, providers, pricing) is left out on purpose:
# with AI_PROVIDER=none it is never loaded, and leaving it out proves the Lambda cannot call an AI API.
set -e
cd "$(dirname "$0")"
rm -rf build inheritance-lambda.zip
mkdir -p build/src/ai/prompts
cp index.mjs estate.mjs package.json build/
cp -r ../src/engine ../src/retrieval build/src/
cp ../src/caseService.js build/src/
cp ../src/ai/modelRouter.js ../src/ai/explanationCheck.js build/src/ai/
cp ../src/ai/prompts/*.js build/src/ai/prompts/
(cd build && zip -qr ../inheritance-lambda.zip .)
rm -rf build
echo "built $(pwd)/inheritance-lambda.zip"
