#!/usr/bin/env node
'use strict';

/**
 * Synthetic data for reviewing the dashboard UI. This is a development helper,
 * not part of the product: the AI log and pending-action rows below are marked
 * fixtures and were never produced by the pipeline.
 *
 *   node scripts/seed-demo.js you@example.com
 *
 * Entries are created through ledger.service, so balances and totals are real
 * for this owner. Contacts, logs and proposals that already exist are skipped,
 * so running it twice is safe.
 */

const { connectDatabase, disconnectDatabase } = require('../src/config/db');
const { Owner, Contact, Entry, VoiceLog, PendingAction } = require('../src/models');
const ledgerService = require('../src/services/ledger.service');

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * DAY);

const PEOPLE = [
  { name: 'Ramesh Kumar', phone: '919876543210', notes: 'Sector 4 kirana, pays on Sunday' },
  { name: 'Sunita Devi', phone: '919812345678', notes: 'Milk daily, 2 litres' },
  { name: 'Mohan Lal', phone: '919900112233', notes: 'Tea stall near the bus stand' },
  { name: 'Mohan Prasad', phone: '919900445566', notes: 'Mohan Electronics' },
  { name: 'Anil Verma', phone: '918888777666', notes: '' },
  { name: 'Prakash Suppliers', phone: '919700123456', notes: 'Atta and oil supplier' },
];

const ENTRIES = [
  { person: 'Ramesh Kumar', type: 'ADD_CREDIT', rupees: 1250, note: 'Atta 25kg', days: 12 },
  { person: 'Ramesh Kumar', type: 'PAYMENT_RECEIVED', rupees: 500, note: 'Part payment', days: 8 },
  { person: 'Ramesh Kumar', type: 'ADD_CREDIT', rupees: 600, note: 'Cheeni 5kg', days: 4 },
  { person: 'Ramesh Kumar', type: 'PAYMENT_RECEIVED', rupees: 350, note: 'Cash', days: 0 },
  { person: 'Sunita Devi', type: 'ADD_CREDIT', rupees: 450, note: 'Milk for the week', days: 9 },
  { person: 'Sunita Devi', type: 'PAYMENT_RECEIVED', rupees: 450, note: 'Settled', days: 3 },
  { person: 'Mohan Lal', type: 'ADD_CREDIT', rupees: 300, note: 'Biscuits carton', days: 15 },
  { person: 'Mohan Lal', type: 'ADD_CREDIT', rupees: 220, note: 'Tea packets', days: 6 },
  { person: 'Mohan Lal', type: 'PAYMENT_RECEIVED', rupees: 120, note: 'UPI', days: 2 },
  { person: 'Mohan Prasad', type: 'ADD_DEBIT', rupees: 2500, note: 'Took sugar on credit', days: 10 },
  { person: 'Mohan Prasad', type: 'PAYMENT_MADE', rupees: 1000, note: 'Paid partly', days: 5 },
  { person: 'Anil Verma', type: 'ADD_CREDIT', rupees: 800, note: 'Rice bag', days: 20 },
  { person: 'Prakash Suppliers', type: 'ADD_DEBIT', rupees: 4500, note: 'Atta stock', days: 18 },
  { person: 'Prakash Suppliers', type: 'PAYMENT_MADE', rupees: 2000, note: 'Bank transfer', days: 7 },
];

const run = async () => {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) {
    console.error('Usage: node scripts/seed-demo.js <owner-email>');
    process.exit(1);
  }

  await connectDatabase();

  const owner = await Owner.findOne({ email });
  if (!owner) {
    console.error(`No owner account with email ${email}. Sign up in the app first.`);
    await disconnectDatabase();
    process.exit(1);
  }

  // 1. Contacts
  const contacts = new Map();
  for (const person of PEOPLE) {
    let contact = await Contact.findOne({ ownerId: owner._id, name: person.name });
    if (!contact) {
      contact = await Contact.create({ ownerId: owner._id, ...person });
      console.log(`  + contact  ${person.name}`);
    }
    contacts.set(person.name, contact);
  }

  // 2. Entries, posted exactly the way the dashboard posts them
  for (const entry of ENTRIES) {
    const contact = contacts.get(entry.person);
    const exists = await Entry.findOne({
      ownerId: owner._id,
      contactId: contact._id,
      type: entry.type,
      note: entry.note,
    });

    if (exists) continue;

    await ledgerService.applyTransaction({
      ownerId: owner._id,
      contactId: contact._id,
      type: entry.type,
      amountPaise: entry.rupees * 100,
      note: entry.note,
      date: daysAgo(entry.days),
      source: 'DASHBOARD',
      by: 'OWNER',
    });
    console.log(`  + entry    ${entry.person} · ${entry.type} · ₹${entry.rupees}`);
  }

  const ramesh = contacts.get('Ramesh Kumar');
  const sunita = contacts.get('Sunita Devi');
  const mohanLal = contacts.get('Mohan Lal');
  const mohanPrasad = contacts.get('Mohan Prasad');

  // 3. Voice / text logs
  const LOGS = [
    {
      waMessageId: 'seed-voice-1',
      kind: 'voice',
      senderNumber: '918869860656',
      audio: { fileName: 'seed-voice-1.ogg', mimetype: 'audio/ogg', durationSeconds: 3.4, sizeBytes: 24576, retained: false },
      transcript: { text: 'Ramesh Kumar ko paanch sau rupaye udhaar diye', language: 'hi', engine: 'faster-whisper', avgLogprob: -0.22 },
      ai: { intent: 'ADD_CREDIT', confidence: 0.93, name: 'Ramesh', contactName: 'Ramesh Kumar', amountPaise: 50000, amountSource: 'both', note: null, reasons: [], missing: [] },
      status: 'COMPLETED',
      contactId: ramesh._id,
      receivedAt: daysAgo(0.1),
      processedAt: daysAgo(0.1),
      durationMs: 3120,
      timings: { convert: 96, stt: 1840, llm: 760, total: 3120 },
    },
    {
      waMessageId: 'seed-text-1',
      kind: 'text',
      senderNumber: '918869860656',
      transcript: { text: 'Sunita Devi ne do sau jama kiye', language: null, engine: null, avgLogprob: null },
      ai: { intent: 'PAYMENT_RECEIVED', confidence: 0.9, name: 'Sunita', contactName: 'Sunita Devi', amountPaise: 20000, amountSource: 'both', note: null, reasons: [], missing: [] },
      status: 'COMPLETED',
      contactId: sunita._id,
      receivedAt: daysAgo(0.2),
      processedAt: daysAgo(0.2),
      durationMs: 940,
      timings: { convert: null, stt: null, llm: 880, total: 940 },
    },
    {
      waMessageId: 'seed-voice-2',
      kind: 'voice',
      senderNumber: '918869860656',
      audio: { fileName: 'seed-voice-2.ogg', mimetype: 'audio/ogg', durationSeconds: 2.1, sizeBytes: 18432, retained: false },
      transcript: { text: 'Rahul ko paanch sau diye', language: 'hi', engine: 'faster-whisper', avgLogprob: -0.41 },
      ai: { intent: 'ADD_CREDIT', confidence: 0.71, name: 'Rahul', amountPaise: 50000, amountSource: 'parser', note: null, reasons: ['NEW_CONTACT'], missing: [] },
      status: 'NEEDS_CONFIRMATION',
      receivedAt: daysAgo(0.05),
      processedAt: daysAgo(0.05),
      durationMs: 2740,
      timings: { convert: 88, stt: 1620, llm: 690, total: 2740 },
    },
    {
      waMessageId: 'seed-voice-3',
      kind: 'voice',
      senderNumber: '918869860656',
      audio: { fileName: 'seed-voice-3.ogg', mimetype: 'audio/ogg', durationSeconds: 1.8, sizeBytes: 16384, retained: false },
      transcript: { text: 'kal ka hisaab dikhao', language: 'hi', engine: 'faster-whisper', avgLogprob: -0.55 },
      ai: { intent: 'UNKNOWN', confidence: 0, name: null, amountPaise: null, amountSource: 'none', note: null, reasons: [], missing: [] },
      status: 'FAILED',
      errorMessage: 'LLM_FAILED: Ollama not reachable at http://127.0.0.1:11434. Is "ollama serve" running?',
      receivedAt: daysAgo(0.03),
      processedAt: daysAgo(0.03),
      durationMs: 2100,
      timings: { convert: 91, stt: 1710, llm: null, total: 2100 },
    },
  ];

  const logs = new Map();
  for (const log of LOGS) {
    let existing = await VoiceLog.findOne({ ownerId: owner._id, waMessageId: log.waMessageId });
    if (!existing) {
      existing = await VoiceLog.create({ ownerId: owner._id, ...log });
      console.log(`  + log      ${log.waMessageId} · ${log.status}`);
    }
    logs.set(log.waMessageId, existing);
  }

  // 4. Pending proposals (fixtures — the pipeline produces these when Ollama runs)
  const PROPOSALS = [
    {
      waMessageId: 'seed-pending-1',
      voiceLogId: logs.get('seed-voice-2')?._id ?? null,
      senderNumber: '918869860656',
      reasonCode: 'CONTACT_NOT_FOUND',
      proposed: { contactName: 'Rahul', type: 'ADD_CREDIT', amountPaise: 50000, note: '', date: daysAgo(0.05) },
      extracted: {
        intent: 'ADD_CREDIT',
        name: 'Rahul',
        amountPaise: 50000,
        note: null,
        confidence: 0.71,
        transcript: 'Rahul ko paanch sau diye',
      },
      candidates: [],
      decision: { action: 'CONFIRM', confidence: 0.71, reasons: ['NEW_CONTACT'], missing: [] },
    },
    {
      waMessageId: 'seed-pending-2',
      senderNumber: '918869860656',
      reasonCode: 'MULTIPLE_CONTACTS',
      proposed: { contactName: 'Mohan', type: 'ADD_DEBIT', amountPaise: 250000, note: 'cheeni 25kg', date: daysAgo(0.12) },
      extracted: {
        intent: 'ADD_DEBIT',
        name: 'Mohan',
        amountPaise: 250000,
        note: 'cheeni 25kg',
        confidence: 0.64,
        transcript: 'Mohan ko dhai hazaar ka udhaar liya',
      },
      candidates: [
        { contactId: mohanLal._id, name: 'Mohan Lal', score: 0.64 },
        { contactId: mohanPrasad._id, name: 'Mohan Prasad', score: 0.63 },
      ],
      decision: { action: 'CONFIRM', confidence: 0.64, reasons: ['NAME_AMBIGUOUS'], missing: [] },
    },
    {
      waMessageId: 'seed-pending-3',
      senderNumber: '918869860656',
      reasonCode: 'AMOUNT_UNCLEAR',
      proposed: { contactName: 'Sunita Devi', type: 'PAYMENT_RECEIVED', amountPaise: null, note: '', date: daysAgo(0.3) },
      extracted: {
        intent: 'PAYMENT_RECEIVED',
        name: 'Sunita',
        amountPaise: null,
        note: null,
        confidence: 0.44,
        transcript: 'Sunita ke hisaab mein se kuch jama kar diya',
      },
      candidates: [],
      decision: { action: 'CLARIFY', confidence: 0.44, reasons: ['MULTIPLE_AMOUNTS'], missing: ['amount'] },
    },
  ];

  for (const proposal of PROPOSALS) {
    const existing = await PendingAction.findOne({ ownerId: owner._id, waMessageId: proposal.waMessageId });
    if (existing) continue;
    const created = await PendingAction.create({ ownerId: owner._id, ...proposal });
    console.log(`  + proposal ${proposal.waMessageId} · ${proposal.reasonCode}`);

    if (proposal.voiceLogId) {
      await VoiceLog.updateOne({ _id: proposal.voiceLogId }, { $set: { pendingActionId: created._id } });
    }
  }

  const summary = await ledgerService.getDashboardSummary(owner._id);
  console.log('');
  console.log(`  Owner      ${owner.email}`);
  console.log(`  Contacts   ${summary.totalContacts}`);
  console.log(`  Lena       ₹${(summary.totalLenaPaise / 100).toLocaleString('en-IN')}`);
  console.log(`  Dena       ₹${(summary.totalDenaPaise / 100).toLocaleString('en-IN')}`);
  console.log(`  Pending    ${summary.pendingCount}`);
  console.log('');
  console.log('  Synthetic data for UI review. Nothing here was produced by the AI pipeline.');

  await disconnectDatabase();
  process.exit(0);
};

run().catch(async (error) => {
  console.error(`Seed failed: ${error.message}`);
  console.error(error.stack);
  await disconnectDatabase();
  process.exit(1);
});
