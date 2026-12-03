#!/usr/bin/env node
'use strict';
/**
 * Quick manual test of the local AI pipeline.
 *
 *   node scripts/test-pipeline.js ./sample.ogg          # full voice pipeline
 *   node scripts/test-pipeline.js "Ramesh ko dedh sau udhaar diye"   # text only (skips STT)
 *   node scripts/test-pipeline.js --numbers "saade teen sau"         # number parser only
 */
try { require('dotenv').config(); } catch { /* dotenv optional */ }
const fs = require('fs');
const pipeline = require('../src/pipeline');

const contacts = [
  { id: 'c1', name: 'Ramesh Kumar', type: 'customer' },
  { id: 'c2', name: 'Suresh', type: 'customer' },
  { id: 'c3', name: 'Raj Gupta', aliases: ['Gupta ji'], type: 'supplier' },
];

(async () => {
  const args = process.argv.slice(2);
  if (args[0] === '--numbers') {
    const text = args.slice(1).join(' ');
    console.log({ phrase: pipeline.parseHindiNumber(text), scan: pipeline.extractAmounts(text) });
    return;
  }
  const input = args.join(' ');
  if (!input) { console.error('usage: test-pipeline.js <audio file | "text">'); process.exit(1); }

  const result = fs.existsSync(input)
    ? await pipeline.processVoiceNote({ filePath: input }, { contacts })
    : await pipeline.processText(input, { contacts });

  console.log(JSON.stringify(result, null, 2));
  pipeline.shutdown();
})().catch((e) => { console.error(e); process.exit(1); });
